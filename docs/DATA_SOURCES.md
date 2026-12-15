# 데이터 출처

모든 데이터 항목에는 `source_url`, `last_verified`, `verified`(true/false)가 있다. 확인하지 못한 값은 지어내지 않고 `verified:false`로 두며, 화면에는 "확인 필요"로 표시한다.

## 날씨 — 기상청 (공공데이터포털)
| 항목 | 출처 | 이용조건 | 상태 |
|---|---|---|---|
| 단기예보·초단기실황 | [data.go.kr 15084084](https://www.data.go.kr/data/15084084/openapi.do) | 공공누리 제1유형(출처표시) — 화면에 "기상청" 표시 | 키 연결 전(데모) |
| 중기예보(육상·기온) | [data.go.kr 15059468](https://www.data.go.kr/data/15059468/openapi.do) | 공공누리 제1유형 | 키 연결 전, 제주 regId는 확인 필요 |

- 설정: `data/kma.json` (주소, 발표 시각, 격자 상수, 코드표). 확인 못 한 항목은 `unverified_fields`에 적어 둠.
- 중기예보는 2026-11-26부터 하루 1회(18시) 발표이며 풍속이 없다 → 4일째부터 바람을 표시하지 않음.
- 호출은 서버에서만(`/api/weather`), 15분 캐시. 실패하면 마지막 성공 자료와 갱신 시각을 보여 준다.

## 쓰레기 배출 요일 — `data/waste-rules.json`
| 규칙 | 출처 | verified | 마지막 확인 |
|---|---|---|---|
| 제주시·서귀포시 요일별 배출(2026-01-01부터) | [비건뉴스 2026년 9월 기사](https://www.vegannews.co.kr/news/article.html?no=385760) | false | 2026-12-16 |

- 공식(제주도·시청) 안내 원문을 아직 찾지 못해 "확인 필요".
- 규칙에 `effective_from`이 있어 규칙이 바뀌면 새 항목만 추가하면 된다(코드 수정 없음).

## 오일장 장날 — `data/markets.json`
| 시장 | 장날 | 출처 | verified |
|---|---|---|---|
| 제주민속오일시장 | 2·7일 | [전국별별시장 외 여러 안내 일치](http://bbsj.kr/sijang/market.php?sij_idx=255) | **true** |
| 서귀포향토오일시장 | 4·9일 | [여행 안내 사이트](https://www.ktriptips.com/kor/shopping/132556) | false |
| 한림민속오일시장 | 4·9일 | 블로그·정보 사이트 | false |
| 고성오일시장 | 4·9일 | 블로그 한 곳(주소 미기록) | false |
| 세화오일시장 | 5·10일 | [정보 사이트](https://mapsgo.co.kr/jeju/jeju-oiljang-3) | false |
| 대정오일시장 | 1·6일 | 블로그·정보 사이트 | false |
| 함덕오일시장 | 1·6일 | 블로그·정보 사이트 | false |
| 중문오일시장 | 3·8일 | 블로그·정보 사이트 | false |
| 표선오일시장 | 2·7일 | [정보 사이트](https://mapsgo.co.kr/jeju/jeju-oiljang-2) | false |

- 31일 장(1·6일장)과 명절 휴장은 공식 확인 전까지 "확인 필요".

## 동네 목록 — `data/locations.json`
- 대표 19곳의 좌표는 임시값(verified:false). 기상청 격자 좌표는 LCC 공식으로 계산.

## 지도 — 카카오 지도
- 사용자가 지도 탭을 열 때 카카오 지도 JavaScript SDK로 "클린하우스"·"재활용도움센터"를 실시간 검색.
- 응답(좌표·주소·장소 ID)은 화면 메모리에만 두고 파일·DB·브라우저 저장소에 저장하지 않는다. 서비스 워커도 외부 응답을 저장하지 않는다.

## Agent
- 근거는 위 자료를 부르는 도구 결과와 사용자 입력뿐. 답 아래 출처 칩으로 표시한다.
