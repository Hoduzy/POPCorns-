// 부엌 장면: 조리대, 타일 벽, 가스레인지(화구 4개·받침살·손잡이), 프라이팬, 그릇, 라이터, 봉지, 불꽃
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, toonMesh } from './toon.js';

export const COLORS = {
  wood: 0xc98a4b,
  tile: 0xefeae0,
  grout: 0xcdc3b1,
  stove: 0xb8b8b0,
  pan: 0x4a4440,
  grate: 0x3d3835,
  burnerCap: 0x34302d,
  bowl: 0x8a5a3c,
};

// 프라이팬 기본 치수 (모델링용, 크기 1 기준)
const PAN_BASE = {
  x: 0, z: 0,
  grateTop: 0.18,
  floor: 0.26,        // 팬 안쪽 바닥 높이
  innerBottomR: 0.82, // 바닥 안쪽 반지름
  innerRimR: 1.14,    // 테두리 안쪽 반지름
  rimY: 0.64,
};
// 현재 팬의 실제 치수 (물리 시뮬레이션과 공유, 팬 업그레이드 때 setPanSize 로 바뀐다)
export const PAN = { ...PAN_BASE, scale: 1, depth: 1 };

// 팬 크기 적용: scale 은 지름 배율, depth 는 높이 배율. 바닥은 항상 받침살 위에 놓인다.
export function setPanSize(pan, scale, depth) {
  const B = PAN_BASE;
  pan.scale.set(scale, depth, scale);
  // 손잡이는 팬만큼 길어지지 않게 되돌린다
  const h = pan.userData.handle;
  if (h) h.scale.set(Math.pow(scale, -0.6), Math.pow(depth, -0.6), Math.pow(scale, -0.4));
  pan.position.y = B.grateTop * (1 - depth);
  PAN.scale = scale;
  PAN.depth = depth;
  PAN.floor = B.grateTop + (B.floor - B.grateTop) * depth;
  PAN.rimY = B.grateTop + (B.rimY - B.grateTop) * depth;
  PAN.innerBottomR = B.innerBottomR * scale;
  PAN.innerRimR = B.innerRimR * scale;
}
export function panInnerRadius(y) {
  const t = THREE.MathUtils.clamp((y - PAN.floor) / (PAN.rimY - PAN.floor), 0, 1);
  return PAN.innerBottomR + (PAN.innerRimR - PAN.innerBottomR) * t;
}

const rbox = (w, h, d, r = 0.06, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);

// ---------- 코드로 그리는 텍스처 ----------
function tileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const n = 4, s = 512 / n, grout = 7;
  g.fillStyle = '#CDC3B1';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = Math.random() * 8 - 4;
      g.fillStyle = `rgb(${239 + v},${234 + v},${224 + v})`;
      const r = 10;
      const x0 = x * s + grout / 2, y0 = y * s + grout / 2, w = s - grout;
      g.beginPath();
      g.roundRect(x0, y0, w, w, r);
      g.fill();
      // 살짝 광택
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(x0 + 10, y0 + 8, w * 0.35, 5);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#C98A4B';
  g.fillRect(0, 0, 512, 256);
  // 판재 이음새
  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    for (let k = 0; k < 14; k++) {
      const yy = y + 6 + Math.random() * 52;
      g.strokeStyle = `rgba(${120 + Math.random() * 30},${70 + Math.random() * 20},30,${0.12 + Math.random() * 0.12})`;
      g.lineWidth = 1 + Math.random() * 2;
      g.beginPath();
      g.moveTo(0, yy);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, yy + Math.sin(x * 0.02 + k) * 2.5);
      g.stroke();
    }
    g.fillStyle = 'rgba(90,50,25,0.35)';
    g.fillRect(0, y, 512, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- 개별 소품 ----------
function lathe(points, seg = 40) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

function makePan() {
  const g = new THREE.Group();
  const P = PAN_BASE;
  // 바깥 → 테두리 → 안쪽 순서의 닫힌 단면
  const body = lathe([
    [0.0, P.grateTop], [0.7, P.grateTop], [0.84, P.grateTop + 0.01], [0.9, P.grateTop + 0.05],
    [1.05, 0.4], [1.2, 0.62], [1.235, 0.655], [1.22, 0.675], [1.18, 0.67],
    [P.innerRimR, P.rimY], [1.0, 0.44], [P.innerBottomR + 0.02, P.floor + 0.02],
    [P.innerBottomR - 0.08, P.floor], [0.0, P.floor],
  ], 48);
  const pan = toonMesh(body, COLORS.pan, { outline: 0.018, matOpts: { side: THREE.DoubleSide } });
  g.add(pan);
  g.userData.bodyMat = pan.material;
  // 안쪽 바닥은 살짝 밝게 (기름 먹은 느낌)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(P.innerBottomR - 0.06, 40), toon(0x56504b));
  g.userData.floorMat = floor.material;
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = P.floor + 0.002;
  floor.receiveShadow = true;
  g.add(floor);
  // 손잡이 (왼쪽 앞으로)
  const handle = new THREE.Group();
  const neck = toonMesh(rbox(0.5, 0.1, 0.16, 0.04), 0x5a534e, { outline: 0.012 });
  neck.position.set(-0.2, 0, 0);
  const grip = toonMesh(rbox(1.35, 0.15, 0.22, 0.07), 0x2f2926, { outline: 0.014 });
  grip.position.set(-0.98, 0.03, 0);
  const hole = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 14), toon(0x1e1a18));
  hole.rotation.x = Math.PI / 2;
  hole.position.set(-1.5, 0.11, 0);
  handle.add(neck, grip, hole);
  handle.position.set(-1.2, 0.6, 0);
  handle.rotation.z = -0.12;
  const hp = new THREE.Group();
  hp.add(handle);
  hp.rotation.y = 0.12; // 손잡이가 왼쪽(살짝 앞)을 향하게
  g.add(hp);
  g.userData.handle = handle;
  g.position.set(P.x, 0, P.z);
  return g;
}

