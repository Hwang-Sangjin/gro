// Home — 화면은 HomeRoom(3D 방, 브라우저에서만), 여기서는 검색용 제목 · 설명 · 대표 주소 · 사이트 정보(JSON-LD)만 내보냄
import HomeRoom from "@/components/home/HomeRoom";
import { JsonLd, siteLd } from "@/lib/jsonLd";
import { pageMeta } from "@/lib/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMeta({ title: SITE.title, description: SITE.description, path: "/" });

export default function Home() {
  return <><JsonLd data={siteLd()} /><HomeRoom /></>;
}
