let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export type SoundCue = 'tick' | 'start' | 'rest' | 'complete';

export function playSoundCue(cue: SoundCue, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playTone = (freq: number, startOffset: number, duration: number, gainPeak: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (cue === 'tick') {
    playTone(660, 0, 0.07, 0.06);
  } else if (cue === 'start') {
    playTone(523.25, 0, 0.1, 0.09);
    playTone(783.99, 0.1, 0.16, 0.11);
  } else if (cue === 'rest') {
    playTone(659.25, 0, 0.1, 0.08);
    playTone(440, 0.11, 0.18, 0.08);
  } else if (cue === 'complete') {
    playTone(523.25, 0, 0.11, 0.09);
    playTone(659.25, 0.11, 0.11, 0.09);
    playTone(1046.5, 0.22, 0.28, 0.11);
  }
}
