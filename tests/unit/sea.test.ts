import { describe, it, expect, vi, afterEach } from "vitest";
import { ApiError, airGrade, itemsOf, normTime, parseAir, parseFerry, parseSunXml, parseTide, parseWarnings, parseWarningText } from "@/lib/sea/parse";
import { approxSun, demoTideDay } from "@/lib/sea/demo";
import { nearestTideStation } from "@/lib/sea/service";
import { placeById } from "@/lib/locations";

describe("공공데이터 응답 꺼내기", () => {
  it("옛 형식·새 형식 모두 item 배열로", () => {
    expect(itemsOf({ response: { header: { resultCode: "00" }, body: { items: { item: [{ a: 1 }] } } } })).toHaveLength(1);
    expect(itemsOf({ header: { resultCode: "00" }, body: { items: { item: { a: 1 } } } })).toHaveLength(1);
    expect(itemsOf({ response: { header: { resultCode: "03" }, body: { items: "" } } })).toEqual([]);
  });
  it("등록 안 된 키(30)는 승인 전 오류로 구분", () => {
    try {
      itemsOf({ OpenAPI_ServiceResponse: { cmmMsgHeader: { returnReasonCode: "30" } } });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).notApproved).toBe(true);
    }
    expect(() => itemsOf({ response: { header: { resultCode: "22", resultMsg: "LIMITED" } } })).toThrow(ApiError);
    // 여객선 API는 성공 코드가 "200"
    expect(itemsOf({ header: { resultCode: "200", resultMsg: "OK" }, body: { items: { item: [{ a: 1 }] } } })).toEqual([{ a: 1 }]);
  });
  it("시각 모양 맞추기", () => {
    expect(normTime("202612161030")).toBe("2026-12-16 10:30");
    expect(normTime("2026-12-16 10:30")).toBe("2026-12-16 10:30");
    expect(normTime("")).toBeNull();
  });
});

describe("기상특보", () => {
  const t6 = "o 강풍주의보 : 제주도(제주도북부, 제주도동부), 전라남도(신안)\r\no 건조주의보 : 강원도(강릉시평지)\r\no 풍랑경보 : 제주도앞바다, 남해동부먼바다\r\no 풍랑주의보 : 제주도남쪽먼바다";
  it("제주가 들어간 특보만, 경보를 먼저", () => {
    const w = parseWarningText(t6);
    expect(w.map((x) => x.name)).toEqual(["풍랑경보", "강풍주의보", "풍랑주의보"]);
    expect(w[1].areas).toEqual(["제주도(제주도북부, 제주도동부)"]);
    expect(w[0].areas).toEqual(["제주도앞바다"]);
  });
  it("가장 최근 발표를 쓴다", () => {
    const d = parseWarnings([
      { tmFc: "202612150600", tmEf: "202612150600", t6: "o 대설주의보 : 제주도(제주도산지)", t7: "" },
      { tmFc: "202612161000", tmEf: "202612161000", t6: "o 없음", t7: "o 강풍 예비특보 : 12월 17일 새벽 : 제주도" },
    ]);
    expect(d.items).toEqual([]);
    expect(d.issuedAt).toBe("2026-12-16 10:00");
    expect(d.preliminary[0]).toContain("제주도");
  });
  it("자료가 없으면 빈 목록", () => {
    expect(parseWarnings([]).items).toEqual([]);
  });
});