function makeGrate() {
  const parts = [];
  const bars = 6;
  for (let i = 0; i < bars; i++) {
    const a = (i / bars) * Math.PI * 2 + Math.PI / 6;
    const b = rbox(0.78, 0.07, 0.08, 0.03, 2);
    b.translate(0.72, PAN.grateTop - 0.035, 0);
    b.rotateY(a);
    parts.push(b);
    // 받침살 끝 다리
    const leg = rbox(0.09, 0.18, 0.09, 0.03, 2);
    leg.translate(1.08, 0.09, 0);
    leg.rotateY(a);
    parts.push(leg);
  }
  const ring = new THREE.TorusGeometry(1.1, 0.04, 6, 40);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.1, 0);
  parts.push(ring);
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  return toonMesh(merged, COLORS.grate, { outline: 0.012 });
}

function makeBurner() {
  const g = new THREE.Group();
  const base = toonMesh(lathe([[0, 0.0], [0.62, 0.0], [0.62, 0.03], [0.55, 0.06], [0.0, 0.06]], 32), 0x8d8a83, { outline: 0.01 });
  const crown = toonMesh(lathe([[0, 0.05], [0.5, 0.05], [0.5, 0.09], [0.46, 0.1], [0, 0.1]], 32), 0x5a5550, { outline: 0.01 });
  const cap = toonMesh(lathe([[0, 0.1], [0.4, 0.1], [0.38, 0.135], [0.25, 0.15], [0, 0.152]], 32), COLORS.burnerCap, { outline: 0.01 });
  g.add(base, crown, cap);
  return g;
}

function makeKnob() {
  const g = new THREE.Group();
  const ring = toonMesh(lathe([[0, 0], [0.26, 0], [0.26, 0.02], [0.22, 0.035], [0, 0.035]], 24), 0x9a978f, { outline: 0.008 });
  const knob = toonMesh(lathe([[0, 0.03], [0.19, 0.03], [0.2, 0.07], [0.18, 0.17], [0.14, 0.2], [0, 0.205]], 24), 0x3a3532, { outline: 0.012 });
  const fin = toonMesh(rbox(0.34, 0.09, 0.07, 0.03, 2), 0x4a4542, { outline: 0.01 });
  fin.position.y = 0.22;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), toon(0xe9dfcc));
  dot.position.set(0.13, 0.26, 0);
  const turn = new THREE.Group();
  turn.add(knob, fin, dot);
  g.add(ring, turn);
  g.userData.turn = turn;
  return g;
}

