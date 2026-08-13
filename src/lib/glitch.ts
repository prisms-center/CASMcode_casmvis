// The landing-page intro: a machine taking the CASM wordmark over, converting
// the printed logo's Helvetica type to the site's Roboto Mono.
//
// Everything here is pure -- given a play's seed and a time in milliseconds it
// says what should be on screen -- so the choreography can be read, tuned and
// tested without a browser. `CasmWordmark` is what turns the answers into SVG.
//
// The sweep is the whole schedule. A takeover edge crosses the wordmark left
// to right and a character converts when the edge reaches it, so nothing here
// needs a per-character timetable: the tagline starts converting before "CASM"
// does, and both finish together, because that is where the two lines sit.

// The beats, in milliseconds from the start of a play.
export const INTRO = {
  // The wordmark first sits in Helvetica, unchanged, so the takeover has a
  // "before" to be seen against.
  holdMs: 380,

  // The takeover edge crosses the wordmark. It starts just after the signal
  // drops at `holdMs`, so the drop reads as the cause.
  sweepStartMs: 520,
  sweepEndMs: 1480,

  // Characters ahead of the edge scramble once it is within this far of them
  // (viewBox units), so the noise rides as a band of fixed width in front of
  // the conversion -- and stalls with the edge when the edge stalls.
  leadX: 95,

  // How often a scrambling character draws a new glyph. Faster than this and
  // it reads as a smear rather than as characters.
  rollMs: 45,

  // The glitch layers are gone by here.
  settleEndMs: 1700,

  // A block cursor blinks twice over the last character, then the wordmark is
  // done and the page takes over.
  blinkMs: 170,
  cursorEndMs: 2160,
  totalMs: 2200,
} as const;

// The reveal of the app list, in milliseconds from the end of the intro.
export const LIST_REVEAL = {
  staggerMs: 110,
  riseMs: 320,
  scrambleMs: 280,
  rollMs: 45,
} as const;

// What a scrambling character draws. Uppercase, digits and punctuation only:
// every monospace font has them, where the block-drawing characters this kind
// of effect usually reaches for are not in Roboto Mono and come out as tofu.
export const SCRAMBLE_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@*+=<>[]{}/\\|$?!~^";

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

