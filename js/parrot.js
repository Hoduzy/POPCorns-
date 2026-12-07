// 꼬꼬마 3세 (왕관 쓴 왕관앵무) / 꼬꼬마 4세 (선글라스): 저폴리 둥근 도형 + 툰 셰이딩 + 외곽선
import * as THREE from 'three';
import { toon, toonMesh } from './toon.js';

const C = {
  body: 0x9c9ca2,
  bodyDark: 0x7f7f86,
  belly: 0xb9b9bd,
  wingPatch: 0xf1ede2,
  face: 0xf6d76a,
  cheek: 0xf0883a,
  beak: 0x8e8580,
  eye: 0x2a2220,
  feet: 0xd99a82,
  crown: 0xe9b934,
  gemR: 0xd9546a,
  gemB: 0x6ec3ff,
};

const ball = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);

// opts.crown: 왕관, opts.glasses: 선글라스
export function makeParrot({ crown = true, glasses = false } = {}) {
  const root = new THREE.Group();     // 발 위치 (조리대 위)
  const body = new THREE.Group();     // 몸 전체 (까딱/찌그러짐)
  root.add(body);

  // 발
  for (const x of [-0.11, 0.11]) {
    const f = toonMesh(new THREE.CapsuleGeometry(0.045, 0.1, 4, 8), C.feet, { outline: 0.01 });
    f.rotation.x = Math.PI / 2;
    f.position.set(x, 0.04, 0.05);
    body.add(f);
  }
  // 몸통 + 배
  const torso = toonMesh(ball(0.36, 16, 12), C.body, { outline: 0.016 });
  torso.scale.set(1, 1.22, 0.95);
  torso.position.y = 0.5;
  const belly = toonMesh(ball(0.29, 14, 10), C.belly, { outline: 0 });
  belly.scale.set(0.95, 1.15, 0.7);
  belly.position.set(0, 0.45, 0.13);
  // 꼬리 (뒤로 길게)
  const tail = toonMesh(new THREE.CapsuleGeometry(0.075, 0.55, 4, 8), C.bodyDark, { outline: 0.012 });
  tail.position.set(0, 0.22, -0.36);
  tail.rotation.x = -1.05;
  body.add(torso, belly, tail);

  // 날개 (어깨에서 도는 축)
  const wings = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 0.74, -0.02);
    const w = toonMesh(ball(0.24, 12, 9), C.bodyDark, { outline: 0.014 });
    w.scale.set(0.34, 1, 0.78);
    w.position.set(side * 0.04, -0.2, 0);
    const patch = toonMesh(ball(0.12, 10, 8), C.wingPatch, { outline: 0 });
    patch.scale.set(0.3, 1, 0.8);
    patch.position.set(side * 0.08, -0.12, 0.04);
    pivot.add(w, patch);
    pivot.userData.side = side;
    body.add(pivot);
    wings.push(pivot);
  }

  // 머리
  const head = new THREE.Group();
  head.position.set(0, 0.98, 0.02);
  body.add(head);
  const skull = toonMesh(ball(0.27, 16, 12), C.face, { outline: 0.016 });
  skull.scale.set(1, 0.95, 0.98);
  const nape = toonMesh(ball(0.24, 12, 9), C.body, { outline: 0 }); // 뒤통수는 회색
  nape.position.set(0, -0.06, -0.08);
  nape.scale.set(1.02, 0.9, 0.9);
  head.add(nape, skull);
  // 볼
  for (const side of [-1, 1]) {
    const ch = toonMesh(ball(0.075, 10, 8), C.cheek, { outline: 0 });
    ch.scale.set(1, 0.9, 0.45);
    ch.position.set(side * 0.18, -0.05, 0.16);
    ch.lookAt(ch.position.clone().multiplyScalar(3));
    head.add(ch);
  }
  // 눈
  const eyes = [];
  for (const side of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(side * 0.105, 0.045, 0.225);
    const pupil = new THREE.Mesh(ball(0.042, 10, 8), toon(C.eye));
    const hi = new THREE.Mesh(ball(0.013, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    hi.position.set(0.014, 0.016, 0.034);
    e.add(pupil, hi);
    head.add(e);
    eyes.push(e);
  }
  // 부리 (윗부리 + 아랫부리)
  const beak = new THREE.Group();
  beak.position.set(0, -0.04, 0.24);
  const upper = toonMesh(new THREE.ConeGeometry(0.07, 0.15, 10), C.beak, { outline: 0.01 });
  upper.rotation.x = Math.PI / 2 + 0.55;
  upper.position.set(0, 0.0, 0.03);
  const lowerPivot = new THREE.Group();
  lowerPivot.position.set(0, -0.03, 0);
  const lower = toonMesh(new THREE.ConeGeometry(0.045, 0.08, 8), 0x7a726d, { outline: 0.008 });
  lower.rotation.x = Math.PI / 2 + 0.2;
  lower.position.set(0, -0.01, 0.035);
  lowerPivot.add(lower);
  beak.add(upper, lowerPivot);
  head.add(beak);
  const beakTip = new THREE.Object3D(); // 부리 끝 (알을 무는 위치)
  beakTip.position.set(0, -0.08, 0.33);
  head.add(beakTip);

  // 볏: 노란 깃털 4가닥 (앞이마에서 뒤로 휘어짐)
  const crest = new THREE.Group();
  crest.position.set(0, 0.2, 0.08);
  head.add(crest);
  const crestFeathers = [];
  [[0.36, -0.35, 0], [0.42, -0.55, 0.06], [0.34, -0.75, -0.06], [0.26, -0.95, 0.02]].forEach(([len, rx, x], k) => {
    const piv = new THREE.Group();
    piv.position.set(x, 0, -k * 0.03);
    piv.rotation.x = rx;
    const f = toonMesh(new THREE.CapsuleGeometry(0.032 - k * 0.003, len, 4, 8), C.face, { outline: 0.009 });
    f.position.y = len / 2;
    piv.add(f);
    crest.add(piv);
    crestFeathers.push(piv);
  });

  // 왕관
  let crownObj = null;
  if (crown) {
    crownObj = new THREE.Group();
    const band = toonMesh(new THREE.CylinderGeometry(0.12, 0.11, 0.08, 16, 1, true), C.crown, { outline: 0.01, matOpts: { side: THREE.DoubleSide } });
    crownObj.add(band);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const sp = toonMesh(new THREE.ConeGeometry(0.035, 0.09, 6), C.crown, { outline: 0.008 });
      sp.position.set(Math.sin(a) * 0.11, 0.075, Math.cos(a) * 0.11);
      const tip = toonMesh(ball(0.018, 6, 5), C.crown, { outline: 0 });
      tip.position.set(Math.sin(a) * 0.11, 0.125, Math.cos(a) * 0.11);
      crownObj.add(sp, tip);
    }
    const gem = toonMesh(ball(0.025, 8, 6), C.gemR, { outline: 0.006 });
    gem.position.set(0, 0, 0.12);
    const gem2 = toonMesh(ball(0.02, 8, 6), C.gemB, { outline: 0.006 });
    gem2.position.set(0.1, 0, 0.07);
    crownObj.add(gem, gem2);
    crownObj.position.set(0.04, 0.25, -0.07);
    crownObj.rotation.set(-0.25, 0, 0.18);
    head.add(crownObj);
  }
  // 선글라스
  if (glasses) {
    const g = new THREE.Group();
    const lensGeo = new THREE.CapsuleGeometry(0.06, 0.06, 4, 10);
    for (const side of [-1, 1]) {
      const l = toonMesh(lensGeo, 0x1e1a19, { outline: 0.008, matOpts: { emissive: 0x111111 } });
      l.rotation.z = Math.PI / 2;
      l.scale.set(1, 1, 0.35);
      l.position.set(side * 0.1, 0.05, 0.25);
      g.add(l);
    }
    const bridge = toonMesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), 0x1e1a19, { outline: 0 });
    bridge.position.set(0, 0.07, 0.27);
    g.add(bridge);
    head.add(g);
  }

  root.userData = {
    body, head, wings, eyes, crest, crestFeathers, crown: crownObj, beakLower: lowerPivot, beakTip,
    crownHome: crownObj ? crownObj.position.clone() : null,
    crownRot: crownObj ? crownObj.rotation.clone() : null,
  };
  return root;
}