function makeBowl() {
  const g = new THREE.Group();
  const geo = lathe([
    [0, 0], [0.4, 0], [0.48, 0.03], [0.62, 0.16], [0.7, 0.32], [0.73, 0.42], [0.72, 0.45],
    [0.68, 0.44], [0.65, 0.34], [0.56, 0.18], [0.4, 0.07], [0, 0.06],
  ], 40);
  g.add(toonMesh(geo, COLORS.bowl, { outline: 0.016, matOpts: { side: THREE.DoubleSide } }));
  return g;
}

function makeLighter() {
  const g = new THREE.Group();
  const body = toonMesh(rbox(0.62, 0.16, 0.3, 0.07), 0xb0594a, { outline: 0.012 });
  body.position.y = 0.08;
  const cap = toonMesh(rbox(0.2, 0.17, 0.31, 0.04), 0xc4c2bb, { outline: 0.012 });
  cap.position.set(0.36, 0.085, 0);
  const wheel = toonMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 12), 0x6b6762, { outline: 0.008 });
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0.38, 0.19, 0);
  const btn = toonMesh(rbox(0.12, 0.05, 0.16, 0.02, 2), 0x8a3e33, { outline: 0.008 });
  btn.position.set(0.2, 0.17, 0);
  g.add(body, cap, wheel, btn);
  g.userData.tip = new THREE.Vector3(0.48, 0.22, 0);
  return g;
}

// ---------- 점화 도구 (불 업그레이드 단계별) ----------
// 0 성냥 · 1 라이터 · 2 토치 · 3 화염방사기 · 4 작은 태양. userData.tip 은 불꽃이 튀는 끝.
export function makeIgniter(level) {
  if (level === 1) return makeLighter();
  const g = new THREE.Group();
  const cyl = (r, len, color, outline = 0.012) => {
    const m = toonMesh(lathe([[0, -len / 2], [r * 0.9, -len / 2], [r, -len / 2 + r * 0.15], [r, len / 2 - r * 0.15], [r * 0.9, len / 2], [0, len / 2]], 20), color, { outline });
    m.rotation.z = Math.PI / 2; // 눕혀서 x 축 방향으로
    return m;
  };
  if (level === 0) {
    // 성냥갑 + 성냥 한 개비
    const box = toonMesh(rbox(0.5, 0.13, 0.34, 0.04), 0xd8c39a, { outline: 0.012 });
    box.position.y = 0.065;
    const strip = toonMesh(rbox(0.52, 0.06, 0.36, 0.02, 2), 0x8b4a3a, { outline: 0 });
    strip.position.y = 0.06;
    const stick = toonMesh(rbox(0.55, 0.035, 0.035, 0.012, 2), 0xe8d6b0, { outline: 0.008 });
    stick.position.set(0.12, 0.15, 0.06);
    stick.rotation.y = -0.25;
    const head = toonMesh(new THREE.SphereGeometry(0.04, 10, 8), 0xb5473a, { outline: 0.008 });
    head.scale.set(1.3, 1, 1);
    head.position.set(0.38, 0.15, 0.13);
    g.add(box, strip, stick, head);
    g.userData.tip = new THREE.Vector3(0.4, 0.16, 0.13);
  } else if (level === 2) {
    // 주방용 토치: 가스캔 + 노즐
    const can = cyl(0.14, 0.5, 0x5f7f99);
    can.position.set(-0.12, 0.14, 0);
    const head = toonMesh(rbox(0.26, 0.22, 0.2, 0.06), 0x3d3a38, { outline: 0.012 });
    head.position.set(0.24, 0.15, 0);
    const nozzle = cyl(0.045, 0.24, 0xc4c2bb, 0.008);
    nozzle.position.set(0.47, 0.18, 0);
    const trig = toonMesh(rbox(0.06, 0.12, 0.08, 0.02, 2), 0xb5574a, { outline: 0.008 });
    trig.position.set(0.22, 0.29, 0);
    g.add(can, head, nozzle, trig);
    g.userData.tip = new THREE.Vector3(0.6, 0.18, 0);
  } else if (level === 3) {
    // 화염방사기(장난감 느낌): 연료통 두 개 + 손잡이 + 긴 총열
    const t1 = cyl(0.16, 0.7, 0xb0594a);
    t1.position.set(-0.3, 0.16, -0.17);
    const t2 = cyl(0.16, 0.7, 0xb0594a);
    t2.position.set(-0.3, 0.16, 0.17);
    const strap = toonMesh(rbox(0.12, 0.36, 0.7, 0.04), 0x6b5848, { outline: 0.01 });
    strap.position.set(-0.3, 0.2, 0);
    const body = toonMesh(rbox(0.5, 0.18, 0.16, 0.06), 0x4a4542, { outline: 0.012 });
    body.position.set(0.25, 0.2, 0);
    const grip = toonMesh(rbox(0.09, 0.2, 0.1, 0.03, 2), 0x2f2926, { outline: 0.01 });
    grip.position.set(0.2, 0.08, 0);
    grip.rotation.z = -0.3;
    const barrel = cyl(0.06, 0.7, 0x9a978f, 0.01);
    barrel.position.set(0.8, 0.22, 0);
    const muzzle = cyl(0.085, 0.1, 0x3d3a38, 0.01);
    muzzle.position.set(1.15, 0.22, 0);
    g.add(t1, t2, strap, body, grip, barrel, muzzle);
    g.userData.tip = new THREE.Vector3(1.22, 0.22, 0);
  } else {
    // 작은 태양: 받침 위에 둥실 떠 있는 빛나는 공 + 햇살 가시
    const stand = toonMesh(lathe([[0, 0], [0.22, 0], [0.24, 0.04], [0.12, 0.08], [0.05, 0.1], [0.05, 0.3], [0, 0.3]], 20), 0x8d6a4a, { outline: 0.01 });
    const ball = toonMesh(new THREE.IcosahedronGeometry(0.2, 2), 0xffc94a, { outline: 0.012, matOpts: { emissive: 0xff9a2a, emissiveIntensity: 0.55 } });
    ball.position.y = 0.55;
    g.add(stand, ball);
    for (let k = 0; k < 10; k++) {
      const ray = toonMesh(new THREE.ConeGeometry(0.045, 0.14, 8), 0xffe27a, { outline: 0.008, matOpts: { emissive: 0xffb030, emissiveIntensity: 0.4 } });
      const a = (k / 10) * Math.PI * 2;
      ray.position.set(Math.cos(a) * 0.27, 0.55 + Math.sin(a) * 0.27, 0);
      ray.rotation.z = a - Math.PI / 2;
      g.add(ray);
    }
    const face = new THREE.Group(); // 졸린 눈
    for (const x of [-0.07, 0.07]) {
      const e = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 12, Math.PI), toon(0x3a2e28));
      e.position.set(x, 0.58, 0.195);
      e.rotation.z = Math.PI;
      face.add(e);
    }
    g.add(face);
    g.userData.tip = new THREE.Vector3(0.2, 0.55, 0);
  }
  return g;
}

