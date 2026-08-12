import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { AdvancedMarker, InfoWindow, Map, useMap } from '@vis.gl/react-google-maps';
import type { MapMouseEvent } from '@vis.gl/react-google-maps';
import { PlaceSummary } from './PlaceSummary';
import { DEVICE_ID } from '../device';
import { catColor, catLabel, likesOf } from '../types';
import type { Place, Theme } from '../types';

/* 렌더마다 새 배열이면 라이브러리가 InfoWindow를 닫았다 다시 연다 — 모듈 상수로 고정. */
const INFO_OFFSET: [number, number] = [0, -36];

/* 구글 지도는 mapId·colorScheme을 생성 시점에만 받는다 → 테마 전환은 key 리마운트로 처리.
 * Map ID는 하나만 쓴다 — Cloud 지도 스타일이 라이트/다크 배색을 함께 정의하고
 * colorScheme에 따라 자동 선택된다. */
const MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID';

const SEOUL = { lat: 37.5546, lng: 126.99 };

interface MapCanvasProps {
  theme: Theme;
  /** 필터를 통과한, 지도에 보여줄 장소들 */
  places: Place[];
  /** 화면 맞춤(fitBounds) 기준이 되는 전체 장소들 */
  boundsPlaces: Place[];
  selectedId: string | null;
  /** 같은 장소를 다시 선택해도 카메라가 움직이도록 선택 '행위'마다 증가 */
  focusNonce: number;
  /** 현위치 (버튼을 누른 적 있으면 유지) */
  myLocation: { lat: number; lng: number } | null;
  /** 현위치 버튼을 누를 때마다 증가 — 같은 위치여도 다시 이동 */
  locateNonce: number;
  /** 등록 예정 위치 — 검색 선택/지도 클릭으로 정해지면 미리보기 핀 + 카메라 이동 */
  draftLocation: { lat: number; lng: number } | null;
  picking: boolean;
  reducedMotion: boolean;
  onSelect: (id: string | null) => void;
  onPick: (latLng: { lat: number; lng: number }) => void;
  onDelete: (id: string) => void;
  onToggleLike: (id: string) => void;
}

const PlaceMarker = memo(function PlaceMarker({
  place,
  muted,
  onSelect,
}: {
  place: Place;
  muted: boolean;
  onSelect: (id: string | null) => void;
}) {
  const position = useMemo(() => ({ lat: place.lat, lng: place.lng }), [place.lat, place.lng]);
  const handleClick = useCallback(() => onSelect(place.id), [onSelect, place.id]);
  return (
    <AdvancedMarker
      position={position}
      title={place.name}
      onClick={muted ? undefined : handleClick}
      className={muted ? 'marker-muted' : undefined}
    >
      <div className="pin-anchor">
        <div className="pin" style={{ background: catColor(place.category) }}>
          <span>{catLabel(place)[0]}</span>
        </div>
      </div>
    </AdvancedMarker>
  );
});

