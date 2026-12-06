// 팝콘 게임 프로토타입: 렌더러, 게임 흐름, UI
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildKitchen, makeBag, updateFlames, PAN } from './kitchen.js';
import { Corn, N, ST } from './corn.js';
import { Sfx } from './audio.js';
import { Sparkles, GlowPool, Beams } from './fx.js';

// ---------------- 밸런스 상수 (업그레이드로 바꿀 수 있는 값) ----------------
export const FIRE_DURATION = 8;           // 불이 켜져 있는 시간(초). 마지막 1.5초 동안 불꽃이 줄어든다
export const DUD_CHANCE = 0.15;           // 쏟을 때 알이 불발 알이 될 확률
export const POP_CHANCE_PER_TICK = 0.05;  // 틱마다 각 알이 터질 확률
export const TICK_INTERVAL = 0.3;         // 터짐 판정 간격(초)
export const CHAIN_CHANCE = 0.35;         // 연쇄 반경 안의 알이 따라 터질 확률
const FIRE_FADE = 1.5;                    // 불꽃이 줄어드는 시간(초)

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

function rollGrade() {
  const r = Math.random();
  if (r < 0.0005) return MYTH;   // 0.05%
  if (r < 0.005) return LEGEND;  // 0.45%
  if (r < 0.03) return EPIC;     // 2.5%
  if (r < 0.10) return RARE;     // 7%
  if (r < 0.30) return 1;        // 버터 20%
  return 0;                      // 일반 70%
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
  return rollGrade();
}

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
const glows = new GlowPool(scene, 48);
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
  chain: $('chain'), chainNow: $('chainNow'), chainMax: $('chainMax'),
};
function setFire(text, enabled) {
  ui.fire.textContent = text;
  ui.fire.disabled = !enabled;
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
  ui.result.classList.remove('show');
  clearPan();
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
  heatStart: 0,
  fireStart: 0,
  fireOn: false,
  scorchT: -1,
  nextTick: 0,
  lastEvent: 0,
  scheduled: [],
  sched: new Uint8Array(N),
  counts: [0, 0, 0, 0, 0, 0],
  chainSize: [],
  curChain: -1,
  maxChain: 0,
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
  game.scheduled.length = 0;
  game.sched.fill(0);
  game.counts.fill(0);
  game.chainSize.length = 0;
  game.curChain = -1;
  game.maxChain = 0;
  game.spawned = 0;
  game.mythIdx = -1;
  updateChainUI(false);
}

