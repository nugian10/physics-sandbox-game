// Synthesized sound effects: plain WebAudio oscillators, no audio files, so
// the game stays offline and self-contained. Created on first user gesture.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    pop() {
      tone(520, 0.09, 'sine', 0.18, 880);
    },
    snap() {
      tone(190, 0.12, 'square', 0.12, 70);
      tone(1400, 0.05, 'triangle', 0.08, 900);
    },
    thud(strength) {
      tone(90, 0.14, 'sine', Math.min(0.3, 0.06 + strength * 0.02), 45);
    },
    boom() {
      tone(70, 0.7, 'sawtooth', 0.3, 28);
      tone(50, 0.9, 'sine', 0.35, 24);
    },
    click() {
      tone(800, 0.04, 'triangle', 0.1, 700);
    },
  };
}
