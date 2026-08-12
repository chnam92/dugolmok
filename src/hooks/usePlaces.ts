import { useCallback, useEffect, useRef, useState } from 'react';
import { TEAM_CONFIGURED, loadTeamBackend } from '../firebase';
import type { TeamBackend } from '../firebase';
import { useCustomPlaces } from './useCustomPlaces';
import { DEVICE_ID } from '../device';
import { parsePlaces } from '../types';
import type { Place } from '../types';

export type PlacesMode = 'team' | 'local';

export interface PlacesApi {
  /** 팀(또는 이 기기)이 등록한 장소들 */
  customPlaces: Place[];
  mode: PlacesMode;
  /** 팀 모드에서 첫 스냅숏을 받기 전이면 false */
  ready: boolean;
  addPlace: (p: Place) => void;
  removePlace: (id: string) => void;
  restorePlace: (p: Place) => void;
  /** 추천 토글 — 기기당 장소별 1회 (likedBy 배열에 기기 ID를 넣고 뺀다) */
  toggleLike: (id: string) => void;
}

/** Firestore는 undefined 필드를 거부한다 — 선택 필드를 걸러낸 문서 데이터를 만든다. */
function toDocData(be: TeamBackend, p: Place): Record<string, unknown> {
  const data: Record<string, unknown> = {
    id: p.id,
    name: p.name,
    category: p.category,
    recommender: p.recommender,
    lat: p.lat,
    lng: p.lng,
    custom: true,
    createdAt: be.fs.serverTimestamp(),
  };
  if (p.categoryLabel) data.categoryLabel = p.categoryLabel;
  if (p.area) data.area = p.area;
  if (p.comment) data.comment = p.comment;
  if (p.likedBy?.length) data.likedBy = p.likedBy;
  if (p.createdBy) data.createdBy = p.createdBy;
  return data;
}

const createdMillis = (raw: Record<string, unknown>): number => {
  const t = raw.createdAt as { toMillis?: () => number } | undefined;
  return typeof t?.toMillis === 'function' ? t.toMillis() : 0;
};

/**
 * 장소 저장소 — VITE_FIREBASE_* 설정이 있으면 팀 공유(Firestore 실시간),
 * 없으면 이 기기 전용(localStorage). 인터페이스는 동일하다.
 */
