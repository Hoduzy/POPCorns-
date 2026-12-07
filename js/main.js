// 팝콘 게임 프로토타입: 렌더러, 게임 흐름, UI, 스토리
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildKitchen, makeBag, updateFlames, styleFlames, setPanSize, makeIgniter, PAN } from './kitchen.js';
import { Corn, N, ST } from './corn.js';
import { Sfx } from './audio.js';
import { Sparkles, GlowPool, Beams } from './fx.js';
import { makeParrot, ParrotRig } from './parrot.js';
import { makeWindow, makeCupboard, Bubble, Sequence } from './story.js';

// ================= 대사: 꼬꼬마 3세(국왕)와 꼬꼬마 4세(상점 주인)의 말은 전부 여기 =================
// 배열이면 그중 하나를 랜덤으로 고른다. 말투: 거만하고 뻔뻔한 반말 + 가끔 "~하노라/~이니라".
export const STORY_TEXT = {
  // 오프닝 (처음 실행할 때만)
  intro: [
    '흠흠. 놀라지 마라, 인간.',
    '나는 팝콘 행성의 국왕, 꼬꼬마 3세이니라.',
    '우리 행성은 전부 팝콘이었지. 맛있었다. 그래서 다 먹었다.',
    '…그래서 지금 노숙 중이다.',
    '너는 오늘부터 행성 재건 노동자다. 거부권은 없다.',
  ],
  introWork: '자, 일해라. 시급은 해바라기씨다.',
  introButton: '어… 네…',

  // 튜토리얼 (첫 3판)
  tutorial: {
    round1Start: '불을 켜라. 불은 아느냐? 뜨거운 거다.',
    round1End: '옆에 붙은 놈들은 같이 터진다. 우리 백성들은 의리가 있지.',
    round2End: '씨앗으로 장비를 사라. 상점 주인은 내 동생인데 사기꾼이다. 조심해라.',
    firstRare: '오오! 저건 내 사촌 꼬순이다! …팝콘이 됐군.',
  },
  newResident: ['새 백성이 등록되었노라.', '오오, 너도 팝콘이 됐구나.'],

  // 판이 끝나면 못 터진 알을 앵무새가 쪼아 먹는다
  eat: {
    lines: ['역시나 쓰군.', '…왜 먹었지 나.', '퉤. 아니, 삼켰다.', '이건 행성 시민권 박탈감이다.', '맛없다. 하나 더.'],
    many: '너 일부러 그러지?',   // 못 터진 알이 EAT_MANY 개 이상
    none: '…없네.',              // 못 터진 알이 0개
  },

  // 판 종료 막말 평가 (해당하는 것 중 랜덤)
  roast: {
    plain: ['평범하군. 너처럼.', '이걸로는 행성 화장실도 못 짓는다.'],   // 일반 팝콘이 절반 이상
    chain: ['제법이군. 기사 작위를 주마. 농담이다.'],                     // 최장 연쇄 10 이상
    epic: ['흐흑… 우리 백성이 돌아왔다…'],                               // 에픽 이상
    myth: ['엄마아아아!!!'],                                            // 신화 = 앵무새 엄마
    none: ['…하나도 안 터졌다. 해고다. 농담이다. 노동자는 해고도 안 된다.'],
    other: ['흠. 나쁘지 않군. 좋지도 않고.', '계속 해라. 나는 감독하겠노라.'],
  },

  // 상점 주인 꼬꼬마 4세
  shop: {
    greet: ['어서 와라. 형님이 보냈냐?', '구경은 공짜다. 숨 쉬는 건 유료다.'],
    buy: ['현명한 선택이군. 환불은 없다.', '그건 원래 반값이었다. 농담이다. 아니 진짜다.'],
    poor: ['씨앗이 모자라군. 외상은 안 된다.'],
    bagFull: ['팬이 꽉 찼다. 팬부터 키워라.'],
  },

  // 엔딩 (해바라기씨 50,000)
  ending: {
    back: '됐다! 행성이 돌아왔다! …근데 배고프다.',
    again: '…다시 일해라.',
  },

  // 왕실 주민등록부: 등급별로 환생한 주민 (일반, 버터, 레어, 에픽, 전설, 신화)
  residents: ['평민 팝콘들', '버터 장수 버터씨', '사촌 꼬순이', '재상 꼬장군', '기사 바삭경', '국왕의 엄마'],
  unknownResident: '???',
  freshStamp: '등록!',

  rebuild: (p) => `팝콘 행성 재건율 ${p}%`,
  rebuildDone: '팝콘 행성 재건 완료! (반쪽)',
  resetConfirm: '해바라기씨, 장비, 주민등록부를 모두 지우고 처음부터 할까요? (인트로도 다시 나와요)',
};
const pick = (v) => (Array.isArray(v) ? v[Math.floor(Math.random() * v.length)] : v);

// ================= 밸런스 설정: 숫자만 바꿔서 조절 =================
export const CONFIG = {
  // 업그레이드 0단계 기준값
  FIRE_DURATION: 8,           // 불이 켜져 있는 시간(초)
  FIRE_FADE: 1.5,             // 마지막에 불꽃이 줄어드는 시간(초)
  DUD_CHANCE: 0.15,           // 쏟을 때 알이 불발 알이 될 확률
  START_KERNELS: 12,          // 처음 쏟는 옥수수알 개수 (옥수수 봉지 구매로 늘어난다)
  GOAL_SEEDS: 50000,          // 이만큼 모으면 행성 재건 완료 (지금까지 번 해바라기씨 합계 기준)

  // 튜토리얼 (첫 3판)
  TUTORIAL_KERNELS: 12,       // 1판 옥수수알
  TUTORIAL_MIN_CHAIN: 3,      // 1판 첫 연쇄는 최소 이만큼 보장
  // 판 끝: 못 터진 알 먹기
  EAT_PECK_MAX: 8,            // 하나씩 쪼아 먹는 최대 개수 (나머지는 한 번에 쓸어 먹기)
  EAT_PECK_TIME: 0.25,        // 알 하나 쪼아 먹는 시간(초)
  EAT_MANY: 10,               // 이 이상이면 "너 일부러 그러지?"

  // 판 끝: 수확 = 행성 건설
  HARVEST_LIFT_TIME: 1.2,     // 창문 쪽으로 카메라가 올라가는 시간(초)
  HARVEST_GAP: 0.03,          // 팝콘이 하나씩 떠오르는 간격(초)
  HARVEST_FLY_TIME: 0.85,     // 팝콘 하나가 행성까지 날아가는 시간(초)
  HARVEST_TOTAL_MAX: 3,       // 전체 날아가기가 이 시간 안에 끝나도록 간격을 줄인다(초)
  PLANET_MIN: 0.15,           // 행성 크기: 재건율 0% → 0.15배
  PLANET_MAX: 1.0,            //            재건율 100% → 1.0배
  PLANET_RESIDENTS_MAX: 120,  // 행성 표면에 저장하는 레어 이상 주민 수
  CHAIN_ROAST_MIN: 10,        // 최장 연쇄 이 이상이면 기사 작위 막말

  // 연쇄: 대기열 + 박자 + 펜타토닉 (CLAUDE.md 참고)
  IGNITE_INTERVAL: 2.5,       // 불이 켜져 있는 동안 이 간격마다 알 1개가 자연 점화
  FIRST_IGNITE: 0.8,          // 불이 켜진 뒤 첫 점화까지(초)
  CHAIN_CHANCE: 0.35,         // 터진 알 주변 반경 안의 알이 대기열에 들어갈 확률
  CHAIN_RADIUS: 0.14,         // 연쇄 반경
  BEAT_START: 0.28,           // 연쇄 1번째 박자 간격(초)
  BEAT_DECAY: 0.93,           // 연쇄가 하나 늘 때마다 간격에 곱하는 값
  BEAT_MIN: 0.055,            // 박자 간격 최솟값(초)
  QUEUE_SPEEDUP: 0.02,        // 대기열 1개당 추가로 빨라지는 비율
  QUEUE_SPEEDUP_MAX: 0.4,     // 대기열로 빨라지는 최대치 (간격 × 0.6 까지)
  SWELL_PORTION: 0.6,         // 박자 간격 중 터지기 직전 부풀기 구간 비율
  SWELL_SCALE: 1.35,          // 부풀기 최대 배율
  HITSTOP_MS: 25,             // 터지는 순간 게임 시간 멈춤(ms)
  HITSTOP_LONG_MS: 35,        // 연쇄 10 이상일 때
  SHAKE_BASE: 0.004,          // 박자마다 화면 흔들림 진폭
  SHAKE_PER_COMBO: 0.0004,    // 연쇄 1당 추가 진폭
  SHAKE_MAX: 0.015,
  ZOOM_FROM_COMBO: 5,         // 이 연쇄를 넘으면 카메라가 다가간다
  ZOOM_STEP: 0.003,           // 박자마다 다가가는 비율 (0.3%)
  ZOOM_MAX: 0.08,             // 최대 8%
  ZOOM_RETURN: 0.6,           // 연쇄가 끝나고 돌아오는 시간(초)
  BASE_NOTE_HZ: 261.6,        // 연쇄 1번째 음 (C4)
  PENTATONIC: [0, 2, 4, 7, 9], // 도 레 미 솔 라 (반음 단위)
  NOTE_OCTAVES: 3,            // 시작 음에서 이만큼 올라가면 (C7) 맨 위 두 음을 번갈아 낸다
  COMBO_MILESTONES: [10, 25, 50, 100],

  // 등급별 해바라기씨: 일반, 버터, 레어, 에픽, 전설, 신화
  COINS: [1, 3, 15, 60, 400, 5000],

  // 옥수수 봉지: 살 때마다 쏟는 알 +6, 가격은 15부터 ×1.35. 현재 팬 최대 수용량까지만.
  bag: { label: '옥수수 봉지', perBuy: 6, basePrice: 15, priceMult: 1.35 },

  // 업그레이드. prices[i] 는 i 단계 → i+1 단계 가격
  upgrades: {
    fire: {
      label: '불',
      names: ['성냥', '라이터', '토치', '화염방사기', '작은 태양'],
      prices: [20, 80, 300, 1200],
      durationPerLevel: 2,       // 단계마다 FIRE_DURATION +2초
      ignitePerLevel: 0.3,       // 단계마다 IGNITE_INTERVAL -0.3초
      igniteMin: 1.0,            // IGNITE_INTERVAL 최솟값
      // 단계별 불꽃 모양: 바깥/안쪽/바닥빛 색, 퍼지는 정도, 높이
      flames: [
        { outer: 0xe0873c, inner: 0xffd27a, glow: 0xffa050, size: 0.94, height: 0.8 },
        { outer: 0xe9a548, inner: 0xffe4a3, glow: 0xffb860, size: 1.0, height: 0.9 },
        { outer: 0x3f74e0, inner: 0xa9d0ff, glow: 0x7aa8ff, size: 1.05, height: 1.0 },
        { outer: 0x2f66f2, inner: 0xc6e2ff, glow: 0x5a9cff, size: 1.13, height: 1.18 },
        { outer: 0xf2a23a, inner: 0xfff1b0, glow: 0xffc860, size: 1.24, height: 1.4 },
      ],
    },
    pan: {
      label: '팬',
      names: ['소꿉놀이 팬', '평범한 팬', '큰 팬', '웍', '행성 크기 가마솥'],
      prices: [30, 120, 450, 1800],
      capacity: [30, 60, 100, 160, 250],   // 최대 수용 개수 (실제로 쏟는 양은 옥수수 봉지로 늘린다)
      scale: [0.86, 1.0, 1.14, 1.28, 1.42], // 팬 지름 배율
      depth: [0.92, 1.0, 1.08, 1.3, 1.6],   // 팬 깊이 배율
      color: [0x4a4440, 0x4a4440, 0x47413d, 0x3c3836, 0x2f2c2b],
    },
    corn: {
      label: '옥수수 품종',
      names: ['마트 옥수수', '수상한 옥수수', '방사능 아님 옥수수', '왕실 전용 옥수수'],
      prices: [50, 250, 1000],
      dudPerLevel: 0.03,      // 단계마다 DUD_CHANCE -0.03
      rareMultPerLevel: 1.2,  // 단계마다 레어 이상 확률 ×1.2
      kernelColor: [0xd9a94e, 0xdba548, 0xd6aa55, 0xe9b934],
    },
  },

  SAVE_KEY: 'popcorns.save.v1',
};

// ---------------- 등급 ----------------
const GRADES = [
  { name: '일반', color: '#F7F1E3' },
  { name: '버터', color: '#F2DA88' },
  { name: '레어', color: '#A9D9F5', glow: '#6EC3FF' },
  { name: '에픽', color: '#BFA2EA', glow: '#A06BFF' },
  { name: '전설', color: '#EDC55A', glow: '#FFC23A' },
  { name: '신화', color: '#FFFFFF', glow: '#FFFFFF', rainbow: true },
];
const RARE = 2, EPIC = 3, LEGEND = 4, MYTH = 5;
const BAIT_COLOR = '#FFC23A';

