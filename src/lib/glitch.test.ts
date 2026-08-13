// The landing-page intro's choreography, checked without a browser.
//
// What is worth pinning down here is not how the effect looks but that it
// always finishes: the cursor blinks the number of times it is meant to, every
// character of the wordmark gets typed, the sweep reaches the far side and
// writes the tagline, and every layer that is switched on is switched off
// again by the time the mark is supposed to be at rest. A play that stalls
// halfway leaves the logo in nonsense, and nothing on the page would say so.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  INTRO,
  SCRAMBLE_GLYPHS,
  charPhaseAt,
  chromaAt,
  circleDropout,
  clamp,
  cursorVisible,
  evenCenters,
  fitFontSize,
  hash01,
  jitterAt,
  lockedCount,
  makeSlices,
  scanlineOpacity,
  scrambleGlyph,
  sweepProgress,
  sweepX,
  typedCount,
  typingCursorAt,
} from "./glitch.ts";

const SEED = 20260813;

// The wordmark, which is what the typing beats are measured against.
const WORDMARK_CHARS = 4;

// Times spanning a whole play, including the moments before and after it.
const TIMELINE = Array.from({length: 261}, (_, i) => (i * INTRO.totalMs) / 250 - 100);

describe("the beats", () => {
  it("run in order", () => {
    const beats = [
      INTRO.holdMs,
      INTRO.typeStartMs,
      INTRO.typeEndMs,
      INTRO.dropMs,
      INTRO.sweepStartMs,
      INTRO.sweepEndMs,
      INTRO.settleEndMs,
      INTRO.cursorEndMs,
      INTRO.totalMs,
    ];
    for (let i = 1; i < beats.length; i++) {
      assert.ok(beats[i] > beats[i - 1], `beat ${i} does not follow beat ${i - 1}`);
    }
  });

  it("allows exactly the opening blinks before the typing starts", () => {
    // Every blink is a lit half-period and a dark one.
    assert.equal(INTRO.typeStartMs - INTRO.holdMs, 2 * INTRO.blinkMs * INTRO.openingBlinks);
  });

  it("allows exactly the wordmark's characters before the drop", () => {
    assert.equal(INTRO.typeEndMs - INTRO.typeStartMs, WORDMARK_CHARS * INTRO.typeCharMs);
    assert.ok(INTRO.dropMs > INTRO.typeEndMs, "the drop lands before the typing is finished");
  });
});

describe("typedCount", () => {
  it("has nothing typed before the typing starts", () => {
    assert.equal(typedCount(0, WORDMARK_CHARS), 0);
    assert.equal(typedCount(INTRO.typeStartMs - 1, WORDMARK_CHARS), 0);
  });

  it("lands the first character on the first keystroke", () => {
    assert.equal(typedCount(INTRO.typeStartMs, WORDMARK_CHARS), 1);
  });

  it("types one character per interval and then stops", () => {
    for (let i = 0; i < WORDMARK_CHARS; i++) {
      assert.equal(typedCount(INTRO.typeStartMs + i * INTRO.typeCharMs, WORDMARK_CHARS), i + 1);
    }
    assert.equal(typedCount(INTRO.typeEndMs, WORDMARK_CHARS), WORDMARK_CHARS);
    assert.equal(typedCount(INTRO.totalMs, WORDMARK_CHARS), WORDMARK_CHARS);
  });
});

describe("typingCursorAt", () => {
  const at = (t: number) => typingCursorAt(t, WORDMARK_CHARS);

  it("is absent before the lattice has had its moment alone", () => {
    assert.equal(at(0), null);
    assert.equal(at(INTRO.holdMs - 1), null);
  });

  it("waits in the first cell", () => {
    assert.deepEqual(at(INTRO.holdMs), {cell: 0, lit: true});
  });

  it("blinks the opening blinks and no more", () => {
    let blinks = 0;
    let previous = false;
    for (let t = INTRO.holdMs; t < INTRO.typeStartMs; t += 5) {
      const lit = at(t)?.lit ?? false;
      if (lit && !previous) blinks++;
      previous = lit;
    }
    assert.equal(blinks, INTRO.openingBlinks);
  });

  it("stops blinking and moves along as the keys land", () => {
    // A terminal's cursor is solid while it is being typed into, and sits in
    // the cell the next character will fill.
    for (let i = 0; i < WORDMARK_CHARS - 1; i++) {
      assert.deepEqual(at(INTRO.typeStartMs + i * INTRO.typeCharMs), {cell: i + 1, lit: true});
    }
  });

  it("goes out when the word is complete", () => {
    // There is no cell past the last one for it to sit in.
    assert.equal(at(INTRO.typeStartMs + (WORDMARK_CHARS - 1) * INTRO.typeCharMs), null);
    assert.equal(at(INTRO.typeEndMs), null);
  });

  it("is gone once the takeover has the mark", () => {
    for (let t = INTRO.dropMs; t <= INTRO.totalMs; t += 25) {
      assert.equal(at(t), null, `typing cursor still there at t = ${t}`);
    }
  });
});