describe("미세먼지", () => {
  const cuts = { pm10: [30, 80, 150], pm25: [15, 35, 75] };
  it("등급 경계", () => {
    expect(airGrade(30, cuts.pm10)).toBe("좋음");
    expect(airGrade(31, cuts.pm10)).toBe("보통");
    expect(airGrade(151, cuts.pm10)).toBe("매우나쁨");
    expect(airGrade(35, cuts.pm25)).toBe("보통");
    expect(airGrade(36, cuts.pm25)).toBe("나쁨");
    expect(airGrade(null, cuts.pm25)).toBeNull();
  });
  it("가까운 측정소 우선, 값이 '-'면 다음 측정소", () => {
    const items = [
      { stationName: "이도동", pm10Value: "40", pm25Value: "20", dataTime: "2026-12-16 10:00" },
      { stationName: "노형로", pm10Value: "-", pm25Value: "-" },
      { stationName: "연동", pm10Value: "25", pm25Value: "40", dataTime: "2026-12-16 10:00" },
    ];
    const a = parseAir(items, ["노형로", "연동"], cuts)!;
    expect(a.station).toBe("연동");
    expect(a.pm10.grade).toBe("좋음");
    expect(a.worst).toBe("나쁨");
    expect(parseAir(items, ["없는곳"], cuts)!.station).toBe("이도동");
    expect(parseAir([], ["노형로"], cuts)).toBeNull();
  });
});

describe("섬 배편", () => {
  const islands = [
    { id: "udo", name: "우도", match: ["우도"] },
    { id: "marado", name: "마라도", match: ["마라"] },
    { id: "gapado", name: "가파도", match: ["가파"] },
  ];
  const items = [
    { nvg_seawy_nm: "성산-우도", psnshp_nm: "우도랜드호", sail_tm: "0830", nvg_stts_nm: "운항" },
    { nvg_seawy_nm: "성산-우도", psnshp_nm: "우도랜드호", sail_tm: "0730", nvg_stts_nm: "통제" },
    { nvg_seawy_nm: "운진-마라도", psnshp_nm: "블루레이호", sail_tm: "1000", nvg_stts_nm: "통제" },
    { nvg_seawy_nm: "목포-제주", psnshp_nm: "큰배", sail_tm: "0100", nvg_stts_nm: "운항" },
  ];
  it("섬별로 묶고 상태 요약", () => {
    const f = parseFerry(items, islands, "2026-12-16", { 블루레이호: "풍랑주의보" });
    const [udo, ma, ga] = f.islands;
    expect(udo.summary).toBe("partial");
    expect(udo.sailings.map((s) => s.time)).toEqual(["07:30", "08:30"]);
    expect(ma.summary).toBe("blocked");
    expect(ma.reason).toBe("풍랑주의보");
    expect(ga.summary).toBe("none");
  });
  it("실제 응답 모양: 상태 변화가 여러 줄이면 마지막 상태만, 섬은 실제 운항항로로", () => {
    const row = (stts: string, at: string, nvg = "모슬포가파도") => ({ lcns_seawy_nm: "모슬포-마라", nvg_seawy_nm: nvg, psnshp_nm: "블루레이2호", sail_tm: "1120", nvg_drc_cd: "1", nvg_stts_nm: stts, nvg_stts_chg_dt: at });
    const f = parseFerry(
      [row("출항중", "2026-12-17T11:20:00"), row("완료", "2026-12-17T11:45:00"), row("운항중", "2026-12-17T11:25:00"), row("출항중", "2026-12-17T12:00:00", "모슬포마라도 살레덕")],
      islands,
      "2026-12-17",
    );
    const [udo, ma, ga] = f.islands;
    expect(ga.sailings).toHaveLength(1);
    expect(ga.sailings[0].status).toBe("운항 완료");
    expect(ma.sailings.map((s) => s.status)).toEqual(["운항 중"]);
    expect(udo.summary).toBe("none");
  });
});

describe("일출·일몰", () => {
  it("XML에서 시각 꺼내기", () => {
    const xml = "<response><header><resultCode>00</resultCode></header><body><items><item><sunrise>0731  </sunrise><sunset>172812</sunset></item></items></body></response>";
    expect(parseSunXml(xml)).toEqual({ sunrise: "07:31", sunset: "17:28" });
  });
  it("등록 안 된 키 XML은 승인 전 오류", () => {
    const xml = "<OpenAPI_ServiceResponse><cmmMsgHeader><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>";
    expect(() => parseSunXml(xml)).toThrow(ApiError);
  });
  it("데모 계산값이 제주 12월에 그럴듯하다(07시대 일출, 17시대 일몰)", () => {
    const s = approxSun("2026-12-16", 33.484, 126.48);
    expect(s.sunrise).toMatch(/^07:[2-4]\d$/);
    expect(s.sunset).toMatch(/^17:[2-3]\d$/);
    const j = approxSun("2026-06-21", 33.484, 126.48);
    expect(j.sunrise).toMatch(/^05:2\d$/);
  });
});

