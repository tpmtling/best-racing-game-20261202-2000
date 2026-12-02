// Sound, synthesized live with WebAudio: an engine hum that follows
// speed, a skid hiss, a boost whoosh. No audio files, no network.
// Everything is guarded: a browser without audio, or a headless
// screenshot run, simply stays silent.

export function makeAudio() {
  const audio = {
    ctx: null,
    engine: null,
    engineGain: null,
    skid: null,
    skidGain: null,
    muted: false,
    ensure() {
      if (this.ctx || typeof window === 'undefined') return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.engine = this.ctx.createOscillator();
        this.engine.type = 'sawtooth';
        this.engine.frequency.value = 60;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        this.engine.connect(filter);
        filter.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);
        this.engine.start();
        // Skid: looped filtered noise.
        const len = this.ctx.sampleRate * 1;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        this.skid = this.ctx.createBufferSource();
        this.skid.buffer = buf;
        this.skid.loop = true;
        const skidFilter = this.ctx.createBiquadFilter();
        skidFilter.type = 'bandpass';
        skidFilter.frequency.value = 1400;
        this.skidGain = this.ctx.createGain();
        this.skidGain.gain.value = 0;
        this.skid.connect(skidFilter);
        skidFilter.connect(this.skidGain);
        this.skidGain.connect(this.ctx.destination);
        this.skid.start();
      } catch {
        this.ctx = null;
      }
    },
    update(speed, top, drift, racing) {
      if (!this.ctx || this.muted) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const ratio = Math.max(0, Math.min(1, speed / top));
      const target = racing ? 0.028 + ratio * 0.05 : 0;
      this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
      this.engine.frequency.setTargetAtTime(55 + ratio * 165, this.ctx.currentTime, 0.08);
      this.skidGain.gain.setTargetAtTime(drift > 0.3 && speed > 160 ? 0.05 : 0, this.ctx.currentTime, 0.06);
    },
    boost() {
      if (!this.ctx || this.muted) return;
      try {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.5);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.12, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.55);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.6);
      } catch {
        // Silence is always acceptable.
      }
    },
    setMuted(muted) {
      this.muted = muted;
      if (!this.ctx) return;
      if (muted) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        this.skidGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
    },
  };
  return audio;
}