describe("sweepProgress", () => {
  it("is zero until the sweep starts and one after it ends", () => {
    assert.equal(sweepProgress(0), 0);
    assert.equal(sweepProgress(INTRO.sweepStartMs), 0);
    assert.equal(sweepProgress(INTRO.sweepEndMs), 1);
    assert.equal(sweepProgress(INTRO.totalMs), 1);
  });

  it("never goes backwards", () => {
    let previous = 0;
    for (const t of TIMELINE) {
      const p = sweepProgress(t);
      assert.ok(p >= previous, `progress fell at t = ${t}: ${p} < ${previous}`);
      previous = p;
    }
  });

  it("holds still while the edge is stalled", () => {
    // The first stall runs from 26% to 37% of the sweep's span.
    const span = INTRO.sweepEndMs - INTRO.sweepStartMs;
    const at = (u: number) => sweepProgress(INTRO.sweepStartMs + u * span);
    assert.equal(at(0.28), at(0.35));

    // And the edge is genuinely moving on either side of it.
    assert.ok(at(0.20) < at(0.26));
    assert.ok(at(0.37) < at(0.45));
  });
});

describe("sweepX", () => {
  it("starts a full scramble band clear of the mark", () => {
    // Otherwise the tagline's first characters would already be rolling when
    // the sweep begins, and the typed wordmark would not be still before it.
    assert.equal(sweepX(INTRO.sweepStartMs, 0, 564.44), -INTRO.leadX);
  });

  it("ends past the far side", () => {
    assert.equal(sweepX(INTRO.sweepEndMs, 0, 564.44), 564.44);
  });
});

describe("charPhaseAt", () => {
  const lead = INTRO.leadX;

  it("settles a character once the edge has passed it", () => {
    assert.equal(charPhaseAt(200, 150, lead), "after");
  });

  it("leaves a character alone until the edge is within the band", () => {
    assert.equal(charPhaseAt(0, lead + 1, lead), "before");
  });

  it("scrambles a character inside the band", () => {
    assert.equal(charPhaseAt(0, lead - 1, lead), "scrambling");
    assert.equal(charPhaseAt(0, 1, lead), "scrambling");
  });

  it("has written every character of the tagline by the end of the sweep", () => {
    // The tagline starts furthest left and ends furthest right, so if its
    // characters are all through, so is everything.
    const centers = evenCenters(0.67, 563.77, 43);
    const edge = sweepX(INTRO.sweepEndMs, 0, 564.44);
    for (const center of centers) {
      assert.equal(charPhaseAt(edge, center, INTRO.leadX), "after");
    }
  });
});

describe("scrambleGlyph", () => {
  it("draws from the glyph set", () => {
    for (const t of TIMELINE) {
      for (let i = 0; i < 8; i++) {
        assert.ok(SCRAMBLE_GLYPHS.includes(scrambleGlyph(SEED, i, t, INTRO.rollMs)));
      }
    }
  });

  it("holds a glyph for a roll and then changes", () => {
    // Rolls are on a fixed grid from the start of the play, not from whenever
    // a particular character happened to start scrambling.
    const start = 22 * INTRO.rollMs;
    const a = scrambleGlyph(SEED, 3, start, INTRO.rollMs);
    assert.equal(a, scrambleGlyph(SEED, 3, start + INTRO.rollMs - 1, INTRO.rollMs));

    // Not a guarantee for any one pair -- the same glyph can come up twice --
    // but over a stretch the character has to have changed repeatedly.
    const drawn = new Set<string>();
    for (let k = 0; k < 20; k++) drawn.add(scrambleGlyph(SEED, 3, start + k * INTRO.rollMs, INTRO.rollMs));
    assert.ok(drawn.size > 5, `only ${drawn.size} distinct glyphs in 20 rolls`);
  });

  it("does not roll every character in step", () => {
    const row = Array.from({length: 12}, (_, i) => scrambleGlyph(SEED, i, 1000, INTRO.rollMs));
    assert.ok(new Set(row).size > 4, "the scramble band is showing one repeated glyph");
  });
});

describe("hash01", () => {
  it("stays in [0, 1) and repeats for the same arguments", () => {
    for (let n = 0; n < 500; n++) {
      const r = hash01(SEED, n);
      assert.ok(r >= 0 && r < 1, `hash01 out of range at n = ${n}: ${r}`);
      assert.equal(r, hash01(SEED, n));
    }
  });

  it("spreads out", () => {
    const bins = new Array(10).fill(0);
    for (let n = 0; n < 2000; n++) bins[Math.floor(hash01(SEED, n) * 10)]++;
    for (const count of bins) assert.ok(count > 100, `lumpy: ${bins.join(",")}`);
  });
});

