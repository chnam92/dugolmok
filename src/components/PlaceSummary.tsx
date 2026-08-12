import { catColor, catLabel, likesOf } from '../types';
import type { Place } from '../types';

/** 도장 + 이름 + 메타 + 한줄평 — 리스트 카드와 지도 팝업이 공유하는 단일 표기. */
export function PlaceSummary({ place }: { place: Place }) {
  const likes = likesOf(place);
  return (
    <>
      <span className="seal-badge">{place.recommender}<small>보증</small></span>
      <span className="name">{place.name}</span>
      <span className="meta">
        <span className="cat-tag" style={{ background: catColor(place.category) }}>{catLabel(place)}</span>
        {place.area ? ` · ${place.area}` : null}
        {likes > 0 ? ` · 추천 ${likes}` : null}
      </span>
      {place.comment && <span className="comment">{place.comment}</span>}
    </>
  );
}