export function usePlaces(onNotice?: (msg: string) => void): PlacesApi {
  const [local, setLocal] = useCustomPlaces();
  const [remote, setRemote] = useState<Place[] | null>(null);
  const backendRef = useRef<TeamBackend | null>(null);
  const noticeRef = useRef(onNotice);
  noticeRef.current = onNotice;

  // 팀 모드: SDK를 내려받은 뒤 places 컬렉션 실시간 구독.
  // (TEAM_CONFIGURED는 모듈 상수라 조건이 런타임에 변하지 않는다)
  useEffect(() => {
    if (!TEAM_CONFIGURED) return;
    let cancelled = false;
    let unsub: (() => void) | undefined;
    let warnTimer: number | undefined;
    // 오프라인 캐시는 서버가 죽어 있어도 성공한 것처럼 보이게 한다 —
    // 일정 시간 안에 서버 확인 스냅숏이 안 오면 조용한 실패를 겉으로 드러낸다.
    const serverSeen = { current: false };
    loadTeamBackend().then((be) => {
      if (!be || cancelled) return;
      backendRef.current = be;
      warnTimer = window.setTimeout(() => {
        if (!serverSeen.current) {
          noticeRef.current?.('팀 지도 서버와 아직 동기화되지 않았습니다. 네트워크 또는 Firebase 설정을 확인해주세요.');
        }
      }, 8000);
      unsub = be.fs.onSnapshot(
        be.fs.collection(be.db, 'places'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!snap.metadata.fromCache) serverSeen.current = true;
          const rows = snap.docs
            .map((d) => d.data() as Record<string, unknown>)
            .sort((a, b) => createdMillis(a) - createdMillis(b));
          // 팀 지도의 장소는 모두 팀이 관리한다 → custom: true. 검증은 공용 파서가 담당.
          setRemote(parsePlaces(rows.map((r) => ({ ...r, custom: true }))));
        },
        () => {
          noticeRef.current?.('팀 지도에 연결하지 못했습니다. 네트워크와 Firestore 규칙을 확인해주세요.');
        },
      );
    });
    return () => {
      cancelled = true;
      window.clearTimeout(warnTimer);
      unsub?.();
    };
  }, []);

  // 이 기기(localStorage)에 남아 있던 장소를 팀 지도로 1회 이관
  const migrated = useRef(false);
  useEffect(() => {
    const be = backendRef.current;
    if (!be || remote === null || migrated.current || local.length === 0) return;
    migrated.current = true;
    const existing = new Set(remote.map((p) => p.id));
    const toUpload = local.filter((p) => !existing.has(p.id));
    if (toUpload.length === 0) {
      setLocal([]);
      return;
    }
    const batch = be.fs.writeBatch(be.db);
    for (const p of toUpload) batch.set(be.fs.doc(be.db, 'places', p.id), toDocData(be, p));
    batch.commit()
      .then(() => {
        setLocal([]);
        noticeRef.current?.(`이 기기에 있던 맛집 ${toUpload.length}곳을 팀 지도로 옮겼습니다.`);
      })
      .catch(() => {
        migrated.current = false; // 다음 스냅숏에서 재시도
      });
  }, [remote, local, setLocal]);

  const teamNotReady = useCallback(() => {
    noticeRef.current?.('팀 지도에 연결 중입니다. 잠시 후 다시 시도해주세요.');
  }, []);

  const writeFail = useCallback((what: string) => {
    noticeRef.current?.(`${what}하지 못했습니다. 네트워크를 확인하고 다시 시도해주세요.`);
  }, []);

  const addPlace = useCallback((p: Place) => {
    if (TEAM_CONFIGURED) {
      const be = backendRef.current;
      if (!be) return teamNotReady();
      // setDoc(id 고정)이라 같은 id 재추가는 덮어쓰기 — 중복 문서가 생기지 않는다.
      be.fs.setDoc(be.fs.doc(be.db, 'places', p.id), toDocData(be, p)).catch(() => writeFail('저장'));
    } else {
      setLocal((prev) => (prev.some((q) => q.id === p.id) ? prev : [...prev, p]));
    }
  }, [setLocal, teamNotReady, writeFail]);

  const removePlace = useCallback((id: string) => {
    if (TEAM_CONFIGURED) {
      const be = backendRef.current;
      if (!be) return teamNotReady();
      be.fs.deleteDoc(be.fs.doc(be.db, 'places', id)).catch(() => writeFail('삭제'));
    } else {
      setLocal((prev) => prev.filter((p) => p.id !== id));
    }
  }, [setLocal, teamNotReady, writeFail]);

  const restorePlace = useCallback((p: Place) => addPlace(p), [addPlace]);

  const toggleLike = useCallback((id: string) => {
    const list = TEAM_CONFIGURED ? (remote ?? []) : local;
    const target = list.find((p) => p.id === id);
    if (!target) return;
    const liked = target.likedBy?.includes(DEVICE_ID) ?? false;
    if (TEAM_CONFIGURED) {
      const be = backendRef.current;
      if (!be) return teamNotReady();
      // arrayUnion/arrayRemove는 원자적이라 동시 추천에도 안전하고, 중복도 생기지 않는다.
      be.fs.updateDoc(be.fs.doc(be.db, 'places', id), {
        likedBy: liked ? be.fs.arrayRemove(DEVICE_ID) : be.fs.arrayUnion(DEVICE_ID),
      }).catch(() => writeFail('추천을 저장'));
    } else {
      setLocal((prev) => prev.map((p) => {
        if (p.id !== id) return p;
        const next = liked
          ? (p.likedBy ?? []).filter((d) => d !== DEVICE_ID)
          : [...(p.likedBy ?? []), DEVICE_ID];
        return { ...p, likedBy: next.length > 0 ? next : undefined };
      }));
    }
  }, [remote, local, setLocal, teamNotReady, writeFail]);

  return {
    customPlaces: TEAM_CONFIGURED ? (remote ?? []) : local,
    mode: TEAM_CONFIGURED ? 'team' : 'local',
    ready: TEAM_CONFIGURED ? remote !== null : true,
    addPlace,
    removePlace,
    restorePlace,
    toggleLike,
  };
}
