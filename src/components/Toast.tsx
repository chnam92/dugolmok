import { useEffect, useRef } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import type { ToastState } from '../types';

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  // 사라지는 동안에도 내용이 남아 있도록 마지막 토스트를 유지 (렌더 중 ref 갱신은
  // '직전 값 보존' 관용구 — 커밋과 무관한 표시용 캐시라 안전하다).
  const lastRef = useRef<ToastState | null>(toast);
  if (toast) lastRef.current = toast;
  const current = toast ?? lastRef.current;

  // 터치 기기에선 탭이 mouseenter만 합성하고 mouseleave가 오지 않아
  // 타이머가 영구히 꺼진다 — 호버 일시정지는 hover 가능 기기에서만.
  const canHover = useMediaQuery('(hover: hover)');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!toast) return;
    timer.current = window.setTimeout(onDismiss, toast.action ? 6000 : 2600);
    return () => window.clearTimeout(timer.current);
  }, [toast, onDismiss]);

  const pause = canHover && toast?.action ? () => window.clearTimeout(timer.current) : undefined;
  const resume = canHover && toast?.action
    ? () => { timer.current = window.setTimeout(onDismiss, 2000); }
    : undefined;

  return (
    <div
      className={`toast${toast ? ' show' : ''}${current?.action ? ' has-action' : ''}`}
      role="status"
      onMouseEnter={pause}
      onMouseLeave={resume}
    >
      {current && (
        <>
          <span>{current.msg}</span>
          {current.action && (
            <button
              className="toast-action"
              onClick={() => { onDismiss(); current.action?.run(); }}
            >
              {current.action.label}
            </button>
          )}
        </>
      )}
    </div>
  );
}
