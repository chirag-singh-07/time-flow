"use client";

import type { AudioMode } from "@timeflow/shared";

/**
 * Browser Web Audio synthesizer + custom audio preview player
 * for real-time Timer Studio playback without external paid assets.
 */
export class TimerAudioPreview {
  private ctx: AudioContext | null = null;
  private padOscillators: OscillatorNode[] = [];
  private padGain: GainNode | null = null;
  private customAudio: HTMLAudioElement | null = null;
  private lastTickSecond = -1;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public start(mode: AudioMode, volume: number, customUrl?: string | null) {
    this.stop();
    this.lastTickSecond = -1;
    const vol = Math.max(0, Math.min(1, volume));

    if (mode === "NONE" || mode === "BELL_ON_END") return;

    if (mode === "CUSTOM" && customUrl) {
      this.customAudio = new Audio(customUrl);
      this.customAudio.loop = true;
      this.customAudio.volume = vol;
      void this.customAudio.play().catch(() => {});
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (mode === "AMBIENT" || mode === "BACKGROUND_MUSIC") {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.01, vol * 0.14), ctx.currentTime + 1.0);
      gain.connect(ctx.destination);

      const freqs = mode === "AMBIENT" ? [110, 164.81, 220] : [130.81, 196.0, 261.63];
      this.padOscillators = freqs.map((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.connect(gain);
        osc.start();
        return osc;
      });
      this.padGain = gain;
    }
  }

  public onSecondChange(
    remainingSeconds: number,
    mode: AudioMode,
    volume: number,
    bellAtEnd: boolean
  ) {
    if (remainingSeconds === this.lastTickSecond) return;
    this.lastTickSecond = remainingSeconds;

    if (remainingSeconds === 0 && (bellAtEnd || mode === "BELL_ON_END")) {
      this.playBell(volume);
      return;
    }

    if (mode === "TICKING" && remainingSeconds > 0) {
      this.playTick(volume);
    }
  }

  public playTick(volume: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1100, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.035);

    gain.gain.setValueAtTime(Math.max(0.005, volume * 0.28), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playBell(volume: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const harmonics = [523.25, 1046.5, 1567.98];

    harmonics.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      const amp = Math.max(0.005, (volume * 0.32) / (i + 1));
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.85);
    });
  }

  public stop() {
    for (const osc of this.padOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    this.padOscillators = [];
    if (this.padGain) {
      this.padGain.disconnect();
      this.padGain = null;
    }
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio = null;
    }
  }
}
