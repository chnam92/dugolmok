import { memo, useMemo, useState } from 'react';
import { ChipGroup } from './ChipGroup';
import { PlaceSummary } from './PlaceSummary';
import { CATEGORIES, catColor } from '../types';
import type { Category, Place, Theme } from '../types';
import type { PlacesMode } from '../hooks/usePlaces';

const CATEGORY_ITEMS = Object.keys(CATEGORIES) as Category[];

interface PanelProps {
  open: boolean;
  onToggle: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  mode: PlacesMode;
  ready: boolean;
  search: string;
  onSearch: (v: string) => void;
  activeCat: Category | null;
  onCat: (c: Category | null) => void;
  activeRec: string | null;
  onRec: (r: string | null) => void;
  recommenders: string[];
  places: Place[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onReset: () => void;
}

export const Panel = memo(function Panel({
  open, onToggle, theme, onToggleTheme, mode, ready, search, onSearch,
  activeCat, onCat, activeRec, onRec,
  recommenders, places, selectedId, onSelect, onReset,
}: PanelProps) {
  const [revealed, setRevealed] = useState(false);
  const recCount = useMemo(() => new Set(places.map((p) => p.recommender)).size, [places]);
  const filterActive = Boolean(search.trim()) || activeCat !== null || activeRec !== null;

  return (
    <aside
      className={`panel${open ? '' : ' closed'}${revealed ? '' : ' reveal'}`}
      aria-label="맛집 목록"
      onAnimationEnd={(e) => { if (e.target === e.currentTarget) setRevealed(true); }}
    >
      <div className="masthead">
        <div className="masthead-row">
          <h1 className="wordmark">두골목<span className="dot">.</span></h1>
          <button
            className="theme-toggle"
            aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? (
              /* 해 — 라이트로 전환 */
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M8 1v1.8M8 13.2V15M15 8h-1.8M2.8 8H1M12.95 3.05l-1.27 1.27M4.32 11.68l-1.27 1.27M12.95 12.95l-1.27-1.27M4.32 4.32 3.05 3.05"
                  stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
                />
              </svg>
            ) : (
              /* 달 — 다크로 전환 */
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7z"
                  stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>
        <p className="tagline">두 골목만 더 들어가면 진짜배기 — 팀이 만드는 점심 지도</p>
      </div>

      <div className="panel-controls">
        <input
          className="search"
          type="search"
          placeholder="가게 이름, 동네, 한줄평 검색"
          aria-label="맛집 검색"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
        <ChipGroup
          label="카테고리"
          labelId="catLabel"
          items={CATEGORY_ITEMS}
          active={activeCat}
          onToggle={onCat}
          swatch={catColor}
        />
        {recommenders.length > 0 && (
          <ChipGroup
            label="보증인"
            labelId="recLabel"
            items={recommenders}
            active={activeRec}
            onToggle={onRec}
          />
        )}
      </div>

      <div className="list" aria-live="polite">
        <p className="count">
          {ready
            ? `${places.length}곳 · 보증인 ${recCount}명 · ${mode === 'team' ? '팀 공유' : '이 기기만'}`
            : '팀 지도 불러오는 중…'}
        </p>
        <div id="cards">
          {places.length === 0 ? (
            filterActive ? (
              <div className="empty">
                <span className="empty-title">조건에 맞는 맛집이 없어요</span>
                <span>검색어나 필터를 지우면 다시 보입니다.</span>
                <button className="btn-ghost" onClick={onReset}>필터 초기화</button>
              </div>
            ) : (
              <div className="empty">
                <span className="empty-title">아직 등록된 맛집이 없어요</span>
                <span>‘+ 맛집 추가’를 누르고 지도를 클릭해 첫 도장을 찍어주세요.</span>
              </div>
            )
          ) : (
            places.map((p) => (
              <button
                key={p.id}
                className={`card${selectedId === p.id ? ' active' : ''}`}
                onClick={() => onSelect(p.id)}
              >
                <PlaceSummary place={p} />
              </button>
            ))
          )}
        </div>
      </div>

      <button
        className="panel-toggle"
        aria-expanded={open}
        aria-label={open ? '목록 접기' : '목록 열기'}
        onClick={onToggle}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
          <path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </aside>
  );
});
