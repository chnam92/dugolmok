# 두골목 🍜

두 골목만 더 들어가면 진짜배기 — 팀이 만드는 점심 지도.

![두골목 메인 화면](index.jpeg)

## 스택

- **Vite 8**(Rolldown) + **React 19** + **TypeScript 7** (`@vitejs/plugin-react` · `tsc --noEmit` 타입체크) · 패키지 매니저 **pnpm**
- **Google Maps** — [`@vis.gl/react-google-maps`](https://visgl.github.io/react-google-maps/) · 다크 `colorScheme` · `AdvancedMarker`
- 디자인 토큰: [`src/tokens.css`](src/tokens.css) (OKLCH · 밤골목 다크 테마)

## 시작하기

```sh
pnpm install
cp .env.example .env.local   # VITE_GOOGLE_MAPS_API_KEY 채우기
pnpm dev
```

Google Cloud Console에서 **Maps JavaScript API**를 활성화한 키가 필요합니다.
키가 없어도 앱은 뜨고(지도 자리에 안내 카드), 목록·필터는 동작합니다.

## 사용 방법

1. **맛집 등록** — 오른쪽 위 **+ 맛집 추가**를 누른 뒤 지도에서 가게 위치를 클릭하면
   등록 창이 열립니다(Esc로 취소). 상호명으로 검색하면 이름·동네·위치가 자동으로 채워집니다.
   가게 이름과 **보증인**(내 이름)은 필수 — 등록한 맛집에는 보증 도장이 찍힙니다.
2. **찾기** — 왼쪽 패널에서 가게 이름·동네·한줄평으로 검색하거나,
   카테고리·보증인 칩으로 거릅니다. 목록의 카드를 누르면 지도가 해당 핀으로 이동합니다.
3. **핀 팝업** — 지도의 핀을 클릭하면 상세 팝업이 뜹니다. 남이 등록한 맛집에는
   **추천**을 누를 수 있고(내가 등록한 곳에는 버튼이 없습니다), **이 맛집 삭제**로 지웁니다.
   실수로 지웠다면 토스트의 **되돌리기**를 누르세요.
4. **지도 조작** — 오른쪽 아래 **+ / −**로 줌, 그 아래 버튼으로 현위치 이동.
   패널 가장자리 화살표로 목록을 접고 펼치고, 패널의 해/달 아이콘으로 라이트·다크를 전환합니다.
5. **저장 위치** — 패널의 상태줄에 표시됩니다. **이 기기만**은 브라우저에만 저장,
   **팀 공유**는 Firestore로 팀 전체에 실시간 반영됩니다(아래 팀 공유 모드 참고).

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `pnpm dev` | 개발 서버 |
| `pnpm build` | 타입체크 + 프로덕션 빌드 (`dist/`) |
| `pnpm preview` | 빌드 결과 미리보기 |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm deploy` | 빌드 + Firebase Hosting 배포 |

## 팀 공유 모드 (선택 · 무료)

기본은 **이 기기 모드**(localStorage)입니다. Firebase 설정을 넣으면 **팀 공유 모드**가 되어
팀원이 등록한 맛집이 실시간으로 모두의 지도에 뜹니다 (Firestore Spark 무료 요금제, 카드 등록 불필요).

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트 생성 → **Firestore Database** 만들기
   (또는 CLI: `firebase firestore:databases:create "(default)" --location=asia-northeast3`)
2. 프로젝트 설정 → 내 앱 → **웹 앱 추가** → 구성값 중 `apiKey` / `projectId` / `appId`를 `.env.local`에 복사
3. 보안 규칙 게시: 규칙은 [`firestore.rules`](firestore.rules)에 있으며
   `firebase deploy --only firestore:rules`로 배포합니다.

동작 방식:

- `onSnapshot` 실시간 구독 — 다른 팀원의 등록/삭제가 몇 초 안에 반영됩니다.
- 오프라인 캐시 내장 — 네트워크가 끊겨도 보이고, 복구되면 쓰기가 자동 전송됩니다.
- 첫 연결 때 이 기기에 저장돼 있던 맛집을 팀 지도로 자동 이관합니다.
- 원격 데이터도 공용 파서(`parsePlaces`)를 통과하므로 콘솔에서 잘못 고친 레코드는 조용히 걸러집니다.
- 보안 수준은 "구성값을 아는 사람 = 읽고 쓸 수 있음"입니다(규칙은 데이터 형태만 강제).
  팀 내부 토이 프로젝트 기준이며, 공개 배포하려면 Firebase Auth를 붙이세요.

## 구조

```
src/
  main.tsx            엔트리 (에러 바운더리 포함)
  App.tsx             상태 오케스트레이션 (필터·선택·픽킹·토스트)
  types.ts            Place · Category · 공용 파서(parsePlaces)
  firebase.ts         팀 공유 설정 감지 + Firestore 동적 로더
  hooks/
    usePlaces.ts      장소 저장소 (팀 공유 Firestore ↔ 이 기기 localStorage)
    useCustomPlaces.ts  localStorage 연동 (dugolmok-custom-v1)
    useMediaQuery.ts  미디어 쿼리 구독
  components/
    MapCanvas.tsx     Google Map + 핀 + InfoWindow + 줌 독
    Panel.tsx         플로팅 패널 (검색·필터·리스트·여닫기)
    AddPlaceDialog.tsx  맛집 등록 모달 (native <dialog>)
    Toast.tsx         토스트 (삭제 되돌리기 포함)
  tokens.css          디자인 토큰 (색·타입·간격·모션·z)
  styles.css          앱 스타일
```

## 메모

- Map ID는 `VITE_GOOGLE_MAPS_MAP_ID` 하나만 지정합니다(비우면 개발용
  `DEMO_MAP_ID`). Cloud 지도 스타일에서 라이트/다크 배색을 함께 정의하면
  앱의 테마 전환(`colorScheme`)에 따라 자동 선택됩니다.
- 데이터 공유는 팀 공유 모드(Firestore 실시간)가 담당합니다. 외부에서 들어오는
  레코드는 전부 공용 파서([src/types.ts](src/types.ts) `parsePlaces`)를 거칩니다.