export function MapCanvas({
  theme, places, boundsPlaces, selectedId, focusNonce, myLocation, locateNonce, draftLocation,
  picking, reducedMotion, onSelect, onPick, onDelete, onToggleLike,
}: MapCanvasProps) {
  const map = useMap();
  const selected = places.find((p) => p.id === selectedId) ?? null;
  const fitted = useRef(false);
  // 테마 전환으로 리마운트돼도 사용자가 보던 위치·줌을 그대로 복원한다.
  const camera = useRef<{ center: { lat: number; lng: number }; zoom: number } | null>(null);

  // 화면 맞춤 — 팀 데이터는 비동기로 도착하므로, 지도가 준비되고 장소가 처음
  // 생기는 시점에 1회 실행한다. (장소가 하나도 없으면 기본 시점(서울 전역) 유지)
  useEffect(() => {
    if (!map || fitted.current || boundsPlaces.length === 0) return;
    fitted.current = true;
    if (boundsPlaces.length === 1) {
      const only = boundsPlaces[0];
      map.moveCamera({ center: { lat: only.lat, lng: only.lng }, zoom: 15 });
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const p of boundsPlaces) bounds.extend({ lat: p.lat, lng: p.lng });
    map.fitBounds(bounds, 40);
  }, [map, boundsPlaces]);

  // 선택된 장소로 이동. 줌 변경이 필요하면 moveCamera로 한 번에(setZoom이 panTo 애니메이션을 끊는 문제 회피).
  useEffect(() => {
    if (!map || !selected) return;
    const target = { lat: selected.lat, lng: selected.lng };
    const zoom = Math.max(map.getZoom() ?? 12, 15);
    if (reducedMotion || (map.getZoom() ?? 0) < zoom) {
      map.moveCamera({ center: target, zoom });
    } else {
      map.panTo(target);
    }
    // selected 객체 정체성이 아니라 선택 행위(id + nonce)에 반응한다.
    // selected?.id를 쓰는 이유: 방금 등록한 장소는 스냅숏이 늦게 도착하므로,
    // '도착해서 처음 그려지는 순간'에도 카메라가 움직여야 한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selected?.id, focusNonce, reducedMotion]);

  // 위치 선택 모드 커서
  useEffect(() => {
    map?.setOptions({ draggableCursor: picking ? 'crosshair' : null });
  }, [map, picking]);

  // 현위치 버튼 — 누를 때마다 현위치로 카메라 이동
  useEffect(() => {
    if (!map || !myLocation || locateNonce === 0) return;
    const zoom = Math.max(map.getZoom() ?? 12, 15);
    if (reducedMotion || (map.getZoom() ?? 0) < zoom) {
      map.moveCamera({ center: myLocation, zoom });
    } else {
      map.panTo(myLocation);
    }
    // locateNonce가 이동 시점을 결정한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, locateNonce]);

  // 등록 예정 위치가 정해지면(검색 선택 등) 그 지점으로 카메라 이동
  useEffect(() => {
    if (!map || !draftLocation) return;
    const zoom = Math.max(map.getZoom() ?? 12, 16);
    if (reducedMotion || (map.getZoom() ?? 0) < zoom) {
      map.moveCamera({ center: draftLocation, zoom });
    } else {
      map.panTo(draftLocation);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, draftLocation?.lat, draftLocation?.lng]);

  const handleClick = (ev: MapMouseEvent) => {
    if (picking && ev.detail.latLng) onPick(ev.detail.latLng);
  };

  return (
    <Map
      key={theme}
      defaultCenter={camera.current?.center ?? SEOUL}
      defaultZoom={camera.current?.zoom ?? 12}
      mapId={MAP_ID}
      colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
      disableDefaultUI
      clickableIcons={false}
      gestureHandling="greedy"
      onClick={handleClick}
      onCameraChanged={(ev) => {
        camera.current = { center: ev.detail.center, zoom: ev.detail.zoom };
      }}
      style={{ width: '100%', height: '100%' }}
    >
      {places.map((p) => (
        <PlaceMarker key={p.id} place={p} muted={picking} onSelect={onSelect} />
      ))}
      {myLocation && (
        <AdvancedMarker position={myLocation} title="현위치" zIndex={5} className="marker-muted">
          <div className="me-anchor"><div className="me-dot" /></div>
        </AdvancedMarker>
      )}
      {draftLocation && (
        <AdvancedMarker position={draftLocation} title="등록할 위치" zIndex={6} className="marker-muted">
          <div className="pin-anchor"><div className="pin draft"><span>+</span></div></div>
        </AdvancedMarker>
      )}
      {selected && (
        <InfoWindow
          position={{ lat: selected.lat, lng: selected.lng }}
          pixelOffset={INFO_OFFSET}
          minWidth={240}
          maxWidth={320}
          disableAutoPan
          headerDisabled
        >
          <div className="pop">
            <button className="pop-close" aria-label="팝업 닫기" onClick={() => onSelect(null)}>
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="m2 2 8 8M10 2l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
            <PlaceSummary place={selected} />
            <div className="pop-actions">
              {selected.createdBy !== DEVICE_ID && (
                <button
                  className={`like-btn${selected.likedBy?.includes(DEVICE_ID) ? ' liked' : ''}`}
                  aria-pressed={selected.likedBy?.includes(DEVICE_ID) ?? false}
                  onClick={() => onToggleLike(selected.id)}
                >
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M4.5 7.2v6.3H2V7.2h2.5zm0 0l2.8-5.4c1 0 1.8.8 1.6 1.8L8.5 6h3.9a1.5 1.5 0 0 1 1.47 1.8l-1 4.5a1.5 1.5 0 0 1-1.46 1.2H4.5"
                      stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"
                      fill={selected.likedBy?.includes(DEVICE_ID) ? 'currentColor' : 'none'}
                    />
                  </svg>
                  추천{likesOf(selected) > 0 ? ` ${likesOf(selected)}` : ''}
                </button>
              )}
              {selected.custom && (
                <button className="del" onClick={() => onDelete(selected.id)}>이 맛집 삭제</button>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </Map>
  );
}

export function ZoomDock({ onLocate, locating }: { onLocate: () => void; locating: boolean }) {
  const map = useMap();
  const nudge = (delta: number) => {
    if (!map) return;
    map.setZoom((map.getZoom() ?? 12) + delta);
  };
  return (
    <div className="zoom-dock" role="group" aria-label="지도 조작">
      <button aria-label="확대" onClick={() => nudge(1)}>+</button>
      <button aria-label="축소" onClick={() => nudge(-1)}>−</button>
      <button aria-label="현위치로 이동" onClick={onLocate} disabled={locating} aria-busy={locating}>
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="4" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="8" cy="8" r="1.3" fill="currentColor" />
          <path d="M8 1v2.2M8 12.8V15M15 8h-2.2M3.2 8H1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
