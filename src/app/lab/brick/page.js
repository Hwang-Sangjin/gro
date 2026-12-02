// /lab/brick — 앨범 커버·내 사진을 32×32 브릭 모자이크로 (3D 판 + 색별 개수)
import PageShell from "@/components/layout/PageShell";
import BrickStudio from "@/components/brick/BrickStudio";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Brick · Lab · Grooves",
  description: "Turn an album cover or your own photo into a 32×32 brick mosaic and see how many bricks of each color you need.",
  path: "/lab/brick",
});

export default function BrickPage() {
  return (
    <PageShell className="paper-textured [&>.page-content]:gap-0! [&>.page-content]:p-0!">
      {/* 본문이 한국어 (화면 낭독기가 한국어로 읽게). contents: 레이아웃에는 없는 상자 */}
      <div lang="ko" className="contents"><BrickStudio /></div>
    </PageShell>
  );
}