describe("물때", () => {
  it("극치구분 1·3은 만조, 2·4는 간조, 그날 것만 시각순", () => {
    const d = parseTide(
      [
        { predcDt: "2026-12-16 14:10", extrSe: "3", predcTdlvVl: "231" },
        { predcDt: "2026-12-16 07:55", extrSe: "2", predcTdlvVl: "42" },
        { predcDt: "2026-12-17 01:00", extrSe: "1", predcTdlvVl: "200" },
        { predcDt: "2026-12-16 01:30", extrSe: "1", predcTdlvVl: "220" },
      ],
      "2026-12-16",
    );
    expect(d.events.map((e) => `${e.time}${e.type}`)).toEqual(["01:30high", "07:55low", "14:10high"]);
    expect(d.events[2].level).toBe(231);
  });
  it("데모 물때는 하루 3~4번, 자정과 월말을 넘어도 그날 안", () => {
    for (const day of ["2026-12-31", "2027-01-01", "2026-02-28"]) {
      const t = demoTideDay(day);
      expect(t.events.length).toBeGreaterThanOrEqual(3);
      expect(t.events.length).toBeLessThanOrEqual(4);
      expect(t.events.every((e) => e.time >= "00:00" && e.time <= "23:59")).toBe(true);
    }
  });
  it("동네에서 가까운 조석 지점", () => {
    expect(nearestTideStation(placeById("seongsan")!).name).toBe("성산포");
    expect(nearestTideStation(placeById("daejeong")!).name).toBe("모슬포");
    expect(nearestTideStation(placeById("jeongbang")!).name).toBe("서귀포");
    expect(nearestTideStation(placeById("nohyeong")!).name).toBe("제주");
  });
});

describe("서비스: 키 없음·실패", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("키가 없으면 모두 데모", async () => {
    vi.stubEnv("DATA_GO_KR_SERVICE_KEY", "");
    const { getSea } = await import("@/lib/sea/service");
    const s = await getSea(placeById("nohyeong")!, { now: new Date("2026-12-16T01:00:00Z") });
    expect([s.warnings, s.air, s.ferry, s.sun, s.tide].every((p) => p.status === "demo")).toBe(true);
    expect(s.sun.data).toHaveLength(7);
    expect(s.warnings.data!.items).toEqual([]);
  });
  it("호출이 실패하고 이전 값도 없으면 error", async () => {
    vi.stubEnv("DATA_GO_KR_SERVICE_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network"); }));
    const { getSea } = await import("@/lib/sea/service");
    const s = await getSea(placeById("hallim")!, { now: new Date("2026-12-16T01:00:00Z") });
    expect(s.warnings.status).toBe("error");
    expect(s.air.status).toBe("error");
  });
  it("성공한 뒤 실패하면 마지막 값(stale)", async () => {
    vi.stubEnv("DATA_GO_KR_SERVICE_KEY", "test-key");
    const ok = { response: { header: { resultCode: "00" }, body: { items: { item: [{ tmFc: "202612161000", t6: "o 강풍주의보 : 제주도(제주도북부)", t7: "" }] } } } };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(ok))));
    const { getSea } = await import("@/lib/sea/service");
    const a = await getSea(placeById("aewol")!, { now: new Date("2026-12-16T02:00:00Z") });
    expect(a.warnings.status).toBe("live");
    expect(a.warnings.data!.items[0].name).toBe("강풍주의보");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    const b = await getSea(placeById("aewol")!, { now: new Date("2026-12-16T02:30:00Z") });
    expect(b.warnings.status).toBe("stale");
    expect(b.warnings.data!.items[0].name).toBe("강풍주의보");
  });
});

