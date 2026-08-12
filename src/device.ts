/* 로그인이 없는 앱의 익명 기기 식별자 — 추천 중복 방지에 쓴다.
 * localStorage가 막힌 환경(사생활 모드 등)에서는 세션 한정 ID로 강등된다. */

const DEVICE_KEY = 'dugolmok-device';

export const DEVICE_ID: string = (() => {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
})();
