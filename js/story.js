// 스토리 소품과 도구: 창문(눈, 깨짐, 팝콘 행성), 작은 찬장, 말풍선, 연출 순서 실행기
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, toonMesh } from './toon.js';
import { rbox } from './kitchen.js';

// ---------------- 창문 ----------------
export const WINDOW = { x: -3.1, y: 2.15, z: -4.2, w: 2.5, h: 2.1 };

function paneTexture(broken) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 216;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#1b2440');
  grad.addColorStop(1, '#3a4870');
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  // 별
  const r = mulberry(5);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,248,220,${0.3 + r() * 0.6})`;
    g.beginPath();
    g.arc(r() * c.width, r() * c.height * 0.75, 0.6 + r() * 1.3, 0, Math.PI * 2);
    g.fill();
  }
  // 멀리 눈 덮인 언덕
  g.fillStyle = '#c9d3e6';
  g.beginPath();
  g.moveTo(0, c.height);
  g.quadraticCurveTo(70, c.height - 50, 140, c.height - 26);
  g.quadraticCurveTo(200, c.height - 8, 256, c.height - 40);
  g.lineTo(256, c.height);
  g.fill();
  if (broken) {
    // 앵무새 모양 구멍 + 금
    const cx = 92, cy = 92;
    g.fillStyle = '#0e1222';
    g.beginPath();
    const pts = 14;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const rr = 34 + (i % 2 ? 16 : 0) + r() * 8;
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9);
    }
    g.fill();
    g.strokeStyle = 'rgba(235,245,255,0.85)';
    g.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.4;
      g.beginPath();
      let x = cx + Math.cos(a) * 44, y = cy + Math.sin(a) * 40;
      g.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += Math.cos(a + (r() - 0.5) * 0.8) * (22 + r() * 18);
        y += Math.sin(a + (r() - 0.5) * 0.8) * (22 + r() * 18);
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeWindow(scene) {
  const W = WINDOW;
  const g = new THREE.Group();
  g.position.set(W.x, W.y, W.z);
  scene.add(g);

  const paneMat = new THREE.MeshBasicMaterial({ map: paneTexture(false), toneMapped: false });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(W.w, W.h), paneMat);
  pane.position.z = 0.02;
  g.add(pane);

  // 눈: 창 안쪽 사각형 안에서만 내리고 아래로 나가면 위로 돌아온다
  const SN = 90;
  const snowGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(SN * 3);
  const sv = new Float32Array(SN);
  for (let i = 0; i < SN; i++) {
    sp[i * 3] = (Math.random() - 0.5) * W.w * 0.94;
    sp[i * 3 + 1] = (Math.random() - 0.5) * W.h * 0.94;
    sp[i * 3 + 2] = 0.04;
    sv[i] = 0.15 + Math.random() * 0.25;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const dg = dot.getContext('2d');
  const rg = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = rg;
  dg.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    size: 0.07, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, toneMapped: false,
  }));
  g.add(snow);

  // 나무 창틀 + 십자 창살 + 창턱
  const frameC = 0xf0e4c8;
  const th = 0.14;
  const bars = [
    [W.w + th * 2, th, 0, W.h / 2 + th / 2],
    [W.w + th * 2, th, 0, -W.h / 2 - th / 2],
    [th, W.h, -W.w / 2 - th / 2, 0],
    [th, W.h, W.w / 2 + th / 2, 0],
    [0.07, W.h, 0, 0],
    [W.w, 0.07, 0, 0.1],
  ];
  for (const [w, h, x, y] of bars) {
    const m = toonMesh(rbox(w, h, 0.12, Math.min(w, h) * 0.3, 2), frameC, { outline: 0.012, cast: false });
    m.position.set(x, y, 0.08);
    g.add(m);
  }
  const sill = toonMesh(rbox(W.w + 0.6, 0.1, 0.36, 0.04, 2), 0xe6d6b6, { outline: 0.012, cast: false });
  sill.position.set(0, -W.h / 2 - th - 0.04, 0.2);
  g.add(sill);

  // 팝콘 행성: 수확한 팝콘이 날아와 붙어서 자란다
  const planet = makePlanet();
  planet.group.position.set(-0.45, 0.05, 0.3);
  g.add(planet.group);

  return {
    group: g,
    planet,
    center: new THREE.Vector3(W.x, W.y, W.z + 0.1),
    broken: false,
    crack() {
      if (this.broken) return;
      this.broken = true;
      paneMat.map.dispose();
      paneMat.map = paneTexture(true);
      paneMat.needsUpdate = true;
    },
    repair() {
      if (!this.broken) return;
      this.broken = false;
      paneMat.map.dispose();
      paneMat.map = paneTexture(false);
      paneMat.needsUpdate = true;
    },
    update(dt, t) {
      const p = snowGeo.attributes.position.array;
      for (let i = 0; i < SN; i++) {
        p[i * 3 + 1] -= sv[i] * dt;
        p[i * 3] += Math.sin(t * 0.8 + i) * 0.05 * dt;
        if (p[i * 3 + 1] < -W.h * 0.47) {
          p[i * 3 + 1] = W.h * 0.47;
          p[i * 3] = (Math.random() - 0.5) * W.w * 0.94;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
      planet.update(dt);
    },
  };
}

// 흰 팝콘 덩어리로 울퉁불퉁한 행성. setSize 로 크기(0.15~1.0), stick 으로 팝콘이 "톡" 붙고,
// addResident 로 레어 이상 주민이 표면에 남아 같이 자전한다. bite() 하면 오른쪽 반이 사라진다(엔딩).
const PLANET_R = 0.42;
function makePlanet() {
  const group = new THREE.Group();   // 창 안의 자리
  const wob = new THREE.Group();     // 크기 + 출렁임
  const spin = new THREE.Group();    // 자전
  group.add(wob);
  wob.add(spin);
  const right = new THREE.Group();
  const left = new THREE.Group();
  spin.add(left, right);
  const R = PLANET_R;
  const coreMat = toon(0xf4ead2);
  const half = (phiStart) => {
    const m = toonMesh(new THREE.SphereGeometry(R * 0.86, 20, 14, phiStart, Math.PI), 0xf4ead2, { outline: 0.012, cast: false });
    m.material = coreMat;
    return m;
  };
  left.add(half(Math.PI));
  right.add(half(0));
  const cut = new THREE.Mesh(new THREE.CircleGeometry(R * 0.86, 24), toon(0xf8eed4, { side: THREE.DoubleSide }));
  cut.rotation.y = Math.PI / 2;
  cut.visible = false;
  spin.add(cut);
  // 흰 팝콘 덩어리
  const r = mulberry(11);
  const parts = [];
  for (let k = 0; k < 5; k++) {
    const sg = new THREE.SphereGeometry(0.06 + r() * 0.03, 8, 6);
    const a = r() * 6.28, b = r() * 3.14;
    sg.translate(Math.sin(b) * Math.cos(a) * 0.06, Math.cos(b) * 0.06, Math.sin(b) * Math.sin(a) * 0.06);
    parts.push(sg);
  }
  const puffGeo = mergeGeometries(parts);
  const whites = [0xfaf5e8, 0xf7f1e3, 0xfffbf0, 0xf2e8cf];
  for (let i = 0; i < 70; i++) {
    const u = (i + 0.5) / 70;
    const phi = Math.acos(1 - 2 * u);
    const theta = i * 2.399;
    const d = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
    const m = toonMesh(puffGeo, whites[i % whites.length], { outline: 0.01, cast: false });
    m.position.copy(d).multiplyScalar(R * 0.88);
    m.rotation.set(r() * 6, r() * 6, r() * 6);
    m.scale.setScalar(0.85 + r() * 0.4);
    (d.x > 0 ? right : left).add(m);
  }
  spin.rotation.z = 0.2;

  const residentMeshes = [];
  const state = { size: 0.15, wobble: 0, wobbleV: 0, bitten: false };
  const P = {
    group, wob, spin, right, cut,
    get size() { return state.size; },
    // 세계 좌표 기준 반지름 (팝콘이 날아와 붙는 곳)
    get radius() { return R * 0.95 * state.size; },
    setSize(s) { state.size = s; },
    // 팝콘이 붙을 때 출렁
    bump(power = 1) { state.wobbleV += 2.2 * power; },
    // 레어 이상 주민: dir 은 행성(spin) 기준 방향, color/glow 는 등급 색
    addResident(dir, color, glow) {
      const m = toonMesh(puffGeo, color, { outline: 0.009, cast: false, matOpts: { emissive: new THREE.Color(glow || color), emissiveIntensity: 0.35 } });
      m.position.copy(dir).normalize().multiplyScalar(R * 0.98);
      m.rotation.set(r() * 6, r() * 6, r() * 6);
      m.scale.setScalar(1.15);
      (m.position.x > 0 ? right : left).add(m);
      residentMeshes.push(m);
      if (residentMeshes.length > 120) {
        const old = residentMeshes.shift();
        old.parent && old.parent.remove(old);
      }
      return m;
    },
    whole() { state.bitten = false; right.visible = true; cut.visible = false; },
    bite() { state.bitten = true; right.visible = false; cut.visible = true; },
    update(dt) {
      spin.rotation.y += dt * 0.22;
      state.wobbleV += (-state.wobble * 160 - state.wobbleV * 9) * dt;
      state.wobble += state.wobbleV * dt;
      const w = state.wobble * 0.08;
      wob.scale.set(state.size * (1 + w), state.size * (1 - w * 0.8), state.size * (1 + w));
    },
  };
  return P;
}

// ---------------- 작은 찬장 (조리대 위, 안에서 옥수수 봉지가 굴러 나온다) ----------------
export function makeCupboard(scene) {
  const g = new THREE.Group();
  const W = 1.05, H = 1.0, D = 0.8;
  const body = toonMesh(rbox(W, H, D, 0.06, 3), 0xd9a86e, { outline: 0.016 });
  body.position.y = H / 2;
  const top = toonMesh(rbox(W + 0.12, 0.08, D + 0.1, 0.03, 2), 0xa8784c, { outline: 0.012 });
  top.position.y = H + 0.04;
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.16, H - 0.16), toon(0x3a2a1e));
  inside.position.set(0, H / 2, D / 2 + 0.005);
  // 문 (왼쪽 경첩)
  const hinge = new THREE.Group();
  hinge.position.set(-W / 2 + 0.06, H / 2, D / 2 + 0.03);
  const door = toonMesh(rbox(W - 0.1, H - 0.1, 0.06, 0.03, 2), 0xe6c89a, { outline: 0.012 });
  door.position.x = (W - 0.1) / 2 - 0.02;
  const knob = toonMesh(new THREE.SphereGeometry(0.045, 10, 8), 0x8a6a4c, { outline: 0.008 });
  knob.position.set(W - 0.26, 0, 0.06);
  const heart = toonMesh(rbox(0.22, 0.05, 0.02, 0.02, 2), 0xb5574a, { outline: 0 }); // 장식 띠
  heart.position.set((W - 0.1) / 2 - 0.02, 0.26, 0.035);
  hinge.add(door, knob, heart);
  g.add(body, top, inside, hinge);
  g.position.set(-2.25, 0, -3.25);
  scene.add(g);
  g.userData.hinge = hinge;
  return g;
}

// ---------------- 말풍선 (DOM) ----------------
// 한 글자씩 타자 치듯 나온다. 터치하면 다 보이고, 한 번 더 터치하면 다음 줄.
export class Bubble {
  constructor(el, { onChar } = {}) {
    this.el = el;
    this.textEl = el.querySelector('.txt');
    this.onChar = onChar;
    this.queue = [];
    this.line = null;
    this.shown = 0;
    this.hold = 0;
    this.cb = null;
    this.speed = 26;  // 초당 글자 수
    this.typing = false;
  }

  get active() { return !!this.line; }

  // lines: 문자열 배열. opts.hold: 다 나온 뒤 자동으로 넘어가기까지 초 (null 이면 터치를 기다림)
  say(lines, opts = {}) {
    this.queue = (Array.isArray(lines) ? lines : [lines]).slice();
    this.opts = { hold: 1.6, keep: false, ...opts };
    this.cb = opts.done || null;
    this._next();
  }

  _next() {
    if (!this.queue.length) {
      this.line = null;
      this.typing = false;
      if (!this.opts.keep) this.hide();
      const cb = this.cb;
      this.cb = null;
      cb && cb();
      return;
    }
    this.line = this.queue.shift();
    this.shown = 0;
    this.hold = 0;
    this.typing = true;
    this.textEl.textContent = '';
    this.el.classList.remove('show');
    void this.el.offsetWidth;
    this.el.classList.add('show');
  }

  // 터치: 타자 중이면 끝까지, 다 나왔으면 다음 줄
  advance() {
    if (!this.line) return false;
    if (this.typing) {
      this.shown = this.line.length;
      this.textEl.textContent = this.line;
      this.typing = false;
    } else {
      this._next();
    }
    return true;
  }

  hide() {
    this.el.classList.remove('show');
    this.line = null;
    this.typing = false;
  }

  clear() {
    this.queue = [];
    this.cb = null;
    this.hide();
  }

  update(dt) {
    if (!this.line) return;
    if (this.typing) {
      const before = Math.floor(this.shown);
      this.shown = Math.min(this.line.length, this.shown + dt * this.speed);
      const now = Math.floor(this.shown);
      if (now !== before) {
        this.textEl.textContent = this.line.slice(0, now);
        const ch = this.line[now - 1];
        if (this.onChar && ch && ch.trim() && now % 2 === 0) this.onChar(ch);
      }
      if (this.shown >= this.line.length) this.typing = false;
    } else if (this.opts.hold != null) {
      this.hold += dt;
      if (this.hold >= this.opts.hold + this.line.length * 0.03) this._next();
    }
  }
}

// ---------------- 연출 순서 실행기 ----------------
// steps: { dur?, enter?(), update?(dt, k), until?() => bool, exit?() }
export class Sequence {
  constructor(steps, onEnd) {
    this.steps = steps;
    this.i = -1;
    this.t = 0;
    this.onEnd = onEnd;
    this.done = false;
    this._go();
  }

  _go() {
    const prev = this.steps[this.i];
    if (prev && prev.exit) prev.exit();
    this.i++;
    this.t = 0;
    if (this.i >= this.steps.length) {
      this.done = true;
      this.onEnd && this.onEnd();
      return;
    }
    const s = this.steps[this.i];
    if (s.enter) s.enter();
  }

  update(dt) {
    let guard = 0;
    while (!this.done && guard++ < 8) {
      const s = this.steps[this.i];
      this.t += dt;
      const k = s.dur ? Math.min(1, this.t / s.dur) : 0;
      if (s.update) s.update(dt, k, this.t);
      const finished = s.until ? s.until() : (s.dur ? this.t >= s.dur : true);
      if (!finished) return;
      this._go();
      dt = 0;
    }
  }
}
