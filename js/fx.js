// 파티클, 빛 스프라이트, 빛기둥 등 시각 효과
import * as THREE from 'three';
import { radialTexture } from './kitchen.js';

const glowTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 128);

function starTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillRect(s / 2 - 1, 4, 2, s - 8);
  g.fillRect(4, s / 2 - 1, s - 8, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 반짝이 파티클 (Points 한 번의 draw call)
export class Sparkles {
  constructor(scene, max = 300) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.base = new Float32Array(max * 3);
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.16, map: starTexture(), vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -100;
  }

  burst(p, color, n = 10, speed = 1.5, life = 0.7) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 0.8 + 0.2;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.vel[i * 3] = Math.cos(a) * speed * (1 - u * 0.5);
      this.vel[i * 3 + 1] = speed * u * 1.4;
      this.vel[i * 3 + 2] = Math.sin(a) * speed * (1 - u * 0.5);
      this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b;
      this.maxLife[i] = this.life[i] = life * (0.6 + Math.random() * 0.6);
    }
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.vel[i * 3 + 1] -= 2.5 * dt;
      for (let j = 0; j < 3; j++) {
        this.vel[i * 3 + j] *= 1 - 2 * dt;
        this.pos[i * 3 + j] += this.vel[i * 3 + j] * dt;
        this.col[i * 3 + j] = this.base[i * 3 + j] * k * (0.7 + 0.3 * Math.sin(this.life[i] * 40 + i));
      }
      if (this.life[i] <= 0) this.pos[i * 3 + 1] = -100;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    for (let i = 0; i < this.max; i++) this.pos[i * 3 + 1] = -100;
  }
}

// 부드러운 빛 스프라이트 풀 (예고 빛, 등급 후광)
export class GlowPool {
  constructor(scene, n = 40) {
    this.items = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xffffff, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 0,
      }));
      s.visible = false;
      s.renderOrder = 5;
      scene.add(s);
      this.items.push(s);
    }
  }
  get() {
    const s = this.items.find((x) => !x.visible);
    if (!s) return null;
    s.visible = true;
    return s;
  }
  release(s) { if (s) { s.visible = false; s.material.opacity = 0; } }
  clear() { this.items.forEach((s) => this.release(s)); }
}

function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 256, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 256);
  // 가장자리를 부드럽게
  const img = g.getImageData(0, 0, 64, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 64; x++) {
      const e = Math.sin((x / 63) * Math.PI);
      img.data[(y * 64 + x) * 4 + 3] *= e * e;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 에픽: 위로 솟는 빛기둥
export class Beams {
  constructor(scene) {
    this.scene = scene;
    this.tex = beamTexture();
    this.geo = new THREE.CylinderGeometry(0.22, 0.32, 1, 20, 1, true).translate(0, 0.5, 0);
    this.list = [];
  }
  spawn(p, color, height = 5, dur = 1.6) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
      map: this.tex, color, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    m.position.copy(p);
    m.scale.set(1, 0.01, 1);
    this.scene.add(m);
    this.list.push({ m, t: 0, dur, height });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.t += dt;
      const k = b.t / b.dur;
      const rise = 1 - Math.pow(1 - Math.min(1, b.t / 0.35), 3);
      b.m.scale.set(1 + k * 0.6, b.height * rise, 1 + k * 0.6);
      b.m.material.opacity = k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4);
      b.m.rotation.y += dt * 2;
      if (k >= 1) {
        this.scene.remove(b.m);
        b.m.material.dispose();
        this.list.splice(i, 1);
      }
    }
  }
}