// 애니메이션 상태. main/story 에서 값을 바꾸면 update 가 부드럽게 따라간다.
export class ParrotRig {
  constructor(root) {
    this.root = root;
    this.u = root.userData;
    this.t = Math.random() * 10;
    this.talking = false;   // 말하는 중: 몸 까딱, 볏 흔들, 부리 뻐끔
    this.point = 0;         // 0~1: 오른 날개로 가리키기
    this.flap = 0;          // 0~1: 날갯짓 (날아다닐 때)
    this.cry = 0;           // 0~1: 오열 (떨림)
    this.peck = 0;          // 0~1: 고개 숙여 쪼기
    this.lookYaw = 0;       // 고개 돌리기 (라디안)
    this.grimace = 0;       // 0~1: 찡그림 (눈 가늘게, 볏 축)
    this.whistle = 0;       // 0~1: 휘파람 (고개 들고 부리 살짝)
    this.squash = 0;        // 착지 찌그러짐 (튕기며 0으로 돌아옴)
    this.squashV = 0;
    this.blinkT = 2;
    this.crownT = -1;       // 왕관 튕김 연출 진행 시간
    this._gr = 0; this._wh = 0; this._pt = 0; this._fl = 0; this._cr = 0; this._pk = 0; this._yaw = 0; this._talk = 0;
  }

  bounceCrown() { if (this.u.crown) this.crownT = 0; }

  land(strength = 1) { this.squash = 0.35 * strength; this.squashV = 0; }

