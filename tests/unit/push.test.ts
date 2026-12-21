import { describe, expect, it } from "vitest";
import { createDecipheriv, createECDH, hkdfSync, randomBytes, verify } from "node:crypto";
import { b64u, encryptPayload, generateVapidKeys, isPushEndpoint, vapidAuth, vapidPublicKeyObject } from "@/lib/push/webpush";
import { dueToday, pushBodySchema, remindersFor } from "@/lib/push/reminders";
import { marketData } from "@/lib/markets";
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

describe("하루 전·당일 알림 목록", () => {
  it("행사는 시작 하루 전과 당일, 지난 것은 뺀다(연말 경계)", () => {
    const r = remindersFor([ev("a", "2027-01-01", "2027-01-03", "https://example.org/x"), ev("old", "2026-12-20"), ev("b", "2026-12-22"), ev("c", "2026-12-21")], "2026-12-21");
    expect(r.map((x) => [x.id, x.notify])).toEqual([
      ["event:c:2026-12-21:today", "2026-12-21"],
      ["event:b:2026-12-22", "2026-12-21"],
      ["event:b:2026-12-22:today", "2026-12-22"],
      ["event:a:2027-01-01", "2026-12-31"],
      ["event:a:2027-01-01:today", "2027-01-01"],
    ]);
    expect(r[3]).toMatchObject({ title: "내일 시작 · 행사a", body: "관심 행사 · 1월 1일~1월 3일", url: "https://example.org/x" });
    expect(r[4].title).toBe("오늘 시작 · 행사a");
  });
  it("오일장은 다음 장날 6번까지, 전날과 당일에 알림", () => {
    // 중문 3·8일장
    const r = remindersFor([mk("jungmun")], "2026-12-21");
    expect(r.filter((x) => !x.id.endsWith(":today")).map((x) => x.notify)).toEqual(["2026-12-22", "2026-12-27", "2027-01-02", "2027-01-07", "2027-01-12", "2027-01-17"]);
    expect(r.filter((x) => x.id.endsWith(":today")).map((x) => x.notify)).toEqual(["2026-12-23", "2026-12-28", "2027-01-03", "2027-01-08", "2027-01-13", "2027-01-18"]);
    expect(r[0]).toMatchObject({ title: "내일 장날 · 중문오일시장", url: "/market/jungmun" });
    expect(r[1]).toMatchObject({ notify: "2026-12-23", title: "오늘 장날 · 중문오일시장" });
    // 장날 당일에 앱을 열어 목록을 다시 맡겨도 오늘 알림이 남아 있다
    expect(remindersFor([mk("jungmun")], "2026-12-23")[0]).toMatchObject({ notify: "2026-12-23", title: "오늘 장날 · 중문오일시장" });
  });
  it("장을 모두 등록해도 60개를 넘지 않고 가까운 날부터 담는다", () => {
    const r = remindersFor(marketData.markets.map((m) => mk(m.id)), "2026-12-21");
    expect(r.length).toBeLessThanOrEqual(60);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
    expect(r[0].notify).toBe("2026-12-21");
  });
  it("오늘 보낼 것만, 3개 이상이면 하나로 묶고 오늘·내일을 밝힌다", () => {
    const list = [ev("a", "2026-12-22"), ev("b", "2026-12-22"), ev("c", "2026-12-22"), ev("d", "2026-12-23")];
    const r = remindersFor(list, "2026-12-21");
    expect(dueToday(r, "2026-12-21")).toEqual([{ title: "내일 관심 일정 3개", body: "행사a, 행사b, 행사c", url: "/alerts", tag: "bundle:2026-12-21" }]);
    expect(dueToday(r, "2026-12-22")).toEqual([{ title: "오늘·내일 관심 일정 4개", body: "오늘: 행사a, 행사b, 행사c / 내일: 행사d", url: "/alerts", tag: "bundle:2026-12-22" }]);
    expect(dueToday(r, "2026-12-23").map((x) => x.title)).toEqual(["오늘 시작 · 행사d"]);
    expect(dueToday(r, "2026-12-20")).toEqual([]);
  });
  it("서버로 보내는 모양 검사: 바깥 링크는 https만", () => {
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };
    const rem = { id: "x", notify: "2026-12-21", title: "t", body: "", url: "/events" };
    expect(pushBodySchema.safeParse({ subscription: sub, reminders: [rem] }).success).toBe(true);
    expect(pushBodySchema.safeParse({ subscription: sub, reminders: [{ ...rem, url: "javascript:alert(1)" }] }).success).toBe(false);
  });
});
