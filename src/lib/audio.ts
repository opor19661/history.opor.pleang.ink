// Procedural Web Audio engine for WWII quiz boss battle FX and villainous teacher laugh

let audioCtx: AudioContext | null = null;
let reverbBuffer: AudioBuffer | null = null;
let noiseBuffer: AudioBuffer | null = null;
let isMuted = false;

export function setMuted(muted: boolean) {
  isMuted = muted;
  if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function getMuted(): boolean {
  return isMuted;
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function unlockAudio() {
  getContext();
}

function ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 2.5;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function ensureReverbBuffer(ctx: AudioContext): AudioBuffer {
  if (reverbBuffer) return reverbBuffer;
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 1.4);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const decay = Math.pow(1 - i / length, 2.6);
      channelData[i] = (Math.random() * 2 - 1) * decay;
    }
  }
  reverbBuffer = impulse;
  return impulse;
}

export function playClick() {
  if (isMuted) return;
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(180, now + 0.045);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}

/**
 * Cannon impact + swelling pressure sound rising in tension with each correct answer.
 */
export function playCorrectInflate(correctCount: number) {
  if (isMuted) return;
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const ratio = Math.min(1, correctCount / 20);

  // 1. Punchy artillery hit thump
  const hitOsc = ctx.createOscillator();
  const hitGain = ctx.createGain();
  hitOsc.type = 'sine';
  hitOsc.frequency.setValueAtTime(160, now);
  hitOsc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
  hitGain.gain.setValueAtTime(0.32, now);
  hitGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  hitOsc.connect(hitGain);
  hitGain.connect(ctx.destination);
  hitOsc.start(now);
  hitOsc.stop(now + 0.24);

  // 2. Comedic-dramatic inflation swell rising higher each time
  const baseFreq = 160 + ratio * 220;
  const swellOsc = ctx.createOscillator();
  const swellSub = ctx.createOscillator();
  const swellGain = ctx.createGain();
  swellOsc.type = 'sawtooth';
  swellSub.type = 'triangle';

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(500 + ratio * 900, now);
  filter.frequency.exponentialRampToValueAtTime(1400 + ratio * 1600, now + 0.36);

  swellOsc.frequency.setValueAtTime(baseFreq, now + 0.05);
  swellOsc.frequency.exponentialRampToValueAtTime(baseFreq * (1.35 + ratio * 0.25), now + 0.42);
  swellSub.frequency.setValueAtTime(baseFreq * 0.5, now + 0.05);
  swellSub.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.42);

  swellGain.gain.setValueAtTime(0.001, now + 0.04);
  swellGain.gain.linearRampToValueAtTime(0.14 + ratio * 0.06, now + 0.12);
  swellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

  swellOsc.connect(filter);
  swellSub.connect(filter);
  filter.connect(swellGain);
  swellGain.connect(ctx.destination);
  swellOsc.start(now + 0.04);
  swellSub.start(now + 0.04);
  swellOsc.stop(now + 0.5);
  swellSub.stop(now + 0.5);

  // 3. Bright tactical confirmation chime
  const chime = ctx.createOscillator();
  const chimeGain = ctx.createGain();
  chime.type = 'triangle';
  const noteFreq = 440 * Math.pow(2, (Math.min(correctCount, 12) % 6) / 12);
  chime.frequency.setValueAtTime(noteFreq, now + 0.1);
  chime.frequency.setValueAtTime(noteFreq * 1.25, now + 0.2);
  chimeGain.gain.setValueAtTime(0.09, now + 0.1);
  chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
  chime.connect(chimeGain);
  chimeGain.connect(ctx.destination);
  chime.start(now + 0.1);
  chime.stop(now + 0.55);

  // 4. High-pressure seam hiss when teacher is getting huge (>= 11)
  if (correctCount >= 11) {
    const noise = ctx.createBufferSource();
    noise.buffer = ensureNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2800 + ratio * 1800, now + 0.12);
    hp.Q.value = 3;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.08 + ratio * 0.06, now + 0.12);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now + 0.12);
    noise.stop(now + 0.58);
  }
}

/**
 * Dramatic breach horn when player reaches the 18-correct threshold.
 */
export function playBreachWarning() {
  if (isMuted) return;
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.24].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1100;
    osc.frequency.setValueAtTime(220, now + offset);
    osc.frequency.linearRampToValueAtTime(340, now + offset + 0.18);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.23);
    osc.connect(f);
    f.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.24);
  });
}

