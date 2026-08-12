export const CATEGORIES = {
  한식: 'var(--c-korean)',
  중식: 'var(--c-chinese)',
  일식: 'var(--c-japanese)',
  양식: 'var(--c-western)',
  분식: 'var(--c-snack)',
  카페: 'var(--c-cafe)',
  인도: 'var(--c-indian)',
  태국: 'var(--c-thai)',
  베트남: 'var(--c-viet)',
  싱가포르: 'var(--c-singapore)',
  그리스: 'var(--c-greek)',
  멕시코: 'var(--c-mexican)',
  기타: 'var(--c-etc)',
} as const;

export type Category = keyof typeof CATEGORIES;

export interface Place {
  id: string;
  name: string;
  category: Category;
  /** category가 '기타'일 때의 직접 입력 이름 (예: '터키') */
  categoryLabel?: string;
  recommender: string;
  area?: string;
  comment?: string;
  lat: number;
  lng: number;
  custom?: boolean;
  /** 추천한 기기 ID 목록 — 추천 수 = 배열 길이 */
  likedBy?: string[];
  /** 등록한 기기 ID — 자기 장소에는 추천 버튼을 숨긴다 */
  createdBy?: string;
}

/** 추천 수 */
export const likesOf = (p: Pick<Place, 'likedBy'>): number => p.likedBy?.length ?? 0;

/** 표시용 카테고리 이름 — '기타'는 직접 입력한 이름을 우선한다. */
export const catLabel = (p: Pick<Place, 'category' | 'categoryLabel'>): string =>
  p.categoryLabel?.trim() || p.category;

export interface ToastState {
  msg: string;
  action?: { label: string; run: () => void };
}

export type Theme = 'dark' | 'light';

export const isCategory = (x: unknown): x is Category =>
  typeof x === 'string' && x in CATEGORIES;

export const catColor = (cat: Category): string => CATEGORIES[cat];

/* ── 신뢰 경계 공용 파서 ─────────────────────
 * localStorage 복원·Firestore 스냅숏 등 외부 데이터는 전부 여기를 통과한다.
 * "Place가 런타임에 갖춰야 할 것"의 정의는 이 파일 한 곳에만 둔다. */

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null;

const finiteIn = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;

const nonEmpty = (x: unknown): x is string =>
  typeof x === 'string' && x.trim().length > 0;

export function parsePlace(x: unknown): Place | null {
  if (!isRecord(x)) return null;
  const { id, name, category, categoryLabel, recommender, lat, lng, area, comment, custom, likedBy, createdBy } = x;
  if (!nonEmpty(id) || !nonEmpty(name) || !nonEmpty(recommender)) return null;
  if (!isCategory(category)) return null;
  if (!finiteIn(lat, -90, 90) || !finiteIn(lng, -180, 180)) return null;
  const likes = Array.isArray(likedBy) ? [...new Set(likedBy.filter(nonEmpty))] : undefined;
  return {
    id: id.trim(),
    name: name.trim(),
    category,
    categoryLabel: nonEmpty(categoryLabel) ? categoryLabel.trim() : undefined,
    recommender: recommender.trim(),
    area: nonEmpty(area) ? area.trim() : undefined,
    comment: nonEmpty(comment) ? comment.trim() : undefined,
    lat,
    lng,
    custom: custom === true ? true : undefined,
    likedBy: likes && likes.length > 0 ? likes : undefined,
    createdBy: nonEmpty(createdBy) ? createdBy : undefined,
  };
}

export const parsePlaces = (x: unknown): Place[] =>
  Array.isArray(x) ? x.map(parsePlace).filter((p): p is Place => p !== null) : [];
