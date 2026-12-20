import { describe, expect, it } from "vitest";
import { createDecipheriv, createECDH, hkdfSync, randomBytes, verify } from "node:crypto";
import { b64u, encryptPayload, generateVapidKeys, isPushEndpoint, vapidAuth, vapidPublicKeyObject } from "@/lib/push/webpush";
import { dueToday, pushBodySchema, remindersFor } from "@/lib/push/reminders";
import type { Interest } from "@/lib/interests";

/** 받는 브라우저처럼 풀어 본다(RFC 8291) */
function decrypt(body: Buffer, uaPrivate: Buffer, uaPublic: Buffer, auth: Buffer) {
  const salt = body.subarray(0, 16);
  const idlen = body.readUInt8(20);
  const asPublic = body.subarray(21, 21 + idlen);
  const ct = body.subarray(21 + idlen);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(uaPrivate);
  const shared = ecdh.computeSecret(asPublic);
  const ikm = Buffer.from(hkdfSync("sha256", shared, auth, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]), 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  expect(plain[plain.length - 1]).toBe(2); // 마지막 레코드 표시
  return { text: plain.subarray(0, plain.length - 1).toString(), rs: body.readUInt32BE(16), idlen };
}

describe("웹 푸시 암호화·서명", () => {
  it("받는 쪽 키로만 풀린다(aes128gcm)", () => {
    const ua = createECDH("prime256v1");
    ua.generateKeys();
    const auth = randomBytes(16);
    const sub = { p256dh: b64u.encode(ua.getPublicKey()), auth: b64u.encode(auth) };
    const msg = JSON.stringify({ title: "내일 시작 · 탐라문화제", url: "/events" });
    const body = encryptPayload(sub, Buffer.from(msg));
    expect(decrypt(body, ua.getPrivateKey(), ua.getPublicKey(), auth)).toEqual({ text: msg, rs: 4096, idlen: 65 });
    const other = createECDH("prime256v1");
    other.generateKeys();
    expect(() => decrypt(body, other.getPrivateKey(), ua.getPublicKey(), auth)).toThrow();
  });
  it("VAPID 서명은 공개키로 검증되고 aud는 푸시 서비스 주소", () => {
    const keys = { ...generateVapidKeys(), subject: "https://jeju-haru.vercel.app" };
    const h = vapidAuth("https://fcm.googleapis.com/fcm/send/abc", keys, Date.UTC(2026, 11, 21));
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h)!;
    expect(m[4]).toBe(keys.publicKey);
    const claims = JSON.parse(b64u.decode(m[2]).toString());
    expect(claims).toMatchObject({ aud: "https://fcm.googleapis.com", sub: keys.subject });
    expect(claims.exp).toBe(Date.UTC(2026, 11, 21) / 1000 + 12 * 3600);
    const ok = verify("sha256", Buffer.from(`${m[1]}.${m[2]}`), { key: vapidPublicKeyObject(keys.publicKey), dsaEncoding: "ieee-p1363" }, b64u.decode(m[3]));
    expect(ok).toBe(true);
  });
  it("알려진 푸시 서비스 주소만 받는다", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isPushEndpoint("https://wns2-pn1p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://evil.example.com/fcm.googleapis.com")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.com/x")).toBe(false);
    expect(isPushEndpoint("https://localhost/x")).toBe(false);
  });
});

const ev = (id: string, start: string, end = start, link?: string): Interest => ({ kind: "event", id, title: `행사${id}`, start, end, link, addedAt: "" });
const mk = (id: string): Interest => ({ kind: "market", id, title: id, addedAt: "" });

describe("하루 전 알림 목록", () => {
  it("행사는 시작 하루 전, 지난 것은 뺀다(연말 경계)", () => {
    const r = remindersFor([ev("a", "2027-01-01", "2027-01-03", "https://example.org/x"), ev("old", "2026-12-21"), ev("b", "2026-12-22")], "2026-12-21");
    expect(r.map((x) => [x.id, x.notify])).toEqual([
      ["event:b:2026-12-22", "2026-12-21"],
      ["event:a:2027-01-01", "2026-12-31"],
    ]);
    expect(r[1]).toMatchObject({ title: "내일 시작 · 행사a", body: "관심 행사 · 1월 1일~1월 3일", url: "https://example.org/x" });
  });
  it("오일장은 다음 장날 6번까지, 장날 전날에 알림", () => {
    // 중문 3·8일장
    const r = remindersFor([mk("jungmun")], "2026-12-21");
    expect(r.map((x) => x.notify)).toEqual(["2026-12-22", "2026-12-27", "2027-01-02", "2027-01-07", "2027-01-12", "2027-01-17"]);
    expect(r[0]).toMatchObject({ title: "내일 장날 · 중문오일시장", url: "/market/jungmun" });
    // 오늘이 장날 전날이면 오늘 알림이 포함된다
    expect(remindersFor([mk("jungmun")], "2026-12-22")[0].notify).toBe("2026-12-22");
  });
  it("오늘 보낼 것만, 3개 이상이면 하나로 묶는다", () => {
    const r = remindersFor([ev("a", "2026-12-22"), ev("b", "2026-12-22"), ev("c", "2026-12-22"), ev("d", "2026-12-30")], "2026-12-21");
    expect(dueToday(r, "2026-12-21")).toEqual([{ title: "내일 관심 일정 3개", body: "행사a, 행사b, 행사c", url: "/alerts", tag: "bundle:2026-12-21" }]);
    expect(dueToday(r.slice(0, 1), "2026-12-21")[0].title).toBe("내일 시작 · 행사a");
    expect(dueToday(r, "2026-12-20")).toEqual([]);
  });
  it("서버로 보내는 모양 검사: 바깥 링크는 https만", () => {
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };
    const rem = { id: "x", notify: "2026-12-21", title: "t", body: "", url: "/events" };
    expect(pushBodySchema.safeParse({ subscription: sub, reminders: [rem] }).success).toBe(true);
    expect(pushBodySchema.safeParse({ subscription: sub, reminders: [{ ...rem, url: "javascript:alert(1)" }] }).success).toBe(false);
  });
});
