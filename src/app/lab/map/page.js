// /lab/map — 레코드숍·LP 바·리스닝룸 지도 (MapLibre + OpenFreeMap, Grooves 색으로 칠한 타일)
import PageShell from "@/components/layout/PageShell";
import MapStudio from "@/components/map/MapStudio";
import { publicClient } from "@/lib/publicSupabase";
import { JsonLd, placesLd } from "@/lib/jsonLd";
import { pageMeta } from "@/lib/seo";

// 제목 · 설명에 도시 이름: "서울 레코드숍 · LP 바" 를 찾는 사람에게 닿도록
export const metadata = pageMeta({
  title: "Seoul Record Shop & LP Bar Map · Grooves",
  description: "Record shops, LP bars and listening rooms in Seoul on one map — Hongdae, Mangwon, Itaewon, Seongsu and more, with opening hours.",
  path: "/lab/map",
});

// 검색엔진용 장소 목록은 한 시간마다 새로 만듦 (지도 자체는 브라우저에서 따로 불러옴)
export const revalidate = 3600;

export default async function MapPage() {
  // 못 읽어도 지도는 그대로 열림 (목록만 빠짐)
  const places = await publicClient().from("places")
    .select("name, name_en, kind, address, lat, lng, instagram, website, map_url, note")
    .eq("status", "published").not("lat", "is", null).order("name")
    .then(({ data }) => data ?? [], () => []);
  return (
    <PageShell className="paper-textured [&>.page-content]:gap-0! [&>.page-content]:p-0!">
      {places.length > 0 && <JsonLd data={placesLd(places)} />}
      {/* 본문이 한국어 (화면 낭독기가 한국어로 읽게). contents: 레이아웃에는 없는 상자 */}
      <div lang="ko" className="contents"><MapStudio /></div>
    </PageShell>
  );
}
