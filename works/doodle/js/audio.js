/* ==========================================================================
   DOODLE MAYHEM — tiny WebAudio toy orchestra
   All sound effects and the looping soundtrack are synthesized live, so the
   game ships with zero audio files.
   ========================================================================== */
(function (global) {
  'use strict';

  const BPM = 126;
  const STEP_DUR = 60 / BPM / 4;
  const MASTER_VOLUME = 0.66;

  function midi(n) {
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  class DoodleAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.master = null;
      this.sfxBus = null;
      this.musicBus = null;
      this.leadBus = null;
      this.noiseBuffer = null;
      this.musicOn = false;
      this.musicTimer = null;
      this.musicStep = 0;
      this.nextNoteTime = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          try {
            this.ctx.resume().catch(function () {});
          } catch (err) { /* ignore */ }
        }
        return true;
      }
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? MASTER_VOLUME : 0.0001;
        this.master.connect(this.ctx.destination);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.9;
        this.sfxBus.connect(this.master);

        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0.46;
        this.musicBus.connect(this.master);

        // A short echo gives the plucky lead melody a toy-room bounce.
        this.leadBus = this.ctx.createGain();
        this.leadBus.gain.value = 0.9;
        this.leadBus.connect(this.musicBus);
        const delay = this.ctx.createDelay(1.0);
        delay.delayTime.value = STEP_DUR * 3;
        const feedback = this.ctx.createGain();
        feedback.gain.value = 0.2;
        const wet = this.ctx.createGain();
        wet.gain.value = 0.28;
        this.leadBus.connect(delay);
        delay.connect(feedback);
        feedback.connect(delay);
        delay.connect(wet);
        wet.connect(this.musicBus);

        this._buildNoiseBuffer();
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(function () {});
        }
        return true;
      } catch (err) {
        this.ctx = null;
        return false;
      }
    }

    _buildNoiseBuffer() {
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }

    setEnabled(on) {
      this.enabled = !!on;
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        const g = this.master.gain;
        g.cancelScheduledValues(now);
        g.setTargetAtTime(this.enabled ? MASTER_VOLUME : 0.0001, now, 0.02);
      }
    }

    _ok() {
      if (!this.ctx) this.init();
      if (!this.ctx) return false;
      if (this.ctx.state === 'suspended') {
        try {
          this.ctx.resume().catch(function () {});
        } catch (err) { /* ignore */ }
      }
      return this.enabled;
    }

    _now() {
      return this.ctx.currentTime;
    }

    _tone(freq, endFreq, dur, type, gain, at, dest, attack) {
      if (!this.ctx) return;
      const t = Math.max(at, this.ctx.currentTime);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
      }
      const a = Math.min(dur * 0.45, attack == null ? 0.006 : attack);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(dest || this.sfxBus);
      osc.start(t);
      osc.stop(t + dur + 0.035);
    }

    _noise(dur, gain, at, filterType, freq, q, dest, freqEnd) {
      if (!this.ctx || !this.noiseBuffer) return;
      const t = Math.max(at, this.ctx.currentTime);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filt = this.ctx.createBiquadFilter();
      filt.type = filterType || 'bandpass';
      filt.frequency.setValueAtTime(freq || 1200, t);
      if (freqEnd) filt.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      filt.Q.value = q == null ? 0.9 : q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(dest || this.sfxBus);
      src.start(t, Math.random() * 0.4);
      src.stop(t + dur + 0.03);
    }

    /* ------------------------------------------------------------------ SFX */
    uiClick() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(620, 880, 0.07, 'triangle', 0.1, t, this.sfxBus);
    }

    shoot() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(660, 190, 0.115, 'triangle', 0.17, t, this.sfxBus);
      this._tone(175, 65, 0.105, 'sine', 0.16, t, this.sfxBus);
      this._noise(0.05, 0.04, t, 'highpass', 2600, 0.7);
    }

    empty() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(210, 140, 0.045, 'square', 0.055, t, this.sfxBus);
      this._noise(0.025, 0.04, t, 'highpass', 3200, 0.8);
    }

    reloadStart() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(340, 240, 0.06, 'square', 0.055, t + 0.05, this.sfxBus);
      this._noise(0.035, 0.055, t + 0.05, 'bandpass', 1800, 1.2);
      this._tone(300, 520, 0.22, 'sine', 0.075, t + 0.45, this.sfxBus);
      this._tone(420, 640, 0.14, 'triangle', 0.055, t + 0.62, this.sfxBus);
    }

    reloadEnd() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(300, 560, 0.1, 'triangle', 0.13, t, this.sfxBus);
      this._noise(0.04, 0.07, t, 'bandpass', 2200, 1.4);
      this._tone(880, 1180, 0.09, 'sine', 0.055, t + 0.07, this.sfxBus);
    }

    hit(crit) {
      if (!this._ok()) return;
      const t = this._now();
      if (crit) {
        this._tone(980, 1480, 0.075, 'triangle', 0.12, t, this.sfxBus);
        this._tone(1480, 1180, 0.085, 'sine', 0.08, t + 0.015, this.sfxBus);
      } else {
        this._tone(460, 320, 0.07, 'triangle', 0.12, t, this.sfxBus);
        this._noise(0.035, 0.055, t, 'bandpass', 1100, 1.1);
      }
    }

    kill() {
      if (!this._ok()) return;
      const t = this._now();
      this._noise(0.2, 0.13, t, 'bandpass', 1250, 0.8, this.sfxBus, 380);
      this._tone(220, 520, 0.13, 'triangle', 0.13, t, this.sfxBus);
      this._tone(520, 210, 0.18, 'sine', 0.1, t + 0.08, this.sfxBus);
      this._noise(0.09, 0.035, t + 0.04, 'highpass', 3600, 0.8);
    }

    comboUp(level) {
      if (!this._ok()) return;
      const t = this._now();
      const base = 660 + Math.min(level, 8) * 55;
      this._tone(base, base * 1.5, 0.09, 'triangle', 0.085, t, this.sfxBus);
      this._tone(base * 1.5, base * 2, 0.11, 'sine', 0.065, t + 0.065, this.sfxBus);
    }

    hurt() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(190, 68, 0.2, 'sawtooth', 0.12, t, this.sfxBus);
      this._noise(0.14, 0.1, t, 'lowpass', 900, 0.8);
      this._tone(110, 75, 0.15, 'square', 0.06, t + 0.03, this.sfxBus);
    }

    pickup() {
      if (!this._ok()) return;
      const t = this._now();
      const notes = [784, 988, 1319];
      for (let i = 0; i < notes.length; i++) {
        this._tone(notes[i], notes[i], 0.16, 'triangle', 0.11, t + i * 0.065, this.sfxBus);
      }
      this._tone(1976, 1976, 0.22, 'sine', 0.04, t + 0.16, this.sfxBus);
    }

    step(left) {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(left ? 92 : 104, 58, 0.075, 'sine', 0.085, t, this.sfxBus);
      this._noise(0.055, 0.028, t, 'lowpass', 330, 0.7);
    }

    waveStart() {
      if (!this._ok()) return;
      const t = this._now();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        this._tone(notes[i], notes[i], 0.2, 'triangle', 0.13, t + i * 0.095, this.sfxBus);
        this._tone(notes[i] * 2, notes[i] * 2, 0.13, 'sine', 0.035, t + i * 0.095, this.sfxBus);
      }
      this._tone(1567.98, 1567.98, 0.36, 'triangle', 0.11, t + 0.42, this.sfxBus);
    }

    waveClear() {
      if (!this._ok()) return;
      const t = this._now();
      const notes = [659.25, 783.99, 987.77, 1318.5, 1567.98];
      for (let i = 0; i < notes.length; i++) {
        this._tone(notes[i], notes[i], 0.22, 'triangle', 0.12, t + i * 0.085, this.sfxBus);
      }
      this._tone(1318.5, 1318.5, 0.42, 'sine', 0.055, t + 0.46, this.sfxBus);
    }

    victory() {
      if (!this._ok()) return;
      const t = this._now();
      const melody = [
        [0, 523.25, 0.16], [0.14, 659.25, 0.16], [0.28, 783.99, 0.16], [0.42, 1046.5, 0.3],
        [0.76, 987.77, 0.16], [0.9, 1318.5, 0.24], [1.1, 1174.66, 0.16], [1.26, 1567.98, 0.6]
      ];
      for (const [dt, f, dur] of melody) {
        this._tone(f, f, dur, 'triangle', 0.15, t + dt, this.sfxBus);
        this._tone(f * 0.5, f * 0.5, dur, 'sine', 0.06, t + dt, this.sfxBus);
      }
      const chord = [523.25, 659.25, 783.99, 1046.5];
      for (const f of chord) this._tone(f, f, 0.9, 'triangle', 0.045, t + 1.3, this.sfxBus);
      this._noise(0.4, 0.055, t + 1.28, 'highpass', 4200, 0.6);
    }

    defeat() {
      if (!this._ok()) return;
      const t = this._now();
      const melody = [[0, 523.25, 0.25], [0.22, 466.16, 0.25], [0.44, 392, 0.25], [0.66, 349.23, 0.28], [0.94, 261.63, 0.7]];
      for (const [dt, f, dur] of melody) {
        this._tone(f, f * 0.985, dur, 'triangle', 0.14, t + dt, this.sfxBus);
        this._tone(f * 0.5, f * 0.5, dur, 'sine', 0.06, t + dt, this.sfxBus);
      }
    }

    bossShoot() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(160, 62, 0.19, 'sawtooth', 0.1, t, this.sfxBus);
      this._noise(0.12, 0.075, t, 'bandpass', 520, 1.0);
    }

    bossRoar() {
      if (!this._ok()) return;
      const t = this._now();
      this._tone(112, 48, 0.65, 'sawtooth', 0.15, t, this.sfxBus, 0.04);
      this._tone(67, 38, 0.72, 'square', 0.085, t + 0.03, this.sfxBus, 0.04);
      this._noise(0.55, 0.085, t, 'lowpass', 460, 0.7);
    }

    /* ---------------------------------------------------------------- MUSIC */
    startMusic(reset) {
      if (!this.init()) return;
      if (this.musicOn) return;
      this.musicOn = true;
      if (reset) this.musicStep = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.06;
      if (this.musicTimer) clearInterval(this.musicTimer);
      const self = this;
      this.musicTimer = setInterval(function () { self._scheduleMusic(); }, 44);
      this._scheduleMusic();
    }

    stopMusic() {
      this.musicOn = false;
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    _scheduleMusic() {
      if (!this.musicOn || !this.ctx) return;
      const horizon = this.ctx.currentTime + 0.16;
      if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
        // The tab was asleep; skip missed notes instead of bunching them up.
        this.nextNoteTime = this.ctx.currentTime + 0.04;
      }
      while (this.nextNoteTime < horizon) {
        if (this.enabled && this.ctx.state === 'running') {
          this._playMusicStep(this.musicStep, this.nextNoteTime);
        }
        this.musicStep = (this.musicStep + 1) % 64;
        this.nextNoteTime += STEP_DUR;
      }
    }

    _playMusicStep(step, at) {
      const bar = Math.floor(step / 16) % 4;
      const s = step % 16;
      const bus = this.musicBus;
      const lead = this.leadBus;
      const roots = [36, 43, 45, 41]; // C2, G2, A2, F2
      const root = roots[bar];

      // Bouncy off-beat bass.
      const bassPattern = [1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 2, 0, 1, 1];
      if (bassPattern[s]) {
        const note = root + (bassPattern[s] === 2 ? 12 : 0);
        this._tone(midi(note), midi(note), 0.125, 'triangle', 0.18, at, bus, 0.005);
        if (bassPattern[s] === 1) this._tone(midi(note), midi(note), 0.11, 'sine', 0.055, at, bus, 0.006);
      }

      // Drums: stompy kick, papery clap, ticky hats.
      if (s === 0 || s === 4 || s === 8 || s === 12) {
        this._tone(138, 44, 0.15, 'sine', 0.23, at, bus, 0.002);
      }
      if (s === 4 || s === 12 || (bar === 3 && (s === 14 || s === 15))) {
        this._noise(0.085, 0.075, at, 'bandpass', s >= 14 ? 1900 : 1450, 0.9, bus);
        this._tone(185, 130, 0.055, 'triangle', 0.045, at, bus);
      }
      if (s % 2 === 0) {
        this._noise(0.028, s % 4 === 2 ? 0.028 : 0.018, at, 'highpass', 8200, 0.7, bus);
      }

      // Playful plucked lead — four bars, all in sunny C major.
      const melodies = [
        [[0, 76], [2, 79], [4, 84], [6, 79], [8, 76], [10, 74], [11, 72], [12, 74], [14, 76]],
        [[0, 74], [2, 71], [4, 74], [6, 79], [8, 74], [10, 72], [11, 71], [12, 72], [14, 74]],
        [[0, 72], [2, 76], [4, 81], [6, 76], [8, 72], [10, 71], [11, 69], [12, 71], [14, 72]],
        [[0, 69], [2, 72], [4, 77], [6, 72], [8, 69], [10, 67], [11, 69], [12, 72], [14, 79]]
      ];
      const barNotes = melodies[bar];
      for (let i = 0; i < barNotes.length; i++) {
        if (barNotes[i][0] === s) {
          const n = midi(barNotes[i][1]);
          this._tone(n, n, 0.21, 'triangle', 0.11, at, lead, 0.004);
          this._tone(n * 2, n * 2, 0.1, 'sine', 0.026, at, lead, 0.004);
        }
      }
    }
  }

  global.DoodleAudio = DoodleAudio;
})(window);
