// 구조화 데이터(JSON-LD): 검색엔진이 페이지가 무엇인지(앨범 · 기사) 읽는 표. 화면에는 안 보임
import { SITE } from "./site";

// <script> 안에 넣을 문자열. "<" 를 바꿔 두지 않으면 제목에 </script> 가 들어 있을 때 태그가 닫힘
const toScript = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

export function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toScript(data) }} />;
}

// 초 → ISO 8601 길이 (215 → "PT3M35S")
const isoDuration = (sec) => (sec > 0 ? `PT${Math.floor(sec / 60)}M${Math.round(sec % 60)}S` : undefined);

export function albumLd(a) {
  const url = `${SITE.url}/album/${a.slug}`;
  return {
    "@context": "https://schema.org", "@type": "MusicAlbum", "@id": url, url,
    name: a.title,
    ...(a.artistNames && { byArtist: { "@type": "MusicGroup", name: a.artistNames } }),
    ...(a.releaseYear && { datePublished: String(a.releaseYear) }),
    ...(a.coverUrl && { image: a.coverUrl }),
    ...(a.description && { description: a.description }),
    ...(a.tracks?.length && {
      numTracks: a.tracks.length,
      track: a.tracks.map((t, i) => ({ "@type": "MusicRecording", position: i + 1, name: t.title, ...(isoDuration(t.durationSec) && { duration: isoDuration(t.durationSec) }) })),
    }),
  };
}

export function storyLd(s) {
  const url = `${SITE.url}/news/${s.slug}`;
  const org = { "@type": "Organization", name: SITE.name, url: SITE.url };
  return {
    "@context": "https://schema.org", "@type": "Article", "@id": url, url, mainEntityOfPage: url,
    headline: s.title, description: s.dek, datePublished: s.date, inLanguage: "ko",
    image: `${SITE.url}/opengraph-image`,
    author: org, publisher: org,
  };
}

// Home: 이 사이트가 무엇인지 (검색 결과에 주소 대신 사이트 이름 "Grooves" 가 뜨게)
export function siteLd() {
  const org = { "@type": "Organization", "@id": `${SITE.url}/#org`, name: SITE.name, url: SITE.url, logo: `${SITE.url}/apple-icon.png` };
  return {
    "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE.url}/#website`, url: SITE.url,
    name: SITE.name, description: SITE.description, inLanguage: ["en", "ko"], publisher: org,
  };
}

// Map: 지도에 올린 장소 목록 (장소는 브라우저에서 불러와 그리므로 HTML 에는 없음 → 이름 · 주소 · 좌표를 표로 따로 알려 줌)
//  행사(페어 · 팝업)는 기간이 지나면 사라지는 것이라 뺌
const PLACE_TYPE = { shop: "MusicStore", bar: "BarOrPub", listening: "LocalBusiness" };
export function placesLd(places) {
  const items = places.filter((p) => PLACE_TYPE[p.kind]);
  return {
    "@context": "https://schema.org", "@type": "ItemList", "@id": `${SITE.url}/lab/map#places`,
    name: `Record shops, LP bars and listening rooms in ${SITE.city}`, numberOfItems: items.length,
    itemListElement: items.map((p, i) => ({
      "@type": "ListItem", position: i + 1,
      item: {
        "@type": PLACE_TYPE[p.kind], name: p.name,
        ...(p.name_en && { alternateName: p.name_en }),
        ...(p.note && { description: p.note }),
        ...(p.address && { address: { "@type": "PostalAddress", streetAddress: p.address, ...(p.address.startsWith("서울") && { addressLocality: SITE.city }), addressCountry: "KR" } }),
        geo: { "@type": "GeoCoordinates", latitude: p.lat, longitude: p.lng },
        ...((p.website || p.map_url) && { url: p.website || p.map_url }),
        ...(p.instagram && { sameAs: `https://www.instagram.com/${p.instagram}/` }),
      },
    })),
  };
}