// 2026-12-16 활용신청 승인 뒤 받은 실제 응답 모양(값은 줄임)
describe("실제 응답 모양", () => {
  it("특보현황: 제주 풍랑주의보만 뽑고 강원 대설은 뺀다, 예비특보도 제주만", () => {
    const json = {
      response: {
        header: { resultCode: "00", resultMsg: "NORMAL_SERVICE" },
        body: {
          dataType: "JSON",
          items: {
            item: [
              {
                tmFc: 202612162000,
                tmSeq: 172,
                tmEf: "202612162200",
                t6: "o 풍랑주의보 : 남해동부바깥먼바다, 제주도앞바다(제주도동부앞바다), 제주도남동쪽안쪽먼바다\r\no 대설주의보 : 강원도(고성산지, 양양산지)",
                t7: "(1) 대설 예비특보\r\no 12월 16일 밤(18시~24시) : 강원도(태백)\r\n(2) 풍랑 예비특보\r\no 12월 17일 새벽(00시~06시) : 제주도앞바다(제주도서부앞바다)",
                other: "o 없음\r\n\r\n",
              },
            ],
          },
        },
      },
    };
    const d = parseWarnings(itemsOf(json));
    expect(d.items.map((w) => w.name)).toEqual(["풍랑주의보"]);
    expect(d.items[0].areas).toEqual(["제주도앞바다(제주도동부앞바다)", "제주도남동쪽안쪽먼바다"]);
    expect(d.preliminary).toEqual(["풍랑 예비특보 · 12월 17일 새벽(00시~06시) : 제주도앞바다(제주도서부앞바다)"]);
    expect(d.issuedAt).toBe("2026-12-16 20:00");
  });

  it("에어코리아: items가 바로 배열, 측정소 값이 '-'면 다음 측정소", () => {
    const json = {
      response: {
        body: {
          totalCount: 3,
          items: [
            { stationName: "고산리", dataTime: "2026-12-16 21:00", pm10Value: "-", pm25Value: "6", pm10Flag: "통신장애" },
            { stationName: "한림읍", dataTime: "2026-12-16 21:00", pm10Value: "14", pm25Value: "4" },
            { stationName: "노형로", dataTime: "2026-12-16 21:00", pm10Value: "4", pm25Value: "-" },
          ],
          pageNo: 1,
          numOfRows: 100,
        },
        header: { resultMsg: "NORMAL_CODE", resultCode: "00" },
      },
    };
    const a = parseAir(itemsOf(json), ["고산리", "한림읍"], { pm10: [30, 80, 150], pm25: [15, 35, 75] })!;
    expect(a.station).toBe("한림읍");
    expect(a.worst).toBe("좋음");
  });

  it("출몰시각: HHMM 뒤 공백", () => {
    const xml =
      "<response><header><resultCode>00</resultCode></header><body><items><item><location>제주</location><sunrise>0731  </sunrise><sunset>1728  </sunset></item></items></body></response>";
    expect(parseSunXml(xml)).toEqual({ sunrise: "07:31", sunset: "17:28" });
  });

  it("조석예보: response 없이 header·body가 맨 위", () => {
    const json = {
      header: { resultCode: "00", resultMsg: "NORMAL_SERVICE" },
      body: {
        items: {
          item: [
            { obsvtrNm: "제주", predcDt: "2026-12-16 15:34", predcTdlvVl: 217, extrSe: "3" },
            { obsvtrNm: "제주", predcDt: "2026-12-16 02:45", predcTdlvVl: 181, extrSe: "1" },
            { obsvtrNm: "제주", predcDt: "2026-12-16 09:09", predcTdlvVl: 95, extrSe: "2" },
          ],
        },
      },
    };
    const t = parseTide(itemsOf(json), "2026-12-16");
    expect(t.events.map((e) => `${e.time} ${e.type}`)).toEqual(["02:45 high", "09:09 low", "15:34 high"]);
  });

  it("여객선 서버 연결실패(05)는 승인 전이 아닌 일반 오류", () => {
    try {
      itemsOf({ OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg: "SERVICETIMEOUT_ERROR", returnReasonCode: "05" } } });
      expect.unreachable();
    } catch (e) {
      expect((e as ApiError).notApproved).toBe(false);
    }
  });
});
