// All sound is synthesised with WebAudio: no audio files, nothing to load.
// A low thrust hum while the engines burn, a ping when a scan lands, a chime
// for a discovery, a thud for a hit. Created on the first user gesture; M mutes.
export function createAudio() {
  let context = null;
  let master = null;
  let hum = null;
  let humGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  function noise(dur, vol) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const len = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = vol;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(now);
  }

  return {
    /** Call on any gesture so the browser allows sound. */
    unlock() { ensure(); if (context && context.state === 'suspended') context.resume(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() { return muted; },
    /** Continuous engine hum, on while thrusting. */
    setThrust(on, boosting) {
      if (!ensure()) return;
      if (on && !muted) {
        if (!hum) {
          hum = context.createOscillator();
          hum.type = 'sawtooth';
          humGain = context.createGain();
          humGain.gain.value = 0.0;
          const filter = context.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 320;
          hum.connect(filter);
          filter.connect(humGain);
          humGain.connect(master);
          hum.start();
        }
        hum.frequency.setTargetAtTime(boosting ? 110 : 70, context.currentTime, 0.05);
        humGain.gain.setTargetAtTime(0.05, context.currentTime, 0.05);
      } else if (humGain) {
        humGain.gain.setTargetAtTime(0.0, context.currentTime, 0.05);
      }
    },
    scanStart() { tone(880, 0.25, 'sine', 0.18, 1320); },
    scanned() { tone(660, 0.35, 'sine', 0.2, 990); tone(990, 0.4, 'sine', 0.15, 1320); },
    surveyed() { tone(523, 0.18, 'triangle', 0.22); setTimeout(() => tone(784, 0.3, 'triangle', 0.22), 110); },
    sold() { tone(1046, 0.15, 'triangle', 0.2); setTimeout(() => tone(1318, 0.25, 'triangle', 0.2), 90); },
    discovery() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'sine', 0.2), i * 120));
    },
    hit() { noise(0.25, 0.5); tone(120, 0.3, 'square', 0.2, 60); },
    jump() { tone(220, 0.5, 'sawtooth', 0.16, 880); },
    flareWarn() { tone(440, 0.2, 'square', 0.12, 440); setTimeout(() => tone(440, 0.2, 'square', 0.12, 440), 240); },
    complete() {
      [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.2), i * 140));
    },
    gameOver() { tone(330, 0.9, 'sawtooth', 0.18, 82); },
  };
}
