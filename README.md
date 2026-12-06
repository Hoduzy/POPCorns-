# 🍿 POPCorns — Cozy 3D Popcorn (prototype)

Three.js(CDN importmap)로 만든 브라우저용 3D 팝콘 게임 프로토타입입니다. 빌드 과정 없이 GitHub Pages에 그대로 올릴 수 있습니다.

## 실행
- GitHub Pages: 저장소 Settings → Pages → 브랜치 선택 후 루트(`/`)로 배포
- 로컬: `python3 -m http.server` 후 `http://localhost:8000` (ES 모듈이라 `file://`로는 열리지 않습니다)
- `?lucky` 를 주소 뒤에 붙이면 높은 등급이 자주 나오는 테스트 모드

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
