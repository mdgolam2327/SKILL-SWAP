let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
  }

  return sharedAudioCtx;
}

/**
 * Unlocks/resumes the shared AudioContext inside a user gesture handler
 * (e.g., submitting an AI Mentor or AI Smart Search query).
 */
export async function unlockAudioContext(): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Ignore autoplay errors if blocked by browser policy
    }
  }
}

function triggerClickTone(ctx: AudioContext): void {
  const now = ctx.currentTime;
  const duration = 0.06;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(820, now);
  osc.frequency.exponentialRampToValueAtTime(920, now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.25, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.01);
}

/**
 * Plays a single subtle clicking chime (~60ms, 820Hz->920Hz, 0.25 gain)
 * when a successful AI response arrives.
 */
export function playAiResponseClick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          triggerClickTone(ctx);
        }
      })
      .catch(() => {});
    return;
  }

  try {
    triggerClickTone(ctx);
  } catch {
    // Never crash UI on Web Audio errors
  }
}
