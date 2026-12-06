// 옥수수알/팝콘: 직접 만든 간단한 물리 + InstancedMesh 렌더링
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, instancedToon } from './toon.js';
import { PAN, panInnerRadius } from './kitchen.js';

export const N = 250; // 최대 알 개수 (가장 큰 팬 기준). 실제 개수는 팬 단계에 따라 쏟는 양으로 정해진다
export const ST = { NONE: 0, KERNEL: 1, POP: 3, COLLECT: 4 };

const G = -14;           // 중력 (보기 좋게 조정한 값)
const KERNEL_R = 0.05;
const POP_R = 0.1;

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
    this.grade = new Int8Array(N);
    this.dud = new Uint8Array(N);        // 1 이면 절대 터지지 않는 불발 알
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
    this.grade.fill(-1);
    this.dud.fill(0);
    this.scorch(0);
    this.writeMatrices(0);
  }

  spawn(i, p, v, dud = false) {
    this.state[i] = ST.KERNEL;
    this.dud[i] = dud ? 1 : 0;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.r[i] = KERNEL_R;
    this.quat[i].setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    this.ang[i].set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12);
  }

  position(i, out = new THREE.Vector3()) {
    return out.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
  }

  pop(i, grade, color) {
    this.state[i] = ST.POP;
    this.grade[i] = grade;
    this.popT[i] = 0;
    this.shake[i] = 0;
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
      c.kernel = this.state[i] === ST.KERNEL;
      this.state[i] = ST.COLLECT;
      k++;
    }
  }

  get collecting() {
    for (let i = 0; i < N; i++) if (this.state[i] === ST.COLLECT) return true;
    return false;
  }

  step(dt, heat) {
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this.substep(h, heat);
    // 회전
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== ST.KERNEL && this.state[i] !== ST.POP) continue;
      const w = this.ang[i];
      const wl = w.length();
      if (wl > 1e-3) {
        this._q.setFromAxisAngle(this._v.copy(w).divideScalar(wl), wl * dt);
        this.quat[i].premultiply(this._q);
      }
      const onFloor = this.pos[i * 3 + 1] - this.r[i] <= PAN.floor + 0.02;
      w.multiplyScalar(onFloor ? Math.max(0, 1 - 5 * dt) : 1);
      if (this.state[i] === ST.POP) this.popT[i] += dt;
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
    const P = this.pos, V = this.vel, R = this.r, S = this.state;
    for (let i = 0; i < N; i++) {
      if (S[i] !== ST.KERNEL && S[i] !== ST.POP) continue;
      const o = i * 3;
      V[o + 1] += G * h;
      // 달궈진 팬 위의 알은 가끔 달그락
      if (heat && S[i] === ST.KERNEL && Math.random() < 0.004) {
        V[o + 1] += 0.5 + Math.random() * 0.4;
        V[o] += (Math.random() - 0.5) * 0.4;
        V[o + 2] += (Math.random() - 0.5) * 0.4;
      }
      P[o] += V[o] * h; P[o + 1] += V[o + 1] * h; P[o + 2] += V[o + 2] * h;
    }
    // 서로 밀어내기 (위치 보정 + 속도 감쇠)
    for (let i = 0; i < N; i++) {
      if (S[i] !== ST.KERNEL && S[i] !== ST.POP) continue;
      const oi = i * 3;
      for (let j = i + 1; j < N; j++) {
        if (S[j] !== ST.KERNEL && S[j] !== ST.POP) continue;
        const oj = j * 3;
        const dx = P[oj] - P[oi], dy = P[oj + 1] - P[oi + 1], dz = P[oj + 2] - P[oi + 2];
        const min = (R[i] + R[j]) * 0.92;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= min * min || d2 < 1e-10) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d, nz = dz / d;
        // 무거운(작은) 알이 덜 밀리도록 질량비
        const mi = R[i] * R[i] * R[i], mj = R[j] * R[j] * R[j];
        const wi = mj / (mi + mj), wj = mi / (mi + mj);
        const pen = (min - d) * 0.8;
        P[oi] -= nx * pen * wi; P[oi + 1] -= ny * pen * wi; P[oi + 2] -= nz * pen * wi;
        P[oj] += nx * pen * wj; P[oj + 1] += ny * pen * wj; P[oj + 2] += nz * pen * wj;
        const rv = (V[oj] - V[oi]) * nx + (V[oj + 1] - V[oi + 1]) * ny + (V[oj + 2] - V[oi + 2]) * nz;
        if (rv < 0) {
          const imp = -rv * 1.2;
          V[oi] -= nx * imp * wi; V[oi + 1] -= ny * imp * wi; V[oi + 2] -= nz * imp * wi;
          V[oj] += nx * imp * wj; V[oj + 1] += ny * imp * wj; V[oj + 2] += nz * imp * wj;
        }
      }
    }
    // 팬 바닥과 벽
    for (let i = 0; i < N; i++) {
      if (S[i] !== ST.KERNEL && S[i] !== ST.POP) continue;
      const o = i * 3, r = R[i];
      if (P[o + 1] - r < PAN.floor) {
        P[o + 1] = PAN.floor + r;
        if (V[o + 1] < 0) V[o + 1] = V[o + 1] < -0.8 ? -V[o + 1] * 0.32 : 0;
        const f = Math.max(0, 1 - 7 * h);
        V[o] *= f; V[o + 2] *= f;
      }
      const rr = Math.hypot(P[o], P[o + 2]);
      const lim = panInnerRadius(P[o + 1] - r * 0.6) - r;
      if (rr > lim && rr > 1e-6) {
        const nx = P[o] / rr, nz = P[o + 2] / rr;
        P[o] = nx * lim; P[o + 2] = nz * lim;
        const vr = V[o] * nx + V[o + 2] * nz;
        if (vr > 0) { V[o] -= nx * vr * 1.35; V[o + 2] -= nz * vr * 1.35; }
        // 경사진 벽은 아래로 미끄러지게
        if (P[o + 1] - r < PAN.floor + 0.3) { V[o] -= nx * 0.6 * h * 10; V[o + 2] -= nz * 0.6 * h * 10; }
      }
      // 거의 멈춘 알은 재우기
      const sp = V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2];
      if (sp < 0.004) { V[o] *= 0.8; V[o + 2] *= 0.8; }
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
      if (st === ST.KERNEL || (st === ST.COLLECT && this.collect[i].kernel)) {
        if (this.shake[i] > 0) {
          const a = this.shake[i];
          v.x += (Math.random() - 0.5) * a; v.y += Math.random() * a * 0.6; v.z += (Math.random() - 0.5) * a;
        }
        let sc = 1;
        if (st === ST.COLLECT) sc = 1 - THREE.MathUtils.clamp((this.collect[i].t - this.collect[i].delay - 0.4) / 0.15, 0, 1);
        s.set(KERNEL_R, KERNEL_R, KERNEL_R).multiplyScalar(sc);
        m.compose(v, this.quat[i], s);
        this.kernels.setMatrixAt(i, m);
        this.popcorn.setMatrixAt(i, this._zero);
      } else if (st === ST.POP || st === ST.COLLECT) {
        let sc;
        if (st === ST.POP) {
          // 0.18초 동안 오버슈트하며 부풀기
          const k = Math.min(1, this.popT[i] / 0.18);
          sc = k < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - k, 3)) * (1 + Math.sin(k * Math.PI) * 0.35) : 1;
        } else {
          sc = 1 - THREE.MathUtils.clamp((this.collect[i].t - this.collect[i].delay - 0.4) / 0.15, 0, 1) * 0.9;
        }
        const base = 0.115 * this.size[i] * sc;
        s.set(base, base * 0.92, base);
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