  update(dt) {
    const u = this.u;
    this.t += dt;
    const t = this.t;
    const k = (v, target, speed) => v + (target - v) * Math.min(1, dt * speed);
    this._talk = k(this._talk, this.talking ? 1 : 0, 10);
    this._pt = k(this._pt, this.point, 8);
    this._fl = k(this._fl, this.flap, 10);
    this._cr = k(this._cr, this.cry, 6);
    this._pk = k(this._pk, this.peck, 14);
    this._yaw = k(this._yaw, this.lookYaw, 5);
    this._gr = k(this._gr, this.grimace, 8);
    this._wh = k(this._wh, this.whistle, 10);

    // 착지 찌그러짐 (용수철)
    this.squashV += (-this.squash * 220 - this.squashV * 14) * dt;
    this.squash += this.squashV * dt;

    // 몸: 숨쉬기 + 말할 때 위아래 까딱 + 오열 떨림
    const breathe = Math.sin(t * 2.2) * 0.012;
    const bob = this._talk * Math.abs(Math.sin(t * 11)) * 0.06;
    const sob = this._cr * Math.sin(t * 38) * 0.02;
    u.body.position.set(sob, bob + breathe * 0.5, 0);
    const sq = this.squash;
    u.body.scale.set(1 + sq * 0.6, 1 - sq + breathe, 1 + sq * 0.6);
    u.body.rotation.x = this._pk * 0.75 + this._talk * Math.sin(t * 11) * 0.04;
    u.body.rotation.z = this._cr * Math.sin(t * 9) * 0.08;

    // 고개
    u.head.rotation.y = this._yaw + this._talk * Math.sin(t * 5.3) * 0.12;
    u.head.rotation.z = Math.sin(t * 0.9) * 0.05 + this._talk * Math.sin(t * 7) * 0.06;
    u.head.rotation.x = this._pk * 0.35 - this._cr * 0.35 - this._wh * 0.35 + this._gr * 0.12;

    // 볏 흔들림: 말할 때 크게, 평소 살랑
    const wob = (0.05 + this._talk * 0.22 + this._cr * 0.3) * (1 - this._gr * 0.7);
    u.crestFeathers.forEach((f, i) => {
      f.rotation.z = Math.sin(t * 13 + i * 0.9) * wob * 0.6;
      f.userData.rx ??= f.rotation.x;
      f.rotation.x = f.userData.rx + Math.sin(t * 11 + i) * wob * 0.5 - this._gr * (0.9 + i * 0.12); // 찡그리면 볏이 뒤로 축
    });

    // 부리 뻐끔
    u.beakLower.rotation.x = this._wh * 0.12 + (this._talk * (0.5 + 0.5 * Math.sin(t * 22)) * 0.45) + this._cr * 0.5 + this._pk * 0.3;

    // 날개: 날갯짓 / 가리키기 / 오열 시 얼굴 가리기
    u.wings.forEach((w) => {
      const side = w.userData.side;
      const flapA = this._fl * (0.6 + Math.sin(t * 34) * 0.9);
      let rz = side * (0.05 + flapA);
      let rx = 0;
      if (side > 0) { // 오른쪽(화면 기준 왼쪽 날개가 아니라 몸 기준 오른쪽)
        rz += this._pt * 1.9;
        rx -= this._pt * 0.5;
      }
      rx -= this._cr * 1.2;
      rz += side * this._cr * 0.5;
      w.rotation.set(rx, 0, rz);
    });

    // 눈 깜빡임
    this.blinkT -= dt;
    let blink = 1;
    if (this.blinkT < 0.12) blink = Math.abs(this.blinkT - 0.06) / 0.06;
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 3;
    if (this._cr > 0.3) blink = 0.25; // 질끈 감고 운다
    blink = Math.min(blink, 1 - this._gr * 0.68); // 찡그리면 눈을 가늘게
    u.eyes.forEach((e) => { e.scale.y = Math.max(0.1, blink); });

    // 왕관이 튕겨 올랐다가 다시 머리에
    if (u.crown && this.crownT >= 0) {
      this.crownT += dt;
      const c = this.crownT, D = 0.75;
      const kk = Math.min(1, c / D);
      const h = Math.sin(kk * Math.PI) * 0.55 + (kk >= 1 ? 0 : 0);
      u.crown.position.copy(u.crownHome);
      u.crown.position.y += h;
      u.crown.rotation.set(u.crownRot.x + kk * Math.PI * 2, u.crownRot.y + kk * 3, u.crownRot.z);
      if (kk >= 1) {
        this.crownT = -1;
        u.crown.position.copy(u.crownHome);
        u.crown.rotation.copy(u.crownRot);
        this.onCrown && this.onCrown();
      }
    }
  }

  // 부리 끝 월드 좌표
  beakWorld(out) {
    this.root.updateMatrixWorld(true);
    return this.u.beakTip.getWorldPosition(out);
  }

  headWorld(out) {
    this.root.updateMatrixWorld(true);
    return this.u.head.getWorldPosition(out);
  }
}
