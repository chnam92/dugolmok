import type { Firestore } from 'firebase/firestore';

/* Firebase SDK는 무겁다 — 팀 공유 설정이 있을 때만 동적 import로 내려받는다.
 * 로컬 모드 사용자의 번들에는 Firebase가 전혀 포함되지 않는다. */

export type FirestoreNS = typeof import('firebase/firestore');

export interface TeamBackend {
  db: Firestore;
  fs: FirestoreNS;
}

const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const appId = import.meta.env.VITE_FIREBASE_APP_ID;

export const TEAM_CONFIGURED = Boolean(apiKey && projectId && appId);

let loading: Promise<TeamBackend | null> | null = null;

export function loadTeamBackend(): Promise<TeamBackend | null> {
  if (!TEAM_CONFIGURED) return Promise.resolve(null);
  loading ??= (async () => {
    const [{ initializeApp }, fs] = await Promise.all([
      import('firebase/app'),
      import('firebase/firestore'),
    ]);
    const db = fs.initializeFirestore(
      initializeApp({ apiKey: apiKey!, projectId: projectId!, appId: appId! }),
      // 오프라인 캐시 + 여러 탭 동기화
      { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) },
    );
    return { db, fs };
  })();
  return loading;
}
