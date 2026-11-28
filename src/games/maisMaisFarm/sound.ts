type SoundEffect =
  | 'plant'
  | 'water'
  | 'harvest'
  | 'coin'
  | 'level'
  | 'alert'
  | 'click'
  | 'open'
  | 'sparkle';

let audioCtx: AudioContext | null = null;
let isMuted = false;

export function setFarmSoundMuted(muted: boolean) {
  isMuted = muted;
}

export function getFarmSoundMuted(): boolean {
  return isMuted;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || isMuted) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType,
  delay = 0,
  volume = 0.055
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + delay + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration + 0.02);
}

export function playFarmSfx(effect: SoundEffect) {
  const ctx = getCtx();
  if (!ctx) return;

  switch (effect) {
    case 'click':
      playTone(ctx, 560, 0.045, 'triangle', 0, 0.035);
      break;
    case 'open':
      playTone(ctx, 440, 0.05, 'triangle', 0, 0.04);
      playTone(ctx, 660, 0.07, 'triangle', 0.04, 0.04);
      break;
    case 'plant':
      playTone(ctx, 290, 0.06, 'triangle', 0, 0.055);
      playTone(ctx, 420, 0.08, 'triangle', 0.045, 0.05);
      break;
    case 'water':
      playTone(ctx, 520, 0.05, 'sine', 0, 0.045);
      playTone(ctx, 680, 0.07, 'sine', 0.045, 0.045);
      playTone(ctx, 880, 0.08, 'sine', 0.09, 0.04);
      break;
    case 'harvest':
      playTone(ctx, 523.25, 0.07, 'triangle', 0, 0.05);
      playTone(ctx, 659.25, 0.07, 'triangle', 0.06, 0.05);
      playTone(ctx, 783.99, 0.13, 'triangle', 0.12, 0.055);
      break;
    case 'sparkle':
      playTone(ctx, 880, 0.06, 'sine', 0, 0.04);
      playTone(ctx, 1174.66, 0.1, 'sine', 0.05, 0.04);
      break;
    case 'coin':
      playTone(ctx, 987.77, 0.06, 'triangle', 0, 0.055);
      playTone(ctx, 1318.51, 0.15, 'triangle', 0.06, 0.055);
      break;
    case 'level':
      playTone(ctx, 523.25, 0.1, 'triangle', 0, 0.055);
      playTone(ctx, 659.25, 0.1, 'triangle', 0.09, 0.055);
      playTone(ctx, 783.99, 0.1, 'triangle', 0.18, 0.055);
      playTone(ctx, 1046.5, 0.28, 'triangle', 0.27, 0.065);
      break;
    case 'alert':
      playTone(ctx, 330, 0.11, 'sawtooth', 0, 0.035);
      playTone(ctx, 260, 0.16, 'sawtooth', 0.11, 0.035);
      break;
  }
}