// A small deterministic hash, standing in for the random numbers this would
// otherwise want. A play looks the same every time it runs at the same seed,
// which is what lets the choreography be tested at all, and it is indexable:
// noise at time t needs no state carried from the frame before.
export function hash01(seed: number, n: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n + 0x165667b1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// Where the takeover edge stalls, as [start, width] fractions of the sweep.
// The edge does not advance smoothly: it hangs twice and then catches up,
// which is what makes it read as a machine working rather than as a wipe.
const SWEEP_STALLS: readonly (readonly [number, number])[] = [
  [0.26, 0.11],
  [0.63, 0.14],
];

const STALLED = SWEEP_STALLS.reduce((total, [, width]) => total + width, 0);

// How much of the sweep is done at time t, in [0, 1]. Time spent stalled is
// time not spent advancing, so the edge covers its ground faster on either
// side of a stall and still arrives on `sweepEndMs`.
export function sweepProgress(t: number): number {
  if (t <= INTRO.sweepStartMs) return 0;
  if (t >= INTRO.sweepEndMs) return 1;
  const u = (t - INTRO.sweepStartMs) / (INTRO.sweepEndMs - INTRO.sweepStartMs);

  // Sum the moving stretches up to u. Inside a stall, and for every stall
  // still ahead, these differences go negative and contribute nothing.
  let advanced = 0;
  let previousEnd = 0;
  for (const [start, width] of SWEEP_STALLS) {
    advanced += Math.max(0, Math.min(u, start) - previousEnd);
    previousEnd = start + width;
  }
  advanced += Math.max(0, u - previousEnd);

  return clamp(advanced / (1 - STALLED), 0, 1);
}

// The edge's position at time t. Before the sweep it sits off the left of the
// wordmark by the width of the scramble band, so that no character has begun
// to roll when the sweep starts.
export function sweepX(t: number, x0: number, x1: number): number {
  const left = x0 - INTRO.leadX;
  return left + (x1 - left) * sweepProgress(t);
}

export type CharPhase = "helvetica" | "scrambling" | "mono";

export interface CharState {
  phase: CharPhase;

  // How far the character has slid from its Helvetica anchor to its monospace
  // one, in [0, 1]. The two anchors differ, since the two fonts set the line
  // differently, and sliding rather than jumping keeps the band from tearing.
  slide: number;
}

// What one character is doing, given where the edge is. The character is
// placed by its Helvetica anchor throughout, so that a character does not
// change its own trigger distance as it slides.
export function charStateAt(edgeX: number, helveticaCenter: number, leadX: number): CharState {
  const ahead = helveticaCenter - edgeX;
  if (ahead <= 0) return {phase: "mono", slide: 1};
  if (ahead >= leadX) return {phase: "helvetica", slide: 0};
  return {phase: "scrambling", slide: 1 - ahead / leadX};
}

// The glyph a scrambling character draws at time t.
export function scrambleGlyph(seed: number, index: number, t: number, rollMs: number): string {
  const tick = Math.floor(t / rollMs);
  const r = hash01(seed, index * 1013 + tick * 7919);
  return SCRAMBLE_GLYPHS[Math.floor(r * SCRAMBLE_GLYPHS.length)];
}

// How many of a string's characters have locked in, left to right, at
// fraction p of a scramble-in. Used for the app list, which converts on a
// timer rather than under the wordmark's edge.
export function lockedCount(p: number, n: number): number {
  return Math.round(clamp(p, 0, 1) * n);
}

export interface SliceBurst {
  // When the band is displaced, in ms from the start of the play.
  t0: number;
  t1: number;

  // The band itself, in viewBox units.
  y: number;
  height: number;

  // How far it slips sideways.
  dx: number;
}

// The bands that slip sideways during a play. The first lands on the signal
// drop, before the sweep starts, so the drop is what sets the takeover off;
// the rest are spread over the sweep and land anywhere, converted text and
// unconverted alike, since a tear that only ever hit converted text would
// read as a consequence of the sweep rather than as the same fault.
export function makeSlices(seed: number, viewHeight: number): SliceBurst[] {
  const count = 7;
  const slices: SliceBurst[] = [];
  for (let i = 0; i < count; i++) {
    const r = (k: number) => hash01(seed, i * 131 + k);
    const t0 =
      i === 0
        ? INTRO.holdMs
        : INTRO.sweepStartMs + r(1) * (INTRO.settleEndMs - INTRO.sweepStartMs);
    const height = 7 + r(2) * 22;
    slices.push({
      t0,
      t1: t0 + 40 + r(3) * 55,
      y: r(4) * (viewHeight - height),
      height,
      dx: (r(5) < 0.5 ? -1 : 1) * (5 + r(6) * 16),
    });
  }
  return slices;
}

// The two moments the mark goes negative, both short. Colors invert rather
// than the whole frame flashing, so nothing on the page ever goes white.
export function makeFlashes(seed: number): {t0: number; t1: number}[] {
  return [0, 1].map((i) => {
    const t0 = INTRO.sweepStartMs + hash01(seed, 700 + i) * (INTRO.sweepEndMs - INTRO.sweepStartMs);
    return {t0, t1: t0 + 55};
  });
}

// Channel separation at time t, in viewBox units: nothing before the drop, a
// spike on it, a hum through the sweep, gone by the time the mark settles.
export function chromaAt(seed: number, t: number): number {
  if (t < INTRO.holdMs || t > INTRO.settleEndMs) return 0;

  const spike = 7 * Math.max(0, 1 - (t - INTRO.holdMs) / 220);
  const fade =
    t <= INTRO.sweepEndMs
      ? 1
      : 1 - (t - INTRO.sweepEndMs) / (INTRO.settleEndMs - INTRO.sweepEndMs);
  const hum = (1.4 + 2.2 * hash01(seed, 3000 + Math.floor(t / 70))) * clamp(fade, 0, 1);

  return Math.max(spike, hum);
}

// How far the whole mark is knocked off its position at time t, in viewBox
// units. Re-rolled a few times a second, and zero once the mark settles.
export function jitterAt(seed: number, t: number): [number, number] {
  if (t < INTRO.holdMs || t > INTRO.settleEndMs) return [0, 0];
  const tick = Math.floor(t / 60);
  return [
    (hash01(seed, 5000 + tick) - 0.5) * 2.6,
    (hash01(seed, 6000 + tick) - 0.5) * 1.6,
  ];
}

// Scanline opacity at time t: they come up with the drop and go out with the
// rest of the glitch layers.
export function scanlineOpacity(t: number): number {
  if (t < INTRO.holdMs || t > INTRO.settleEndMs) return 0;
  const rise = clamp((t - INTRO.holdMs) / 160, 0, 1);
  const fall =
    t <= INTRO.sweepEndMs
      ? 1
      : clamp(1 - (t - INTRO.sweepEndMs) / (INTRO.settleEndMs - INTRO.sweepEndMs), 0, 1);
  return 0.1 * rise * fall;
}

// Whether one of the mark's nine circles is dropping out at time t. The
// lattice is part of the takeover rather than a bystander watching it.
export function circleDropout(seed: number, index: number, t: number): boolean {
  if (t < INTRO.holdMs || t > INTRO.settleEndMs) return false;
  const tick = Math.floor(t / 80);
  return hash01(seed, index * 617 + tick * 29) < 0.07;
}

// Whether the block cursor is lit at time t. It appears when the sweep lands
// and blinks twice, which is what `cursorEndMs` is measured to allow.
export function cursorVisible(t: number): boolean {
  // The end is exclusive: `cursorEndMs` falls exactly on a blink boundary, and
  // including it lights the cursor for one last frame -- a third blink, half a
  // frame long, right as the wordmark is supposed to be at rest.
  if (t < INTRO.sweepEndMs || t >= INTRO.cursorEndMs) return false;
  return Math.floor((t - INTRO.sweepEndMs) / INTRO.blinkMs) % 2 === 0;
}

// Evenly spaced character centers, filling `width` from `left`. Monospace
// advances are all equal, so spreading them to the width the Helvetica line
// occupied is the same as tracking the line out (or, where the monospace line
// was the wider of the two, as setting it at the size that fits).
export function evenCenters(left: number, width: number, n: number): number[] {
  const advance = width / n;
  return Array.from({length: n}, (_, i) => left + advance * (i + 0.5));
}

// The size to set a monospace line at so it never runs past where the
// Helvetica line ended. A line already narrower keeps its size and is tracked
// out instead -- "CASM" is much narrower in Roboto Mono than in Helvetica,
// and shrinking it further would break the cap height it shares with the
// lattice square beside it.
export function fitFontSize(nominal: number, measured: number, target: number): number {
  if (measured <= 0) return nominal;
  return measured <= target ? nominal : (nominal * target) / measured;
}