// m: 레어 이상 등급 확률 배율 (옥수수 품종 업그레이드). 버터는 20% 그대로, 나머지가 일반.
function rollGrade(m = 1) {
  const r = Math.random();
  let c = 0.0005 * m;
  if (r < c) return MYTH;        // 0.05%
  if (r < (c += 0.0045 * m)) return LEGEND; // 0.45%
  if (r < (c += 0.025 * m)) return EPIC;    // 2.5%
  if (r < (c += 0.07 * m)) return RARE;     // 7%
  if (r < c + 0.2) return 1;     // 버터 20%
  return 0;                      // 일반
}

// 디버그용: 주소 뒤에 ?lucky 를 붙이면 높은 등급이 자주 나온다
const LUCKY = new URLSearchParams(location.search).has('lucky');
function roll() {
  if (LUCKY) {
    const r = Math.random();
    if (r < 0.05) return MYTH;
    if (r < 0.12) return LEGEND;
    if (r < 0.25) return EPIC;
    if (r < 0.4) return RARE;
    if (r < 0.6) return 1;
    return 0;
  }
  return rollGrade(stats.rareMult);
}

// ---------------- 저장 / 업그레이드 단계 ----------------
// coins: 지금 가진 해바라기씨, earned: 지금까지 번 합계(재건율), rounds: 끝낸 판 수,
// introSeen: 오프닝 봤는지, reg: 주민등록부(등급별 0/1), regIntro: 등록부 첫 소개 했는지, ended: 엔딩 봤는지
// planet: 팝콘 행성 { size: 크기 배율, res: [[등급, x, y, z], ...] 표면에 남은 레어 이상 주민 }
const save = { coins: 0, fire: 0, pan: 0, corn: 0, bags: 0, earned: 0, rounds: 0, introSeen: false, reg: [0, 0, 0, 0, 0, 0], regIntro: false, ended: false, planet: { size: 0, res: [] } };
const UP = CONFIG.upgrades;
const maxLevel = (key) => UP[key].names.length - 1;

function loadSave() {
  try {
    const d = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY) || 'null');
    if (d && typeof d === 'object') {
      const int = (v) => Math.max(0, Math.floor(Number(v) || 0));
      save.coins = int(d.coins);
      for (const k of ['fire', 'pan', 'corn']) {
        save[k] = THREE.MathUtils.clamp(int(d[k]), 0, maxLevel(k));
      }
      save.bags = int(d.bags);
      save.earned = d.earned == null ? save.coins : int(d.earned);
      save.rounds = int(d.rounds);
      save.introSeen = !!d.introSeen;
      save.regIntro = !!d.regIntro;
      save.ended = !!d.ended;
      if (Array.isArray(d.reg)) save.reg = save.reg.map((_, k) => (d.reg[k] ? 1 : 0));
      if (d.planet && typeof d.planet === 'object') {
        save.planet.size = Math.max(0, Number(d.planet.size) || 0);
        if (Array.isArray(d.planet.res)) {
          save.planet.res = d.planet.res
            .filter((r) => Array.isArray(r) && r.length === 4 && r.every((v) => Number.isFinite(Number(v))))
            .slice(-CONFIG.PLANET_RESIDENTS_MAX)
            .map((r) => [THREE.MathUtils.clamp(Math.floor(r[0]), 2, 5), +r[1], +r[2], +r[3]]);
        }
      }
    }
  } catch (e) {
    console.warn('저장 불러오기 실패', e);
  }
}
function writeSave() {
  try {
    localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify(save));
  } catch (e) {
    console.warn('저장 실패', e);
  }
}

// 업그레이드 단계를 반영한 실제 수치
const igniteInterval = (lv) => Math.max(UP.fire.igniteMin, CONFIG.IGNITE_INTERVAL - UP.fire.ignitePerLevel * lv);
const panCapacity = (lv = save.pan) => Math.min(N, UP.pan.capacity[lv]);
const bagKernels = (bags = save.bags) => CONFIG.START_KERNELS + CONFIG.bag.perBuy * bags;
const bagPrice = () => Math.round(CONFIG.bag.basePrice * Math.pow(CONFIG.bag.priceMult, save.bags));
const bagFull = () => bagKernels() >= panCapacity();
// 재건율(누적 해바라기씨 / 목표)에 따른 행성 크기
const planetSizeFor = (earned) => CONFIG.PLANET_MIN + (CONFIG.PLANET_MAX - CONFIG.PLANET_MIN) * Math.min(1, earned / CONFIG.GOAL_SEEDS);
const stats = {};
function computeStats() {
  stats.fireDuration = CONFIG.FIRE_DURATION + UP.fire.durationPerLevel * save.fire;
  stats.igniteInterval = igniteInterval(save.fire);
  stats.dudChance = Math.max(0, CONFIG.DUD_CHANCE - UP.corn.dudPerLevel * save.corn);
  stats.rareMult = Math.pow(UP.corn.rareMultPerLevel, save.corn);
  stats.kernels = Math.min(panCapacity(), bagKernels());
}
loadSave();
computeStats();

// ---------------- 렌더러 ----------------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// 터치 기기(iPad)는 픽셀 비율을 조금 낮춰 60fps 유지
const isTouch = matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2b221d);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
const camTarget = new THREE.Vector3(0.1, 0.3, -0.2);
const camBase = new THREE.Vector3();
const CAM_ANGLE = THREE.MathUtils.degToRad(65);
const LIFT_TARGET = new THREE.Vector3(-2.6, 1.55, -3.3);
const LIFT_DIR = new THREE.Vector3(0.22, 0.36, 0.91).normalize();
const liftPos = new THREE.Vector3();
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();

