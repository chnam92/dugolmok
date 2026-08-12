import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { usePlaces } from './hooks/usePlaces';
import { useMediaQuery } from './hooks/useMediaQuery';
import { DEVICE_ID } from './device';
import { MapCanvas, ZoomDock } from './components/MapCanvas';
import { Panel } from './components/Panel';
import { AddPlaceDialog } from './components/AddPlaceDialog';
import type { NewPlaceInput } from './components/AddPlaceDialog';
import { Toast } from './components/Toast';
import type { Category, Place, Theme, ToastState } from './types';

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
const THEME_KEY = 'dugolmok-theme';

const searchHay = (p: Place) =>
  `${p.name} ${p.area ?? ''} ${p.comment ?? ''} ${p.recommender}`.toLowerCase();

export default function App() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const notice = useCallback((msg: string) => setToast({ msg }), []);
  const { customPlaces: places, mode, ready, addPlace, removePlace, restorePlace, toggleLike } = usePlaces(notice);
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState<Category | null>(null);
  const [activeRec, setActiveRec] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [picking, setPicking] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draftLocation, setDraftLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const [myLocation, setMyLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locateNonce, setLocateNonce] = useState(0);
  const [locating, setLocating] = useState(false);
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark');

  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  // UI 토큰 전환은 html[data-theme]가 담당하고, 지도는 MapCanvas가 리마운트로 처리한다.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* 저장 불가 시 세션 한정 테마 */
    }
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);

  const recommenders = useMemo(() => [...new Set(places.map((p) => p.recommender))], [places]);

  // 검색용 소문자 문자열은 장소당 한 번만 만든다 — 키 입력마다 재계산하지 않도록.
  const searchable = useMemo(
    () => places.map((p) => ({ p, hay: searchHay(p) })),
    [places],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return searchable
      .filter(({ p, hay }) =>
        (!activeCat || p.category === activeCat) &&
        (!activeRec || p.recommender === activeRec) &&
        (!q || hay.includes(q)))
      .map(({ p }) => p);
  }, [searchable, search, activeCat, activeRec]);

  /* 선택 — 같은 카드를 다시 눌러도 카메라가 되돌아가도록 행위마다 nonce를 올린다. */
  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id !== null) setFocusNonce((n) => n + 1);
  }, []);

  // 선택된 장소가 '필터 때문에' 사라지면 선택도 해제 — 필터를 풀 때 카메라가 과거 선택으로 튀는 것 방지.
  // 전체 목록에 아직 없는 id는 방금 등록해 서버 반영을 기다리는 중일 수 있으므로 지우지 않는다.
  useEffect(() => {
    if (!selectedId) return;
    const inAll = places.some((p) => p.id === selectedId);
    const inFiltered = filtered.some((p) => p.id === selectedId);
    if (inAll && !inFiltered) setSelectedId(null);
  }, [places, filtered, selectedId]);

  // 모바일 하단 시트 접힘 상태에 맞춰 지도/토스트 오프셋 전환
  useEffect(() => {
    document.body.classList.toggle('panel-closed', !panelOpen);
  }, [panelOpen]);

  // Esc → 위치 선택 취소, 등록 창으로 복귀
  useEffect(() => {
    if (!picking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPicking(false);
        setDialogOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [picking]);

  const dismissToast = useCallback(() => setToast(null), []);

  /* 현위치 — 권한 거부·실패 시 안내만 하고 조용히 넘어간다. */
  const handleLocate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setToast({ msg: '이 브라우저는 위치 기능을 지원하지 않습니다.' });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocateNonce((n) => n + 1);
      },
      () => {
        setLocating(false);
        setToast({ msg: '위치 권한이 없어 현위치로 이동할 수 없습니다.' });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }, []);

  /* 지도 클릭으로 위치 확정 → 등록 창 복귀 (기존 흐름 유지) */
  const handlePick = useCallback((latLng: { lat: number; lng: number }) => {
    setPicking(false);
    setDraftLocation(latLng);
    setDialogOpen(true);
  }, []);

  /* 등록 창의 '지도에서 직접 선택' — 창을 잠시 닫고 클릭 모드로 (입력값은 유지된다) */
  const handlePickOnMap = useCallback(() => {
    setDialogOpen(false);
    setPicking(true);
  }, []);

  const handleAdd = useCallback((input: NewPlaceInput) => {
    if (!draftLocation) return;
    const place: Place = {
      id: `c-${crypto.randomUUID()}`,
      ...input,
      categoryLabel: input.categoryLabel || undefined,
      area: input.area || undefined,
      comment: input.comment || undefined,
      lat: draftLocation.lat,
      lng: draftLocation.lng,
      custom: true,
      createdBy: DEVICE_ID,
    };
    addPlace(place);
    // 등록 결과는 지도 팝업(도장 포함)으로 보여준다 — 조용한 성공.
    // 단, 현재 필터가 새 장소를 가리면 필터를 풀어 반드시 보이게 한다.
    const q = search.trim().toLowerCase();
    const visible =
      (!activeCat || place.category === activeCat) &&
      (!activeRec || place.recommender === activeRec) &&
      (!q || searchHay(place).includes(q));
    if (!visible) {
      setSearch('');
      setActiveCat(null);
      setActiveRec(null);
    }
    setDraftLocation(null);
    select(place.id);
  }, [draftLocation, search, activeCat, activeRec, addPlace, select]);

  const handleDelete = useCallback((id: string) => {
    const removed = places.find((p) => p.id === id);
    if (!removed) return;
    removePlace(id);
    setSelectedId(null);
    setToast({
      msg: '삭제했습니다.',
      action: {
        label: '되돌리기',
        run: () => restorePlace(removed),
      },
    });
  }, [places, removePlace, restorePlace]);

  const handleReset = useCallback(() => {
    setSearch('');
    setActiveCat(null);
    setActiveRec(null);
  }, []);

  const togglePanel = useCallback(() => setPanelOpen((v) => !v), []);

  return (
    <>
      {API_KEY ? (
        <APIProvider apiKey={API_KEY} language="ko" region="KR">
          <div className="map-shell">
            <MapCanvas
              theme={theme}
              places={filtered}
              boundsPlaces={places}
              selectedId={selectedId}
              focusNonce={focusNonce}
              myLocation={myLocation}
              locateNonce={locateNonce}
              draftLocation={draftLocation}
              picking={picking}
              reducedMotion={reducedMotion}
              onSelect={select}
              onPick={handlePick}
              onDelete={handleDelete}
              onToggleLike={toggleLike}
            />
          </div>
          <ZoomDock onLocate={handleLocate} locating={locating} />
          <AddPlaceDialog
            open={dialogOpen}
            location={draftLocation}
            recommenders={recommenders}
            onSubmit={handleAdd}
            onClose={() => setDialogOpen(false)}
            onPickOnMap={handlePickOnMap}
            onLocation={setDraftLocation}
          />
        </APIProvider>
      ) : (
        <div className="map-shell map-fallback">
          <div className="map-fallback-card">
            <p className="empty-title">지도 키가 아직 없습니다</p>
            <p>
              Google Maps JavaScript API 키를 발급한 뒤 프로젝트 루트의 <code>.env.local</code>에
              넣어주세요. <code>.env.example</code>을 복사하면 됩니다.
            </p>
            <p><code>VITE_GOOGLE_MAPS_API_KEY=발급받은-키</code></p>
            <p>키 없이도 아래 목록은 그대로 사용할 수 있습니다.</p>
          </div>
        </div>
      )}

      <Panel
        open={panelOpen}
        onToggle={togglePanel}
        theme={theme}
        onToggleTheme={toggleTheme}
        mode={mode}
        ready={ready}
        search={search}
        onSearch={setSearch}
        activeCat={activeCat}
        onCat={setActiveCat}
        activeRec={activeRec}
        onRec={setActiveRec}
        recommenders={recommenders}
        places={filtered}
        selectedId={selectedId}
        onSelect={select}
        onReset={handleReset}
      />

      <div className="cta-dock reveal">
        <button
          className={`btn-primary${picking ? ' armed' : ''}`}
          disabled={!API_KEY}
          title={API_KEY ? undefined : '지도 API 키를 설정하면 등록할 수 있습니다'}
          onClick={() => {
            if (picking) {
              setPicking(false);
              setDialogOpen(true);
            } else {
              setDialogOpen(true);
            }
          }}
        >
          {picking ? '위치 선택 중… (Esc 취소)' : '+ 맛집 추가'}
        </button>
      </div>

      {picking && (
        <p className="pick-hint">지도를 클릭해 맛집 위치를 찍어주세요 · Esc 취소</p>
      )}

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