export function makeBag() {
  const g = new THREE.Group();
  const H = 1.3;
  const body = toonMesh(rbox(0.9, H, 0.5, 0.09, 4), 0xb68d5f, { outline: 0.016 });
  body.position.y = H / 2;
  const label = toonMesh(rbox(0.92, 0.42, 0.52, 0.06, 3), 0xefe3c8, { outline: 0.01 });
  label.position.y = H * 0.48;
  const stripe = toonMesh(rbox(0.93, 0.08, 0.53, 0.03, 2), 0xb5574a, { outline: 0 });
  stripe.position.y = H * 0.36;
  const stripe2 = stripe.clone();
  stripe2.position.y = H * 0.6;
  // 동그란 옥수수 마크
  const mark = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), toon(0xe2b04a));
  mark.scale.set(1, 1.3, 0.4);
  mark.position.set(0, H * 0.48, 0.265);
  // 열린 입구
  const mouth = new THREE.Mesh(rbox(0.74, 0.04, 0.34, 0.02, 2), toon(0x3a2a1e));
  mouth.position.y = H - 0.005;
  // 접힌 입구 가장자리
  const lip = toonMesh(rbox(0.94, 0.08, 0.54, 0.04, 2), 0xa57d50, { outline: 0.01 });
  lip.position.y = H - 0.03;
  g.add(body, label, stripe, stripe2, mark, lip, mouth);
  g.userData.height = H;
  return g;
}

