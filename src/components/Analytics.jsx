// Google Analytics 4 — 방문 수 · 어떤 페이지를 보는지 · 어디서 들어왔는지
//  - 측정 ID(NEXT_PUBLIC_GA_ID)가 있을 때만 스크립트를 넣음. 없으면 아무것도 안 함 (개발 서버 · 미리보기 배포에는 ID 를 넣지 않을 것)
//  - 페이지 이동(주소가 바뀜)은 GA4 의 "향상된 측정"이 알아서 셈 → 따로 보낼 것 없음
//  - 광고용 신호는 끔 (방침: 광고 추적 · 마케팅 프로필을 만들지 않음)
import Script from "next/script";
import { GA_ID } from "@/lib/site";

export default function Analytics() {
  if (!GA_ID) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Script id="ga4" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}',{allow_google_signals:false,allow_ad_personalization_signals:false});`}
      </Script>
    </>
  );
}
