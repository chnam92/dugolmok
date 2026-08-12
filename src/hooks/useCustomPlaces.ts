import { useEffect, useRef, useState } from 'react';
import { parsePlaces } from '../types';
import type { Place } from '../types';

export const STORAGE_KEY = 'dugolmok-custom-v1';

export function useCustomPlaces() {
  const [customPlaces, setCustomPlaces] = useState<Place[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? parsePlaces(JSON.parse(raw)) : [];
    } catch {
      return [];
    }
  });

  // 마운트 직후의 되쓰기(방금 읽은 값 그대로 저장)는 생략한다 —
  // 파서가 걸러낸 항목이 있어도 사용자가 실제로 수정하기 전엔 원본을 보존.
  // 1회 플래그가 아니라 직전 저장본 비교라 StrictMode 이중 이펙트에도 안전하다.
  const lastSaved = useRef<string | null>(null);
  if (lastSaved.current === null) lastSaved.current = JSON.stringify(customPlaces);
  useEffect(() => {
    const next = JSON.stringify(customPlaces);
    if (next === lastSaved.current) return;
    lastSaved.current = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 쿼터 초과·사생활 보호 모드 등 — 저장은 포기하고 메모리로만 유지한다.
    }
  }, [customPlaces]);

  return [customPlaces, setCustomPlaces] as const;
}