// 조명
const hemi = new THREE.HemisphereLight(0xffd6a6, 0x7a5236, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3bf, 2.4);
sun.position.set(-4.5, 11, 3.5);
sun.target.position.set(0.3, 0, -0.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -7; sc.right = 7; sc.top = 6; sc.bottom = -6; sc.near = 2; sc.far = 25;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
scene.add(sun, sun.target);
const BASE_LIGHT = { hemi: hemi.intensity, sun: sun.intensity };

// 신화 등급용 스포트라이트
const spot = new THREE.SpotLight(0xfff2d8, 0, 9, 0.22, 0.6, 1.2);
spot.castShadow = false;
scene.add(spot, spot.target);

// 장면
const K = buildKitchen(scene);
const bag = makeBag();
bag.visible = false;
scene.add(bag);
const corn = new Corn(scene);
const sparkles = new Sparkles(scene);
const glows = new GlowPool(scene, 96);
const beams = new Beams(scene);
const sfx = new Sfx();

// ---------------- 스토리 소품: 꼬꼬마 3세, 창문, 찬장 ----------------
const PARROT_HOME = new THREE.Vector3(-3.9, 0, -0.45); // 조리대 왼쪽, 그릇 옆
const PARROT_HOME_YAW = 0.85;               // 팬 쪽을 보며 서 있는 방향
const KING_SCALE = 1.25;
const PARROT_PERCH = new THREE.Vector3(-2.25, 1.08, -3.12); // 엔딩: 찬장 위
const king = makeParrot({ crown: true });
king.position.copy(PARROT_HOME);
king.rotation.y = PARROT_HOME_YAW;
king.scale.setScalar(KING_SCALE);
scene.add(king);
const kingRig = new ParrotRig(king);
kingRig.onCrown = () => sfx.ting(1);
const win = makeWindow(scene);
const cupboard = makeCupboard(scene);

// 상점 주인 꼬꼬마 4세: 상점 메모 위쪽 칸에 따로 그린다 (같은 모델, 왕관 대신 선글라스)
const keeperScene = new THREE.Scene();
keeperScene.add(new THREE.HemisphereLight(0xffe2bd, 0x7a5236, 1.9));
const keeperSun = new THREE.DirectionalLight(0xffe3bf, 2.2);
keeperSun.position.set(-2, 4, 5);
keeperScene.add(keeperSun);
const keeper = makeParrot({ crown: false, glasses: true });
keeper.rotation.y = 0.35;
keeperScene.add(keeper);
const keeperRig = new ParrotRig(keeper);
const keeperCam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
keeperCam.position.set(0.15, 1.05, 3.3);
keeperCam.lookAt(0, 0.82, 0);

// 포스트 프로세싱: 아주 약한 bloom
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.25, 0.5, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h;
  // 세로 화면에서도 조리대와 오른쪽 화구가 보이도록 거리를 맞춘다
  const vHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needH = 4.5 / (vHalf * camera.aspect); // 가로로 ±4.5 보이기
  const needV = 3.4 / vHalf;
  const dist = Math.max(needH, needV, 9.5);
  camBase.set(camTarget.x, camTarget.y + Math.sin(CAM_ANGLE) * dist, camTarget.z + Math.cos(CAM_ANGLE) * dist);
  camera.position.copy(camBase);
  camera.lookAt(camTarget);
  camera.updateProjectionMatrix();
  // 창문을 올려다보는 시점 (인트로/엔딩): 창문과 조리대 왼쪽이 다 보이게 거리를 맞춘다
  const liftDist = Math.max(7.4, 2.3 / (vHalf * camera.aspect), 2.4 / vHalf);
  liftPos.copy(LIFT_TARGET).addScaledVector(LIFT_DIR, liftDist);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

// ---------------- UI ----------------
const $ = (id) => document.getElementById(id);
const ui = {
  fire: $('fireBtn'), intro: $('intro'), start: $('startBtn'), result: $('result'),
  again: $('againBtn'), list: $('resultList'), rChain: $('resultChain'), rDud: $('resultDud'),
  rPopped: $('resultPopped'), rDudInfo: $('resultDudInfo'),
  chain: $('chain'), chainNow: $('chainNow'), chainMax: $('chainMax'), chainBest: $('chainBest'), record: $('record'),
  wallet: $('wallet'), walletNum: $('walletNum'), rCoins: $('resultCoins'),
  shopBtn: $('shopBtn'), shop: $('shop'), shopList: $('shopList'), shopCoins: $('shopCoins'),
  shopClose: $('shopClose'), resetSave: $('resetSave'),
  bottom: $('bottom'), bubble: $('bubble'), keeperBubble: $('keeperBubble'), keeperSlot: $('keeperSlot'),
  rebuild: $('rebuild'), rebuildText: $('rebuildText'), rebuildFill: $('rebuildFill'),
  regBtn: $('regBtn'), registry: $('registry'), regList: $('regList'), regClose: $('regClose'),
};
function setFire(text, enabled) {
  ui.fire.textContent = text;
  ui.fire.disabled = !enabled;
}

// ---------------- 코인 표시 ----------------
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
let walletShown = save.coins;
function setWallet(n, bump = false) {
  walletShown = n;
  ui.walletNum.textContent = fmt(n);
  if (ui.shopCoins) ui.shopCoins.textContent = fmt(n);
  if (bump) {
    ui.wallet.classList.remove('bump');
    void ui.wallet.offsetWidth;
    ui.wallet.classList.add('bump');
  }
}
setWallet(save.coins);

// 결과창 코인 정산 애니메이션 (등급별로 차례대로 촤라락 → 합계 → 지갑)
let payout = null;
function startPayout(before, earned) {
  const steps = [];
  game.counts.forEach((n, k) => { if (n > 0) steps.push(k); });
  payout = { before, earned, steps, idx: 0, t: 0, total: 0, phase: 'rows', lastTick: 0, rowDone: [] };
  ui.rCoins.textContent = '+0';
}
function finishPayout() {
  if (!payout) return;
  game.counts.forEach((n, k) => setRow(k, n));
  ui.rCoins.textContent = '+' + fmt(payout.earned);
  setWallet(payout.before + payout.earned, true);
  payout = null;
  updateRebuild();
}
function setRow(k, n) {
  const c = ui.list.querySelector(`.cnt[data-k="${k}"]`);
  const e = ui.list.querySelector(`.earn[data-k="${k}"]`);
  if (c) c.textContent = fmt(n);
  if (e) e.textContent = fmt(n * CONFIG.COINS[k]);
}
function updatePayout(dt) {
  const P = payout;
  if (!P) return;
  P.t += dt;
  if (P.phase === 'rows') {
    if (P.idx >= P.steps.length) { P.phase = 'total'; P.t = 0; return; }
    const k = P.steps[P.idx];
    const n = game.counts[k];
    const dur = Math.min(0.9, 0.25 + n * 0.012);
    const f = Math.min(1, P.t / dur);
    const shown = Math.floor(n * f);
    setRow(k, shown);
    const sumBefore = P.steps.slice(0, P.idx).reduce((a, kk) => a + game.counts[kk] * CONFIG.COINS[kk], 0);
    ui.rCoins.textContent = '+' + fmt(sumBefore + shown * CONFIG.COINS[k]);
    if (P.t - P.lastTick > 0.055 && f < 1) {
      P.lastTick = P.t;
      sfx.coin(1 + k * 0.08 + f * 0.15, 0.12 + Math.min(k, 3) * 0.03);
    }
    if (f >= 1) {
      sfx.coin(1.25 + k * 0.1, 0.22);
      P.idx++;
      P.t = 0;
      P.lastTick = 0;
    }
  } else if (P.phase === 'total') {
    if (P.t === dt) {
      sfx.coinsTotal();
      ui.rCoins.parentElement.classList.add('bump');
      setTimeout(() => ui.rCoins.parentElement.classList.remove('bump'), 200);
    }
    // 지갑으로 옮겨 담기
    const f = Math.min(1, P.t / 0.8);
    setWallet(P.before + P.earned * (1 - Math.pow(1 - f, 2)));
    if (f >= 1) {
      finishPayout();
      // 해바라기씨 50,000 달성: 정산이 끝나면 엔딩
      if (game.endingPending) setTimeout(() => { if (game.endingPending && game.state === 'result' && !game.cine) startEnding(); }, 700);
    }
  }
}

// ---------------- 상점 ----------------
function pips(level, max) {
  let s = '';
  for (let i = 0; i <= max; i++) s += i <= level ? '●' : '○';
  return s;
}
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
function effectText(key, from, to) {
  const U = UP[key];
  if (key === 'fire') {
    const d = (l) => CONFIG.FIRE_DURATION + U.durationPerLevel * l;
    const c = (l) => igniteInterval(l).toFixed(1);
    return to == null ? `불 ${d(from)}초 · 점화 ${c(from)}초마다`
      : `불 ${d(from)}초 → ${d(to)}초 · 점화 ${c(from)}초 → ${c(to)}초마다`;
  }
  if (key === 'pan') {
    return to == null ? `최대 ${U.capacity[from]}알 담김` : `최대 ${U.capacity[from]}알 → ${U.capacity[to]}알 담김 · 팬이 더 커져요`;
  }
  const dud = (l) => Math.max(0, CONFIG.DUD_CHANCE - U.dudPerLevel * l);
  const m = (l) => Math.pow(U.rareMultPerLevel, l);
  return to == null ? `불발 ${pct(dud(from))} · 레어 이상 ×${m(from).toFixed(2)}`
    : `불발 ${pct(dud(from))} → ${pct(dud(to))} · 레어 이상 ×${m(from).toFixed(2)} → ×${m(to).toFixed(2)}`;
}
function bagRow() {
  const B = CONFIG.bag, now = bagKernels(), cap = panCapacity();
  if (bagFull()) {
    return `<div class="item max" data-key="bag"><div class="head"><span class="iname">${B.label}</span><span class="pips">${now}알</span></div>
      <div class="effect">쏟는 양 ${Math.min(now, cap)}알 · 팬이 꽉 찼어요 (최대 ${cap}알)</div>
      <button class="buy" data-key="bag">팬이 꽉 참</button></div>`;
  }
  const price = bagPrice();
  const poor = save.coins < price;
  return `<div class="item ${poor ? 'poor' : ''}" data-key="bag">
    <div class="head"><span class="iname">${B.label}</span><span class="pips">${now}알</span></div>
    <div class="effect">쏟는 옥수수알 ${now}알 → ${Math.min(cap, now + B.perBuy)}알 (팬 최대 ${cap}알)</div>
    <button class="buy" data-key="bag"><span class="coin"></span>${fmt(price)}</button></div>`;
}
function renderShop() {
  ui.shopCoins.textContent = fmt(save.coins);
  ui.shopList.innerHTML = bagRow() + ['fire', 'pan', 'corn'].map((key) => {
    const U = UP[key], lv = save[key], max = maxLevel(key);
    if (lv >= max) {
      return `<div class="item max"><div class="head"><span class="iname">${U.label}</span><span class="pips">${pips(lv, max)}</span></div>
        <div class="tier"><b>${U.names[lv]}</b></div><div class="effect">${effectText(key, lv)}</div>
        <button class="buy" disabled>최고 단계!</button></div>`;
    }
    const price = U.prices[lv];
    const poor = save.coins < price;
    return `<div class="item ${poor ? 'poor' : ''}" data-key="${key}">
      <div class="head"><span class="iname">${U.label}</span><span class="pips">${pips(lv, max)}</span></div>
      <div class="tier">${U.names[lv]} → <b>${U.names[lv + 1]}</b></div>
      <div class="effect">${effectText(key, lv, lv + 1)}</div>
      <button class="buy" data-key="${key}"><span class="coin"></span>${fmt(price)}</button></div>`;
  }).join('');
}
function openShop() {
  finishPayout();
  renderShop();
  ui.result.classList.remove('show');
  ui.shop.classList.add('show');
  ui.shopBtn.classList.remove('glow');
  kingBubble.clear();
  returnCamera();
  game.keeperIn = 0;
  keeperSay(STORY_TEXT.shop.greet);
  sfx.paper();
}
function closeShop() {
  ui.shop.classList.remove('show');
  ui.result.classList.add('show');
  keeperBubble.clear();
  sfx.paper();
}
function shakeRow(key) {
  const row = ui.shopList.querySelector(`.item[data-key="${key}"]`);
  if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
}
function buy(key) {
  if (key === 'bag') return buyBag();
  const U = UP[key], lv = save[key];
  if (lv >= maxLevel(key)) return;
  const price = U.prices[lv];
  if (save.coins < price) {
    sfx.nope();
    shakeRow(key);
    keeperSay(STORY_TEXT.shop.poor);
    return;
  }
  save.coins -= price;
  save[key] = lv + 1;
  writeSave();
  computeStats();
  setWallet(save.coins, true);
  sfx.buy();
  applyUpgrades(key);
  renderShop();
  keeperSay(STORY_TEXT.shop.buy);
}
function buyBag() {
  if (bagFull()) {
    sfx.nope();
    shakeRow('bag');
    keeperSay(STORY_TEXT.shop.bagFull);
    return;
  }
  const price = bagPrice();
  if (save.coins < price) {
    sfx.nope();
    shakeRow('bag');
    keeperSay(STORY_TEXT.shop.poor);
    return;
  }
  save.coins -= price;
  save.bags++;
  writeSave();
  computeStats();
  setWallet(save.coins, true);
  sfx.buy();
  sfx.rustle();
  renderShop();
  keeperSay(STORY_TEXT.shop.buy);
}

// 업그레이드 단계를 장면에 반영. changed 를 주면 그 물건만 연출과 함께 바뀐다.
function applyUpgrades(changed = null) {
  // 팬
  const ps = UP.pan.scale[save.pan], pd = UP.pan.depth[save.pan];
  K.pan.userData.bodyMat.color.set(UP.pan.color[save.pan]);
  if (changed === 'pan') {
    game.panAnim = { s0: PAN.scale, d0: PAN.depth, s1: ps, d1: pd, t: 0 };
    sparkles.burst(new THREE.Vector3(0, PAN.rimY + 0.2, 0), '#ffe7a0', 30, 2.2, 0.9);
  } else {
    setPanSize(K.pan, ps, pd);
    corn.wakeAll();
  }
  // 불꽃 + 점화 도구
  styleFlames(K.flames, UP.fire.flames[save.fire], PAN.scale);
  if (changed === 'fire' || !changed || K.lighter.userData.level !== save.fire) {
    const old = K.lighter;
    const tool = makeIgniter(save.fire);
    tool.position.copy(old.position);
    tool.position.y = 0;
    tool.rotation.set(0, old.rotation.y, 0);
    tool.userData.level = save.fire;
    scene.remove(old);
    scene.add(tool);
    K.lighter = tool;
    if (changed === 'fire') {
      game.igniterAnim = 0;
      tool.scale.setScalar(0.01);
      tool.updateMatrixWorld();
      sparkles.burst(tool.localToWorld(tool.userData.tip.clone()), '#ffcf7a', 24, 1.8, 0.7);
      // 새 불꽃을 잠깐 켜서 보여준다
      game.previewUntil = game.realT + 1.6;
      sfx.ignite();
    }
  }
  // 옥수수 품종: 알 색이 살짝 달라진다
  corn.kernelColor.set(UP.corn.kernelColor[save.corn]);
  corn.scorch(game.state === 'result' ? 1 : 0);
  if (changed === 'corn') {
    for (let i = 0; i < N; i++) {
      if (corn.state[i] === ST.KERNEL && Math.random() < 0.3) sparkles.burst(corn.position(i, tmpV), '#ffe08a', 2, 1, 0.6);
    }
  }
}

function updateUpgradeAnims(dt) {
  if (game.panAnim) {
    const a = game.panAnim;
    a.t += dt;
    const k = Math.min(1, a.t / 0.7);
    const e = ease.outBack(k);
    setPanSize(K.pan, a.s0 + (a.s1 - a.s0) * e, a.d0 + (a.d1 - a.d0) * e);
    corn.wakeAll(); // 바닥이 움직이니 잠든 팝콘도 다시 자리 잡게
    styleFlames(K.flames, UP.fire.flames[save.fire], PAN.scale);
    if (k >= 1) game.panAnim = null;
  }
  if (game.igniterAnim >= 0) {
    game.igniterAnim += dt;
    const k = Math.min(1, game.igniterAnim / 0.5);
    K.lighter.scale.setScalar(Math.max(0.01, ease.outBack(k)));
    if (k >= 1) game.igniterAnim = -1;
  }
  // 불 업그레이드 미리보기 (요리 중이 아닐 때만)
  if (game.previewUntil > 0 && !game.fireOn) {
    if (game.realT < game.previewUntil) K.flames.target = 1;
    else { K.flames.target = 0; game.previewUntil = -1; sfx.stopHiss(); }
  }
}

// iPad 사파리: 첫 터치 때 AudioContext 시작
const unlock = () => sfx.unlock();
['pointerdown', 'touchend', 'click'].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && sfx.ctx) sfx.ctx.resume();
});
// 두 손가락 확대, 더블탭 확대 막기
['gesturestart', 'gesturechange'].forEach((e) => document.addEventListener(e, (ev) => ev.preventDefault()));
let lastTouch = 0;
document.addEventListener('touchend', (e) => {
  const n = Date.now();
  if (n - lastTouch < 350 && e.target === canvas) e.preventDefault();
  lastTouch = n;
}, { passive: false });

ui.start.addEventListener('click', () => {
  sfx.unlock();
  ui.intro.classList.remove('show');
  if (!save.introSeen) setTimeout(playIntro, 350);
  else setTimeout(startRound, 350);
});
ui.fire.addEventListener('click', () => {
  sfx.unlock();
  if (game.state === 'story' && game.introWaiting) { game.introWaiting = false; return; }
  if (game.state === 'ready') lightFire();
});
ui.again.addEventListener('click', () => {
  sfx.unlock();
  if (game.state !== 'result' || game.cine) return;
  if (game.endingPending) { finishPayout(); startEnding(); return; }
  finishPayout();
  ui.result.classList.remove('show');
  kingBubble.clear();
  clearPan();
});
ui.shopBtn.addEventListener('click', () => {
  sfx.unlock();
  if (game.state !== 'result' || game.cine) return;
  if (game.endingPending) { finishPayout(); startEnding(); return; }
  openShop();
});
ui.shopClose.addEventListener('click', () => { sfx.unlock(); closeShop(); });
ui.shopList.addEventListener('click', (e) => {
  const b = e.target.closest('button.buy[data-key]');
  if (b) { sfx.unlock(); buy(b.dataset.key); }
});
ui.resetSave.addEventListener('click', () => {
  sfx.unlock();
  if (!confirm(STORY_TEXT.resetConfirm)) return;
  try {
    localStorage.removeItem(CONFIG.SAVE_KEY);
    localStorage.removeItem(BEST_KEY);
  } catch (e) { /* 무시 */ }
  location.reload(); // 인트로부터 다시
});
ui.regBtn.addEventListener('click', () => { sfx.unlock(); openRegistry(-1, false); });
ui.regClose.addEventListener('click', () => { sfx.unlock(); closeRegistry(); });

// 화면 터치: 말풍선 넘기기 (버튼/메모 위 터치는 제외)
window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .memo')) return;
  if (kingBubble.active) kingBubble.advance();
});

