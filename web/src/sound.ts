export type SoundKind = 'start' | 'move' | 'capture' | 'check' | 'win' | 'lose' | 'draw';

let audioCtx: AudioContext | null = null;
let output: AudioNode | null = null;

/** Overall volume; the levels below are set so that even the loudest sound stays under 1 */
export function createOutput(ctx: BaseAudioContext): AudioNode {
  const volume = ctx.createGain();
  volume.gain.value = 0.85;
  volume.connect(ctx.destination);
  return volume;
}

/** One vibration that starts at once and dies away */
function ring(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, level: number, decay: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + decay + 0.01);
}

/** Wood on wood: a very short click of noise over the board's own low vibrations */
function knock(ctx: BaseAudioContext, out: AudioNode, at: number, level: number, pitch = 1) {
  const length = Math.floor(ctx.sampleRate * 0.03);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4;

  const click = ctx.createBufferSource();
  click.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1900 * pitch;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.value = level * 1.1;
  click.connect(filter).connect(gain).connect(out);
  click.start(at);

  ring(ctx, out, at, 196 * pitch, level * 0.75, 0.11);
  ring(ctx, out, at, 431 * pitch, level * 0.45, 0.075);
  ring(ctx, out, at, 997 * pitch, level * 0.2, 0.04);
}

/** A struck string, like the Uzbek chang: a pair of slightly detuned wires with fading overtones */
function chang(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, level: number, decay = 0.9) {
  ring(ctx, out, at, freq, level * 0.5, decay);
  ring(ctx, out, at, freq * 1.003, level * 0.4, decay * 0.9);
  ring(ctx, out, at, freq * 2.002, level * 0.22, decay * 0.55);
  ring(ctx, out, at, freq * 3.01, level * 0.1, decay * 0.3);
}

const D4 = 293.66;
const F4 = 349.23;
const G4 = 392;
const A4 = 440;
const D5 = 587.33;
const F5 = 698.46;
const A5 = 880;

export function scheduleSound(ctx: BaseAudioContext, out: AudioNode, kind: SoundKind, at: number): void {
  // The last move lands first, then the result is played
  const melody = (notes: number[], step: number, level = 0.3) => {
    knock(ctx, out, at, 0.5);
    notes.forEach((freq, i) =>
      chang(ctx, out, at + 0.22 + i * step, freq, level, i === notes.length - 1 ? 1.3 : 0.7),
    );
  };

  switch (kind) {
    case 'start':
      knock(ctx, out, at, 0.35, 1.1);
      knock(ctx, out, at + 0.1, 0.45);
      break;
    case 'move':
      knock(ctx, out, at, 0.5);
      break;
    case 'capture':
      // The taken piece is struck, then the winner comes down on the square
      knock(ctx, out, at, 0.5, 1.5);
      knock(ctx, out, at + 0.075, 0.7, 0.82);
      break;
    case 'check':
      knock(ctx, out, at, 0.45);
      chang(ctx, out, at + 0.05, A4, 0.26, 0.5);
      chang(ctx, out, at + 0.15, D5, 0.3, 0.8);
      break;
    case 'win':
      melody([D4, F4, A4, D5, F5, A5], 0.1);
      break;
    case 'lose':
      melody([A4, G4, F4, D4], 0.2, 0.26);
      break;
    case 'draw':
      melody([D4, A4, D4], 0.18, 0.26);
      break;
  }
}

export function playSound(enabled: boolean, kind: SoundKind): void {
  if (!enabled || typeof window === 'undefined') return;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;

  try {
    audioCtx ??= new Ctx();
    output ??= createOutput(audioCtx);
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    scheduleSound(audioCtx, output, kind, audioCtx.currentTime + 0.01);
  } catch {
    // A browser that refuses sound must not stop the game
  }
}
