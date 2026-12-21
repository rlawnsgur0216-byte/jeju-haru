import Link from "next/link";
import { BackLink } from "@/components/BackLink";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "개인정보 처리방침" };

// 커뮤니티·내 기록·휴대폰 알림 기능에서 다루는 개인정보. 실제 저장 구조: supabase/migrations/001_community.sql, 002_posts_photos.sql, 003_inquiries.sql, 006_push.sql
const ROWS: { h: string; body: React.ReactNode }[] = [
  {
    h: "모으는 정보",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>카카오 로그인으로 받는 것: 카카오 회원번호, 닉네임. 로그인 때 동의한 경우에만 이메일과 프로필 사진 주소(둘 다 선택, 동의하지 않아도 로그인돼요)</li>
        <li>내가 쓴 것: 기록 글, 올린 사진(글마다 최대 4장), 공개/나만 보기 설정, 고른 행사·오일장 이름, 직접 적은 장소 이름, 다녀온 날(선택), 좋아요 누른 글, 신고 기록</li>
        <li>문의: 문의 종류, 내용, 첨부 사진(최대 3장), 보낸 시각과 답변</li>
        <li>로그인 기록: 로그인 시각과 접속 IP(로그인 서비스가 보안을 위해 남김)</li>
        <li>휴대폰 알림을 켠 경우에만(로그인 불필요): 브라우저가 만든 알림 주소와 암호화 키, 관심 등록한 행사·오일장의 &lsquo;하루 전·당일&rsquo; 알림 목록(제목·날짜·링크). 알림을 끄면 바로 지우고, 90일 동안 앱을 열지 않으면 자동으로 지워요.</li>
      </ul>
    ),
  },
  {
    h: "모으지 않는 정보",
    body: "전화번호, 위치(좌표), AI 대화 내용은 저장하지 않아요. 사진은 올리기 전에 휴대폰에서 크기를 줄이면서 사진 속 위치정보(GPS)와 촬영 기기 정보를 지워요. 이메일·프로필 사진은 동의했더라도 화면에 보여 주거나 연락에 쓰지 않아요. '내 위치로 찾기'는 가까운 동네를 고르는 데만 쓰고 서버에 보내지 않아요.",
  },
  {
    h: "쓰는 곳·보이는 범위",
    body: "'모두에게 공유'한 글과 사진은 로그인하지 않은 사람도 커뮤니티에서 닉네임과 함께 볼 수 있어요. '나만 보기' 글과 사진은 나만 볼 수 있어요(사진은 비공개 저장소에 두고, 볼 때마다 1시간짜리 임시 주소로만 열려요). 좋아요는 누가 눌렀는지 보이지 않고 글마다 개수만 보여요. 문의 내용과 첨부 사진은 나와 운영자만 볼 수 있어요. 같은 사람이 글을 너무 많이 올리거나 신고를 반복하지 않게 막는 데도 써요.",
  },
  {
    h: "보관 기간",
    body: "탈퇴할 때까지 보관해요. '내 정보 > 회원 탈퇴'를 누르면 계정, 닉네임, 글, 사진, 좋아요, 신고 기록, 문의가 그 자리에서 모두 지워지고 되돌릴 수 없어요. 글을 지우면 그 글의 사진도 함께 지워져요.",
  },
  {
    h: "맡기는 곳(처리 위탁·국외 이전)",
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Supabase Inc.: 로그인과 글·사진 저장. 서버 위치 싱가포르(아시아 태평양). 위 &lsquo;모으는 정보&rsquo; 전부를 인터넷으로 보관해요.</li>
        <li>Vercel Inc.: 앱 화면 제공(호스팅). 글을 따로 저장하지 않아요.</li>
        <li>카카오: 로그인 확인. 카카오 연결은 카카오톡 설정 &gt; 카카오계정 &gt; 연결된 서비스 관리에서 끊을 수 있어요.</li>
      </ul>
    ),
  },
  {
    h: "내 권리",
    body: "언제든 '내 정보'에서 닉네임을 바꾸거나 글을 고치고 지울 수 있고, 탈퇴로 모든 정보를 지울 수 있어요. 로그인하지 않아도 커뮤니티 읽기와 앱의 다른 기능은 그대로 쓸 수 있어요.",
  },
  {
    h: "문의·운영",
    body: (
      <>
        운영: 제주하루 개발자(제주대 청년도약 AI 부트캠프 개인 프로젝트). 개인정보 문의·삭제 요청·글 신고 문의는{" "}
        <Link href="/inquiry" className="font-medium text-sea underline underline-offset-2">
          앱 안 문의하기(내 정보 &gt; 문의하기, 로그인 필요)
        </Link>
        로 보내 주세요. 문의 내용과 첨부 사진은 나와 운영자만 볼 수 있고, 탈퇴하면 함께 지워져요. 탈퇴는 문의 없이 &lsquo;내 정보&rsquo;에서 바로 할 수 있어요.
      </>
    ),
  },
  {
    h: "만 14세 미만",
    body: "만 14세 미만은 글쓰기(로그인)를 하지 말아 주세요.",
  },
];

export default function Page() {
  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <div className="pt-3">
        <BackLink fallback="/me" />
      </div>
      <PageHeader eyebrow="제주하루 · 커뮤니티·내 기록" title="개인정보 처리방침" />
      <Card className="px-5 py-2">
        <dl className="divide-y divide-line">
          {ROWS.map((r) => (
            <div key={r.h} className="py-4">
              <dt className="text-heading text-ink-primary">{r.h}</dt>
              <dd className="mt-1 text-body text-ink-secondary">{r.body}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className="mt-2 px-1 text-caption text-ink-secondary">시행일 2026년 12월 18일. 바뀌면 이 화면에서 알려 드려요.</p>
    </main>
  );
}