// ---------------- 게임 상태 ----------------
const game = {
  state: 'intro',
  t: 0,            // 게임 시간 (슬로모션 적용)
  stateT: 0,
  timeScale: 1,
  slowUntil: 0,
  realT: 0,
  shake: 0,
  dimUntil: -1,
  mythIdx: -1,
  spawned: 0,
  kernelCount: 60,
  previewUntil: -1,
  panAnim: null,
  igniterAnim: -1,
  heatStart: 0,
  fireStart: 0,
  fireOn: false,
  scorchT: -1,
  nextIgnite: 0,
  // 연쇄 대기열과 박자
  chainQueue: [],   // 터질 차례를 기다리는 알 번호
  inQueue: new Uint8Array(N),
  front: null,      // 지금 박자를 기다리는 맨 앞 알 { i, grade, bait, wait, t }
  combo: 0,         // 이번 연쇄에서 터진 수
  lastBeat: 0,      // 마지막 박자 간격
  pongAt: -1,       // 연쇄가 끝난 뒤 '퐁' 소리를 낼 시각
  hitstop: 0,       // 남은 히트스톱(실제 초)
  zoom: 0, zoomTarget: 0, zoomFrom: 0, zoomRetT: -1,
  bestChain: 0,     // 역대 최고 연쇄 (따로 저장)
  lastEvent: 0,
  counts: [0, 0, 0, 0, 0, 0],
  maxChain: 0,      // 이번 판 최대 연쇄
  halos: new Array(N).fill(null),
  warnGlow: new Array(N).fill(null),
  lighterT: -1,
  knobT: -1,
  knobDir: 1,
  ignited: false,
  // 스토리
  cine: null,          // 진행 중인 연출 (Sequence)
  camLift: 0,          // 0: 평소 시점, 1: 창문을 올려다보는 시점
  night: 0, nightTarget: 0,
  introWaiting: false,
  roundNo: 0,          // 이번 판 번호 (1부터)
  tutChainDone: false, tutButter: false,
  bagFrom: null,       // 이번 판 봉지가 날아오는 시작 위치 (인트로에서 굴러 나온 봉지)
  doorT: -1,           // 찬장 문 닫힘 진행
  endingPending: false,
  spotParrot: false,
  held: -1,            // 앵무새가 물고 있는 알
  liftAnim: null,      // 카메라가 팬 시점으로 돌아오는 중 { from, to, t, dur }
  res: { popped: 0, left: 0, duds: 0, earned: 0 }, // 이번 판 집계 (수확 전에)
  keeperIn: 1,
};

function setState(s) {
  game.state = s;
  game.stateT = 0;
}

function resetRound() {
  corn.reset();
  sparkles.clear();
  glows.clear();
  game.halos.fill(null);
  game.warnGlow.fill(null);
  game.chainQueue.length = 0;
  game.inQueue.fill(0);
  game.front = null;
  game.combo = 0;
  game.pongAt = -1;
  game.zoomTarget = 0;
  game.counts.fill(0);
  game.maxChain = 0;
  game.spawned = 0;
  game.mythIdx = -1;
  updateChainUI(false);
}

function startRound() {
  resetRound();
  computeStats();
  game.roundNo = save.rounds + 1;
  game.tutChainDone = false;
  game.tutButter = false;
  game.kernelCount = game.roundNo === 1 ? CONFIG.TUTORIAL_KERNELS : stats.kernels;
  if (!game.bagFrom) bag.scale.setScalar(1);
  bag.visible = true;
  if (game.doorT < 0 && cupboard.userData.hinge.rotation.y !== 0) game.doorT = 0;
  game.nightTarget = 0;
  ui.bottom.classList.remove('hide');
  ui.fire.classList.remove('plain');
  setState('pour');
  setFire('옥수수 붓는 중…', false);
}

function lightFire() {
  setState('lighting');
  setFire('불 붙이는 중…', false);
  game.lighterT = 0;
  game.knobT = 0;
  game.knobDir = 1;
  game.ignited = false;
}

// 불 제한 시간이 끝나면 불만 끈다. 이미 예약된 연쇄는 heating 상태에서 계속 처리된다.
function turnOff() {
  game.fireOn = false;
  K.flames.target = 0;
  sfx.stopHiss();
  game.knobT = 0;
  game.knobDir = -1;
  setFire('불 끄는 중…', false);
}

// 다시 하기: 팝콘은 행성으로, 남은 알은 앵무새 뱃속으로 갔으니 바로 다음 판
function clearPan() {
  glows.clear();
  game.halos.fill(null);
  game.warnGlow.fill(null);
  returnCamera();
  startRound();
}

// ---------------- 터짐 로직: 대기열 + 박자 ----------------
// 알이 터지면 주변 알이 대기열 뒤에 줄을 서고, 박자가 올 때마다 맨 앞 한 알만 터진다.
const tmpV = new THREE.Vector3();
const tmpC = new THREE.Color();

// 연쇄 n번째(1부터)의 박자 간격
function beatInterval(n, queueLen) {
  const base = Math.max(CONFIG.BEAT_MIN, CONFIG.BEAT_START * Math.pow(CONFIG.BEAT_DECAY, n - 1));
  return base * Math.max(1 - CONFIG.QUEUE_SPEEDUP_MAX, 1 - queueLen * CONFIG.QUEUE_SPEEDUP);
}

// 연쇄 n번째(1부터)의 음: C 메이저 펜타토닉으로 한 칸씩, C7 에서 맨 위 두 음을 번갈아
function chainNote(n) {
  const P = CONFIG.PENTATONIC, L = P.length;
  const top = CONFIG.NOTE_OCTAVES * L; // C7 의 칸 번호
  let k = n - 1, capped = false;
  if (k >= top) { capped = true; k = (k - top) % 2 === 0 ? top : top - 1; }
  const semi = Math.floor(k / L) * 12 + P[k % L];
  return { hz: CONFIG.BASE_NOTE_HZ * Math.pow(2, semi / 12), semi, capped };
}

function enqueue(i) {
  if (game.inQueue[i] || corn.state[i] !== ST.KERNEL || corn.dud[i]) return;
  if (game.front && game.front.i === i) return;
  game.inQueue[i] = 1;
  game.chainQueue.push(i);
}

// 자연 점화: 아직 안 터진 알 1개. 연쇄 중이면 같은 대기열 뒤에 붙어 콤보를 잇는다.
function igniteRandom() {
  const cand = [];
  for (let i = 0; i < N; i++) {
    if (corn.state[i] === ST.KERNEL && !corn.dud[i] && !game.inQueue[i] && !(game.front && game.front.i === i)) cand.push(i);
  }
  if (!cand.length) return;
  const chainActive = game.front || game.chainQueue.length;
  if (!chainActive) startChain();
  enqueue(cand[Math.floor(Math.random() * cand.length)]);
}

function startChain() {
  game.combo = 0;
  updateChainUI(false);
  game.pongAt = -1;
  game.zoomRetT = -1;
  game.zoomTarget = game.zoom;
}

// 맨 앞 알을 다음 박자에 맞춰 준비. 등급은 이때 정하고, 레어 이상/낚시는 0.5초 예고(박자를 잠깐 붙잡는다)
function prepareFront() {
  while (game.chainQueue.length) {
    const i = game.chainQueue.shift();
    game.inQueue[i] = 0;
    if (corn.state[i] !== ST.KERNEL) continue;
    let g = roll();
    let bait = g === 0 && Math.random() < 0.03 / 0.7; // 전체의 약 3%
    // 튜토리얼 1판: 두 번째 팝콘은 버터로 보장, 낚시 없음
    if (tutorialRound()) {
      bait = false;
      if (!game.tutButter && game.counts[1] === 0 && game.combo + 1 >= 2) g = 1;
      if (g === 1) game.tutButter = true;
    }
    let wait = beatInterval(game.combo + 1, game.chainQueue.length);
    if (g >= RARE || bait) {
      wait = Math.max(wait, 0.5);
      const s = glows.get();
      if (s) {
        s.material.color.set(bait ? BAIT_COLOR : GRADES[g].glow);
        s.userData.t = 0;
        s.userData.rainbow = !!GRADES[g].rainbow && !bait;
        game.warnGlow[i] = s;
      }
      sfx.warn(bait ? 1.3 : 1 + (g - RARE) * 0.15);
    }
    corn.wake(i);
    game.front = { i, grade: g, bait, wait, t: 0 };
    game.lastBeat = wait;
    return;
  }
}

function updateFront(dt) {
  const f = game.front;
  if (!f) return;
  if (corn.state[f.i] !== ST.KERNEL) { game.front = null; return; }
  f.t += dt;
  // 예고 부풀기: 박자 간격의 마지막 60% 동안 1.0 → 1.35, 살짝 떨림
  const swellStart = f.wait * (1 - CONFIG.SWELL_PORTION);
  const k = THREE.MathUtils.clamp((f.t - swellStart) / (f.wait - swellStart), 0, 1);
  corn.swell[f.i] = 1 + (CONFIG.SWELL_SCALE - 1) * k * k;
  if (!game.warnGlow[f.i]) corn.shake[f.i] = 0.006 * k;
  if (f.t >= f.wait) {
    game.front = null;
    popKernel(f.i, f.grade, f.bait);
  }
}

function popKernel(i, g, bait) {
  if (corn.state[i] !== ST.KERNEL) return;
  const wg = game.warnGlow[i];
  if (wg) { glows.release(wg); game.warnGlow[i] = null; }

  const p = corn.position(i, new THREE.Vector3());
  tmpC.set(GRADES[g].color);
  corn.pop(i, g, tmpC);

  game.combo++;
  const n = game.combo;
  game.counts[g]++;
  game.lastEvent = game.t;
  if (n > game.maxChain) game.maxChain = n;
  updateChainUI(true);

  // 소리: 펜타토닉 "딱" + 등급 효과음은 같은 음으로 조옮김해서 위에 겹친다
  const note = chainNote(n);
  const tr = Math.pow(2, (note.semi % 12) / 12);
  sfx.beat(note.hz);
  if (note.capped) sfx.chime(note.hz);

  // 타격감: 히트스톱, 흔들림, 카메라
  game.hitstop = Math.max(game.hitstop, (n >= 10 ? CONFIG.HITSTOP_LONG_MS : CONFIG.HITSTOP_MS) / 1000);
  game.shake = Math.max(game.shake, Math.min(CONFIG.SHAKE_MAX, CONFIG.SHAKE_BASE + (n - 1) * CONFIG.SHAKE_PER_COMBO));
  if (n > CONFIG.ZOOM_FROM_COMBO) game.zoomTarget = Math.min(CONFIG.ZOOM_MAX, game.zoomTarget + CONFIG.ZOOM_STEP);
  if (n >= 2) showComboPopup(p, n);

  if (bait) {
    sfx.fizzle();
    sparkles.burst(p, '#8a7a60', 5, 0.8, 0.4);
  }
  switch (g) {
    case 1:
      sfx.sparkle(tr);
      sparkles.burst(p, '#FFE7A0', 10, 1.4, 0.7);
      break;
    case RARE:
      sfx.ding(tr);
      sparkles.burst(p, GRADES[g].glow, 14, 1.8, 0.9);
      addHalo(i, GRADES[g].glow, 0.55);
      break;
    case EPIC:
      sfx.chord(tr);
      beams.spawn(new THREE.Vector3(p.x, PAN.floor, p.z), 0xa070ff, 6, 1.8);
      sparkles.burst(p, GRADES[g].glow, 20, 2, 1);
      addHalo(i, GRADES[g].glow, 0.7);
      break;
    case LEGEND:
      sfx.choir(tr);
      game.slowUntil = game.realT + 0.6;
      game.shake = Math.max(game.shake, 0.12);
      sparkles.burst(p, GRADES[g].glow, 40, 2.6, 1.4);
      beams.spawn(new THREE.Vector3(p.x, PAN.floor, p.z), 0xffc23a, 5, 1.4);
      addHalo(i, GRADES[g].glow, 0.85);
      break;
    case MYTH:
      sfx.musicBox(tr);
      game.dimUntil = game.realT + 1.5;
      game.mythIdx = i;
      sparkles.burst(p, '#ffffff', 50, 2.4, 1.6);
      addHalo(i, '#ffffff', 1.0, true);
      break;
  }

  // 연쇄: 반경 안의 안 터진 알이 각각 CHAIN_CHANCE 확률로 대기열 뒤에 선다 (불이 꺼진 뒤에는 추가 없음)
  if (game.fireOn) {
    const R2 = CONFIG.CHAIN_RADIUS * CONFIG.CHAIN_RADIUS;
    for (let j = 0; j < N; j++) {
      if (corn.state[j] !== ST.KERNEL || corn.dud[j] || game.inQueue[j]) continue;
      const dx = corn.pos[j * 3] - p.x, dy = corn.pos[j * 3 + 1] - p.y, dz = corn.pos[j * 3 + 2] - p.z;
      if (dx * dx + dy * dy + dz * dz < R2 && Math.random() < CONFIG.CHAIN_CHANCE) enqueue(j);
    }
  }
  // 튜토리얼 1판: 첫 연쇄는 최소 TUTORIAL_MIN_CHAIN 까지 가장 가까운 알이 이어 받는다
  if (tutorialRound() && !game.tutChainDone) {
    if (n >= CONFIG.TUTORIAL_MIN_CHAIN) game.tutChainDone = true;
    else if (!game.chainQueue.length) {
      const j = nearestKernel(p);
      if (j >= 0) enqueue(j); else game.tutChainDone = true;
    }
  }
  // 왕실 주민등록부
  registerResident(g);
  if (!game.chainQueue.length) endChain();
}

