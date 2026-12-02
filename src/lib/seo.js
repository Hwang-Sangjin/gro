// 검색 · 공유용 메타데이터 한 벌: 제목 + 설명 + 대표 주소(canonical) + 링크 카드(openGraph)
//  - canonical: 같은 페이지가 ?genre= 같은 꼬리표가 붙은 주소로도 열리므로, 검색엔진에 "이 주소가 원본"이라고 알려 줌
//  - openGraph 를 페이지에서 안 정하면 Home 의 제목 · 설명이 그대로 물려져 /news 를 공유해도 "Grooves" 로만 떴음
//  - 이미지: openGraph 를 덮어쓰면 상위 이미지가 빠지므로 사이트 대표 이미지를 직접 지정 (전용 이미지가 있는 페이지는 이 함수를 안 씀)
import { SITE } from "./site";

export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630 };

export function pageMeta({ title, description, path, type = "website" }) {
  return {
    title, description,
    alternates: { canonical: path },
    openGraph: { type, siteName: SITE.name, locale: "en_US", url: path, title, description, images: [OG_IMAGE] },
  };
}