// 불꽃: 반투명 원뿔이 링 모양으로 바깥을 향해 일렁인다
function makeFlames() {
  const g = new THREE.Group();
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x3f74e0, transparent: true, opacity: 0.7, depthWrite: false,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xa9d0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const outerGeo = new THREE.ConeGeometry(0.15, 1.0, 10, 1, true).translate(0, 0.5, 0);
  const innerGeo = new THREE.ConeGeometry(0.06, 0.5, 8, 1, true).translate(0, 0.25, 0);
  const cones = [];
  const N = 24;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.y = -a;
    const pivot = new THREE.Group();
    pivot.position.set(0.5, 0.08, 0);
    pivot.rotation.z = -1.3; // 바깥으로 눕힘
    const o = new THREE.Mesh(outerGeo, outerMat);
    const inn = new THREE.Mesh(innerGeo, innerMat);
    pivot.add(o, inn);
    holder.add(pivot);
    g.add(holder);
    cones.push({ o, inn, phase: Math.random() * 10, speed: 9 + Math.random() * 6 });
  }
  // 팬 주변으로 새어 나오는 푸른 빛
  const glowTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 3.6),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0x7aa8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.02;
  g.add(glow);
  g.visible = false;
  return { group: g, cones, outerMat, innerMat, glow, level: 0, target: 0 };
}

