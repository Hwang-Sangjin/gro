// Google Analytics 4 — 방문 수 · 어떤 페이지를 보는지 · 어디서 들어왔는지
//  - Google 이 속성을 만들 때 준 "Google 태그" 그대로: gtm.js?id=<태그 ID> + gtag('js'). 어느 측정 ID(G-…)로 보낼지는 태그 안에 들어 있음
//  - 운영 주소(SITE.url 의 호스트)에서만 불러옴 → 개발 서버 · 로컬 운영 빌드 · Vercel 미리보기 배포의 방문은 통계에 안 섞임
//  - 페이지 이동(주소가 바뀜)은 GA4 의 "향상된 측정"이 알아서 셈 → 따로 보낼 것 없음
//  - 광고용 신호는 끔 (방침: 광고 추적 · 마케팅 프로필을 만들지 않음)
import Script from "next/script";
import { SITE, GA_ID } from "@/lib/site";

export default function Analytics() {
  if (!GA_ID) return null;
  const host = JSON.stringify(new URL(SITE.url).hostname);
  return (
    <Script id="google-tag" strategy="afterInteractive">
      {`(function(){if(location.hostname!==${host})return;window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('set',{allow_google_signals:false,allow_ad_personalization_signals:false});gtag('js',new Date());var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${GA_ID}';document.head.appendChild(s);})();`}
    </Script>
  );
}
