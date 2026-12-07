// Web Audio API 로만 합성하는 효과음 (오디오 파일 없음)
// 등급 효과음(sparkle/ding/chord/choir/musicBox)의 r 인자는 조옮김 배율: 연쇄 음높이에 맞춘다
export class Sfx {
  constructor() {
    this.ctx = null;
    this.hiss = null;
  }

  // 첫 터치 때 호출 (iPad Safari 는 사용자 제스처 안에서 시작해야 소리가 난다)
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(comp).connect(this.ctx.destination);
      // 백색 잡음 버퍼
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // 무음 한 번 재생 (iOS 잠금 해제)
      const s = this.ctx.createBufferSource();
      s.buffer = this.ctx.createBuffer(1, 1, 22050);
      s.connect(this.ctx.destination);
      s.start(0);
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  get ok() { return this.ctx && this.ctx.state === 'running'; }
  get now() { return this.ctx.currentTime; }

  env(gainNode, t, a, peak, d) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + a);
    g.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  noiseSrc(t, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.start(t, Math.random() * 0.5, dur);
    return s;
  }

  tone(type, freq, t, a, peak, d, dest = this.master, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    const g = this.ctx.createGain();
    this.env(g, t, a, peak, d);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + a + d + 0.05);
    return o;
  }

  // 연쇄 박자의 "딱": 사인파(어택 3ms, 디케이 90ms) + 아주 짧은 노이즈 클릭
  beat(hz, vol = 1) {
    if (!this.ok) return;
    const t = this.now;
    // 몸통: 살짝 위에서 떨어지며 자리 잡는 사인파 → 탄력 있는 느낌
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(hz * 1.04, t);
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.02);
    const g = this.ctx.createGain();
    this.env(g, t, 0.003, 0.42 * vol, 0.09);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.12);
    // 배음 한 겹 (옥타브 위, 아주 짧게)
    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = hz * 2;
    const g2 = this.ctx.createGain();
    this.env(g2, t, 0.002, 0.1 * vol, 0.04);
    o2.connect(g2).connect(this.master);
    o2.start(t);
    o2.stop(t + 0.06);
    // 타격 클릭: 6ms 노이즈
    const n = this.noiseSrc(t, 0.012);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 1.2;
    const gn = this.ctx.createGain();
    this.env(gn, t, 0.0008, 0.55 * vol, 0.006);
    n.connect(bp).connect(gn).connect(this.master);
  }

  // 맨 위 음에 닿은 뒤 매 박자에 얹는 작은 "찰랑"
  chime(hz) {
    if (!this.ok) return;
    const t = this.now + 0.01;
    this.tone('sine', hz * 3, t, 0.002, 0.045, 0.12);
    this.tone('sine', hz * 4.02, t + 0.012, 0.002, 0.03, 0.09);
  }

  // 연쇄가 끊길 때 낮은 "퐁"
  pong() {
    if (!this.ok) return;
    const t = this.now;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(196, t);
    o.frequency.exponentialRampToValueAtTime(118, t + 0.22);
    const g = this.ctx.createGain();
    this.env(g, t, 0.006, 0.32, 0.3);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
  }

  // 신기록 팡파르
  fanfare() {
    if (!this.ok) return;
    const t = this.now + 0.02;
    const notes = [[523.25, 0, 0.12], [659.25, 0.1, 0.12], [783.99, 0.2, 0.12], [1046.5, 0.32, 0.5]];
    notes.forEach(([f, dt, d]) => {
      this.tone('sawtooth', f, t + dt, 0.01, 0.05, d);
      this.tone('triangle', f, t + dt, 0.008, 0.14, d + 0.1);
    });
    this.tone('triangle', 783.99, t + 0.32, 0.01, 0.08, 0.6);
    this.tone('triangle', 659.25, t + 0.32, 0.01, 0.06, 0.6);
  }

  // 라이터 딸깍
  click() {
    if (!this.ok) return;
    const t = this.now;
    for (const [dt, f] of [[0, 3800], [0.045, 2600]]) {
      const n = this.noiseSrc(t + dt, 0.03);
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = f;
      const g = this.ctx.createGain();
      this.env(g, t + dt, 0.001, 0.8, 0.025);
      n.connect(hp).connect(g).connect(this.master);
    }
    this.tone('square', 1800, t, 0.001, 0.08, 0.02);
  }

  // 화르륵 + 지속되는 쉬익 소리
  ignite() {
    if (!this.ok) return;
    const t = this.now;
    const n = this.noiseSrc(t, 0.7);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.exponentialRampToValueAtTime(2200, t + 0.25);
    lp.frequency.exponentialRampToValueAtTime(700, t + 0.6);
    const g = this.ctx.createGain();
    this.env(g, t, 0.06, 0.7, 0.55);
    n.connect(lp).connect(g).connect(this.master);
    // 지속음
    this.stopHiss();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.6;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.0001, t);
    hg.gain.linearRampToValueAtTime(0.06, t + 0.6);
    src.connect(bp).connect(hg).connect(this.master);
    src.start(t);
    this.hiss = { src, hg };
  }

  stopHiss() {
    if (!this.hiss || !this.ctx) return;
    const t = this.now;
    this.hiss.hg.gain.cancelScheduledValues(t);
    this.hiss.hg.gain.setValueAtTime(this.hiss.hg.gain.value, t);
    this.hiss.hg.gain.linearRampToValueAtTime(0.0001, t + 0.4);
    this.hiss.src.stop(t + 0.45);
    this.hiss = null;
  }

  // 봉지 바스락 + 알 쏟아지는 소리
  rustle() {
    if (!this.ok) return;
    const t = this.now;
    const n = this.noiseSrc(t, 0.5);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const g = this.ctx.createGain();
    this.env(g, t, 0.05, 0.25, 0.4);
    n.connect(hp).connect(g).connect(this.master);
  }

  tick(vol = 0.25) {
    if (!this.ok) return;
    const t = this.now;
    this.tone('triangle', 2400 + Math.random() * 1600, t, 0.001, vol, 0.03);
  }

  // 버터: 작은 반짝임
  sparkle(r = 1) {
    if (!this.ok) return;
    const t = this.now + 0.03;
    for (let i = 0; i < 3; i++) this.tone('sine', (3200 + i * 700 + Math.random() * 300) * r, t + i * 0.04, 0.003, 0.08, 0.15);
  }

  // 레어: 맑은 띠링
  ding(r = 1) {
    if (!this.ok) return;
    const t = this.now + 0.02;
    [[1568 * r, 0], [2093 * r, 0.09]].forEach(([f, dt]) => {
      this.tone('sine', f, t + dt, 0.004, 0.28, 1.1);
      this.tone('sine', f * 2.76, t + dt, 0.002, 0.05, 0.4);
    });
  }

  // 에픽: 화음
  chord(r = 1) {
    if (!this.ok) return;
    const t = this.now + 0.02;
    [523.25, 659.25, 783.99, 1046.5].map((f) => f * r).forEach((f, i) => {
      this.tone('triangle', f, t + i * 0.035, 0.02, 0.16, 1.3);
      this.tone('sine', f * 2, t + i * 0.035, 0.01, 0.04, 0.8);
    });
  }

  // 전설: 합창 같은 "아—" 화음
  choir(r = 1) {
    if (!this.ok) return;
    const t = this.now + 0.02;
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.5, t + 0.35);
    out.gain.setValueAtTime(0.5, t + 1.4);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    // 모음 '아' 포먼트
    const formants = [[800, 6, 1], [1150, 8, 0.6], [2900, 10, 0.25]].map(([f, q, gn]) => {
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.value = gn * 2.2;
      bp.connect(g).connect(out);
      return bp;
    });
    out.connect(this.master);
    [261.63, 329.63, 392.0, 523.25, 659.25].map((f) => f * r).forEach((f) => {
      for (const det of [-9, 0, 8]) {
        const o = this.ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        const vib = this.ctx.createOscillator();
        vib.frequency.value = 5 + Math.random();
        const vg = this.ctx.createGain();
        vg.gain.value = 6;
        vib.connect(vg).connect(o.detune);
        const g = this.ctx.createGain();
        g.gain.value = 0.05;
        o.connect(g);
        formants.forEach((bp) => g.connect(bp));
        o.start(t); vib.start(t);
        o.stop(t + 2.7); vib.stop(t + 2.7);
      }
    });
    // 반짝이는 종소리 위에 얹기
    [1046.5, 1318.5, 1568].forEach((f, i) => this.tone('sine', f * r, t + 0.1 + i * 0.12, 0.005, 0.12, 1.2));
  }

  // 신화: 오르골
  musicBox(r = 1) {
    if (!this.ok) return;
    const t = this.now + 0.05;
    const notes = [76, 79, 84, 83, 79, 76, 81, 79, 84, 88]; // MIDI
    notes.forEach((m, i) => {
      const f = 440 * Math.pow(2, (m - 69) / 12) * r;
      const tt = t + i * 0.2;
      this.tone('sine', f, tt, 0.002, 0.3, 1.0);
      this.tone('sine', f * 4.02, tt, 0.001, 0.06, 0.25);
      this.tone('triangle', f * 2, tt, 0.002, 0.05, 0.5);
    });
  }

  // 낚시(금빛 떨림 후 일반) 때 김빠지는 소리
  fizzle() {
    if (!this.ok) return;
    const t = this.now + 0.05;
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(700, t);
    o.frequency.exponentialRampToValueAtTime(260, t + 0.3);
    const g = this.ctx.createGain();
    this.env(g, t, 0.01, 0.12, 0.3);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
  }

  // 예고 떨림: 높아지는 웅웅
  warn(colorPitch = 1) {
    if (!this.ok) return;
    const t = this.now;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(300 * colorPitch, t);
    o.frequency.exponentialRampToValueAtTime(900 * colorPitch, t + 0.5);
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 22;
    const lg = this.ctx.createGain();
    lg.gain.value = 30;
    lfo.connect(lg).connect(o.frequency);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + 0.52);
    o.connect(g).connect(this.master);
    o.start(t); lfo.start(t);
    o.stop(t + 0.55); lfo.stop(t + 0.55);
  }

  // 동전 짤랑 (촤라락 올라갈 때 여러 번)
  coin(pitch = 1, vol = 0.18) {
    if (!this.ok) return;
    const t = this.now;
    const f = 1975 * pitch * (0.97 + Math.random() * 0.06);
    this.tone('sine', f, t, 0.001, vol, 0.12);
    this.tone('sine', f * 1.5, t + 0.035, 0.001, vol * 0.8, 0.18);
    this.tone('triangle', f * 2.7, t, 0.001, vol * 0.15, 0.05);
  }

  // 정산 끝: 동전 와르르 + 반짝
  coinsTotal() {
    if (!this.ok) return;
    const t = this.now;
    for (let i = 0; i < 7; i++) {
      const f = 1800 + Math.random() * 1400;
      this.tone('sine', f, t + i * 0.035 + Math.random() * 0.02, 0.001, 0.12, 0.16);
    }
    [1318.5, 1568, 2093].forEach((f, i) => this.tone('triangle', f, t + 0.25 + i * 0.07, 0.004, 0.14, 0.5));
  }

  // 업그레이드 구매
  buy() {
    if (!this.ok) return;
    const t = this.now;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone('triangle', f, t + i * 0.06, 0.004, 0.16, 0.35);
      this.tone('sine', f * 2, t + i * 0.06, 0.002, 0.05, 0.2);
    });
    this.coin(1.2, 0.15);
  }

  // 돈이 부족할 때
  nope() {
    if (!this.ok) return;
    const t = this.now;
    this.tone('triangle', 330, t, 0.005, 0.12, 0.12);
    this.tone('triangle', 262, t + 0.1, 0.005, 0.12, 0.16);
  }

  // 결과창 종이 소리
  paper() {
    if (!this.ok) return;
    const t = this.now;
    const n = this.noiseSrc(t, 0.25);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3000;
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    this.env(g, t, 0.02, 0.2, 0.2);
    n.connect(bp).connect(g).connect(this.master);
  }
}