/**
 * Villainous, deep formant-synthesized evil teacher laugh ("MWA-HA-HA-HA-HA!").
 * Guaranteed to work on every browser via Web Audio API, optionally reinforced
 * by a low-pitched Thai speechSynthesis laugh when a th-TH voice is installed.
 */
export function playEvilLaugh(extended = false) {
  if (isMuted) return;
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.95, now);

  const convolver = ctx.createConvolver();
  convolver.buffer = ensureReverbBuffer(ctx);
  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.34;

  master.connect(ctx.destination);
  master.connect(convolver);
  convolver.connect(wetGain);
  wetGain.connect(ctx.destination);

  // Subtle menacing low horn drone under the laugh
  const drone = ctx.createOscillator();
  const droneGain = ctx.createGain();
  const droneFilter = ctx.createBiquadFilter();
  drone.type = 'sawtooth';
  drone.frequency.setValueAtTime(65.4, now);
  drone.frequency.linearRampToValueAtTime(55, now + (extended ? 2.4 : 1.7));
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 260;
  droneGain.gain.setValueAtTime(0.001, now);
  droneGain.gain.linearRampToValueAtTime(0.13, now + 0.14);
  droneGain.gain.exponentialRampToValueAtTime(0.001, now + (extended ? 2.5 : 1.8));
  drone.connect(droneFilter);
  droneFilter.connect(droneGain);
  droneGain.connect(master);
  drone.start(now);
  drone.stop(now + (extended ? 2.55 : 1.85));

  // Formant vowel laugh syllables: "MWA - HA - HA - HA - HA - HA!"
  const syllables = extended
    ? [
        { t: 0.02, dur: 0.23, f0: 192, endF0: 148, vol: 0.28, f1: 680, f2: 1120 },
        { t: 0.28, dur: 0.21, f0: 176, endF0: 132, vol: 0.31, f1: 760, f2: 1200 },
        { t: 0.51, dur: 0.20, f0: 162, endF0: 118, vol: 0.30, f1: 740, f2: 1160 },
        { t: 0.73, dur: 0.19, f0: 148, endF0: 108, vol: 0.29, f1: 710, f2: 1130 },
        { t: 0.94, dur: 0.18, f0: 136, endF0: 96, vol: 0.28, f1: 690, f2: 1090 },
        { t: 1.15, dur: 0.20, f0: 126, endF0: 88, vol: 0.26, f1: 650, f2: 1050 },
        { t: 1.38, dur: 0.38, f0: 118, endF0: 70, vol: 0.24, f1: 620, f2: 980 },
      ]
    : [
        { t: 0.02, dur: 0.21, f0: 186, endF0: 138, vol: 0.28, f1: 750, f2: 1190 },
        { t: 0.26, dur: 0.19, f0: 168, endF0: 122, vol: 0.31, f1: 770, f2: 1220 },
        { t: 0.47, dur: 0.18, f0: 152, endF0: 108, vol: 0.29, f1: 730, f2: 1150 },
        { t: 0.67, dur: 0.18, f0: 138, endF0: 96, vol: 0.27, f1: 690, f2: 1100 },
        { t: 0.88, dur: 0.32, f0: 124, endF0: 76, vol: 0.24, f1: 640, f2: 1010 },
      ];

  const nBuf = ensureNoiseBuffer(ctx);

  for (const s of syllables) {
    const start = now + s.t;
    const end = start + s.dur;

    // Breathy "H" aspiration right before the vowel burst
    const breath = ctx.createBufferSource();
    breath.buffer = nBuf;
    const bFilter = ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.setValueAtTime(1400, start);
    bFilter.Q.value = 1.6;
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.001, start);
    bGain.gain.linearRampToValueAtTime(s.vol * 0.42, start + 0.022);
    bGain.gain.exponentialRampToValueAtTime(0.001, start + 0.07);
    breath.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(master);
    breath.start(start);
    breath.stop(start + 0.08);

    // Glottal vocal cord source (sawtooth + sub square) with evil vibrato
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';

    osc1.frequency.setValueAtTime(s.f0, start);
    osc1.frequency.exponentialRampToValueAtTime(s.endF0, end);
    osc2.frequency.setValueAtTime(s.f0 * 1.015, start);
    osc2.frequency.exponentialRampToValueAtTime(s.endF0 * 1.01, end);

    const vibrato = ctx.createOscillator();
    const vibratoGain = ctx.createGain();
    vibrato.frequency.setValueAtTime(18, start);
    vibratoGain.gain.setValueAtTime(6.5, start);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(osc1.frequency);
    vibratoGain.connect(osc2.frequency);

    // Dual vocal formant filters for recognizable "AH / ฮ่า" vowel
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(s.f1, start);
    f1.frequency.linearRampToValueAtTime(s.f1 * 0.86, end);
    f1.Q.value = 5.5;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(s.f2, start);
    f2.frequency.linearRampToValueAtTime(s.f2 * 0.88, end);
    f2.Q.value = 6.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, start);
    env.gain.linearRampToValueAtTime(s.vol, start + 0.032);
    env.gain.setValueAtTime(s.vol * 0.88, start + s.dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.001, end);

    const f1Gain = ctx.createGain();
    f1Gain.gain.value = 1.6;
    const f2Gain = ctx.createGain();
    f2Gain.gain.value = 1.1;

    osc1.connect(f1);
    osc2.connect(f1);
    osc1.connect(f2);
    osc2.connect(f2);

    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    env.connect(master);

    osc1.start(start);
    osc2.start(start);
    vibrato.start(start);
    osc1.stop(end + 0.02);
    osc2.stop(end + 0.02);
    vibrato.stop(end + 0.02);
  }

  // Optional Thai speech synthesis reinforcement if a Thai voice is available
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const voices = window.speechSynthesis.getVoices();
      const thaiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('th'));
      if (thaiVoice) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          extended ? 'ฮ่า ฮ่า ฮ่า ฮ่า ฮ่า เสร็จฉันแน่!' : 'ฮ่า ฮ่า ฮ่า ฮ่า ผิดแล้ว!'
        );
        utter.voice = thaiVoice;
        utter.lang = 'th-TH';
        utter.pitch = 0.55;
        utter.rate = 0.92;
        utter.volume = 0.9;
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // Synthesized Web Audio laugh already played above
    }
  }
}