const tutorialRound = () => game.roundNo === 1;
function nearestKernel(p) {
  let best = -1, bd = Infinity;
  for (let j = 0; j < N; j++) {
    if (corn.state[j] !== ST.KERNEL || corn.dud[j] || game.inQueue[j]) continue;
    const dx = corn.pos[j * 3] - p.x, dz = corn.pos[j * 3 + 2] - p.z;
    const d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}

// 대기열이 비면 연쇄 끝: 기록 갱신, 마지막 박자 뒤 '퐁', 카메라 복귀
function endChain() {
  const n = game.combo;
  game.pongAt = game.t + game.lastBeat;
  game.zoomFrom = game.zoom;
  game.zoomRetT = 0;
  game.zoomTarget = 0;
  if (n >= 2 && n > game.bestChain) {
    const first = game.bestChain === 0 && n < 3; // 첫 판의 2연쇄 정도로는 호들갑 떨지 않기
    game.bestChain = n;
    saveBestChain();
    if (!first) { showRecord(n); setTimeout(() => sfx.fanfare(), 120); }
  }
  updateChainUI(false);
}

const BEST_KEY = 'popcorns.bestChain.v1';
try { game.bestChain = Math.max(0, Math.floor(Number(localStorage.getItem(BEST_KEY)) || 0)); } catch (e) { /* 무시 */ }
function saveBestChain() {
  try { localStorage.setItem(BEST_KEY, String(game.bestChain)); } catch (e) { /* 무시 */ }
}

function updateBeats(dt) {
  // 자연 점화
  if (game.fireOn && game.t >= game.nextIgnite) {
    game.nextIgnite += stats.igniteInterval;
    igniteRandom();
  }
  if (!game.front && game.chainQueue.length) prepareFront();
  updateFront(dt);
  if (game.pongAt > 0 && game.t >= game.pongAt) {
    game.pongAt = -1;
    if (!game.front && !game.chainQueue.length) sfx.pong();
  }
}

// ---------------- 콤보 숫자 ----------------
const popupLayer = document.getElementById('popups');
const popupPool = [];
for (let k = 0; k < 24; k++) {
  const el = document.createElement('div');
  el.className = 'combo';
  popupLayer.appendChild(el);
  popupPool.push(el);
}
let popupNext = 0;
const projV = new THREE.Vector3();
function comboTier(n) {
  const M = CONFIG.COMBO_MILESTONES;
  let t = 0;
  for (let k = 0; k < M.length; k++) if (n >= M[k]) t = k + 1;
  return t;
}
function showComboPopup(p, n) {
  const el = popupPool[popupNext];
  popupNext = (popupNext + 1) % popupPool.length;
  projV.set(p.x, p.y + 0.2, p.z).project(camera);
  const x = (projV.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projV.y * 0.5 + 0.5) * window.innerHeight;
  const milestone = CONFIG.COMBO_MILESTONES.includes(n);
  const size = Math.min(64, 20 + Math.sqrt(n) * 4.5) * (milestone ? 1.7 : 1);
  el.textContent = `×${n}`;
  el.className = `combo tier${comboTier(n)}${milestone ? ' milestone' : ''}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.fontSize = `${size}px`;
  el.style.setProperty('--rot', `${(Math.random() - 0.5) * 16}deg`);
  // 애니메이션 다시 시작
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
}

function addHalo(i, color, size, rainbow = false) {
  const s = glows.get();
  if (!s) return;
  s.material.color.set(color);
  s.userData.size = size;
  s.userData.rainbow = rainbow;
  s.userData.t = 0;
  game.halos[i] = s;
}

let chainBumpTimer = 0;
function updateChainUI(bump) {
  const now = game.combo;
  ui.chainNow.textContent = now > 1 ? `×${now}` : now;
  ui.chainMax.textContent = game.maxChain;
  ui.chainBest.textContent = game.bestChain;
  if (bump && now > 1) {
    ui.chain.classList.add('bump');
    clearTimeout(chainBumpTimer);
    chainBumpTimer = setTimeout(() => ui.chain.classList.remove('bump'), 90);
  }
}
let recordTimer = 0;
function showRecord(n) {
  ui.record.textContent = `신기록! ×${n}`;
  ui.record.classList.remove('show');
  void ui.record.offsetWidth;
  ui.record.classList.add('show');
  clearTimeout(recordTimer);
  recordTimer = setTimeout(() => ui.record.classList.remove('show'), 2200);
}

// 판 결과 집계 (수확 연출 전에, 팬에 남은 상태로)
function tallyRound() {
  let popped = 0, left = 0, duds = 0;
  for (let i = 0; i < N; i++) {
    if (corn.state[i] === ST.POP) popped++;
    else if (corn.state[i] === ST.KERNEL) { left++; if (corn.dud[i]) duds++; }
  }
  const earned = game.counts.reduce((a, n, k) => a + n * CONFIG.COINS[k], 0);
  game.res = { popped, left, duds, earned };
}

function showResult() {
  const { popped, left, duds, earned } = game.res;
  ui.list.innerHTML = GRADES.map((g, k) => {
    const n = game.counts[k];
    const dot = g.rainbow ? 'class="dot rainbow"' : `class="dot" style="background:${g.color}"`;
    return `<li class="${n ? '' : 'zero'}"><span ${dot}></span><span class="name">${g.name}</span>`
      + `<span class="cnt" data-k="${k}">0</span><span class="rate">×${CONFIG.COINS[k]}</span>`
      + `<b class="earn" data-k="${k}">0</b></li>`;
  }).join('');
  // 해바라기씨 정산: 바로 저장하고, 화면에서는 촤라락 올라가게
  game.resultInfo = { before: save.coins, earned };
  save.coins += earned;
  save.earned += earned;
  save.rounds++;
  writeSave();
  game.endingPending = save.earned >= CONFIG.GOAL_SEEDS && !save.ended;
  ui.rCoins.textContent = '+0';
  ui.rChain.textContent = game.maxChain;
  ui.rPopped.textContent = popped;
  ui.rDud.textContent = left;
  ui.rDudInfo.textContent = `불발 알 ${duds}개 · 시간 안에 못 터진 알 ${left - duds}개`;
  ui.shopBtn.disabled = false;
  setState('result');
  setFire('다 됐어요!', false);

  // 결과창 → 꼬꼬마 3세의 평가 → 카메라가 팬 시점으로
  revealResult();
  const R = resultReaction(popped);
  if (R.kind === 'myth') playMythCry(R.line, afterRoast);
  else {
    setTimeout(() => {
      if (game.state !== 'result') return;
      kingSay(R.line, { hold: 3, done: afterRoast });
      if (R.shopHint) {
        ui.shopBtn.classList.add('glow');
        setTimeout(() => sfx.sparkleUi(), 400);
      }
    }, 500);
  }
}

// 평가가 끝나면 카메라를 팬 쪽으로 (엔딩 조건이면 엔딩)
function afterRoast() {
  if (game.state !== 'result') return;
  if (game.endingPending && !payout && !game.cine) { startEnding(); return; }
  returnCamera();
}

// 결과 메모를 띄우고 정산 시작
function revealResult() {
  ui.result.classList.add('show');
  sfx.paper();
  startPayout(game.resultInfo.before, game.resultInfo.earned);
}

function resultReaction(popped) {
  const T = STORY_TEXT;
  if (save.rounds === 1) return { line: T.tutorial.round1End };
  if (save.rounds === 2) return { line: T.tutorial.round2End, shopHint: true };
  if (game.counts[MYTH] > 0) return { kind: 'myth', line: pick(T.roast.myth) };
  if (popped === 0) return { line: pick(T.roast.none) };
  const c = [];
  if (game.counts[EPIC] + game.counts[LEGEND] > 0) c.push({ line: pick(T.roast.epic) });
  if (game.maxChain >= CONFIG.CHAIN_ROAST_MIN) c.push({ line: pick(T.roast.chain) });
  if (game.counts[0] >= popped / 2) c.push({ line: pick(T.roast.plain) });
  if (!c.length) c.push({ line: pick(T.roast.other) });
  return pick(c);
}

// ================= 스토리: 말풍선, 오프닝, 엔딩, 막말 연출, 주민등록부, 재건율 =================
const kingBubble = new Bubble(ui.bubble, { onChar: () => sfx.chirp(1, 0.06) });
const keeperBubble = new Bubble(ui.keeperBubble, { onChar: () => sfx.chirp(1.3, 0.045) });
keeperBubble.speed = 30;

// lines: 문자열 하나 또는 차례대로 말할 줄들의 배열
function kingSay(lines, opts = {}) {
  ui.bubble.classList.toggle('big', !!opts.big);
  kingBubble.say(lines, opts);
}
function keeperSay(lines) {
  keeperBubble.say(pick(lines), { hold: 2.6 });
}

const tmpH = new THREE.Vector3();
const tmpB = new THREE.Vector3();
function placeKingBubble() {
  const el = ui.bubble;
  if (!kingBubble.active) return;
  kingRig.headWorld(tmpH);
  tmpH.y += 0.45;
  tmpH.project(camera);
  const W = window.innerWidth, H = window.innerHeight;
  const x = (tmpH.x * 0.5 + 0.5) * W, y = (-tmpH.y * 0.5 + 0.5) * H;
  const bw = el.offsetWidth, bh = el.offsetHeight;
  let left = x + 6, flip = false;
  if (left + bw > W - 8) { left = x - bw - 6; flip = true; }
  left = THREE.MathUtils.clamp(left, 8, Math.max(8, W - bw - 8));
  const top = THREE.MathUtils.clamp(y - bh - 6, 8, Math.max(8, H - bh - 8));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.classList.toggle('flip', flip);
  el.classList.toggle('wait', !kingBubble.typing && kingBubble.opts.hold == null);
}

const lerpAngle = (a, b, k) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
};
// 꼬꼬마 3세 날아가기 연출 단계 (from 을 주지 않으면 지금 위치에서)
function flyStep(to, dur, o = {}) {
  const f = new THREE.Vector3(), t = new THREE.Vector3();
  let y0 = 0;
  return {
    dur,
    enter() {
      f.copy(king.position);
      t.copy(typeof to === 'function' ? to() : to);
      y0 = king.rotation.y;
      kingRig.flap = 1;
      sfx.whoosh(0.3, 0.16);
    },
    update(dt, k) {
      const e = ease.inOut(k);
      king.position.lerpVectors(f, t, e);
      king.position.y += Math.sin(k * Math.PI) * (o.arc ?? 0.6);
      king.rotation.y = lerpAngle(y0, o.yaw ?? y0, e);
    },
    exit() {
      king.position.copy(t);
      if (o.yaw != null) king.rotation.y = o.yaw;
      kingRig.flap = o.hover ? 1 : 0;
      if (o.land) { kingRig.land(0.6); sfx.bump(0.25); }
    },
  };
}

function endCinema() {
  game.cine = null;
  document.body.classList.remove('cinema');
}

// ---------------- 오프닝 (처음 실행할 때만, 약 25초) ----------------
function playIntro() {
  const T = STORY_TEXT;
  setState('story');
  document.body.classList.add('cinema');
  ui.bottom.classList.add('hide');
  game.night = game.nightTarget = 1;
  king.visible = false;
  win.repair();
  const hinge = cupboard.userData.hinge;
  hinge.rotation.y = 0;
  const from = win.center.clone().add(new THREE.Vector3(-0.35, 0.05, 0.3));
  const ctrl = new THREE.Vector3(-3.4, 3.6, -1.0);
  const BAG_IN = new THREE.Vector3(-2.25, 0.02, -3.35);
  const BAG_OUT = new THREE.Vector3(-2.05, 0, -1.4);
  let btnShown = false, bumps = 0;
  game.cine = new Sequence([
    { dur: 1.3 },                                                        // 조용한 밤
    { dur: 2.6, update: (dt, k) => { game.camLift = ease.inOut(k); } },  // 창밖에 눈
    { dur: 0.9 },
    { // 쨍그랑! 빙글빙글 날아 들어와 조리대에 쿵
      enter() {
        sfx.crash();
        sfx.squawk(1.1);
        game.shake = Math.max(game.shake, 0.3);
        win.crack();
        sparkles.burst(win.center.clone().add(new THREE.Vector3(-0.35, 0.1, 0.3)), '#d8efff', 40, 2.6, 1.0);
        king.visible = true;
        king.position.copy(from);
        king.scale.setScalar(0.5 * KING_SCALE);
        kingRig.flap = 1;
      },
      dur: 1.5,
      update(dt, k) {
        const e = ease.inOut(k), u = 1 - e;
        king.position.set(
          u * u * from.x + 2 * u * e * ctrl.x + e * e * PARROT_HOME.x,
          u * u * from.y + 2 * u * e * ctrl.y + e * e * PARROT_HOME.y,
          u * u * from.z + 2 * u * e * ctrl.z + e * e * PARROT_HOME.z);
        king.scale.setScalar((0.5 + 0.5 * e) * KING_SCALE);
        king.rotation.set(0, PARROT_HOME_YAW + u * Math.PI * 4, Math.sin(k * Math.PI) * 0.7);
        game.camLift = 1 - ease.inOut(Math.min(1, k * 1.2));
        if (Math.random() < dt * 20) sparkles.burst(king.position.clone().add(new THREE.Vector3(0, 0.6, 0)), '#e8e8ea', 1, 0.6, 0.5);
      },
      exit() {
        king.position.copy(PARROT_HOME);
        king.rotation.set(0, PARROT_HOME_YAW, 0);
        king.scale.setScalar(KING_SCALE);
        kingRig.flap = 0;
        kingRig.land(1);
        kingRig.bounceCrown();
        sfx.thud();
        game.shake = Math.max(game.shake, 0.16);
        game.camLift = 0;
        sparkles.burst(PARROT_HOME.clone().add(new THREE.Vector3(0, 0.08, 0)), '#e9dcc0', 16, 1.5, 0.6);
      },
    },
    { dur: 1.1 },                                                        // 왕관 튕김
    { enter: () => kingSay(T.intro, { hold: 1.25 }), until: () => !kingBubble.active },
    { // 날개로 찬장을 가리킨다
      enter() {
        kingRig.point = 1;
        kingRig.lookYaw = 0.55;
        sfx.squawk(1.25);
      },
      dur: 0.6,
    },
    { enter: () => sfx.creak(), dur: 0.6, update: (dt, k) => { hinge.rotation.y = -1.9 * ease.outBack(k); } },
    { // 작은 옥수수 봉지가 데굴데굴
      enter() {
        bag.visible = true;
        bag.scale.setScalar(0.5);
        bag.position.copy(BAG_IN);
        bag.rotation.set(0, 0, 0);
      },
      dur: 1.2,
      update(dt, k) {
        const e = ease.outCubic(k);
        bag.position.lerpVectors(BAG_IN, BAG_OUT, e);
        bag.position.y = Math.abs(Math.sin(e * Math.PI * 2)) * 0.2;
        bag.rotation.x = e * Math.PI * 2;
        const b = Math.floor(e * 4 + 0.5);
        if (b > bumps) { bumps = b; sfx.bump(0.18); }
      },
      exit() {
        bag.position.copy(BAG_OUT);
        bag.rotation.set(0, 0.3, 0);
      },
    },
    { // "자, 일해라." + [어… 네…] 버튼
      enter() {
        kingRig.point = 0;
        kingRig.lookYaw = 0;
        kingSay(T.introWork, { hold: null, keep: true });
      },
      update() {
        if (!btnShown && !kingBubble.typing) {
          btnShown = true;
          game.introWaiting = true;
          document.body.classList.remove('cinema');
          ui.bottom.classList.remove('hide');
          ui.fire.classList.add('plain');
          setFire(T.introButton, true);
        }
      },
      until: () => btnShown && !game.introWaiting,
    },
  ], () => {
    save.introSeen = true;
    writeSave();
    kingBubble.clear();
    endCinema();
    game.bagFrom = bag.position.clone();
    startRound();
  });
}

// ---------------- 막말 연출: 신화 = 엄마 ----------------
function playMythCry(line, done) {
  game.cine = new Sequence([
    {
      enter() {
        game.dimUntil = game.realT + 3.6;
        game.spotParrot = true;
        kingRig.cry = 1;
        kingRig.lookYaw = -0.6;
        sfx.wail();
        kingSay(line, { hold: 1.4, big: true });
      },
      dur: 3.4,
      update(dt) {
        if (Math.random() < dt * 16) {
          const e = kingRig.u.eyes[Math.random() < 0.5 ? 0 : 1];
          sparkles.burst(e.getWorldPosition(tmpB), '#8fd0ff', 1, 1.0, 0.7);
        }
      },
    },
    { enter() { kingRig.cry = 0; kingRig.lookYaw = 0; game.spotParrot = false; }, dur: 0.4 },
  ], () => { game.cine = null; done && done(); });
}

// ---------------- 판 끝: 못 터진 알 먹기 → 휘파람 → 행성 건설 ----------------
function returnCamera(dur = 1.2) {
  if (game.camLift <= 0.001 || game.cine) return;
  game.liftAnim = { from: game.camLift, to: 0, t: 0, dur };
}

// 팬 가장자리 중 앵무새 집 쪽 지점
function panRimSpot() {
  const d = new THREE.Vector3(PARROT_HOME.x - PAN.x, 0, PARROT_HOME.z - PAN.z).normalize();
  return new THREE.Vector3(PAN.x, PAN.rimY - 0.04, PAN.z).addScaledVector(d, PAN.innerRimR + 0.12);
}
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// 깡충깡충: 작은 점프 여러 번
function hopSteps(to, hops = 3) {
  const out = [];
  const from = new THREE.Vector3();
  for (let h = 1; h <= hops; h++) {
    const k = h / hops;
    out.push({
      dur: 0.3,
      enter() {
        if (h === 1) from.copy(king.position);
        this.a = king.position.clone();
        this.b = from.clone().lerp(typeof to === 'function' ? to() : to, k);
        this.y0 = king.rotation.y;
        this.y1 = yawTo(this.a, this.b);
        kingRig.flap = 0.15;
        kingRig.land(-0.4); // 웅크렸다가
      },
      update(dt, kk) {
        king.position.lerpVectors(this.a, this.b, kk);
        king.position.y += Math.sin(kk * Math.PI) * 0.3;
        king.rotation.y = lerpAngle(this.y0, this.y1, Math.min(1, kk * 3));
      },
      exit() {
        king.position.copy(this.b);
        kingRig.flap = 0;
        kingRig.land(0.5);
        sfx.bump(0.12);
      },
    });
  }
  return out;
}

function eatSteps() {
  const T = STORY_TEXT.eat;
  const left = [];
  for (let i = 0; i < N; i++) if (corn.state[i] === ST.KERNEL) left.push(i);
  const rim = panRimSpot();
  const steps = [];
  if (!left.length) {
    // 못 터진 알이 없으면: 팬을 쳐다보다가 "…없네."
    steps.push({
      enter() { kingRig.lookYaw = THREE.MathUtils.clamp(lerpAngle(0, yawTo(king.position, PAN) - king.rotation.y, 1), -0.9, 0.9); kingRig.peck = 0.3; },
      dur: 1.0,
    });
    steps.push({ enter() { kingRig.peck = 0; kingSay(T.none, { hold: 1.0 }); }, until: () => !kingBubble.active });
    steps.push({ enter() { kingRig.lookYaw = 0; }, dur: 0.2 });
    return steps;
  }
  // 가까운 것부터
  left.sort((a, b) => corn.position(a, tmpV).distanceToSquared(rim) - corn.position(b, tmpB).distanceToSquared(rim));
  const pecks = left.slice(0, CONFIG.EAT_PECK_MAX);
  const rest = left.slice(CONFIG.EAT_PECK_MAX);
  steps.push(...hopSteps(rim, 3));
  steps.push({ enter() { king.rotation.y = yawTo(king.position, PAN); kingRig.lookYaw = 0; }, dur: 0.15 });
  const from = new THREE.Vector3();
  for (const i of pecks) {
    steps.push({ // 콕! 까득
      dur: CONFIG.EAT_PECK_TIME,
      enter() {
        corn.position(i, from);
        corn.state[i] = ST.HELD;
        corn.heldScale[i] = 1;
        kingRig.peck = 1;
      },
      update(dt, k) {
        const e = Math.min(1, k * 1.8);
        kingRig.beakWorld(tmpB);
        corn.pos.set([from.x + (tmpB.x - from.x) * e, from.y + (tmpB.y - from.y) * e + Math.sin(e * Math.PI) * 0.12, from.z + (tmpB.z - from.z) * e], i * 3);
        corn.heldScale[i] = 1 - 0.6 * e;
        if (k > 0.6) kingRig.peck = 0;
      },
      exit() { corn.state[i] = ST.NONE; sfx.nom(); },
    });
  }
  if (rest.length) {
    const froms = rest.map((i) => corn.position(i, new THREE.Vector3()));
    steps.push({ // 나머지는 한 번에 쓸어 먹기
      dur: 0.8,
      enter() {
        rest.forEach((i) => { corn.state[i] = ST.HELD; corn.heldScale[i] = 1; });
        kingRig.peck = 1;
        sfx.whoosh(0.5, 0.15);
      },
      update(dt, k) {
        kingRig.lookYaw = Math.sin(k * Math.PI * 2) * 0.5;
        kingRig.beakWorld(tmpB);
        rest.forEach((i, n) => {
          const e = THREE.MathUtils.clamp((k - (n / rest.length) * 0.45) / 0.45, 0, 1);
          const f = froms[n];
          corn.pos.set([f.x + (tmpB.x - f.x) * e, f.y + (tmpB.y - f.y) * e, f.z + (tmpB.z - f.z) * e], i * 3);
          corn.heldScale[i] = 1 - 0.7 * e;
          if (e >= 1 && corn.state[i] === ST.HELD) { corn.state[i] = ST.NONE; if (n % 3 === 0) sfx.nom(); }
        });
      },
      exit() { rest.forEach((i) => { corn.state[i] = ST.NONE; }); kingRig.peck = 0; kingRig.lookYaw = 0; sfx.crunch(); },
    });
  }
  // 찡그리며 한마디
  steps.push({
    enter() {
      kingRig.grimace = 1;
      kingRig.lookYaw = -0.5;
      kingSay(left.length >= CONFIG.EAT_MANY ? T.many : pick(T.lines), { hold: 1.1 });
    },
    until: () => !kingBubble.active,
  });
  steps.push({ enter() { kingRig.grimace = 0; kingRig.lookYaw = 0; }, dur: 0.2 });
  steps.push(...hopSteps(PARROT_HOME, 3));
  steps.push({ enter() { king.rotation.y = PARROT_HOME_YAW; }, dur: 0.1 });
  return steps;
}

// 팝콘 행성: 저장된 크기와 주민으로 다시 만든다
const P_DIR = new THREE.Vector3();
function restorePlanet() {
  const P = win.planet;
  if (!save.planet.size) save.planet.size = planetSizeFor(save.earned);
  P.setSize(save.planet.size);
  for (const [g, x, y, z] of save.planet.res) P.addResident(P_DIR.set(x, y, z), GRADES[g].color, GRADES[g].glow);
  if (save.ended) P.bite();
}

function harvestSteps() {
  const P = win.planet;
  const pops = [];
  for (let i = 0; i < N; i++) if (corn.state[i] === ST.POP) pops.push(i);
  pops.sort((a, b) => corn.grade[a] - corn.grade[b]);       // 등급 낮은 것부터
  const n = pops.length;
  const gap = n > 1 ? Math.min(CONFIG.HARVEST_GAP, (CONFIG.HARVEST_TOTAL_MAX - CONFIG.HARVEST_FLY_TIME) / (n - 1)) : 0;
  const size0 = P.size;
  const size1 = Math.max(size0, planetSizeFor(save.earned + game.res.earned));
  const center = new THREE.Vector3();
  const flights = [];
  let t = 0, stuck = 0;
  return [
    { // 휘파람
      enter() { kingRig.whistle = 1; sfx.whistle(); },
      dur: 0.6,
      exit() { kingRig.whistle = 0; },
    },
    { // 카메라가 창문 쪽으로
      enter() { this.from = game.camLift; game.liftAnim = null; game.nightTarget = 0.5; },
      dur: CONFIG.HARVEST_LIFT_TIME,
      update(dt, k) { game.camLift = this.from + (1 - this.from) * ease.inOut(k); },
    },
    { // 팝콘이 하나씩 떠올라 행성으로
      enter() {
        t = 0;
        pops.forEach((i, k) => flights.push({ i, g: corn.grade[i], start: k * gap, from: new THREE.Vector3(), ctrl: new THREE.Vector3(), dir: new THREE.Vector3(), on: false, done: false }));
      },
      update(dt) {
        t += dt;
        win.group.updateMatrixWorld();
        P.wob.getWorldPosition(center);
        for (const f of flights) {
          if (f.done || t < f.start) continue;
          const i = f.i;
          if (!f.on) {
            f.on = true;
            corn.position(i, f.from);
            corn.state[i] = ST.FLY;
            corn.heldScale[i] = 1;
            // 행성 표면에서 붙을 방향 (카메라 쪽 반구로)
            f.dir.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() * 0.8 + 0.5).normalize();
            f.ctrl.copy(f.from).lerp(center, 0.45);
            f.ctrl.y += 2.2 + Math.random() * 0.8;
            f.ctrl.x += (Math.random() - 0.5) * 1.2;
          }
          const k = Math.min(1, (t - f.start) / CONFIG.HARVEST_FLY_TIME);
          const e = k < 0.2 ? (k / 0.2) * 0.12 : 0.12 + 0.88 * ease.inOut((k - 0.2) / 0.8); // 살짝 떠오른 뒤 휙
          const target = tmpH.copy(center).addScaledVector(f.dir, P.radius);
          const u = 1 - e;
          const x = u * u * f.from.x + 2 * u * e * f.ctrl.x + e * e * target.x;
          const y = u * u * f.from.y + 2 * u * e * f.ctrl.y + e * e * target.y + (k < 0.2 ? (k / 0.2) * 0.25 : 0);
          const z = u * u * f.from.z + 2 * u * e * f.ctrl.z + e * e * target.z;
          corn.pos.set([x, y, z], i * 3);
          corn.heldScale[i] = 1 - 0.7 * e;
          corn.quat[i].multiply(tmpQ.setFromAxisAngle(tmpV.set(0, 1, 0), dt * 6));
          if (f.g >= RARE && Math.random() < dt * 40) sparkles.burst(tmpB.set(x, y, z), GRADES[f.g].glow, 1, 0.25, 0.55); // 등급 색 꼬리
          if (k >= 1) {
            f.done = true;
            corn.state[i] = ST.NONE;
            stuck++;
            P.setSize(size0 + (size1 - size0) * (stuck / n));
            P.bump(f.g >= RARE ? 1.6 : 0.6);
            sfx.stick(1 + Math.min(f.g, 3) * 0.12 + Math.random() * 0.08, f.g >= RARE ? 0.18 : 0.1);
            if (f.g >= RARE) {
              // 행성 표면에 주민으로 남는다 (자전 좌표로 바꿔 저장)
              P.spin.updateMatrixWorld();
              const local = P.spin.worldToLocal(target.clone()).normalize();
              P.addResident(local, GRADES[f.g].color, GRADES[f.g].glow);
              save.planet.res.push([f.g, +local.x.toFixed(3), +local.y.toFixed(3), +local.z.toFixed(3)]);
              if (save.planet.res.length > CONFIG.PLANET_RESIDENTS_MAX) save.planet.res.shift();
              sparkles.burst(target.clone(), GRADES[f.g].glow, 8, 0.8, 0.6);
            }
          }
        }
      },
      until: () => stuck >= n && t >= (n ? (n - 1) * gap + CONFIG.HARVEST_FLY_TIME : 0) + 0.35,
      exit() {
        P.setSize(size1);
        save.planet.size = size1;
        writeSave();
      },
    },
  ];
}

function startHarvest() {
  setState('harvest');
  setFire('수확 중…', false);
  tallyRound();
  game.scorchT = 0; // 남은 알이 그을린 색으로
  game.cine = new Sequence([...eatSteps(), ...harvestSteps()], () => {
    game.cine = null;
    showResult();
  });
}
const tmpQ = new THREE.Quaternion();

// ---------------- 엔딩: 해바라기씨 50,000 ----------------
function startEnding() {
  const T = STORY_TEXT;
  game.endingPending = false;
  save.ended = true;
  writeSave();
  ui.result.classList.remove('show');
  kingBubble.clear();
  document.body.classList.add('cinema');
  const P = win.planet;
  P.whole();
  game.liftAnim = null;
  const lift0 = game.camLift;
  const planetWorld = () => { win.group.updateMatrixWorld(); return P.wob.getWorldPosition(new THREE.Vector3()); };
  const biteSpot = () => planetWorld().add(new THREE.Vector3(0.72, -0.98, 0.45));
  game.cine = new Sequence([
    { enter() { game.nightTarget = 1; }, dur: 1.8, update: (dt, k) => { game.camLift = lift0 + (1 - lift0) * ease.inOut(k); } },
    flyStep(PARROT_PERCH, 1.0, { arc: 1.2, yaw: 0.2, land: true }),
    { // 다 자란 팝콘 행성이 창밖 밤하늘에서 반짝이며 둥실 떠오른다
      enter() {
        P.setSize(CONFIG.PLANET_MAX);
        sfx.rise();
        this.y0 = P.group.position.y;
      },
      dur: 2.8,
      update(dt, k) {
        P.group.position.y = this.y0 + Math.sin(k * Math.PI) * 0.12;
        if (Math.random() < dt * 4) P.bump(0.8);
        if (Math.random() < dt * 12) sparkles.burst(planetWorld(), '#ffe7a0', 2, 0.9, 0.8);
      },
    },
    { enter: () => { sfx.squawk(1.2); kingSay(T.ending.back, { hold: 1.8 }); }, until: () => !kingBubble.active },
    flyStep(biteSpot, 0.8, { arc: 0.3, yaw: Math.atan2(-0.72, -0.45), hover: true }),
    { enter() { P.spin.rotation.y = 0; kingRig.peck = 1; }, dur: 0.3 },
    { // 앙!
      enter() {
        sfx.crunch();
        P.bite();
        P.bump(2);
        kingRig.peck = 0;
        game.shake = Math.max(game.shake, 0.12);
        sparkles.burst(planetWorld().add(new THREE.Vector3(0.25, 0, 0.1)), '#f7f1e3', 26, 1.6, 0.9);
        game.chew = true;
      },
      dur: 1.0,
      exit() { game.chew = false; },
    },
    flyStep(PARROT_PERCH, 0.7, { arc: 0.4, yaw: 0.2, land: true }),
    { enter: () => kingSay(T.ending.again, { hold: 1.6 }), until: () => !kingBubble.active },
    { dur: 1.4, update: (dt, k) => { game.camLift = 1 - ease.inOut(k); } },
    flyStep(PARROT_HOME, 0.9, { arc: 0.8, yaw: PARROT_HOME_YAW, land: true }),
  ], () => {
    endCinema();
    game.nightTarget = 0;
    updateRebuild();
    ui.result.classList.add('show');
    sfx.paper();
  });
}

// ---------------- 왕실 주민등록부 ----------------
let regTimer = 0;
function renderRegistry(fresh) {
  ui.regList.innerHTML = GRADES.map((g, k) => {
    const seen = save.reg[k];
    const dot = g.rainbow ? 'class="dot rainbow"' : `class="dot" style="background:${g.color}"`;
    return `<li class="${seen ? '' : 'unknown'} ${k === fresh ? 'fresh' : ''}"><span ${dot}></span>`
      + `<span class="g">${g.name}</span><span class="who">${seen ? STORY_TEXT.residents[k] : STORY_TEXT.unknownResident}</span>`
      + `${k === fresh ? `<span class="stamp">${STORY_TEXT.freshStamp}</span>` : ''}</li>`;
  }).join('');
}
function openRegistry(fresh, auto) {
  renderRegistry(fresh);
  ui.registry.classList.add('show');
  ui.regBtn.classList.remove('new');
  sfx.paper();
  if (fresh >= 0) setTimeout(() => sfx.ting(1.2), 380);
  clearTimeout(regTimer);
  if (auto) regTimer = setTimeout(closeRegistry, 4200);
}
function closeRegistry() {
  clearTimeout(regTimer);
  ui.registry.classList.remove('show');
}
ui.registry.addEventListener('click', (e) => { if (e.target === ui.registry) closeRegistry(); });

function registerResident(g) {
  const isNew = !save.reg[g];
  if (isNew) { save.reg[g] = 1; writeSave(); }
  if (g < RARE) return;
  if (!save.regIntro) {
    // 3판부터: 첫 레어 이상이 나오면 주민등록부 첫 소개
    if (save.rounds >= 2) {
      save.regIntro = true;
      writeSave();
      ui.regBtn.classList.remove('hidden');
      openRegistry(g, true);
      kingSay(STORY_TEXT.tutorial.firstRare, { hold: 2.4 });
    }
  } else if (isNew) {
    openRegistry(g, true);
    kingSay(pick(STORY_TEXT.newResident), { hold: 1.8 });
  }
}

// ---------------- 팝콘 행성 재건율 ----------------
function updateRebuild() {
  if (save.ended) {
    ui.rebuildText.textContent = STORY_TEXT.rebuildDone;
    ui.rebuildFill.style.width = '100%';
    ui.rebuild.classList.add('done');
    return;
  }
  const p = Math.min(100, (save.earned / CONFIG.GOAL_SEEDS) * 100);
  const txt = p >= 10 ? String(Math.floor(p)) : p >= 1 ? (Math.floor(p * 10) / 10).toFixed(1) : (Math.floor(p * 100) / 100).toFixed(2);
  ui.rebuildText.textContent = STORY_TEXT.rebuild(txt);
  ui.rebuildFill.style.width = `${p}%`;
}

// ---------------- 매 프레임: 앵무새, 말풍선, 소품 ----------------
function updateStory(realDt) {
  kingBubble.update(realDt);
  keeperBubble.update(realDt);
  kingRig.talking = kingBubble.typing || !!game.chew;
  // 집에 서 있을 때: 요리 중엔 팬을 지켜보고, 긴 연쇄엔 들썩
  if (!game.cine && king.position.distanceToSquared(PARROT_HOME) < 0.01) {
    if (game.state === 'heating' || game.state === 'ready' || game.state === 'lighting') {
      const want = Math.atan2(PAN.x - king.position.x, PAN.z - king.position.z) - king.rotation.y;
      kingRig.lookYaw = THREE.MathUtils.clamp(lerpAngle(0, want, 1), -0.9, 0.9);
    } else {
      kingRig.lookYaw = Math.sin(game.realT * 0.4) * 0.25;
    }
    kingRig.flap = game.state === 'heating' && game.combo >= 10 ? 0.25 : 0;
  }
  kingRig.update(realDt);
  // 상점 주인
  if (ui.shop.classList.contains('show')) {
    game.keeperIn = Math.min(1, game.keeperIn + realDt / 0.45);
    keeper.position.y = -1.3 * (1 - ease.outBack(game.keeperIn));
    keeperRig.talking = keeperBubble.typing;
    keeperRig.update(realDt);
  }
  // 부리에 문 알
  if (game.held >= 0) {
    kingRig.beakWorld(tmpB);
    corn.pos.set([tmpB.x, tmpB.y - 0.03, tmpB.z], game.held * 3);
  }
  // 찬장 문 닫기
  if (game.doorT >= 0) {
    const h = cupboard.userData.hinge;
    h.rotation.y += (0 - h.rotation.y) * Math.min(1, realDt * 7);
    if (Math.abs(h.rotation.y) < 0.01) { h.rotation.y = 0; game.doorT = -1; sfx.tick(0.2); }
  }
  win.update(realDt, game.realT);
  // 카메라 복귀 (연출이 카메라를 쥐고 있지 않을 때)
  if (game.liftAnim && !game.cine) {
    const A = game.liftAnim;
    A.t += realDt;
    const k = Math.min(1, A.t / A.dur);
    game.camLift = A.from + (A.to - A.from) * ease.inOut(k);
    if (k >= 1) { game.liftAnim = null; game.nightTarget = 0; }
  }
  game.night += (game.nightTarget - game.night) * Math.min(1, realDt * 1.5);
}

// 상점 메모 위 칸에 꼬꼬마 4세를 그린다 (같은 캔버스, 그 영역만)
function renderKeeper() {
  if (!ui.shop.classList.contains('show')) return;
  const r = ui.keeperSlot.getBoundingClientRect();
  if (r.width < 10 || r.height < 10) return;
  const vh = r.height, vw = Math.min(r.width * 0.55, vh * 1.25);
  const x = r.left + r.width * 0.04, y = window.innerHeight - r.bottom;
  keeperCam.aspect = vw / vh;
  keeperCam.updateProjectionMatrix();
  renderer.autoClear = false;
  renderer.setScissorTest(true);
  renderer.setScissor(x, y, vw, vh);
  renderer.setViewport(x, y, vw, vh);
  renderer.clearDepth();
  renderer.render(keeperScene, keeperCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  renderer.autoClear = true;
}

// ---------------- 연출 업데이트 ----------------
const ease = {
  outCubic: (k) => 1 - Math.pow(1 - k, 3),
  inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  outBack: (k) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2),
};
const BAG_PIVOT = new THREE.Vector3(0.95, 2.45, -0.25);
const BAG_START = new THREE.Vector3(1.6, 8.5, -3.2);
const BAG_TILT = 2.0;
const mouthLocal = new THREE.Vector3();
const bagOff = new THREE.Vector3();
// 쏟는 동안 봉지가 팬 위를 천천히 훑고 지나간다
function pourOffset(t) {
  const k = THREE.MathUtils.clamp((t - 2.0) / 1.4, 0, 1);
  return bagOff.set(-0.3 + 0.8 * k, 0, Math.sin(k * Math.PI * 2.2) * 0.42);
}

function updateBag(dt) {
  const t = game.stateT;
  const H = bag.userData.height;
  if (t < 1.4) {
    const k = ease.outCubic(t / 1.4);
    if (game.bagFrom) {
      // 인트로에서 굴러 나온 작은 봉지가 폴짝 날아와 커진다
      bag.position.lerpVectors(game.bagFrom, BAG_PIVOT, k);
      bag.position.y += Math.sin(k * Math.PI) * 1.2;
      bag.scale.setScalar(0.5 + 0.5 * k);
    } else {
      bag.position.lerpVectors(BAG_START, BAG_PIVOT, k);
    }
    bag.rotation.set(0, 0.3 * (1 - k), Math.sin(t * 5) * 0.06 * (1 - k));
  } else if (t < 2.0) {
    const k = ease.inOut((t - 1.4) / 0.6);
    bag.position.copy(BAG_PIVOT).addScaledVector(pourOffset(2.0), k);
    bag.rotation.set(0, 0, BAG_TILT * k);
  } else if (t < 3.4) {
    // 와르르 쏟기
    bag.position.copy(BAG_PIVOT).add(pourOffset(t));
    bag.rotation.set(0, 0, BAG_TILT + Math.sin(t * 22) * 0.05);
    const want = Math.min(game.kernelCount, Math.floor(((t - 2.0) / 1.2) * game.kernelCount));
    if (game.spawned === 0) sfx.rustle();
    while (game.spawned < want) {
      bag.updateMatrixWorld();
      const m = bag.localToWorld(mouthLocal.set((Math.random() - 0.5) * 0.5, H + 0.02, (Math.random() - 0.5) * 0.3));
      const dir = new THREE.Vector3(-Math.sin(bag.rotation.z), Math.cos(bag.rotation.z), 0);
      const v = dir.multiplyScalar(0.8 + Math.random() * 0.6);
      v.multiplyScalar(0.6);
      v.x += (Math.random() - 0.5) * 0.9;
      v.z += (Math.random() - 0.5) * 0.9;
      corn.spawn(game.spawned, m, v, Math.random() < stats.dudChance);
      if (game.spawned % Math.ceil(game.kernelCount / 13) === 0) sfx.tick(0.12);
      game.spawned++;
    }
  } else if (t < 3.9) {
    const k = ease.inOut((t - 3.4) / 0.5);
    bag.position.copy(BAG_PIVOT).add(pourOffset(t));
    bag.rotation.set(0, 0, BAG_TILT * (1 - k));
  } else if (t < 5.0) {
    const k = ease.inOut((t - 3.9) / 1.1);
    bag.position.copy(BAG_PIVOT).add(pourOffset(t)).lerp(BAG_START, k);
    bag.rotation.set(0, -0.3 * k, 0);
  } else {
    bag.visible = false;
    bag.scale.setScalar(1);
    game.bagFrom = null;
    setState('settle');
  }
}

function updateLighterKnob(dt) {
  const L = K.lighter;
  if (game.lighterT >= 0) {
    game.lighterT += dt;
    const t = game.lighterT;
    if (t < 0.55) {
      const k = t / 0.55;
      L.position.y = Math.sin(k * Math.PI) * 0.28;
      L.rotation.z = Math.sin(k * Math.PI * 2) * 0.25;
      L.rotation.x = Math.sin(k * Math.PI) * 0.12;
      if (t - dt < 0.18 && t >= 0.18) {
        sfx.click();
        L.updateMatrixWorld();
        const tip = L.localToWorld(L.userData.tip.clone());
        sparkles.burst(tip, '#ffcf7a', 12, 1.2, 0.35);
      }
    } else {
      L.position.y = 0;
      L.rotation.z = 0;
      L.rotation.x = 0;
      game.lighterT = -1;
    }
  }
  // 앞 왼쪽 손잡이가 혼자 돌아간다
  if (game.knobT >= 0) {
    game.knobT += dt;
    const k = THREE.MathUtils.clamp((game.knobT - 0.2) / 0.45, 0, 1);
    const a = (Math.PI / 2) * ease.outBack(k);
    K.knobs[0].userData.turn.rotation.y = game.knobDir > 0 ? a : Math.PI / 2 - (Math.PI / 2) * ease.outCubic(k);
    K.knobs[0].position.y = Math.sin(k * Math.PI) * 0.04;
    if (k >= 1) game.knobT = -1;
  }
}

function updateGlows(dt) {
  const p = tmpV;
  for (let i = 0; i < N; i++) {
    const w = game.warnGlow[i];
    if (w) {
      w.userData.t += dt;
      corn.position(i, p);
      w.position.copy(p);
      const k = Math.min(1, w.userData.t / 0.5);
      const s = 0.18 + 0.32 * k + Math.sin(game.realT * 40) * 0.03;
      w.scale.set(s, s, s);
      w.material.opacity = 0.55 + 0.4 * k;
      if (w.userData.rainbow) w.material.color.setHSL((game.realT * 1.5) % 1, 0.8, 0.65);
      corn.shake[i] = 0.012 + 0.03 * k;
    }
    const h = game.halos[i];
    if (h) {
      h.userData.t += dt;
      if (corn.state[i] !== ST.POP) { glows.release(h); game.halos[i] = null; continue; }
      corn.position(i, p);
      h.position.copy(p);
      const intro = Math.min(1, h.userData.t / 0.3);
      const s = h.userData.size * (0.8 + 0.2 * Math.sin(game.realT * 3 + i)) * (0.5 + intro * 0.5) + (1 - intro) * 0.6;
      h.scale.set(s, s, s);
      h.material.opacity = 0.55 + (1 - intro) * 0.45;
      if (h.userData.rainbow) {
        const c = h.material.color.setHSL((game.realT * 0.6 + i * 0.1) % 1, 0.75, 0.68);
        tmpC.setHSL((game.realT * 0.6) % 1, 0.55, 0.82);
        corn.setColor(i, tmpC);
        if (Math.random() < dt * 8) sparkles.burst(p, c, 1, 0.6, 0.6);
      }
    }
  }
}

function updateLighting(dt) {
  const dimming = game.realT < game.dimUntil;
  const f = dimming ? 0.12 : 1;
  const k = Math.min(1, dt * (dimming ? 8 : 3));
  // 밤(인트로/엔딩): 조금 어둡게, 그래도 부엌은 따뜻하게
  hemi.intensity += (BASE_LIGHT.hemi * f * (1 - 0.3 * game.night) - hemi.intensity) * k;
  sun.intensity += (BASE_LIGHT.sun * f * (1 - 0.45 * game.night) - sun.intensity) * k;
  const spotOn = dimming && (game.mythIdx >= 0 || game.spotParrot);
  spot.intensity += ((spotOn ? (game.spotParrot ? 26 : 90) : 0) - spot.intensity) * k;
  if (game.spotParrot) {
    kingRig.headWorld(spot.target.position);
    spot.position.copy(spot.target.position).add(tmpV.set(0.5, 4.5, 1.6));
  } else if (game.mythIdx >= 0) {
    corn.position(game.mythIdx, spot.target.position);
    spot.position.copy(spot.target.position).add(tmpV.set(-0.8, 4.5, 1.5));
  }
}

// 연쇄가 길어지면 카메라가 팬 쪽으로 다가가고, 끝나면 부드럽게 돌아온다
function updateZoom(dt) {
  if (game.zoomRetT >= 0) {
    game.zoomRetT += dt;
    const k = Math.min(1, game.zoomRetT / CONFIG.ZOOM_RETURN);
    game.zoom = game.zoomFrom * (1 - ease.inOut(k));
    if (k >= 1) game.zoomRetT = -1;
  } else {
    game.zoom += (game.zoomTarget - game.zoom) * Math.min(1, dt * 18);
  }
}

// ---------------- 메인 루프 ----------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.realT += realDt;
  // 전설 등급 슬로모션 (0.6초)
  const targetScale = game.realT < game.slowUntil ? 0.22 : 1;
  game.timeScale += (targetScale - game.timeScale) * Math.min(1, realDt * 14);
  let dt = realDt * game.timeScale;
  // 히트스톱: 터지는 순간 게임 시간을 잠깐 멈춘다
  if (game.hitstop > 0) { game.hitstop -= realDt; dt = 0; }
  game.t += dt;
  game.stateT += dt;

  switch (game.state) {
    case 'pour':
      updateBag(dt);
      break;
    case 'settle':
      // 팬이 스스로 살짝 흔들려 알을 고르게 편다
      if (game.stateT - dt <= 0.05 && game.stateT > 0.05) corn.spread();
      K.pan.rotation.z = Math.sin(game.stateT * 26) * 0.02 * Math.max(0, 1 - game.stateT / 0.7);
      K.pan.position.x = Math.sin(game.stateT * 26) * 0.03 * Math.max(0, 1 - game.stateT / 0.7);
      if (game.stateT > 1.2) {
        K.pan.rotation.z = 0;
        K.pan.position.x = 0;
        setState('ready');
        setFire('불 켜기', true);
        if (tutorialRound()) kingSay(STORY_TEXT.tutorial.round1Start, { hold: 3 });
      }
      break;
    case 'lighting':
      if (!game.ignited && game.stateT > 0.6) {
        game.ignited = true;
        K.flames.target = 1;
        sfx.ignite();
        game.fireOn = true;
        game.fireStart = game.t;
        game.heatStart = game.t + 1.5;
        game.nextIgnite = game.t + CONFIG.FIRST_IGNITE;
        game.lastEvent = game.t;
        setState('heating');
        setFire('지글지글…', false);
      }
      break;
    case 'heating': {
      // 불 제한 시간(stats.fireDuration): 마지막 FIRE_FADE 초 동안 불꽃이 점점 작아지고, 끝나면 꺼진다
      if (game.fireOn) {
        const remain = game.fireStart + stats.fireDuration - game.t;
        if (remain <= 0) turnOff();
        else K.flames.target = Math.min(1, remain / CONFIG.FIRE_FADE);
      }
      // 자연 점화와 박자 (대기열 맨 앞 한 알씩)
      updateBeats(dt);
      // 불이 꺼지고 예약된 연쇄까지 모두 끝나면 결과로
      if (!game.fireOn && !game.front && game.chainQueue.length === 0 && game.pongAt < 0) {
        setState('cooling');
      }
      break;
    }
    case 'cooling':
      if (game.stateT > 0.6) startHarvest();
      break;
  }

  if (game.cine) game.cine.update(realDt);
  updateStory(realDt);
  updateLighterKnob(dt);
  updateUpgradeAnims(realDt);
  updatePayout(realDt);
  updateFlames(K.flames, dt, game.realT);
  corn.step(dt, game.fireOn && game.t > game.heatStart - 1);
  if (game.scorchT >= 0) {
    game.scorchT = Math.min(1, game.scorchT + dt / 0.8);
    corn.scorch(game.scorchT);
    if (game.scorchT >= 1) game.scorchT = -1;
  }
  corn.writeMatrices(game.t);
  sparkles.update(dt);
  beams.update(dt);
  updateGlows(dt);
  updateLighting(realDt);

  // 화면 흔들림
  game.shake *= Math.pow(0.02, realDt);
  updateZoom(realDt);
  // 평소 시점 ↔ 창문 올려다보는 시점(인트로/엔딩)
  camPos.lerpVectors(camBase, liftPos, game.camLift);
  camLook.lerpVectors(camTarget, LIFT_TARGET, game.camLift);
  camera.position.copy(camPos).sub(camLook).multiplyScalar(1 - game.zoom).add(camLook);
  camera.lookAt(camLook);
  if (game.shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * game.shake;
    camera.position.y += (Math.random() - 0.5) * game.shake;
  }
  composer.render();
  renderKeeper();
  placeKingBubble();
}

// 저장된 업그레이드를 장면에 반영
applyUpgrades();
// 저장된 스토리 진행 상태
king.visible = save.introSeen;
if (save.introSeen) win.crack();          // 인트로에서 깨진 창문은 그대로
restorePlanet();                           // 저장된 팝콘 행성 (크기, 주민, 엔딩 뒤엔 반쪽)
if (save.regIntro) ui.regBtn.classList.remove('hidden');
updateRebuild();

// 셰이더를 미리 컴파일한 뒤 로딩 화면을 걷는다
renderer.compile(scene, camera);
document.getElementById('loading').classList.add('hide');
requestAnimationFrame(frame);

// 디버그 핸들
window.__game = {
  game, corn, sfx, K, showResult, save, stats, CONFIG, STORY_TEXT, applyUpgrades, setWallet, chainNote, beatInterval,
  king, kingRig, kingBubble, win, startEnding, playIntro, openRegistry, writeSave, updateRebuild, playMythCry, startHarvest,
};