export function radialTexture(inner, outer, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 불 업그레이드: 불꽃 색과 크기. size 는 바깥으로 뻗는 정도, height 는 높이 배율
export function styleFlames(f, style, panScale) {
  f.outerMat.color.set(style.outer);
  f.innerMat.color.set(style.inner);
  f.glow.material.color.set(style.glow);
  const r = panScale * style.size;
  f.group.scale.set(r, style.height, r);
}

export function updateFlames(f, dt, t) {
  f.level += (f.target - f.level) * Math.min(1, dt * 6);
  const on = f.level > 0.01;
  f.group.visible = on;
  if (!on) return;
  for (const c of f.cones) {
    const n = Math.sin(t * c.speed + c.phase) * 0.5 + Math.sin(t * c.speed * 1.7 + c.phase * 2.3) * 0.5;
    const s = f.level * (0.85 + 0.18 * n);
    c.o.scale.set(1, s, 1);
    c.inn.scale.set(1, f.level * (0.9 + 0.1 * n), 1);
  }
  f.outerMat.opacity = 0.72 * f.level;
  f.innerMat.opacity = 0.65 * f.level;
  f.glow.material.opacity = 0.4 * f.level * (0.9 + 0.1 * Math.sin(t * 13));
}

// ---------- 장면 조립 ----------
export function buildKitchen(scene) {
  const refs = {};

  // 타일 벽
  const tile = tileTexture();
  tile.repeat.set(10, 5);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 15), toon(0xffffff, { map: tile }));
  wall.position.set(0, 7.5, -4.2);
  wall.receiveShadow = true;
  scene.add(wall);

  // 나무 조리대 (왼쪽/오른쪽)
  const wood = woodTexture();
  wood.repeat.set(2, 2);
  const counterGeo = rbox(8, 1.2, 6.4, 0.12, 4);
  const left = toonMesh(counterGeo, 0xffffff, { outline: 0.02, cast: false, matOpts: { map: wood } });
  left.position.set(-1.55 - 4, -0.6, -0.95);
  scene.add(left);
  const right = toonMesh(counterGeo, 0xffffff, { outline: 0.02, cast: false, matOpts: { map: wood } });
  right.position.set(4.25 + 4, -0.6, -0.95);
  scene.add(right);
  // 조리대 아래 앞면 수납장 (따뜻한 크림색)
  const cabGeo = rbox(8, 6, 6, 0.1, 3);
  const drawerGeo = rbox(1.85, 0.75, 0.14, 0.06, 3);
  const doorGeo = rbox(1.85, 3.2, 0.14, 0.08, 3);
  const pullGeo = rbox(0.5, 0.09, 0.1, 0.04, 2);
  for (const x of [-5.55, 8.25]) {
    const cab = toonMesh(cabGeo, 0xe6d8bd, { outline: 0.02, cast: false });
    cab.position.set(x, -4.2, -1.05);
    scene.add(cab);
    for (let k = 0; k < 4; k++) {
      const dx = x - 3 + k * 2;
      const drawer = toonMesh(drawerGeo, 0xeee2c9, { outline: 0.014, cast: false });
      drawer.position.set(dx, -1.75, 2.0);
      const door = toonMesh(doorGeo, 0xeee2c9, { outline: 0.014, cast: false });
      door.position.set(dx, -3.85, 2.0);
      const pull = toonMesh(pullGeo, 0x8a6a4c, { outline: 0.008, cast: false });
      pull.position.set(dx, -1.75, 2.1);
      const pull2 = toonMesh(pullGeo, 0x8a6a4c, { outline: 0.008, cast: false });
      pull2.position.set(dx + (k % 2 ? -0.6 : 0.6), -2.6, 2.1);
      pull2.rotation.z = Math.PI / 2;
      scene.add(drawer, door, pull, pull2);
    }
  }
  // 바닥
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), toon(0xb39c88, { map: wood }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -7.2, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // 가스레인지 본체
  const stove = toonMesh(rbox(5.7, 1.1, 6.3, 0.14, 4), COLORS.stove, { outline: 0.02, cast: false });
  stove.position.set(1.35, -0.55, -0.95);
  scene.add(stove);
  const stoveFront = toonMesh(rbox(5.6, 6, 0.2, 0.08, 3), 0xa9a9a1, { outline: 0.02, cast: false });
  stoveFront.position.set(1.35, -4.2, 2.0);
  scene.add(stoveFront);
  // 오븐 문과 손잡이
  const ovenDoor = toonMesh(rbox(4.6, 3.4, 0.14, 0.12, 3), 0xb8b8b0, { outline: 0.016, cast: false });
  ovenDoor.position.set(1.35, -3.6, 2.12);
  const ovenWin = new THREE.Mesh(rbox(3.2, 1.6, 0.05, 0.1, 2), toon(0x3b3633));
  ovenWin.position.set(1.35, -3.8, 2.2);
  const ovenBar = toonMesh(rbox(3.6, 0.14, 0.14, 0.06, 2), 0x8d8a83, { outline: 0.012, cast: false });
  ovenBar.position.set(1.35, -2.15, 2.3);
  scene.add(ovenDoor, ovenWin, ovenBar);
  // 뒤쪽 조작 패널 턱
  const back = toonMesh(rbox(5.7, 0.35, 0.5, 0.12, 3), 0xa4a49c, { outline: 0.018 });
  back.position.set(1.35, 0.17, -3.85);
  scene.add(back);

  // 화구 4개 + 받침살
  const burnerPos = [
    [0, 0], [2.7, 0], [0, -2.55], [2.7, -2.55],
  ];
  refs.burners = burnerPos.map(([x, z]) => {
    const b = makeBurner();
    b.position.set(x, 0, z);
    scene.add(b);
    const gr = makeGrate();
    gr.position.set(x, 0, z);
    scene.add(gr);
    return b;
  });

  // 앞쪽 손잡이 4개
  refs.knobs = [-0.6, 0.55, 2.15, 3.3].map((x) => {
    const k = makeKnob();
    k.position.set(x, 0, 1.6);
    scene.add(k);
    return k;
  });

  // 프라이팬 (왼쪽 앞 화구 위)
  refs.pan = makePan();
  scene.add(refs.pan);

  // 조리대 위 그릇, 라이터
  refs.bowl = makeBowl();
  refs.bowl.position.set(-3.45, 0, -2.0);
  scene.add(refs.bowl);
  refs.lighter = makeLighter();
  refs.lighter.position.set(-3.35, 0, 1.45);
  refs.lighter.rotation.y = 0.5;
  scene.add(refs.lighter);

  // 장식: 벽쪽 작은 양념통 두 개
  const jarGeo = lathe([[0, 0], [0.22, 0], [0.24, 0.05], [0.24, 0.5], [0.2, 0.55], [0, 0.55]], 24);
  [[-4.3, -3.4, 0xd9c7a3], [-3.7, -3.55, 0xa8b59a]].forEach(([x, z, c]) => {
    const j = toonMesh(jarGeo, c, { outline: 0.014 });
    j.position.set(x, 0, z);
    scene.add(j);
    const lid = toonMesh(rbox(0.46, 0.12, 0.46, 0.05), 0x7b5a40, { outline: 0.012 });
    lid.position.set(x, 0.6, z);
    scene.add(lid);
  });

  // 불꽃
  refs.flames = makeFlames();
  refs.flames.group.position.set(PAN.x, 0, PAN.z);
  scene.add(refs.flames.group);

  return refs;
}

// 스토리 소품에서 같이 쓰는 도형/텍스처 헬퍼
export { rbox, lathe, woodTexture };
