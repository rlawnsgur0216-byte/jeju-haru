// 웹 푸시 보내기(서버 전용). 새 패키지 없이 Node 내장 crypto로 표준을 그대로 구현한다.
// - 내용 암호화: RFC 8291(Message Encryption for Web Push) + RFC 8188(aes128gcm)
// - 보낸 쪽 인증: RFC 8292(VAPID, ES256 JWT)
import { createECDH, createPrivateKey, createPublicKey, createCipheriv, hkdfSync, randomBytes, sign, type KeyObject } from "node:crypto";

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string; // 받는 쪽 공개키(base64url, 65바이트)
  auth: string; // 받는 쪽 인증 비밀(base64url, 16바이트)
}

export const b64u = {
  encode: (b: Uint8Array) => Buffer.from(b).toString("base64url"),
  decode: (s: string) => Buffer.from(s, "base64url"),
};

const RECORD_SIZE = 4096;

/** 내용을 받는 브라우저만 풀 수 있게 암호화한다(aes128gcm). salt·보내는 쪽 키는 시험용으로만 넘긴다. */
export function encryptPayload(sub: Pick<PushSubscriptionKeys, "p256dh" | "auth">, payload: Uint8Array, opts: { salt?: Buffer; senderPrivate?: Buffer } = {}): Buffer {
  const uaPublic = b64u.decode(sub.p256dh);
  const authSecret = b64u.decode(sub.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("bad p256dh");
  if (authSecret.length !== 16) throw new Error("bad auth");

  const ecdh = createECDH("prime256v1");
  if (opts.senderPrivate) ecdh.setPrivateKey(opts.senderPrivate);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", shared, authSecret, keyInfo, 32));
  const salt = opts.salt ?? randomBytes(16);
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));

  if (payload.length + 1 + 16 > RECORD_SIZE) throw new Error("payload too large");
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(16 + 4 + 1);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, body]);
}

/** VAPID 키(base64url 공개키 65바이트 + 비밀키 32바이트)를 서명용 키로 */
export function vapidKey(publicKey: string, privateKey: string): KeyObject {
  const pub = b64u.decode(publicKey);
  const d = b64u.decode(privateKey);
  if (pub.length !== 65 || d.length !== 32) throw new Error("bad vapid keys");
  return createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: b64u.encode(d), x: b64u.encode(pub.subarray(1, 33)), y: b64u.encode(pub.subarray(33)) },
    format: "jwk",
  });
}

/** 푸시 서비스에 보낼 Authorization 헤더 값(12시간 유효) */
export function vapidAuth(endpoint: string, keys: { publicKey: string; privateKey: string; subject: string }, now = Date.now()): string {
  const aud = new URL(endpoint).origin;
  const enc = (o: object) => b64u.encode(Buffer.from(JSON.stringify(o)));
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.subject })}`;
  const sig = sign("sha256", Buffer.from(unsigned), { key: vapidKey(keys.publicKey, keys.privateKey), dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${b64u.encode(sig)}, k=${keys.publicKey}`;
}

/** 새 VAPID 키 한 쌍(base64url). 키 만들기 스크립트에서만 쓴다. */
export function generateVapidKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64u.encode(ecdh.getPublicKey()), privateKey: b64u.encode(ecdh.getPrivateKey()) };
}

/** 받은 공개키로 서명을 검증할 때 쓰는 공개 키(시험용) */
export function vapidPublicKeyObject(publicKey: string): KeyObject {
  const pub = b64u.decode(publicKey);
  return createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u.encode(pub.subarray(1, 33)), y: b64u.encode(pub.subarray(33)) }, format: "jwk" });
}

/** 푸시 서비스로 보낼 수 있는 주소인지(다른 서버로 요청을 보내는 데 악용되지 않게 알려진 곳만) */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

export type SendResult = "sent" | "gone" | "error";

/** 한 기기에 알림 하나 보내기. 404·410이면 구독이 끝난 것(gone) */
export async function sendPush(
  sub: PushSubscriptionKeys,
  message: object,
  keys: { publicKey: string; privateKey: string; subject: string },
  ttlSeconds = 12 * 3600,
): Promise<SendResult> {
  if (!isPushEndpoint(sub.endpoint)) return "gone";
  const body = encryptPayload(sub, Buffer.from(JSON.stringify(message)));
  try {
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidAuth(sub.endpoint, keys),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(ttlSeconds),
        Urgency: "normal",
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404 || res.status === 410) return "gone";
    return res.ok ? "sent" : "error";
  } catch {
    return "error";
  }
}
