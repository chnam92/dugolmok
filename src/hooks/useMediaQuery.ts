import { useCallback, useSyncExternalStore } from 'react';

/** 미디어 쿼리를 구독하는 라이브 값 — OS 설정이 세션 중 바뀌어도 반영된다. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  const getSnapshot = useCallback(() => matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot);
}