/**
 * Cinema-grade buildup whistle + massive teacher-body detonation explosion.
 */
export function playExplosion() {
  if (isMuted) return;
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.gain.value = 0.95;
  master.connect(ctx.destination);

  // Rising critical pressure scream before blast
  const whine = ctx.createOscillator();
  const whineGain = ctx.createGain();
  whine.type = 'sawtooth';
  whine.frequency.setValueAtTime(190, now);
  whine.frequency.exponentialRampToValueAtTime(1450, now + 0.55);
  whineGain.gain.setValueAtTime(0.01, now);
  whineGain.gain.linearRampToValueAtTime(0.14, now + 0.45);
  whineGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
  whine.connect(whineGain);
  whineGain.connect(master);
  whine.start(now);
  whine.stop(now + 0.6);

  const blastTime = now + 0.56;

  // Massive sub-bass shockwave boom
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(125, blastTime);
  sub.frequency.exponentialRampToValueAtTime(24, blastTime + 1.15);
  subGain.gain.setValueAtTime(0.85, blastTime);
  subGain.gain.exponentialRampToValueAtTime(0.001, blastTime + 1.45);
  sub.connect(subGain);
  subGain.connect(master);
  sub.start(blastTime);
  sub.stop(blastTime + 1.5);

  // Filtered roaring fireball blast noise
  const noise = ctx.createBufferSource();
  noise.buffer = ensureNoiseBuffer(ctx);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(3200, blastTime);
  lp.frequency.exponentialRampToValueAtTime(140, blastTime + 2.1);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.001, blastTime);
  nGain.gain.linearRampToValueAtTime(0.75, blastTime + 0.03);
  nGain.gain.exponentialRampToValueAtTime(0.001, blastTime + 2.25);

  noise.connect(lp);
  lp.connect(nGain);
  nGain.connect(master);
  noise.start(blastTime);
  noise.stop(blastTime + 2.3);

  // Secondary popping debris crackles
  [0.25, 0.42, 0.65, 0.88, 1.15].forEach((offset, i) => {
    const pop = ctx.createBufferSource();
    pop.buffer = ensureNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 600 + i * 240;
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.18, blastTime + offset);
    pGain.gain.exponentialRampToValueAtTime(0.001, blastTime + offset + 0.14);
    pop.connect(bp);
    bp.connect(pGain);
    pGain.connect(master);
    pop.start(blastTime + offset);
    pop.stop(blastTime + offset + 0.16);
  });
}

export function playVictoryFanfare() {
  if (isMuted) return;
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [261.63, 329.63, 392.0, 523.25];
  notes.forEach((freq, i) => {
    const t = now + i * 0.11;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.9);
  });
}

export function stopAllSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
