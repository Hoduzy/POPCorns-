# 🍿 POPCorns — Cozy 3D Popcorn (prototype)

Three.js(CDN importmap)로 만든 브라우저용 3D 팝콘 게임 프로토타입입니다. 빌드 과정 없이 GitHub Pages에 그대로 올릴 수 있습니다.

## 실행
- GitHub Pages: 저장소 Settings → Pages → 브랜치 선택 후 루트(`/`)로 배포
- 로컬: `python3 -m http.server` 후 `http://localhost:8000` (ES 모듈이라 `file://`로는 열리지 않습니다)
- `?lucky` 를 주소 뒤에 붙이면 높은 등급이 자주 나오는 테스트 모드

## 코인 · 상점
- 한 판이 끝나면 터진 팝콘이 등급별로 코인이 됩니다. 결과창의 "상점"에서 불 / 팬 / 옥수수 품종을 업그레이드할 수 있습니다.
- 코인과 업그레이드 단계는 브라우저 `localStorage` 에 저장됩니다. 상점 맨 아래 "처음부터"로 초기화합니다.
- 가격과 수치는 모두 `js/main.js` 맨 위의 `CONFIG` 객체에 있습니다.

## 연쇄 (리듬)
- 불이 켜져 있는 동안 일정 간격마다 알 하나가 점화되고, 터진 알의 이웃이 대기열에 들어가 **한 박자에 한 알씩** 딱, 딱, 딱 터집니다.
- 박자는 점점 빨라지고 음은 C 메이저 펜타토닉으로 올라갑니다. 자세한 규칙은 `CLAUDE.md` 참고.

## 파일 구성
| 파일 | 내용 |
| --- | --- |
| `index.html`, `style.css` | 캔버스, 종이 메모 UI (Gaegu 폰트) |
| `js/main.js` | 렌더러·후처리(bloom), 게임 흐름, 터짐/연쇄/등급 로직 |
| `js/kitchen.js` | 부엌 장면(조리대, 타일 벽, 가스레인지, 팬, 그릇, 라이터, 봉지, 불꽃) |
| `js/corn.js` | 옥수수알/팝콘 InstancedMesh + 직접 구현한 물리 |
| `js/toon.js` | MeshToonMaterial 그라데이션 맵, 인버티드 헐 외곽선 |
| `js/fx.js` | 반짝이 파티클, 빛 스프라이트, 빛기둥 |
| `js/audio.js` | Web Audio API 합성 효과음 |
