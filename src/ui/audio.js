/**
 * Sintetizador Web Audio ligero para el Buzzer Piezoeléctrico.
 */

export class BuzzerAudio {
  constructor() {
    this.ctx = null;
    this.osc = null;
    this.gain = null;
    this.muted = false;
    this.currentFreq = 0;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stop();
  }

  setFrequency(freq) {
    if (this.muted || !freq || freq < 20) {
      this.stop();
      return;
    }
    this._ensureContext();
    if (!this.ctx) return;

    if (!this.osc) {
      this.osc = this.ctx.createOscillator();
      this.gain = this.ctx.createGain();
      this.osc.type = 'square';
      this.gain.gain.value = 0.06;
      this.osc.connect(this.gain);
      this.gain.connect(this.ctx.destination);
      this.osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      this.osc.start();
      this.currentFreq = freq;
    } else if (Math.abs(freq - this.currentFreq) > 0.5) {
      this.osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      this.currentFreq = freq;
    }
  }

  stop() {
    if (this.osc) {
      try { this.osc.stop(); } catch {}
      try { this.osc.disconnect(); } catch {}
      this.osc = null;
    }
    if (this.gain) {
      try { this.gain.disconnect(); } catch {}
      this.gain = null;
    }
    this.currentFreq = 0;
  }
}