function startRound() {
  resetRound();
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

// ---------------- 터짐 로직 ----------------
function schedule(i, at, depth, chain) {
  game.sched[i] = 1;
  game.scheduled.push({ i, at, depth, chain, phase: 'pre' });
}

const tmpV = new THREE.Vector3();
const tmpC = new THREE.Color();

function triggerKernel(e) {
  // 등급을 정하고, 레어 이상/낚시는 0.5초 예고
  const g = roll();
  const bait = g === 0 && Math.random() < 0.03 / 0.7; // 전체의 약 3%
  e.grade = g;
  e.bait = bait;
  if (g >= RARE || bait) {
    e.phase = 'warn';
    e.at = game.t + 0.5;
    corn.shake[e.i] = 0.02;
    const s = glows.get();
    if (s) {
      s.material.color.set(bait ? BAIT_COLOR : GRADES[g].glow);
      s.userData.t = 0;
      s.userData.rainbow = !!GRADES[g].rainbow && !bait;
      game.warnGlow[e.i] = s;
    }
    sfx.warn(bait ? 1.3 : 1 + (g - RARE) * 0.15);
    return false;
  }
  return true;
}

function popKernel(e) {
  const i = e.i;
  if (corn.state[i] !== ST.KERNEL) return;
  game.sched[i] = 2;
  const g = e.grade;
  const wg = game.warnGlow[i];
  if (wg) { glows.release(wg); game.warnGlow[i] = null; }

  const p = corn.position(i, new THREE.Vector3());
  tmpC.set(GRADES[g].color);
  corn.pop(i, g, tmpC);

  game.counts[g]++;
  game.lastEvent = game.t;
  game.chainSize[e.chain] = (game.chainSize[e.chain] || 0) + 1;
  game.curChain = e.chain;
  const size = game.chainSize[e.chain];
  if (size > game.maxChain) game.maxChain = size;
  updateChainUI(true);

  // 연쇄가 이어질수록 소리가 높아진다
  const pitch = 1 + Math.min(e.depth, 14) * 0.065;
  sfx.pop(pitch, g >= RARE ? 1 : 0.85);

  if (e.bait) {
    sfx.fizzle();
    sparkles.burst(p, '#8a7a60', 5, 0.8, 0.4);
  }
  switch (g) {
    case 1:
      sfx.sparkle();
      sparkles.burst(p, '#FFE7A0', 10, 1.4, 0.7);
      break;
    case RARE:
      sfx.ding();
      sparkles.burst(p, GRADES[g].glow, 14, 1.8, 0.9);
      addHalo(i, GRADES[g].glow, 0.55);
      break;
    case EPIC:
      sfx.chord();
      beams.spawn(new THREE.Vector3(p.x, PAN.floor, p.z), 0xa070ff, 6, 1.8);
      sparkles.burst(p, GRADES[g].glow, 20, 2, 1);
      addHalo(i, GRADES[g].glow, 0.7);
      break;
    case LEGEND:
      sfx.choir();
      game.slowUntil = game.realT + 0.6;
      game.shake = Math.max(game.shake, 0.12);
      sparkles.burst(p, GRADES[g].glow, 40, 2.6, 1.4);
      beams.spawn(new THREE.Vector3(p.x, PAN.floor, p.z), 0xffc23a, 5, 1.4);
      addHalo(i, GRADES[g].glow, 0.85);
      break;
    case MYTH:
      sfx.musicBox();
      game.dimUntil = game.realT + 1.5;
      game.mythIdx = i;
      sparkles.burst(p, '#ffffff', 50, 2.4, 1.6);
      addHalo(i, '#ffffff', 1.0, true);
      break;
  }

  // 연쇄: 반경 안의 알이 각각 CHAIN_CHANCE 확률로 0.15초 뒤 터진다 (불이 꺼진 뒤에는 새 연쇄 없음)
  if (!game.fireOn) return;
  const R2 = 0.14 * 0.14;
  for (let j = 0; j < N; j++) {
    if (corn.state[j] !== ST.KERNEL || game.sched[j] || corn.dud[j]) continue;
    const dx = corn.pos[j * 3] - p.x, dy = corn.pos[j * 3 + 1] - p.y, dz = corn.pos[j * 3 + 2] - p.z;
    if (dx * dx + dy * dy + dz * dz < R2 && Math.random() < CHAIN_CHANCE) {
      schedule(j, game.t + 0.15, e.depth + 1, e.chain);
    }
  }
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
  const now = game.curChain >= 0 ? game.chainSize[game.curChain] : 0;
  ui.chainNow.textContent = now > 1 ? `×${now}` : now;
  ui.chainMax.textContent = game.maxChain;
  if (bump && now > 1) {
    ui.chain.classList.add('bump');
    clearTimeout(chainBumpTimer);
    chainBumpTimer = setTimeout(() => ui.chain.classList.remove('bump'), 140);
  }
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
    return `<li class="${n ? '' : 'zero'}"><span ${dot}></span><span class="name">${g.name}</span><b>${n}</b></li>`;
  }).join('');
  ui.rChain.textContent = game.maxChain;
  ui.rPopped.textContent = popped;
  ui.rDud.textContent = left;
  ui.rDudInfo.textContent = `불발 알 ${duds}개 · 시간 안에 못 터진 알 ${left - duds}개`;
  game.scorchT = 0; // 불발 알이 그을린 색으로 서서히 바뀐다
  ui.result.classList.add('show');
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
    const want = Math.min(N, Math.floor(((t - 2.0) / 1.2) * N));
    if (game.spawned === 0) sfx.rustle();
    while (game.spawned < want) {
      bag.updateMatrixWorld();
      const m = bag.localToWorld(mouthLocal.set((Math.random() - 0.5) * 0.5, H + 0.02, (Math.random() - 0.5) * 0.3));
      const dir = new THREE.Vector3(-Math.sin(bag.rotation.z), Math.cos(bag.rotation.z), 0);
      const v = dir.multiplyScalar(0.8 + Math.random() * 0.6);
      v.multiplyScalar(0.6);
      v.x += (Math.random() - 0.5) * 0.9;
      v.z += (Math.random() - 0.5) * 0.9;
      corn.spawn(game.spawned, m, v, Math.random() < DUD_CHANCE);
      if (game.spawned % 6 === 0) sfx.tick(0.12);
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
  const dt = realDt * game.timeScale;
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
        game.nextTick = game.heatStart;
        game.lastEvent = game.heatStart;
        setState('heating');
        setFire('지글지글…', false);
      }
      break;
    case 'heating': {
      // 불 제한 시간: 마지막 FIRE_FADE 초 동안 불꽃이 점점 작아지고, 끝나면 꺼진다
      if (game.fireOn) {
        const remain = game.fireStart + FIRE_DURATION - game.t;
        if (remain <= 0) turnOff();
        else K.flames.target = Math.min(1, remain / FIRE_FADE);
      }
      // TICK_INTERVAL 마다 각 알이 POP_CHANCE_PER_TICK 확률로 터진다 (불이 켜져 있을 때만)
      if (game.fireOn && game.t >= game.nextTick) {
        game.nextTick += TICK_INTERVAL;
        for (let i = 0; i < N; i++) {
          if (corn.state[i] === ST.KERNEL && !game.sched[i] && !corn.dud[i] && Math.random() < POP_CHANCE_PER_TICK) {
            schedule(i, game.t, 0, game.chainSize.length);
            game.chainSize.push(0);
          }
        }
      }
      // 예약된 터짐 처리
      for (let k = game.scheduled.length - 1; k >= 0; k--) {
        const e = game.scheduled[k];
        if (game.t < e.at) continue;
        if (corn.state[e.i] !== ST.KERNEL) { game.scheduled.splice(k, 1); continue; }
        if (e.phase === 'pre') {
          if (triggerKernel(e)) { popKernel(e); game.scheduled.splice(k, 1); }
        } else {
          popKernel(e);
          game.scheduled.splice(k, 1);
        }
      }
      // 불이 꺼지고 예약된 연쇄까지 모두 끝나면 결과로
      if (!game.fireOn && game.scheduled.length === 0) {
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
  camera.position.copy(camBase);
  if (game.shake > 0.002) {
    camera.position.x += (Math.random() - 0.5) * game.shake;
    camera.position.y += (Math.random() - 0.5) * game.shake;
  }
  composer.render();
}

// 셰이더를 미리 컴파일한 뒤 로딩 화면을 걷는다
renderer.compile(scene, camera);
document.getElementById('loading').classList.add('hide');
requestAnimationFrame(frame);

// 디버그 핸들
window.__game = { game, corn, sfx, K, showResult };
