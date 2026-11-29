// SEEDFALL — procedural WebAudio: thunk (mine), pop (plant), shimmer (growth
// complete), rustle (stage up), beacon chime, win chime, lose fall, and a low
// Blight drone whose pitch and level rise as the Blight closes in. No files.

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.droneOsc = null;
    this.droneGain = null;
  }

  _ensure() {
    if (this.ctx) return true;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  _tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null, delay = 0) {
    if (this.muted || !this._ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, vol = 0.25, filterFreq = 800) {
    if (this.muted || !this._ensure()) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  }

  thunk() { this._noise(0.12, 0.5, 500); this._tone(90, 0.12, 'triangle', 0.35, 55); }
  pop() { this._tone(320, 0.09, 'square', 0.18, 620); }
  rustle() { this._noise(0.2, 0.12, 2400); }
  deny() { this._tone(160, 0.12, 'sawtooth', 0.12, 120); }
  shimmer() {
    this._tone(880, 0.5, 'sine', 0.16);
    this._tone(1320, 0.5, 'sine', 0.1, null, 0.06);
    this._tone(1760, 0.6, 'sine', 0.07, null, 0.12);
  }
  beacon() {
    this._tone(523, 0.35, 'sine', 0.25);
    this._tone(784, 0.45, 'sine', 0.2, null, 0.1);
  }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.6, 'sine', 0.22, null, i * 0.14));
    this._tone(2093, 0.8, 'sine', 0.08, null, 0.6);
  }
  lose() { this._tone(220, 1.4, 'sawtooth', 0.2, 60); this._noise(1.0, 0.2, 300); }

  // Blight drone: continuous, low; proximity 0..1 raises pitch and volume
  drone(level) {
    if (this.muted || !this._ensure()) return;
    if (!this.droneOsc) {
      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = 'sawtooth';
      this.droneOsc.frequency.value = 42;
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 260;
      this.droneOsc.connect(f); f.connect(this.droneGain); this.droneGain.connect(this.master);
      this.droneOsc.start();
    }
    const g = 0.02 + level * 0.22;
    this.droneGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.4);
    this.droneOsc.frequency.setTargetAtTime(40 + level * 50, this.ctx.currentTime, 0.4);
  }

  stopDrone() {
    if (this.droneGain) this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopDrone();
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
}
