// Authentic 8-Bit Chiptune Web Audio Engine (Zero external audio files needed)
(function (global) {
  class RetroAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.bgmTimer = null;      // OPT-08：lookahead 调度器（25ms 扫描）
      this.bgmTrack = null;
      this.bgmStep = 0;
      this._nextNoteTime = 0;    // 下一颗音符的精确 AudioContext 时间
      this._trackData = null;    // { lead, bass, stepMs, isBoss }
      this.master = null;        // SFX / BGM 汇总线
      this.duckFilter = null;    // 暂停低通闷音（OPT-08）
      this.duckGain = null;
    }

    // 汇总总线：master → 低通 → 增益 → destination（OPT-08）
    // 注意：部分环境（如无音频输出的 WebKit / 用户拒绝授权）拿不到 AudioContext，
    // 此时 _bus() 返回 null，调用方必须自行判空——否则会抛 "null is not an object"。
    _bus() {
      if (!this.ctx) return null;
      if (!this.duckFilter) {
        this.duckFilter = this.ctx.createBiquadFilter();
        this.duckFilter.type = "lowpass";
        this.duckFilter.frequency.value = 20000;
        this.duckGain = this.ctx.createGain();
        this.duckGain.gain.value = 1;
        this.master = this.ctx.createGain();
        this.master.connect(this.duckFilter);
        this.duckFilter.connect(this.duckGain);
        this.duckGain.connect(this.ctx.destination);
      }
      return this.master;
    }

    // OPT-08：暂停时平滑过渡到「低通闷音 + 低增益」，恢复时切回全频段（无爆音）
    setDuck(on) {
      if (!this.ctx || !this.duckFilter) return;
      const t = this.ctx.currentTime;
      this.duckFilter.frequency.setTargetAtTime(on ? 600 : 20000, t, 0.08);
      this.duckGain.gain.setTargetAtTime(on ? 0.35 : 1, t, 0.08);
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // 某些环境（无音频输出 / 用户拒绝授权）构造 AudioContext 会抛错，不能让异常冒泡打断游戏
        try {
          this.ctx = new AC();
          this._bus();
        } catch (e) {
          this.ctx = null;
          return;
        }
      }
      // 不只看 suspended：iOS 来电 / Siri / 切后台后 AudioContext 会变成 "interrupted"，同样需要 resume 才能恢复出声
      if (this.ctx.state !== "running" && typeof this.ctx.resume === "function") {
        const p = this.ctx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopBGM(true);
      } else if (this.bgmTrack) {
        this.playBGM(this.bgmTrack);
      }
      return this.muted;
    }

    _tone(freq, dur, type = "square", vol = 0.08, delay = 0, slideTo = null) {
      if (this.muted || !this.ctx || freq <= 0) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      const bus = this._bus();
      if (!bus) return;
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + dur + 0.015);
    }

    _noise(dur, vol = 0.08, delay = 0, highpass = 800) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const bufSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(highpass, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      const bus = this._bus();
      if (!bus) return;
      gain.connect(bus);
      src.start(now);
      src.stop(now + dur + 0.01);
    }

    playSFX(name, combo = 1) {
      this.unlock();
      if (this.muted || !this.ctx) return;
      switch (name) {
        case "jump":
          this._tone(260, 0.14, "square", 0.07, 0, 560);
          break;
        case "doubleJump":
          this._tone(440, 0.08, "square", 0.07, 0, 740);
          this._tone(660, 0.14, "triangle", 0.09, 0.05, 1180);
          break;
        case "bounce":
          this._tone(210, 0.18, "triangle", 0.11, 0, 780);
          this._tone(420, 0.15, "square", 0.06, 0.05, 920);
          break;
        case "slash":
          this._noise(0.07, 0.07, 0, 1800);
          this._tone(640, 0.07, "sawtooth", 0.06, 0, 220);
          break;
        case "iceWave":
          this._tone(880, 0.12, "square", 0.07, 0, 440);
          this._tone(1320, 0.18, "triangle", 0.08, 0.03, 660);
          break;
        case "ultimate":
          this._tone(523, 0.09, "square", 0.09, 0);
          this._tone(784, 0.09, "square", 0.09, 0.06);
          this._tone(1046, 0.26, "sawtooth", 0.09, 0.12, 1568);
          this._noise(0.18, 0.08, 0.08, 1200);
          break;
        case "coin": {
          const pitch = Math.min(1.5, 1 + (combo - 1) * 0.06);
          this._tone(988 * pitch, 0.06, "square", 0.07, 0);
          this._tone(1319 * pitch, 0.15, "square", 0.07, 0.055);
          break;
        }
        case "gem":
          [523, 659, 784, 1046, 1319].forEach((n, i) =>
            this._tone(n, 0.12, "triangle", 0.1, i * 0.055)
          );
          break;
        case "stomp": {
          const mul = Math.min(1.8, 1 + (combo - 1) * 0.14);
          this._tone(240 * mul, 0.07, "square", 0.09, 0, 520 * mul);
          this._tone(420 * mul, 0.1, "triangle", 0.09, 0.04, 680 * mul);
          break;
        }
        case "kickShell":
          this._tone(190, 0.08, "square", 0.1, 0, 560);
          this._noise(0.05, 0.07, 0, 1200);
          break;
        case "enemyHit":
          this._noise(0.06, 0.08, 0, 900);
          this._tone(320, 0.08, "square", 0.08, 0, 140);
          break;
        case "crit":
          this._tone(784, 0.07, "square", 0.1, 0);
          this._tone(1175, 0.09, "square", 0.1, 0.05);
          this._tone(1568, 0.18, "triangle", 0.1, 0.1);
          break;
        case "reflect":
          this._tone(660, 0.06, "square", 0.09, 0, 1320);
          this._tone(1320, 0.15, "triangle", 0.1, 0.05, 1760);
          break;
        case "blockBump":
          this._tone(180, 0.08, "square", 0.08, 0, 310);
          break;
        case "brickBreak":
          this._noise(0.14, 0.1, 0, 500);
          this._tone(150, 0.1, "sawtooth", 0.08, 0, 70);
          break;
        case "powerup":
          [392, 494, 587, 784, 988, 1175].forEach((n, i) =>
            this._tone(n, 0.1, "square", 0.08, i * 0.05)
          );
          break;
        case "chest":
          [523, 659, 784, 1046].forEach((n, i) =>
            this._tone(n, 0.12, "square", 0.08, i * 0.06)
          );
          this._noise(0.1, 0.06, 0.04, 1500);
          break;
        case "checkpoint":
          [440, 554, 659, 880].forEach((n, i) =>
            this._tone(n, 0.13, "triangle", 0.1, i * 0.07)
          );
          break;
        case "hurt":
          this._tone(240, 0.16, "sawtooth", 0.1, 0, 90);
          this._noise(0.12, 0.08, 0, 600);
          break;
        case "bossSlam":
          this._noise(0.28, 0.14, 0, 220);
          this._tone(110, 0.26, "sawtooth", 0.12, 0, 42);
          break;
        case "bossRoar":
          this._tone(190, 0.35, "sawtooth", 0.1, 0, 75);
          this._tone(140, 0.4, "square", 0.08, 0.06, 58);
          break;
        case "teleport":
          this._tone(280, 0.35, "sine", 0.08, 0, 1280);
          this._tone(420, 0.35, "triangle", 0.07, 0.08, 1680);
          break;
        case "warn":
          this._tone(880, 0.07, "square", 0.07, 0, 660);
          break;
        case "spit":
          this._tone(420, 0.1, "sawtooth", 0.07, 0, 220);
          break;
        case "landSoft":
          this._noise(0.06, 0.05, 0, 420);
          break;
        case "freeze": // 冰剑凝浆：清脆叮咚
          this._tone(1046, 0.08, "triangle", 0.09, 0, 1319);
          this._tone(1568, 0.16, "triangle", 0.09, 0.07);
          break;
        case "victory":
          [523, 659, 784, 1046, 0, 784, 1046].forEach((n, i) => {
            if (n > 0) this._tone(n, i === 6 ? 0.45 : 0.13, "square", 0.09, i * 0.11);
          });
          break;
      }
    }

    stopBGM(keepTrackName = false) {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (!keepTrackName) this.bgmTrack = null;
    }

    // OPT-08：lookahead 调度——25ms 扫描一次，把未来 100ms 内的音符按 AudioContext 时间精确排程，
    // 主线程掉帧时节拍依然稳定（不再 setInterval 直接触发音符）
    _schedule() {
      if (this.muted || !this.ctx || this.ctx.state !== "running" || !this._trackData) return;
      const { lead, bass, stepSec, isBoss } = this._trackData;
      while (this._nextNoteTime < this.ctx.currentTime + 0.12) {
        const delay = Math.max(0, this._nextNoteTime - this.ctx.currentTime);
        const idx = this.bgmStep % lead.length;
        const nL = lead[idx];
        const nB = bass[idx];
        if (nL > 0) this._tone(nL, stepSec * 0.85, "square", isBoss ? 0.042 : 0.036, delay);
        if (nB > 0) this._tone(nB, stepSec * 0.9, "triangle", isBoss ? 0.065 : 0.052, delay);
        if (idx % 4 === 2) this._noise(0.03, 0.018, delay, 4200);
        if (isBoss && idx % 4 === 0) this._tone(78, 0.06, "sine", 0.06, delay, 38);
        this._nextNoteTime += stepSec;
        this.bgmStep++;
      }
    }

    playBGM(track) {
      this.bgmTrack = track;
      if (this.muted) return;
      this.unlock();
      // 拿不到 AudioContext（无音频支持的环境）就静音降级运行，不能访问 null.currentTime
      if (!this.ctx) return;
      if (this.bgmTimer) clearInterval(this.bgmTimer);
      this.bgmStep = 0;

      // Cheerful Mario / Adventure Island inspired upbeat 8-bit loop
      const forestLead = [
        523, 0, 659, 784, 659, 0, 784, 1046,
        880, 784, 659, 523, 587, 0, 659, 0,
        523, 0, 659, 784, 880, 0, 784, 659,
        587, 659, 587, 494, 523, 0, 0, 0
      ];
      const forestBass = [
        131, 0, 196, 0, 131, 0, 196, 0,
        175, 0, 131, 0, 147, 0, 196, 0,
        131, 0, 196, 0, 175, 0, 131, 0,
        147, 0, 196, 0, 131, 0, 196, 0
      ];

      // Energetic volcanic boss rock loop
      const bossLead = [
        294, 0, 294, 349, 440, 0, 392, 349,
        330, 0, 330, 392, 440, 0, 330, 0,
        294, 349, 440, 523, 587, 0, 523, 440,
        466, 440, 392, 349, 330, 0, 294, 0
      ];
      const bossBass = [
        147, 147, 0, 147, 175, 0, 165, 0,
        131, 131, 0, 131, 165, 0, 147, 0,
        117, 117, 0, 117, 131, 0, 147, 0,
        117, 0, 131, 0, 147, 147, 0, 0
      ];

      // Mystical frozen-ruins crystalline loop (第二关：寒冰遗迹)
      const iceLead = [
        587, 0, 880, 0, 659, 0, 988, 0,
        740, 0, 1046, 0, 880, 740, 659, 0,
        587, 0, 880, 0, 1174, 0, 988, 880,
        740, 659, 587, 0, 523, 0, 0, 0
      ];
      const iceBass = [
        147, 0, 220, 0, 147, 0, 220, 0,
        165, 0, 147, 0, 185, 0, 220, 0,
        147, 0, 220, 0, 175, 0, 147, 0,
        165, 0, 185, 0, 147, 0, 220, 0
      ];

      const isBoss = track === "boss";
      const isIce = track === "ice";
      // 星殿熔核芯片乐：145~155 BPM 紧凑方波主旋律 + 三角波贝斯
      const lavaLead = [
        440, 0, 523, 587, 523, 0, 440, 392,
        440, 0, 523, 0, 659, 0, 587, 523,
        440, 0, 523, 587, 659, 0, 587, 440,
        392, 440, 523, 0, 440, 0, 392, 0
      ];
      const lavaBass = [
        110, 110, 0, 110, 147, 0, 131, 0,
        110, 110, 0, 110, 165, 0, 147, 0,
        110, 110, 0, 110, 147, 0, 131, 0,
        98, 98, 0, 131, 110, 0, 147, 0
      ];
      const isLava = track === "lava";
      // 星穹终焉塔：空灵宇宙风（缓速方波长音 + 深空三角贝斯）
      const spaceLead = [
        523, 0, 0, 784, 0, 0, 659, 0,
        587, 0, 0, 880, 0, 0, 784, 659,
        523, 0, 0, 659, 0, 0, 587, 0,
        494, 0, 523, 0, 784, 0, 0, 0
      ];
      const spaceBass = [
        98, 0, 0, 98, 0, 0, 123, 0,
        110, 0, 0, 110, 0, 0, 147, 0,
        98, 0, 0, 98, 0, 0, 123, 0,
        82, 0, 98, 0, 123, 0, 0, 0
      ];
      const isSpace = track === "space";
      const lead = isBoss ? bossLead : isIce ? iceLead : isLava ? lavaLead : isSpace ? spaceLead : forestLead;
      const bass = isBoss ? bossBass : isIce ? iceBass : isLava ? lavaBass : isSpace ? spaceBass : forestBass;
      const stepMs = isBoss ? 135 : isIce ? 170 : isLava ? 138 : isSpace ? 190 : 155;

      // OPT-08：lookahead 精确排程
      this._trackData = { lead, bass, stepSec: stepMs / 1000, isBoss };
      this.bgmStep = 0;
      this._nextNoteTime = this.ctx.currentTime + 0.06;
      if (this.bgmTimer) clearInterval(this.bgmTimer);
      this.bgmTimer = setInterval(() => this._schedule(), 25);
      this._schedule();
    }
  }

  global.RetroAudio = new RetroAudio();
})(window);
