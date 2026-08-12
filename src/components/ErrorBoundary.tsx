import { Component } from 'react';
import type { ReactNode } from 'react';
import { STORAGE_KEY } from '../hooks/useCustomPlaces';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** 렌더 중 오류가 나도 앱 전체가 백지가 되지 않게 하고, 저장 데이터가 원인일 때의 복구 경로를 제공한다. */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="map-shell map-fallback">
        <div className="map-fallback-card">
          <p className="empty-title">문제가 발생했습니다</p>
          <p>화면을 그리다 오류가 났습니다. 새로고침해도 반복되면 저장된 맛집 데이터가 손상됐을 수 있습니다.</p>
          <div className="fallback-actions">
            <button className="btn-ghost" onClick={() => location.reload()}>새로고침</button>
            <button
              className="btn-ghost"
              onClick={() => {
                localStorage.removeItem(STORAGE_KEY);
                location.reload();
              }}
            >
              저장 데이터 초기화 후 새로고침
            </button>
          </div>
        </div>
      </div>
    );
  }
}
