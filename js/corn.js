// 옥수수알/팝콘: 직접 만든 간단한 물리 + InstancedMesh 렌더링
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, instancedToon } from './toon.js';
import { PAN, panInnerRadius } from './kitchen.js';

export const N = 250; // 최대 알 개수 (가장 큰 팬 기준). 실제 개수는 팬 단계에 따라 쏟는 양으로 정해진다
export const ST = { NONE: 0, KERNEL: 1, POP: 3, COLLECT: 4, HELD: 5, FLY: 6 }; // HELD: 앵무새가 먹는 알, FLY: 행성으로 날아가는 팝콘 (둘 다 물리 없음)

const G = -14;           // 중력 (보기 좋게 조정한 값)
const KERNEL_R = 0.05;
const POP_R = 0.1;
const POP_GROW_TIME = 0.12;     // 팝콘이 생길 때 튕기듯 커지는 시간

// 안정화 설정
const ANG_DAMP_AIR = 0.98;      // 공중에서 프레임마다 각속도에 곱하는 값 (60fps 기준)
const ANG_DAMP_CONTACT = 0.85;  // 바닥이나 다른 알에 닿아 있을 때
const SLEEP_LIN = 0.02;         // 이보다 느리고
const SLEEP_ANG = 0.05;         // 이보다 덜 돌면서
const SLEEP_TIME = 0.3;         // 이 시간(초) 동안 유지되면 잠든다
const PUSH_MAX = 0.3;           // 한 번에 밀어내는 거리 = 겹친 거리의 30%
const WAKE_IMPACT = 1.0;        // 잠든 알을 깨우는 충돌 속도
const CONTACT_MARGIN = 1.04;    // 살짝 떨어져 있어도 4% 안이면 닿은 것으로 본다 (접촉 깜빡임 방지)
const ANCHOR_DIST = 0.008;      // 보조 잠들기: 이 거리 안에서만 꼼지락거리며
const ANCHOR_TIME = 0.6;        // 이 시간이 지나면 (각속도가 작을 때) 잠든다
const STATIC_FRICTION = 0.3;    // 받쳐진 상태에서 이보다 느리면 멈춘다 (팝콘은 거칠어서 잘 안 미끄러짐)

