let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (ctx) return ctx;
  const w = window as Window & { webkitAudioContext?: typeof AudioContext };
  const AudioCtor = window.AudioContext ?? w.webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    ctx = new AudioCtor();
  } catch {
    return null;
  }
  return ctx;
}

/** Call from the Start click so a later chime is allowed to play. */
export function unlockAudio(): void {
  const audio = getContext();
  if (!audio) return;
  if (audio.state === 'suspended') void audio.resume();
  const buffer = audio.createBuffer(1, 1, 22050);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
}

function bell(audio: AudioContext, when: number, frequency: number, peak: number): void {
  const partials = [
    { ratio: 1, gain: peak },
    { ratio: 2, gain: peak * 0.35 },
  ];
  for (const partial of partials) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency * partial.ratio;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(partial.gain, when + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 1.35);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(when);
    osc.stop(when + 1.4);
  }
}

/** Soft C-major bell. No audio file. */
export function playChime(): void {
  const audio = getContext();
  if (!audio) return;
  if (audio.state === 'suspended') void audio.resume();
  const now = audio.currentTime;
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((frequency, index) => {
    bell(audio, now + index * 0.16, frequency, 0.045);
  });
}
