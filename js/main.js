// 팝콘 게임 프로토타입: 렌더러, 게임 흐름, UI
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildKitchen, makeBag, updateFlames, styleFlames, setPanSize, makeIgniter, PAN } from './kitchen.js';
import { Corn, N, ST } from './corn.js';
import { Sfx } from './audio.js';
import { Sparkles, GlowPool, Beams } from './fx.js';

// ================= 밸런스 설정: 숫자만 바꿔서 조절 =================
export const CONFIG = {
  // 업그레이드 0단계 기준값
  FIRE_DURATION: 8,           // 불이 켜져 있는 시간(초)
  FIRE_FADE: 1.5,             // 마지막에 불꽃이 줄어드는 시간(초)
  DUD_CHANCE: 0.15,           // 쏟을 때 알이 불발 알이 될 확률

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

  // 등급별 코인: 일반, 버터, 레어, 에픽, 전설, 신화
  COINS: [1, 3, 15, 60, 400, 5000],

  // 업그레이드. prices[i] 는 i 단계 → i+1 단계 가격
  upgrades: {
    fire: {
      label: '불',
      names: ['성냥', '라이터', '토치', '가스버너', '화염방사기'],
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
        { outer: 0x7a4cf0, inner: 0xf0c8ff, glow: 0xb080ff, size: 1.24, height: 1.4 },
      ],
    },
    pan: {
      label: '팬',
      names: ['작은 팬', '보통 팬', '큰 팬', '웍', '가마솥'],
      prices: [30, 120, 450, 1800],
      kernels: [60, 90, 130, 180, 250],    // 옥수수알 개수 (최대 250)
      scale: [0.86, 1.0, 1.14, 1.28, 1.42], // 팬 지름 배율
      depth: [0.92, 1.0, 1.08, 1.3, 1.6],   // 팬 깊이 배율
      color: [0x4a4440, 0x4a4440, 0x47413d, 0x3c3836, 0x2f2c2b],
    },
    corn: {
      label: '옥수수 품종',
      names: ['일반', '국산', '유기농', '황금 옥수수'],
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
const save = { coins: 0, fire: 0, pan: 0, corn: 0 };
const UP = CONFIG.upgrades;
const maxLevel = (key) => UP[key].names.length - 1;

function loadSave() {
  try {
    const d = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY) || 'null');
    if (d && typeof d === 'object') {
      save.coins = Math.max(0, Math.floor(Number(d.coins) || 0));
      for (const k of ['fire', 'pan', 'corn']) {
        save[k] = THREE.MathUtils.clamp(Math.floor(Number(d[k]) || 0), 0, maxLevel(k));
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
const stats = {};
function computeStats() {
  stats.fireDuration = CONFIG.FIRE_DURATION + UP.fire.durationPerLevel * save.fire;
  stats.igniteInterval = igniteInterval(save.fire);
  stats.dudChance = Math.max(0, CONFIG.DUD_CHANCE - UP.corn.dudPerLevel * save.corn);
  stats.rareMult = Math.pow(UP.corn.rareMultPerLevel, save.corn);
  stats.kernels = Math.min(N, UP.pan.kernels[save.pan]);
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
    if (f >= 1) finishPayout();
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
    return to == null ? `옥수수 ${U.kernels[from]}알` : `옥수수 ${U.kernels[from]}알 → ${U.kernels[to]}알 · 팬이 더 커져요`;
  }
  const dud = (l) => Math.max(0, CONFIG.DUD_CHANCE - U.dudPerLevel * l);
  const m = (l) => Math.pow(U.rareMultPerLevel, l);
  return to == null ? `불발 ${pct(dud(from))} · 레어 이상 ×${m(from).toFixed(2)}`
    : `불발 ${pct(dud(from))} → ${pct(dud(to))} · 레어 이상 ×${m(from).toFixed(2)} → ×${m(to).toFixed(2)}`;
}
function renderShop() {
  ui.shopCoins.textContent = fmt(save.coins);
  ui.shopList.innerHTML = ['fire', 'pan', 'corn'].map((key) => {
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
  sfx.paper();
}
function closeShop() {
  ui.shop.classList.remove('show');
  ui.result.classList.add('show');
  sfx.paper();
}
function buy(key) {
  const U = UP[key], lv = save[key];
  if (lv >= maxLevel(key)) return;
  const price = U.prices[lv];
  const row = ui.shopList.querySelector(`.item[data-key="${key}"]`);
  if (save.coins < price) {
    sfx.nope();
    if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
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
  setTimeout(startRound, 350);
});
ui.fire.addEventListener('click', () => {
  sfx.unlock();
  if (game.state === 'ready') lightFire();
});
ui.again.addEventListener('click', () => {
  sfx.unlock();
  if (game.state !== 'result') return;
  finishPayout();
  ui.result.classList.remove('show');
  clearPan();
});
ui.shopBtn.addEventListener('click', () => {
  sfx.unlock();
  if (game.state === 'result') openShop();
});
ui.shopClose.addEventListener('click', () => { sfx.unlock(); closeShop(); });
ui.shopList.addEventListener('click', (e) => {
  const b = e.target.closest('button.buy[data-key]');
  if (b) { sfx.unlock(); buy(b.dataset.key); }
});
ui.resetSave.addEventListener('click', () => {
  sfx.unlock();
  if (!confirm('저장된 코인과 업그레이드를 모두 지우고 처음부터 할까요?')) return;
  save.coins = 0; save.fire = 0; save.pan = 0; save.corn = 0;
  try { localStorage.removeItem(CONFIG.SAVE_KEY); } catch (e) { /* 무시 */ }
  writeSave();
  computeStats();
  setWallet(0, true);
  applyUpgrades();
  renderShop();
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
  game.kernelCount = stats.kernels;
  bag.visible = true;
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

function clearPan() {
  const bowlTop = K.bowl.position.clone().add(new THREE.Vector3(0, 0.2, 0));
  corn.startCollect(bowlTop);
  glows.clear();
  game.halos.fill(null);
  game.warnGlow.fill(null);
  setState('clearing');
  setFire('팬 비우는 중…', false);
  sfx.rustle();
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
    const g = roll();
    const bait = g === 0 && Math.random() < 0.03 / 0.7; // 전체의 약 3%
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
  if (!game.chainQueue.length) endChain();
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

function showResult() {
  let popped = 0, left = 0, duds = 0;
  for (let i = 0; i < N; i++) {
    if (corn.state[i] === ST.POP) popped++;
    else if (corn.state[i] === ST.KERNEL) { left++; if (corn.dud[i]) duds++; }
  }
  ui.list.innerHTML = GRADES.map((g, k) => {
    const n = game.counts[k];
    const dot = g.rainbow ? 'class="dot rainbow"' : `class="dot" style="background:${g.color}"`;
    return `<li class="${n ? '' : 'zero'}"><span ${dot}></span><span class="name">${g.name}</span>`
      + `<span class="cnt" data-k="${k}">0</span><span class="rate">×${CONFIG.COINS[k]}</span>`
      + `<b class="earn" data-k="${k}">0</b></li>`;
  }).join('');
  // 코인 정산: 바로 저장하고, 화면에서는 촤라락 올라가게
  const earned = game.counts.reduce((a, n, k) => a + n * CONFIG.COINS[k], 0);
  const before = save.coins;
  save.coins += earned;
  writeSave();
  startPayout(before, earned);
  ui.rChain.textContent = game.maxChain;
  ui.rPopped.textContent = popped;
  ui.rDud.textContent = left;
  ui.rDudInfo.textContent = `불발 알 ${duds}개 · 시간 안에 못 터진 알 ${left - duds}개`;
  game.scorchT = 0; // 불발 알이 그을린 색으로 서서히 바뀐다
  ui.result.classList.add('show');
  ui.shopBtn.disabled = false;
  sfx.paper();
  setState('result');
  setFire('다 됐어요!', false);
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
    bag.position.lerpVectors(BAG_START, BAG_PIVOT, k);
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
  hemi.intensity += (BASE_LIGHT.hemi * f - hemi.intensity) * k;
  sun.intensity += (BASE_LIGHT.sun * f - sun.intensity) * k;
  const spotOn = dimming && game.mythIdx >= 0;
  spot.intensity += ((spotOn ? 90 : 0) - spot.intensity) * k;
  if (game.mythIdx >= 0) {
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
      if (game.stateT > 1.2) showResult();
      break;
    case 'clearing':
      if (!corn.collecting && game.stateT > 0.5) startRound();
      break;
  }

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
  camera.position.copy(camBase).sub(camTarget).multiplyScalar(1 - game.zoom).add(camTarget);
  if (game.shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * game.shake;
    camera.position.y += (Math.random() - 0.5) * game.shake;
  }
  composer.render();
}

// 저장된 업그레이드를 장면에 반영
applyUpgrades();

// 셰이더를 미리 컴파일한 뒤 로딩 화면을 걷는다
renderer.compile(scene, camera);
document.getElementById('loading').classList.add('hide');
requestAnimationFrame(frame);

// 디버그 핸들
window.__game = { game, corn, sfx, K, showResult, save, stats, CONFIG, applyUpgrades, setWallet, chainNote, beatInterval };
