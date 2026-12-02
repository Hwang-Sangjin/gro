// 사이트 공통 정보 — Footer·개인정보처리방침·이용약관이 같이 씀 (바꿀 땐 여기 한 곳만)
export const SITE = {
  name: "Grooves",
  // 사이트 주소 (사이트맵·robots·공유 링크). 도메인을 바꾸면 Vercel 환경 변수 NEXT_PUBLIC_SITE_URL 만 바꾸면 됨
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://gro-ten.vercel.app").replace(/\/+$/, ""),
  tagline: "Records, people, culture — and a slower tomorrow.",
  // 검색 결과 · 링크 카드에 뜨는 Home 제목과 설명 (제목에 무엇을 하는 곳인지가 들어가야 검색에 걸림)
  title: "Grooves — Vinyl Digging for Record Collectors",
  description: "Vinyl digging for record collectors — find records, listen, and keep your collection.",
  owner: "Hwang Sangjin",                 // 운영자 = 개인정보 보호책임자
  email: "aosdb5640@naver.com",          // 문의·개인정보 요청 받는 메일
  city: "Seoul",
  featuredShelf: "tkdwls5640",            // 로그인 전 Collection 화면에 견본으로 보여 줄 공개 선반의 아이디 (비공개로 바뀌면 견본이 안 나옴)
  legalUpdated: "2026-10-14",             // 방침·약관 시행일
};

// Google Analytics 4 측정 ID (G-XXXXXXXXXX). Vercel 환경 변수 NEXT_PUBLIC_GA_ID 에 넣으면 켜지고, 없으면 꺼짐
//  — 켜면 방문 통계 스크립트(components/Analytics)와 개인정보처리방침의 Analytics 항목이 같이 나타남
export const GA_ID = /^G-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_ID || "") ? process.env.NEXT_PUBLIC_GA_ID : null;
