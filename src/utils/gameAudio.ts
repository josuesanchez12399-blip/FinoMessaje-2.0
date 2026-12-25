let sharedAudioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  durationSec: number,
  delaySec = 0,
  type: OscillatorType = 'sine',
  gainPeak = 0.08
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function playGameMoveSound() {
  playTone(540, 0.08, 0, 'triangle', 0.06);
  playTone(700, 0.09, 0.045, 'sine', 0.04);
}

export function playGameInviteSound() {
  playTone(620, 0.11, 0, 'sine', 0.06);
  playTone(880, 0.14, 0.09, 'sine', 0.06);
}

export function playGameWinSound() {
  playTone(523.25, 0.12, 0, 'triangle', 0.07);
  playTone(659.25, 0.12, 0.1, 'triangle', 0.07);
  playTone(783.99, 0.24, 0.2, 'sine', 0.08);
}

export function playGameLoseSound() {
  playTone(392, 0.14, 0, 'sine', 0.06);
  playTone(293.66, 0.22, 0.12, 'sine', 0.06);
}

export function playGameDrawSound() {
  playTone(440, 0.1, 0, 'sine', 0.05);
  playTone(440, 0.14, 0.11, 'sine', 0.05);
}

export function playGiftUnwrapSound() {
  playTone(523.25, 0.1, 0, 'triangle', 0.07);
  playTone(659.25, 0.12, 0.07, 'triangle', 0.07);
  playTone(783.99, 0.14, 0.14, 'sine', 0.07);
  playTone(1046.5, 0.34, 0.21, 'sine', 0.08);
}

export function playScheduledSentSound() {
  playTone(587.33, 0.09, 0, 'sine', 0.045);
  playTone(880, 0.16, 0.08, 'sine', 0.045);
}

export function playCountdownBeep(go = false) {
  if (go) {
    playTone(880, 0.28, 0, 'triangle', 0.08);
    playTone(1174.66, 0.32, 0.02, 'sine', 0.06);
  } else {
    playTone(440, 0.12, 0, 'triangle', 0.06);
  }
}

export function playBoostSound() {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.28);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 950;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  } catch {
    // ignore
  }
}

export function playItemPickupSound() {
  playTone(698.46, 0.07, 0, 'sine', 0.05);
  playTone(880, 0.07, 0.05, 'sine', 0.05);
  playTone(1174.66, 0.12, 0.1, 'triangle', 0.06);
}

export function playLapChime() {
  playTone(587.33, 0.1, 0, 'triangle', 0.06);
  playTone(880, 0.18, 0.09, 'sine', 0.065);
}

export function playSpinOutSound() {
  playTone(420, 0.09, 0, 'sawtooth', 0.04);
  playTone(260, 0.15, 0.08, 'sawtooth', 0.04);
  playTone(165, 0.2, 0.18, 'triangle', 0.045);
}

let ringtoneTimer: number | null = null;

export function startCallRingtone() {
  stopCallRingtone();
  const ringOnce = () => {
    playTone(659.25, 0.22, 0, 'sine', 0.075);
    playTone(830.61, 0.22, 0.24, 'sine', 0.075);
    try {
      navigator.vibrate?.([180, 120, 180]);
    } catch {
      // ignore
    }
  };
  ringOnce();
  ringtoneTimer = window.setInterval(ringOnce, 2200);
}

export function stopCallRingtone() {
  if (ringtoneTimer !== null) {
    window.clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
}

