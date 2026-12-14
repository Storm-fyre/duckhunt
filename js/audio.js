import * as THREE from "three";

const FWD = new THREE.Vector3();
const UP = new THREE.Vector3();

export class SpatialAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.72 : 0;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer(0.6);
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        enabled ? 0.72 : 0,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  syncListener(camera) {
    if (!this.ctx || !this.enabled) return;
    const listener = this.ctx.listener;
    FWD.set(0, 0, -1).applyQuaternion(camera.quaternion);
    UP.set(0, 1, 0).applyQuaternion(camera.quaternion);

    if (listener.forwardX) {
      const now = this.ctx.currentTime;
      listener.positionX.setValueAtTime(camera.position.x, now);
      listener.positionY.setValueAtTime(camera.position.y, now);
      listener.positionZ.setValueAtTime(camera.position.z, now);
      listener.forwardX.setValueAtTime(FWD.x, now);
      listener.forwardY.setValueAtTime(FWD.y, now);
      listener.forwardZ.setValueAtTime(FWD.z, now);
      listener.upX.setValueAtTime(UP.x, now);
      listener.upY.setValueAtTime(UP.y, now);
      listener.upZ.setValueAtTime(UP.z, now);
    } else if (listener.setOrientation) {
      listener.setPosition(camera.position.x, camera.position.y, camera.position.z);
      listener.setOrientation(FWD.x, FWD.y, FWD.z, UP.x, UP.y, UP.z);
    }
  }

  playShot(zoomScale = 1) {
    if (!this.ctx || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Punchy sub thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = "triangle";
    thump.frequency.setValueAtTime(zoomScale > 1.5 ? 190 : 155, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.13);
    thumpGain.gain.setValueAtTime(0.45, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thump.connect(thumpGain).connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.15);

    // Filtered crack transient
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1750, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    filter.Q.value = 0.85;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.55, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    noise.connect(filter).connect(noiseGain).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.2);
  }

  playHit(streak = 1, isAce = false) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    const semitones = Math.min(12, Math.max(0, streak - 1));
    const baseFreq = 440 * Math.pow(2, semitones / 12);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isAce ? "sawtooth" : "sine";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.09);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);

    if (isAce) {
      const shimmer = this.ctx.createOscillator();
      const shimmerGain = this.ctx.createGain();
      shimmer.type = "triangle";
      shimmer.frequency.setValueAtTime(baseFreq * 1.5, now + 0.04);
      shimmer.frequency.exponentialRampToValueAtTime(baseFreq * 2.0, now + 0.22);
      shimmerGain.gain.setValueAtTime(0.2, now + 0.04);
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      shimmer.connect(shimmerGain).connect(this.masterGain);
      shimmer.start(now + 0.04);
      shimmer.stop(now + 0.3);
    }
  }

  playArmorClink() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.07);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playZoomClick(zoomLevel) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(580 + zoomLevel * 120, now);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playWaveChime() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33];
    notes.forEach((freq, i) => {
      const t = now + i * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  playQuackAt(x, y, z, kind = "normal") {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    const panner = this.ctx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 10;
    panner.maxDistance = 130;
    panner.rolloffFactor = 0.85;

    if (panner.positionX) {
      panner.positionX.setValueAtTime(x, now);
      panner.positionY.setValueAtTime(y, now);
      panner.positionZ.setValueAtTime(z, now);
    } else if (panner.setPosition) {
      panner.setPosition(x, y, z);
    }
    panner.connect(this.masterGain);

    const pulseCount = kind === "ace" ? 2 : 1;
    const basePitch = kind === "bomber" ? 210 : kind === "ace" ? 430 : 310;

    for (let i = 0; i < pulseCount; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const bandpass = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(basePitch * 1.12, t);
      osc.frequency.exponentialRampToValueAtTime(basePitch * 0.76, t + 0.11);

      bandpass.type = "bandpass";
      bandpass.frequency.setValueAtTime(basePitch * 2.4, t);
      bandpass.Q.value = 3.2;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.32, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

      osc.connect(bandpass).connect(gain).connect(panner);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }
}
