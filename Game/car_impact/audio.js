// Web Audio API 即時音效合成系統
const AudioSys = {
  ctx: null,
  enabled: true,
  engineOsc: null,
  engineSubOsc: null,
  engineGain: null,
  screechNoise: null,
  screechGain: null,
  screechFilter: null,
  sirenOsc: null,
  sirenGain: null,
  sirenTimer: 0,

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    // 引擎主聲浪
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';

    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(engFilter);
    this.engineSubOsc.connect(engFilter);
    engFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // 輪胎打滑尖叫噪音
    const bufSize = this.ctx.sampleRate * 1.5;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

    this.screechNoise = this.ctx.createBufferSource();
    this.screechNoise.buffer = noiseBuf;
    this.screechNoise.loop = true;

    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1850;
    this.screechFilter.Q.value = 7;

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;

    this.screechNoise.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.ctx.destination);
    this.screechNoise.start();

    // 警笛
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'sine';
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);
    this.sirenOsc.start();
  },

  updateEngine(speedRatio, isThrottle, isNos) {
    if (!this.ctx || !this.enabled || !this.engineGain) return;
    const now = this.ctx.currentTime;
    const baseFreq = 52 + speedRatio * 155 + (isThrottle ? 18 : 0) + (isNos ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    const vol = 0.025 + speedRatio * 0.045 + (isThrottle ? 0.025 : 0);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  },

  updateScreech(intensity) {
    if (!this.ctx || !this.enabled || !this.screechGain) return;
    const now = this.ctx.currentTime;
    const v = Math.min(1, Math.max(0, intensity)) * 0.06;
    this.screechGain.gain.setTargetAtTime(v, now, 0.04);
  },

  updateSiren(active, dt) {
    if (!this.ctx || !this.enabled || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.1);
      return;
    }
    this.sirenTimer += dt;
    const freq = 660 + Math.sin(this.sirenTimer * 5.2) * 240;
    this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.03);
    this.sirenGain.gain.setTargetAtTime(0.035, now, 0.08);
  },

  playCrash(strength = 0.5) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const s = Math.min(1, Math.max(0.15, strength));

    // 低頻撞擊重擊
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 * s + 45, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.25);
    g.gain.setValueAtTime(0.32 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    // 金屬碎裂噪音
    const len = Math.floor(this.ctx.sampleRate * 0.24);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 600;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.24 * s, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.ctx.destination);
    noise.start(now);
  },

  playHorn() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [392, 494].forEach(freq => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1400;
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    });
  },

  muteAll() {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, now, 0.05);
    this.screechGain.gain.setTargetAtTime(0, now, 0.05);
    this.sirenGain.gain.setTargetAtTime(0, now, 0.05);
  }
};
