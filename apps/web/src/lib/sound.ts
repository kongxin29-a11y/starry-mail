let sharedAudioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function setupAudioUnlock(): void {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem('starrymail.notifySound') !== 'false';
  } catch {
    return true;
  }
}

function playNotes(notes: Array<{ freq: number; start: number; dur: number; gain: number; type?: OscillatorType }>): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type || 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch {
    // ignore audio playback restrictions
  }
}

/** Crisp two-note Apple-style glass chime when receiving a new email. */
export function playNotificationChime(): void {
  playNotes([
    { freq: 783.99, start: 0, dur: 0.20, gain: 0.085 },     // G5
    { freq: 1046.5, start: 0.095, dur: 0.28, gain: 0.075 }  // C6
  ]);
}

/** Light upward tri-tone confirmation when sending an email. */
export function playSendSound(): void {
  playNotes([
    { freq: 523.25, start: 0, dur: 0.11, gain: 0.06 },      // C5
    { freq: 659.25, start: 0.045, dur: 0.13, gain: 0.065 }, // E5
    { freq: 783.99, start: 0.09, dur: 0.18, gain: 0.07 }    // G5
  ]);
}