// 결정적인 의사 난수 (팝콘 모양 고정용)
function rng(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function kernelGeometry() {
  const g = new THREE.SphereGeometry(1, 14, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // 한쪽 끝이 뾰족한 옥수수알 모양
    const taper = 1 - Math.max(0, z) * 0.35;
    x *= taper; y *= taper * 0.78;
    z *= 1.2;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function popcornGeometry() {
  const r = rng(7);
  const parts = [];
  const core = new THREE.SphereGeometry(0.55, 12, 9);
  parts.push(core);
  const count = 6;
  for (let i = 0; i < count; i++) {
    // 구 표면에 고르게 흩어진 방향
    const u = (i + 0.5) / count;
    const phi = Math.acos(1 - 2 * u);
    const theta = i * 2.399 + r() * 0.6;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
    const rad = 0.32 + r() * 0.18;
    const s = new THREE.SphereGeometry(rad, 10, 8);
    s.scale(1, 0.85 + r() * 0.3, 1);
    const off = dir.multiplyScalar(0.42 + r() * 0.12);
    s.translate(off.x, off.y, off.z);
    parts.push(s);
  }
  const m = mergeGeometries(parts);
  m.computeBoundingSphere();
  return m;
}

export class Corn {
  constructor(scene) {
    this.pos = new Float32Array(N * 3);
    this.vel = new Float32Array(N * 3);
    this.r = new Float32Array(N);
    this.state = new Uint8Array(N);
    this.popT = new Float32Array(N);
    this.size = new Float32Array(N);
    this.shake = new Float32Array(N);
    this.swell = new Float32Array(N).fill(1); // 터지기 직전 부풀기 배율 (알)
    this.heldScale = new Float32Array(N).fill(1); // 앵무새가 던질 때 작아지는 배율
    this.grade = new Int8Array(N);
    this.dud = new Uint8Array(N);        // 1 이면 절대 터지지 않는 불발 알
    this.sleep = new Uint8Array(N);      // 1 이면 잠든 상태: 위치·회전 고정, 물리 계산 제외
    this.stillT = new Float32Array(N);   // 거의 멈춘 채로 지난 시간
    this.contact = new Uint8Array(N);    // 이번 프레임에 바닥/벽/다른 알과 닿았는지
    this.support = new Uint8Array(N);    // 이번 프레임에 아래에서 받쳐졌는지 (바닥 또는 아래 알)
    this.anchor = new Float32Array(N * 3); // 보조 잠들기용 기준 위치
    this.anchorT = new Float32Array(N);
    this.quat = Array.from({ length: N }, () => new THREE.Quaternion());
    this.ang = Array.from({ length: N }, () => new THREE.Vector3());
    this.collect = Array.from({ length: N }, () => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, delay: 0 }));

    const kMat = toon(0xffffff);
    const k = instancedToon(kernelGeometry(), kMat, N, 0.14);
    this.kernels = k.mesh;
    scene.add(k.mesh, k.outline);
    this.kernelColor = new THREE.Color(0xd9a94e);
    this.scorchColor = new THREE.Color(0xa06a38); // 살짝 그을린 갈색
    for (let i = 0; i < N; i++) this.kernels.setColorAt(i, this.kernelColor);

    const pMat = toon(0xffffff);
    const p = instancedToon(popcornGeometry(), pMat, N, 0.07);
    this.popcorn = p.mesh;
    scene.add(p.mesh, p.outline);
    for (let i = 0; i < N; i++) this.popcorn.setColorAt(i, new THREE.Color(0xf7f1e3));

    this._m = new THREE.Matrix4();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.reset();
  }

  reset() {
    this.state.fill(ST.NONE);
    this.shake.fill(0);
    this.swell.fill(1);
    this.heldScale.fill(1);
    this.grade.fill(-1);
    this.dud.fill(0);
    this.sleep.fill(0);
    this.stillT.fill(0);
    this.scorch(0);
    this.writeMatrices(0);
  }

  spawn(i, p, v, dud = false) {
    this.state[i] = ST.KERNEL;
    this.wake(i);
    this.dud[i] = dud ? 1 : 0;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.r[i] = KERNEL_R;
    this.quat[i].setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    this.ang[i].set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12);
  }

  wake(i) {
    this.sleep[i] = 0;
    this.stillT[i] = 0;
    this.anchorT[i] = 0;
    this.anchor[i * 3 + 1] = -100;
  }

  // 팬 크기가 바뀌는 등 바닥이 움직일 때 모두 깨운다
  wakeAll() {
    for (let i = 0; i < N; i++) this.wake(i);
  }

  get awakeCount() {
    let n = 0;
    for (let i = 0; i < N; i++) if ((this.state[i] === ST.KERNEL || this.state[i] === ST.POP) && !this.sleep[i]) n++;
    return n;
  }

  position(i, out = new THREE.Vector3()) {
    return out.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
  }

  pop(i, grade, color) {
    this.state[i] = ST.POP;
    this.wake(i);
    this.grade[i] = grade;
    this.popT[i] = 0;
    this.shake[i] = 0;
    this.swell[i] = 1;
    this.size[i] = 0.85 + Math.random() * 0.3 + (grade >= 3 ? 0.15 : 0);
    this.r[i] = POP_R * this.size[i];
    const x = this.pos[i * 3], z = this.pos[i * 3 + 2];
    // 위로 톡! (가장자리 알은 살짝 안쪽으로)
    this.vel[i * 3] = (Math.random() - 0.5) * 1.6 - x * 0.8;
    this.vel[i * 3 + 1] = 3.6 + Math.random() * 1.5;
    this.vel[i * 3 + 2] = (Math.random() - 0.5) * 1.6 - z * 0.8;
    this.pos[i * 3 + 1] += 0.05;
    this.ang[i].set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18);
    this.popcorn.setColorAt(i, color);
    this.popcorn.instanceColor.needsUpdate = true;
    // 주변 알을 살짝 밀쳐낸다
    for (let j = 0; j < N; j++) {
      if (j === i || this.state[j] === ST.NONE || this.state[j] === ST.COLLECT) continue;
      const dx = this.pos[j * 3] - x, dz = this.pos[j * 3 + 2] - z;
      const dy = this.pos[j * 3 + 1] - this.pos[i * 3 + 1];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 0.09 && d2 > 1e-6) {
        this.wake(j); // 근처에서 터지면 잠든 알도 깬다
        const d = Math.sqrt(d2), f = (0.3 - d) * 6;
        this.vel[j * 3] += (dx / d) * f;
        this.vel[j * 3 + 1] += 0.6 * f;
        this.vel[j * 3 + 2] += (dz / d) * f;
      }
    }
  }

  // 알을 팬 바닥에 고르게 흩뜨린다
  spread() {
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== ST.KERNEL) continue;
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (PAN.innerBottomR - 0.14);
      const o = i * 3;
      this.wake(i);
      this.vel[o] += (Math.cos(a) * d - this.pos[o]) * 5;
      this.vel[o + 2] += (Math.sin(a) * d - this.pos[o + 2]) * 5;
      this.vel[o + 1] += 0.8 + Math.random() * 0.6;
    }
  }

  // 불발 알을 그을린 색으로 (k: 0=원래 색, 1=완전히 그을림)
  scorch(k) {
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      c.copy(this.kernelColor);
      if (this.dud[i]) c.lerp(this.scorchColor, k);
      this.kernels.setColorAt(i, c);
    }
    this.kernels.instanceColor.needsUpdate = true;
  }

  setColor(i, color) {
    this.popcorn.setColorAt(i, color);
    this.popcorn.instanceColor.needsUpdate = true;
  }

  // 그릇으로 날아가며 치워지는 연출
  startCollect(target) {
    let k = 0, total = 0;
    for (let i = 0; i < N; i++) if (this.state[i] !== ST.NONE) total++;
    const stagger = Math.min(0.012, 0.9 / Math.max(1, total)); // 많아도 1초 남짓에 다 치운다
    for (let i = 0; i < N; i++) {
      if (this.state[i] === ST.NONE) continue;
      const c = this.collect[i];
      this.position(i, c.from);
      c.to.copy(target).add(this._v.set((Math.random() - 0.5) * 0.5, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.5));
      c.delay = k * stagger + Math.random() * 0.15;
      c.t = 0;
      c.kernel = this.state[i] === ST.KERNEL || this.state[i] === ST.HELD;
      this.state[i] = ST.COLLECT;
      k++;
    }
  }

  get collecting() {
    for (let i = 0; i < N; i++) if (this.state[i] === ST.COLLECT) return true;
    return false;
  }

  step(dt, heat) {
    if (dt <= 0) return;
    const sub = 2;
    const h = dt / sub;
    this.contact.fill(0);
    this.support.fill(0);
    for (let s = 0; s < sub; s++) this.substep(h, heat);
    // 회전 감쇠 + 잠들기
    const frames = dt * 60; // 프레임 속도가 달라도 같은 감쇠가 되도록 60fps 기준으로 환산
    const dampAir = Math.pow(ANG_DAMP_AIR, frames);
    const dampContact = Math.pow(ANG_DAMP_CONTACT, frames);
    const V = this.vel;
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== ST.KERNEL && this.state[i] !== ST.POP) continue;
      if (this.state[i] === ST.POP) this.popT[i] += dt;
      if (this.sleep[i]) continue;
      const w = this.ang[i];
      const wl = w.length();
      if (wl > 1e-3) {
        this._q.setFromAxisAngle(this._v.copy(w).divideScalar(wl), wl * dt);
        this.quat[i].premultiply(this._q);
      }
      w.multiplyScalar(this.contact[i] ? dampContact : dampAir);
      const o = i * 3;
      const lin = Math.sqrt(V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2]);
      // 받쳐진 상태에서만 잠든다 (공중에서 멈춘 순간 잠들지 않게)
      const wl2 = w.length();
      if (this.support[i] && lin < SLEEP_LIN && wl2 < SLEEP_ANG) {
        this.stillT[i] += dt;
      } else {
        this.stillT[i] = 0;
      }
      // 보조: 밀고 밀리며 제자리에서 꼼지락거리기만 하는 경우도 잠재운다
      const A = this.anchor;
      const dx = this.pos[o] - A[o], dy = this.pos[o + 1] - A[o + 1], dz = this.pos[o + 2] - A[o + 2];
      if (dx * dx + dy * dy + dz * dz > ANCHOR_DIST * ANCHOR_DIST) {
        A[o] = this.pos[o]; A[o + 1] = this.pos[o + 1]; A[o + 2] = this.pos[o + 2];
        this.anchorT[i] = 0;
      } else {
        this.anchorT[i] += dt;
      }
      if (this.stillT[i] >= SLEEP_TIME || (this.anchorT[i] >= ANCHOR_TIME && wl2 < SLEEP_ANG * 4)) {
        this.sleep[i] = 1;
        V[o] = V[o + 1] = V[o + 2] = 0;
        w.set(0, 0, 0);
      }
    }
    // 치우기
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== ST.COLLECT) continue;
      const c = this.collect[i];
      c.t += dt;
      const k = THREE.MathUtils.clamp((c.t - c.delay) / 0.55, 0, 1);
      const e = k * k * (3 - 2 * k);
      this.pos[i * 3] = c.from.x + (c.to.x - c.from.x) * e;
      this.pos[i * 3 + 2] = c.from.z + (c.to.z - c.from.z) * e;
      this.pos[i * 3 + 1] = c.from.y + (c.to.y - c.from.y) * e + Math.sin(e * Math.PI) * 1.6;
      if (k >= 1) this.state[i] = ST.NONE;
    }
  }

  substep(h, heat) {
    const P = this.pos, V = this.vel, R = this.r, S = this.state, Z = this.sleep;
    const C = this.contact, U = this.support;
    const active = (k) => S[k] === ST.KERNEL || S[k] === ST.POP;
    for (let i = 0; i < N; i++) {
      if (!active(i)) continue;
      const o = i * 3;
      // 달궈진 팬 위의 알은 가끔 달그락 (알만, 팝콘은 아님)
      if (heat && S[i] === ST.KERNEL && Math.random() < 0.004) {
        this.wake(i);
        V[o + 1] += 0.5 + Math.random() * 0.4;
        V[o] += (Math.random() - 0.5) * 0.4;
        V[o + 2] += (Math.random() - 0.5) * 0.4;
      }
      if (Z[i]) continue; // 잠든 알은 고정
      V[o + 1] += G * h;
      P[o] += V[o] * h; P[o + 1] += V[o + 1] * h; P[o + 2] += V[o + 2] * h;
    }
    // 서로 밀어내기: 한 번에 겹친 거리의 30%만, 회전은 건드리지 않는다
    for (let i = 0; i < N; i++) {
      if (!active(i)) continue;
      const oi = i * 3;
      for (let j = i + 1; j < N; j++) {
        if (!active(j)) continue;
        if (Z[i] && Z[j]) continue; // 잠든 알끼리는 밀어내지 않는다
        const oj = j * 3;
        const dx = P[oj] - P[oi], dy = P[oj + 1] - P[oi + 1], dz = P[oj + 2] - P[oi + 2];
        const min = (R[i] + R[j]) * 0.92;
        const d2 = dx * dx + dy * dy + dz * dz;
        const near = min * CONTACT_MARGIN;
        if (d2 >= near * near || d2 < 1e-10) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d, nz = dz / d;
        C[i] = C[j] = 1;
        if (ny > 0.15) U[j] = 1; else if (ny < -0.15) U[i] = 1;
        if (d >= min) continue; // 닿기만 했고 겹치지는 않음
        const rv = (V[oj] - V[oi]) * nx + (V[oj + 1] - V[oi + 1]) * ny + (V[oj + 2] - V[oi + 2]) * nz;
        // 세게 부딪히면 잠든 쪽을 깨운다
        if ((Z[i] || Z[j]) && -rv > WAKE_IMPACT) { this.wake(i); this.wake(j); }
        // 질량비 (작은 알이 덜 밀리게). 잠든 쪽은 움직이지 않는 받침으로 취급
        let wi, wj;
        if (Z[i]) { wi = 0; wj = 1; } else if (Z[j]) { wi = 1; wj = 0; } else {
          const mi = R[i] * R[i] * R[i], mj = R[j] * R[j] * R[j];
          wi = mj / (mi + mj); wj = mi / (mi + mj);
        }
        const pen = (min - d) * PUSH_MAX;
        P[oi] -= nx * pen * wi; P[oi + 1] -= ny * pen * wi; P[oi + 2] -= nz * pen * wi;
        P[oj] += nx * pen * wj; P[oj + 1] += ny * pen * wj; P[oj + 2] += nz * pen * wj;
        // (위에서 이미 표시) 위에 올라탄 쪽은 받쳐진 것으로 → 층층이 쌓여도 잠들 수 있다
        if (rv < 0) {
          // 다가오는 속도만 없앤다 (튕김 없음 → 떨림 방지)
          const imp = -rv;
          V[oi] -= nx * imp * wi; V[oi + 1] -= ny * imp * wi; V[oi + 2] -= nz * imp * wi;
          V[oj] += nx * imp * wj; V[oj + 1] += ny * imp * wj; V[oj + 2] += nz * imp * wj;
        }
      }
    }
    // 팬 바닥과 벽
    for (let i = 0; i < N; i++) {
      if (!active(i) || Z[i]) continue;
      const o = i * 3, r = R[i];
      if (P[o + 1] - r <= PAN.floor + 0.002) {
        P[o + 1] = Math.max(P[o + 1], PAN.floor + r);
        if (V[o + 1] < 0) V[o + 1] = V[o + 1] < -0.8 ? -V[o + 1] * 0.32 : 0;
        const f = Math.max(0, 1 - 7 * h);
        V[o] *= f; V[o + 2] *= f;
        C[i] = 1;
        U[i] = 1;
      }
      const rr = Math.hypot(P[o], P[o + 2]);
      const wy = P[o + 1] - r * 0.6;
      const lim = panInnerRadius(wy) - r;
      if (rr > lim && rr > 1e-6) {
        const ux = P[o] / rr, uz = P[o + 2] / rr;
        P[o] = ux * lim; P[o + 2] = uz * lim;
        // 경사진 벽은 비탈면: 안쪽-위를 향하는 법선으로 받쳐 준다 (테두리 위는 수직 벽)
        const k = wy < PAN.rimY ? (PAN.innerRimR - PAN.innerBottomR) / (PAN.rimY - PAN.floor) : 0;
        const inv = 1 / Math.sqrt(1 + k * k);
        const nx = -ux * inv, ny = k * inv, nz = -uz * inv; // 벽에서 팬 안쪽으로 향하는 법선
        const vn = V[o] * nx + V[o + 1] * ny + V[o + 2] * nz;
        if (vn < 0) { V[o] -= nx * vn; V[o + 1] -= ny * vn; V[o + 2] -= nz * vn; }
        C[i] = 1;
        if (k > 0) U[i] = 1;
      }
      // 받쳐진 상태의 느린 미끄러짐은 정지 마찰로 멈춘다
      if (U[i]) {
        const sp = Math.sqrt(V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2]);
        if (sp < STATIC_FRICTION) { V[o] = 0; V[o + 1] = 0; V[o + 2] = 0; }
        else { const f = Math.max(0, 1 - 8 * h); V[o] *= f; V[o + 2] *= f; }
      }
      // 공기 저항
      V[o] *= 1 - 0.3 * h; V[o + 2] *= 1 - 0.3 * h;
    }
  }

  writeMatrices(time) {
    const m = this._m, v = this._v, s = this._s;
    for (let i = 0; i < N; i++) {
      const st = this.state[i];
      const o = i * 3;
      v.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]);
      if (st === ST.KERNEL || st === ST.HELD || (st === ST.COLLECT && this.collect[i].kernel)) {
        if (this.shake[i] > 0) {
          const a = this.shake[i];
          v.x += (Math.random() - 0.5) * a; v.y += Math.random() * a * 0.6; v.z += (Math.random() - 0.5) * a;
        }
        let sc = 1;
        if (st === ST.HELD) sc = this.heldScale ? this.heldScale[i] : 1;
        if (st === ST.COLLECT) sc = 1 - THREE.MathUtils.clamp((this.collect[i].t - this.collect[i].delay - 0.4) / 0.15, 0, 1);
        s.set(KERNEL_R, KERNEL_R, KERNEL_R).multiplyScalar(sc * this.swell[i]);
        m.compose(v, this.quat[i], s);
        this.kernels.setMatrixAt(i, m);
        this.popcorn.setMatrixAt(i, this._zero);
      } else if (st === ST.POP || st === ST.COLLECT || st === ST.FLY) {
        let sc, stretch = 1;
        if (st === ST.POP) {
          // 스쿼시 앤 스트레치: 0.12초 동안 0.6 → 1.25 → 1.0, 커질 때는 위로 늘어나고 돌아올 때는 납작하게
          const k = Math.min(1, this.popT[i] / POP_GROW_TIME);
          if (k < 0.45) {
            const a = k / 0.45;
            sc = 0.6 + 0.65 * (1 - (1 - a) * (1 - a));
            stretch = 1 + 0.22 * Math.sin(a * Math.PI * 0.5);
          } else {
            const a = (k - 0.45) / 0.55;
            sc = 1.25 - 0.25 * a * a * (3 - 2 * a);
            stretch = 1 + 0.22 * Math.cos(a * Math.PI * 0.5) - 0.16 * Math.sin(a * Math.PI);
          }
        } else if (st === ST.FLY) {
          sc = this.heldScale[i];
        } else {
          sc = 1 - THREE.MathUtils.clamp((this.collect[i].t - this.collect[i].delay - 0.4) / 0.15, 0, 1) * 0.9;
        }
        const base = 0.115 * this.size[i] * sc;
        const side = 1 / Math.sqrt(stretch); // 부피를 대략 유지
        s.set(base * side, base * 0.92 * stretch, base * side);
        m.compose(v, this.quat[i], s);
        this.popcorn.setMatrixAt(i, m);
        this.kernels.setMatrixAt(i, this._zero);
      } else {
        this.kernels.setMatrixAt(i, this._zero);
        this.popcorn.setMatrixAt(i, this._zero);
      }
    }
    this.kernels.instanceMatrix.needsUpdate = true;
    this.popcorn.instanceMatrix.needsUpdate = true;
  }
}
