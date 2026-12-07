# CLAUDE.md — 팝콘 타임 (Cozy Popcorn)

GitHub Pages용 3D 팝콘 게임 프로토타입. 빌드 없음: `index.html` + `js/*.js` (ES 모듈), Three.js r0.170.0을 CDN importmap으로 불러온다.
로컬 실행: `python3 -m http.server` 후 브라우저로 열기. 대상 기기: iPad Safari(터치).

## 파일 구조

| 파일 | 역할 |
|---|---|
| `index.html` | importmap, 캔버스, UI(지갑·연쇄 박스·콤보 팝업 레이어·불 켜기 버튼·시작/결과/상점 메모) |
| `style.css` | 종이 메모 UI, Gaegu 폰트, 콤보 `×N` 팝업(`.combo`, `.tier1~4`, `.milestone`), `#record` 신기록 배지 |
| `js/main.js` | **CONFIG**, 게임 상태 머신, 연쇄(대기열+박자), 등급 굴림, 코인·상점·저장, 카메라(흔들림/줌/히트스톱), 렌더 루프 |
| `js/corn.js` | 옥수수알/팝콘 입자 물리(InstancedMesh, 수면·마찰·적층), `swell`(터지기 전 부풀기), 팝콘 등장 스쿼시&스트레치 |
| `js/kitchen.js` | 부엌·가스레인지·팬(`PAN`, `setPanSize`)·불꽃(`styleFlames`)·점화 도구(`makeIgniter`) 모델링 |
| `js/toon.js` | MeshToonMaterial(그라디언트 맵) + 반전 헐 외곽선 헬퍼 |
| `js/audio.js` | Web Audio 합성 효과음 (`Sfx`), 첫 터치에서 unlock |
| `js/fx.js` | 반짝이·글로우·빛기둥 등 등급 연출 |

## 규칙

- 숫자(밸런스·타이밍)는 모두 `js/main.js` 맨 위 `CONFIG`에 둔다. 물리 상수는 `js/corn.js` 상단.
- 사용자가 요청하지 않은 영역(아트, 등급 확률, 등급별 색·빛 연출, 스토리, 상점)은 건드리지 않는다.
- 저장: `localStorage` (`CONFIG.SAVE_KEY`), 항상 try/catch. 최고 연쇄 기록은 별도 키 `popcorns.bestChain.v1`.
- 디버그: `window.__game`으로 `game, corn, sfx, CONFIG, chainNote, beatInterval` 등 접근. `?lucky`는 희귀 등급 테스트 모드.

## 연쇄 시스템: 대기열 + 박자 + 펜타토닉

"딱, 딱, 딱" 한 알씩 박자에 맞춰 터지는 리듬 구조. 틱마다 확률로 터지는 방식은 없다.

### 1. 자연 점화
- 불이 켜진 뒤 `FIRST_IGNITE`(0.8s)에 첫 점화, 이후 불이 켜져 있는 동안 `igniteInterval`마다 안 터진 알(불량 제외) 하나를 골라 대기열에 넣는다.
- `igniteInterval = max(igniteMin 1.0, IGNITE_INTERVAL 2.5 − 불 레벨 × 0.3)`.
- 불이 꺼지면 새 점화는 없지만, 이미 대기열에 있는 알은 끝까지 터진다.

### 2. 대기열 (`game.chainQueue`)
- 알이 터지면 `CHAIN_RADIUS`(0.14) 안의 이웃이 각각 `CHAIN_CHANCE`(0.35) 확률로 대기열 **뒤에** 붙는다. 중복 금지(`inQueue`), 불량(dud) 제외. 불이 꺼진 뒤에는 이웃을 새로 넣지 않는다.
- **한 박자에 정확히 한 알만** 터진다. 대기열 맨 앞 알이 `game.front`.
- 연쇄 도중 자연 점화된 알도 같은 대기열에 들어가 콤보가 이어진다.
- 대기열이 비면 연쇄 종료(`endChain`) → 다음 점화에서 콤보 수·박자 간격·음높이가 리셋.

### 3. 박자 간격 (`beatInterval(n, queueLen)`)
```
기본 = max(BEAT_MIN 0.055, BEAT_START 0.28 × BEAT_DECAY 0.93^(n−1))
실제 = 기본 × max(0.6, 1 − 대기열길이 × QUEUE_SPEEDUP 0.02)
```
- 레어 이상 등급이나 미끼(bait)는 경고 연출을 위해 그 박자를 최소 0.5s로 늘린다.

### 4. 음높이 (`chainNote(n)`)
- C 메이저 펜타토닉(`PENTATONIC [0,2,4,7,9]`), 한 알마다 한 칸 상승, C4 = `BASE_NOTE_HZ` 261.6Hz에서 시작.
- C7(15번째 음)에 닿으면 더 오르지 않고 맨 위 두 음을 번갈아 내며 매 박자 높은 "찰랑"(`sfx.chime`)을 겹친다.
- 소리: `sfx.beat(hz)` = 사인 + 짧은 노이즈 클릭, 어택 3ms / 디케이 90ms.
- 등급 효과음은 그대로 위에 겹치되 현재 음의 음이름만큼 이조(`2^((semi%12)/12)`).
- 마지막 박자 뒤 낮은 "퐁"(`sfx.pong`).

### 5. 손맛 (juice)
- 맨 앞 알: 박자의 마지막 `SWELL_PORTION`(60%) 동안 1.0 → `SWELL_SCALE` 1.35배로 부풀며 미세 떨림 (`corn.swell`).
- 팝콘 등장: 0.6 → 1.25 → 1.0 스쿼시&스트레치, 0.12s (`POP_GROW_TIME`).
- 히트스톱: `HITSTOP_MS` 25ms, 콤보 10 이상은 `HITSTOP_LONG_MS` 35ms (게임 시간 dt=0).
- 흔들림: 박자마다 `SHAKE_BASE` 0.004 + 콤보 비례, 최대 `SHAKE_MAX` 0.015.
- 줌: 콤보 > `ZOOM_FROM_COMBO`(5)부터 박자마다 0.3%씩 접근(최대 8%), 연쇄 종료 시 0.6s에 걸쳐 복귀.

### 6. 콤보 표시
- 콤보 2 이상이면 팝콘 위에 `×N` 팝업, 길수록 크게. `COMBO_MILESTONES` 10/25/50/100에서 색 변경 + 크게.
- 연쇄 종료 시 우상단 "최대 연쇄" 갱신, 기록 경신이면 "신기록!" 배지 + `sfx.fanfare`.

## 게임 흐름

`intro → pour → settle → ready → lighting → heating → cooling → result → clearing`
- 불은 `FIRE_DURATION`(8s, 불 레벨당 +2s), 마지막 `FIRE_FADE` 1.5s 동안 줄어든다.
- 불량 알(`DUD_CHANCE` 0.15, 옥수수 품종 레벨당 −0.03)은 안 터지고 결과에서 그을린 갈색.
- `heating → cooling`: 불이 꺼지고, 맨 앞 알·대기열이 비고, 퐁까지 끝나면.
- 결과 메모: 등급별 개수, 최장 연쇄, 터진/못 터진 수, 코인(카운트업).