describe("the glitch layers", () => {
  it("are all off through the typing and after the mark settles", () => {
    // Nothing glitches while the wordmark is being typed: the drop is what
    // starts the takeover, and it comes after.
    const quiet = [
      -50,
      0,
      INTRO.holdMs,
      INTRO.typeStartMs,
      INTRO.typeEndMs,
      INTRO.dropMs - 1,
      INTRO.settleEndMs + 1,
      INTRO.totalMs,
    ];
    for (const t of quiet) {
      assert.equal(chromaAt(SEED, t), 0, `chroma at t = ${t}`);
      assert.deepEqual(jitterAt(SEED, t), [0, 0], `jitter at t = ${t}`);
      assert.equal(scanlineOpacity(t), 0, `scanlines at t = ${t}`);
      for (let i = 0; i < 9; i++) {
        assert.equal(circleDropout(SEED, i, t), false, `circle ${i} at t = ${t}`);
      }
    }
  });

  it("keep the mark within a few units of where it belongs", () => {
    for (const t of TIMELINE) {
      const [dx, dy] = jitterAt(SEED, t);
      assert.ok(Math.abs(dx) <= 1.5 && Math.abs(dy) <= 1.0, `jitter at t = ${t}: ${dx}, ${dy}`);
      assert.ok(chromaAt(SEED, t) <= 8, `chroma at t = ${t}`);
    }
  });

  it("land the slices inside the frame and inside the play", () => {
    const height = 189.58;
    const slices = makeSlices(SEED, height);
    assert.equal(slices[0].t0, INTRO.dropMs, "the first slice is the signal drop");
    for (const slice of slices) {
      assert.ok(slice.t0 >= INTRO.dropMs, "slice lands before the drop");
      assert.ok(slice.y >= 0 && slice.y + slice.height <= height, "slice outside the frame");
      assert.ok(slice.t1 > slice.t0);
      assert.ok(slice.t1 < INTRO.settleEndMs + 100, "slice outlasts the glitch");
      assert.ok(Math.abs(slice.dx) >= 5, "slice displacement too small to read");
    }
  });
});

describe("cursorVisible", () => {
  it("is dark until the sweep lands and after the intro", () => {
    assert.equal(cursorVisible(INTRO.sweepEndMs - 1), false);
    assert.equal(cursorVisible(INTRO.cursorEndMs), false);
    assert.equal(cursorVisible(INTRO.totalMs), false);
  });

  it("blinks exactly twice", () => {
    let blinks = 0;
    let previous = false;
    for (let t = INTRO.sweepEndMs - 10; t <= INTRO.totalMs; t += 5) {
      const lit = cursorVisible(t);
      if (lit && !previous) blinks++;
      previous = lit;
    }
    assert.equal(blinks, 2);
  });
});

describe("evenCenters", () => {
  it("fills the width, centered on equal advances", () => {
    const centers = evenCenters(100, 40, 4);
    assert.deepEqual(centers, [105, 115, 125, 135]);
  });

  it("spans the ground the printed logo gives the line", () => {
    const n = 4;
    const centers = evenCenters(122.04, 442.4, n);
    const advance = 442.4 / n;
    assert.ok(Math.abs(centers[0] - advance / 2 - 122.04) < 1e-9);
    assert.ok(Math.abs(centers[n - 1] + advance / 2 - (122.04 + 442.4)) < 1e-9);
  });
});

describe("fitFontSize", () => {
  it("leaves a line that already fits at its nominal size", () => {
    // "CASM" in Roboto Mono is much narrower than the printed logo sets it.
    assert.equal(fitFontSize(156.16, 374.8, 442.4), 156.16);
  });

  it("shrinks a line that would run past the end", () => {
    // The tagline is the other way round.
    const size = fitFontSize(28.58, 753, 627);
    assert.ok(size < 28.58);
    assert.ok(Math.abs((753 * size) / 28.58 - 627) < 1e-9, "shrunk line does not land on the target");
  });
});

describe("lockedCount", () => {
  it("locks nothing at the start and everything at the end", () => {
    assert.equal(lockedCount(0, 13), 0);
    assert.equal(lockedCount(1, 13), 13);
    assert.equal(lockedCount(1.5, 13), 13);
    assert.equal(lockedCount(-1, 13), 0);
  });
});

describe("clamp", () => {
  it("bounds both ways", () => {
    assert.equal(clamp(-1, 0, 1), 0);
    assert.equal(clamp(2, 0, 1), 1);
    assert.equal(clamp(0.5, 0, 1), 0.5);
  });
});
