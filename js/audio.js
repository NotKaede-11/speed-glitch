(function (global) {
  "use strict";

  const SpeedGlitch = (global.SpeedGlitch = global.SpeedGlitch || {});

  // Retro arcade chiptune patterns (Hz)
  const BASS_LINE = [
    110.0, 110.0, 130.81, 146.83,
    98.0, 98.0, 110.0, 130.81,
    87.31, 87.31, 98.0, 110.0,
    98.0, 110.0, 130.81, 146.83,
  ];

  const LEAD_LINE = [
    440.0, 0, 523.25, 659.25,
    587.33, 523.25, 440.0, 0,
    349.23, 440.0, 523.25, 0,
    587.33, 659.25, 523.25, 440.0,
  ];

  class ArcadeAudio {
    constructor(options) {
      const opts = options || {};
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineFilter = null;
      this.engineGain = null;

      this.muted = SpeedGlitch.STORAGE
        ? SpeedGlitch.STORAGE.isMuted()
        : false;
      this.themeWanted = opts.autoTheme !== false;
      this.themeTimer = null;
      this.stepIndex = 0;
      this.unlocked = false;
      this.onMuteChange =
        typeof opts.onMuteChange === "function" ? opts.onMuteChange : null;

      this._bindUnlockListeners();
    }

    _bindUnlockListeners() {
      const unlockHandler = () => {
        this.unlock();
      };
      ["pointerdown", "keydown", "touchstart"].forEach((evt) => {
        global.addEventListener(evt, unlockHandler, {
          once: false,
          passive: true,
        });
      });
      this._unlockHandler = unlockHandler;
    }

    _ensureContext() {
      if (this.ctx) return true;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;

      try {
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.75;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.22;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.55;
        this.sfxGain.connect(this.masterGain);

        this._setupEngineNodes();
        return true;
      } catch (_) {
        return false;
      }
    }

    _setupEngineNodes() {
      if (!this.ctx || this.engineGain) return;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 240;
      this.engineFilter.Q.value = 2.5;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = "sawtooth";
      this.engineOsc1.frequency.value = 55;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = "triangle";
      this.engineOsc2.frequency.value = 110;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.sfxGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
    }

    unlock() {
      if (!this._ensureContext()) return;
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (!this.unlocked) {
        this.unlocked = true;
        if (this.themeWanted) {
          this.startTheme();
        }
      }
    }

    isMuted() {
      return this.muted;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (SpeedGlitch.STORAGE) {
        SpeedGlitch.STORAGE.setMuted(this.muted);
      }
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.setTargetAtTime(
          this.muted ? 0 : 0.75,
          now,
          0.02
        );
      }
      if (this.onMuteChange) {
        this.onMuteChange(this.muted);
      }
      return this.muted;
    }

    toggleMute() {
      this.unlock();
      return this.setMuted(!this.muted);
    }

    get volume() {
      return this.muted ? 0 : 1;
    }

    set volume(level) {
      this.setMuted(level <= 0);
    }

    startTheme() {
      this.themeWanted = true;
      if (!this.ctx || this.themeTimer) return;

      const stepMs = 175; // ~171 BPM eighth-note retro arcade groove
      this.themeTimer = global.setInterval(() => {
        if (!this.ctx || this.ctx.state !== "running" || this.muted) return;
        this._playThemeStep(this.stepIndex);
        this.stepIndex = (this.stepIndex + 1) % BASS_LINE.length;
      }, stepMs);
    }

    stopTheme() {
      this.themeWanted = false;
      if (this.themeTimer) {
        global.clearInterval(this.themeTimer);
        this.themeTimer = null;
      }
    }

    _playThemeStep(step) {
      const now = this.ctx.currentTime;
      const bassFreq = BASS_LINE[step];
      const leadFreq = LEAD_LINE[step];

      if (bassFreq > 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(bassFreq, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.28, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.16);
      }

      if (leadFreq > 0) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = "square";
        osc.frequency.setValueAtTime(leadFreq, now);

        filter.type = "lowpass";
        filter.frequency.value = 1800;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.15);
      }
    }

    updateEngine(speed, maxSpeed, active, isBoosting) {
      if (!this.ctx || !this.engineGain || this.ctx.state !== "running") return;

      const now = this.ctx.currentTime;
      if (!active || speed <= 1 || this.muted) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.06);
        if (this.musicGain) {
          this.musicGain.gain.setTargetAtTime(0.22, now, 0.1);
        }
        return;
      }

      const ratio = Math.max(0, Math.min(1.5, speed / (maxSpeed || 200)));
      const boostPitchMult = isBoosting ? 1.24 : 1.0;
      const baseFreq = (52 + ratio * 135) * boostPitchMult;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.035);
      this.engineOsc2.frequency.setTargetAtTime(
        baseFreq * (isBoosting ? 2.25 : 1.98),
        now,
        0.035
      );
      this.engineFilter.frequency.setTargetAtTime(
        (220 + ratio * 900) * (isBoosting ? 1.45 : 1.0),
        now,
        0.035
      );
      this.engineGain.gain.setTargetAtTime(
        (0.06 + ratio * 0.085) * (isBoosting ? 1.25 : 1.0),
        now,
        0.045
      );

      if (this.musicGain) {
        this.musicGain.gain.setTargetAtTime(0.17, now, 0.1);
      }
    }

    play(key, pitch) {
      this.unlock();
      if (!this.ctx || this.ctx.state !== "running" || this.muted) return;

      switch (key) {
        case "beep":
          this._playBeep(pitch);
          break;
        case "honk":
          this._playHonk();
          break;
        case "crash":
          this._playCrash();
          break;
        case "nearmiss":
          this._playNearMiss(pitch);
          break;
        case "boost":
          this._playBoost();
          break;
        case "select":
          this._playSelect();
          break;
        case "finish":
          this._playFinish();
          break;
        case "gameover":
          this._playGameOver();
          break;
        default:
          break;
      }
    }

    _playBeep(pitch) {
      const now = this.ctx.currentTime;
      const isGo = Boolean(pitch && pitch > 0);
      const freq = isGo ? 880 : 440;
      const dur = isGo ? 0.3 : 0.16;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, now);
      if (isGo) {
        osc.frequency.setValueAtTime(1174.66, now + 0.1);
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    _playHonk() {
      const now = this.ctx.currentTime;
      [330, 415].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now);
        filter.type = "bandpass";
        filter.frequency.value = 900;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.22, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.17);
      });
    }

    _playCrash() {
      const now = this.ctx.currentTime;
      const dur = 0.24;
      const sampleRate = this.ctx.sampleRate;
      const bufferSize = Math.floor(sampleRate * dur);
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + dur);
      filter.Q.value = 1.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + dur + 0.01);

      // Low crunch thump
      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.type = "sawtooth";
      thump.frequency.setValueAtTime(135, now);
      thump.frequency.exponentialRampToValueAtTime(38, now + 0.18);
      thumpGain.gain.setValueAtTime(0.28, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      thump.connect(thumpGain);
      thumpGain.connect(this.sfxGain);
      thump.start(now);
      thump.stop(now + 0.2);
    }

    _playNearMiss(streak) {
      const now = this.ctx.currentTime;
      const mult = Math.min(1.6, 1 + (Math.max(1, streak || 1) - 1) * 0.12);
      const notes = [659.25 * mult, 987.77 * mult];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.055;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.24, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    }

    _playBoost() {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(800, now);
      filter.frequency.exponentialRampToValueAtTime(3200, now + 0.18);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    _playSelect() {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(783.99, now + 0.04);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    _playFinish() {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.11;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.2, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    }

    _playGameOver() {
      const now = this.ctx.currentTime;
      const notes = [392.0, 349.23, 311.13, 261.63];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.14;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.28);
      });
    }
  }

  SpeedGlitch.ArcadeAudio = ArcadeAudio;
})(window);
