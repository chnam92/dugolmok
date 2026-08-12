import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, SyntheticEvent } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { CATEGORIES, isCategory } from '../types';
import type { Category } from '../types';

export interface NewPlaceInput {
  name: string;
  recommender: string;
  category: Category;
  /** category가 '기타'일 때의 직접 입력 이름 */
  categoryLabel?: string;
  area: string;
  comment: string;
}

interface SearchHit {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

interface AddPlaceDialogProps {
  open: boolean;
  /** 등록할 좌표 — 검색 선택 또는 지도 클릭으로 정해진다. null이면 아직 미정. */
  location: { lat: number; lng: number } | null;
  recommenders: string[];
  onSubmit: (input: NewPlaceInput) => void;
  onClose: () => void;
  /** '지도에서 직접 선택' — 다이얼로그를 닫고 지도 클릭 모드로 전환 */
  onPickOnMap: () => void;
  /** 검색 후보 선택 시 좌표 전달 (지도도 함께 이동) */
  onLocation: (loc: { lat: number; lng: number }) => void;
}

/* 공백만으로는 통과할 수 없는 필수 입력 (required는 ' '를 허용한다) */
const NON_BLANK = '.*\\S.*';

export function AddPlaceDialog({ open, location, recommenders, onSubmit, onClose, onPickOnMap, onLocation }: AddPlaceDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // 한글 IME 조합 중의 Esc/Enter가 오동작하지 않게 가드
  const composing = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLInputElement>(null);

  const placesLib = useMapsLibrary('places');
  const map = useMap();
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isEtc, setIsEtc] = useState(false);

  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current.close();
  }, [open]);

  const handleCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    if (composing.current) e.preventDefault();
  };

  /* 장소 검색 — 키 입력마다가 아니라 Enter/버튼으로만 호출해 사용량을 아낀다. */
  const runSearch = async () => {
    const q = searchRef.current?.value.trim();
    if (!q || searching) return;
    if (!placesLib) {
      setSearchError('지도 서비스를 아직 불러오는 중입니다. 잠시 후 다시 시도해주세요.');
      return;
    }
    setSearching(true);
    setHits(null);
    setSearchError(null);
    try {
      const center = map?.getCenter();
      const { places } = await placesLib.Place.searchByText({
        textQuery: q,
        fields: ['displayName', 'formattedAddress', 'location'],
        language: 'ko',
        region: 'KR',
        maxResultCount: 5,
        ...(center ? { locationBias: center } : {}),
      });
      setHits(places.flatMap((p) => {
        const loc = p.location;
        return loc ? [{
          name: p.displayName ?? q,
          address: p.formattedAddress ?? '',
          lat: loc.lat(),
          lng: loc.lng(),
        }] : [];
      }));
    } catch {
      setSearchError('검색에 실패했습니다. 키의 프로젝트에 Places API(New)가 활성화돼 있는지 확인해주세요.');
    } finally {
      setSearching(false);
    }
  };

  const handleSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault(); // 폼 제출 방지
      void runSearch();
    }
  };

  const choose = (hit: SearchHit) => {
    if (nameRef.current) nameRef.current.value = hit.name;
    if (areaRef.current) areaRef.current.value = hit.address.slice(0, 60);
    setHits(null);
    onLocation({ lat: hit.lat, lng: hit.lng });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget;
    const fd = new FormData(form);
    const rawCategory = String(fd.get('category') ?? '');
    const category = isCategory(rawCategory) ? rawCategory : '한식';
    const rawLabel = String(fd.get('categoryLabel') ?? '').trim();
    onSubmit({
      name: String(fd.get('name') ?? '').trim(),
      recommender: String(fd.get('recommender') ?? '').trim(),
      category,
      categoryLabel: category === '기타' && rawLabel ? rawLabel : undefined,
      area: String(fd.get('area') ?? '').trim(),
      comment: String(fd.get('comment') ?? '').trim(),
    });
    // 성공 제출 때만 초기화 — 실수로 닫았다 다시 열면 쓰던 내용이 남아 있다.
    form.reset();
    setHits(null);
    setSearchError(null);
    setIsEtc(false);
  };

  return (
    <dialog ref={ref} onClose={onClose} onCancel={handleCancel}>
      <form
        method="dialog"
        onSubmit={handleSubmit}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={() => { composing.current = false; }}
      >
        <h2>맛집 등록</h2>
        <p className="sub">동네 사람의 보증 도장이 찍힙니다. 책임지고 맛있는 곳만.</p>

        <div className="field">
          <label htmlFor="fSearch">장소 검색</label>
          <div className="search-row">
            <input
              id="fSearch"
              ref={searchRef}
              type="search"
              maxLength={60}
              placeholder="상호명으로 검색 (예: 골목냉면)"
              onKeyDown={handleSearchKey}
            />
            <button type="button" className="btn-ghost" onClick={() => void runSearch()} disabled={searching}>
              {searching ? '검색 중…' : '검색'}
            </button>
          </div>
          {searchError && <p className="search-status">{searchError}</p>}
          {hits && hits.length === 0 && !searchError && (
            <p className="search-status">검색 결과가 없습니다. 다른 검색어로 시도하거나 지도에서 직접 선택해주세요.</p>
          )}
          {hits && hits.length > 0 && (
            <ul className="place-hits">
              {hits.map((h, i) => (
                <li key={`${h.lat},${h.lng},${i}`}>
                  <button type="button" onClick={() => choose(h)}>
                    <span className="hit-name">{h.name}</span>
                    <span className="hit-addr">{h.address}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className={`loc-status${location ? ' is-set' : ''}`}>
            {location ? '위치가 설정되었습니다.' : '장소를 검색해 선택하거나, 지도를 클릭해 위치를 정해주세요.'}
            <button type="button" className="pick-on-map" onClick={onPickOnMap}>지도에서 직접 선택</button>
          </p>
        </div>

        <div className="field">
          <label htmlFor="fName">가게 이름 *</label>
          <input id="fName" ref={nameRef} name="name" required pattern={NON_BLANK} title="공백만 입력할 수 없습니다" maxLength={40} placeholder="예: 골목냉면" />
        </div>
        <div className="field">
          <label htmlFor="fRec">보증인 (내 이름) *</label>
          <input id="fRec" name="recommender" required pattern={NON_BLANK} title="공백만 입력할 수 없습니다" maxLength={10} list="recList" placeholder="예: 세연" />
          <datalist id="recList">
            {recommenders.map((r) => <option key={r} value={r} />)}
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="fCat">카테고리</label>
          <select
            id="fCat"
            name="category"
            defaultValue="한식"
            onChange={(e) => setIsEtc(e.target.value === '기타')}
          >
            {Object.keys(CATEGORIES).map((c) => (
              <option key={c} value={c}>{c === '기타' ? '기타 (직접 입력)' : c}</option>
            ))}
          </select>
        </div>
        {isEtc && (
          <div className="field">
            <label htmlFor="fCatLabel">카테고리 이름 (직접 입력) *</label>
            <input
              id="fCatLabel"
              name="categoryLabel"
              required
              pattern={NON_BLANK}
              title="공백만 입력할 수 없습니다"
              maxLength={20}
              placeholder="예: 터키, 페루, 퓨전"
            />
          </div>
        )}
        <div className="field">
          <label htmlFor="fArea">동네 / 주소</label>
          <input id="fArea" ref={areaRef} name="area" maxLength={60} placeholder="예: 을지로 (검색 시 자동 입력)" />
        </div>
        <div className="field">
          <label htmlFor="fComment">한줄평</label>
          <textarea id="fComment" name="comment" maxLength={120} placeholder="예: 간판도 없다. 두 골목 안쪽, 여름엔 무조건 여기." />
        </div>
        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={() => ref.current?.close()}>취소</button>
          <button type="submit" className="btn-primary" disabled={!location} title={location ? undefined : '먼저 위치를 정해주세요'}>
            도장 찍고 등록
          </button>
        </div>
      </form>
    </dialog>
  );
}
