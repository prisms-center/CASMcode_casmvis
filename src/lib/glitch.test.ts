// The landing-page intro's choreography, checked without a browser.
//
// What is worth pinning down here is not how the effect looks but that it
// always finishes: the sweep reaches the far side, every character ends up
// converted, and every layer that is switched on is switched off again by the
// time the wordmark is supposed to be at rest. A play that stalls halfway
// leaves the logo in nonsense, and nothing on the page would say so.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  INTRO,
  SCRAMBLE_GLYPHS,
  charStateAt,
  chromaAt,
  circleDropout,
  clamp,
  cursorVisible,
  evenCenters,
  fitFontSize,
  hash01,
  jitterAt,
  lockedCount,
  makeFlashes,
  makeSlices,
  scanlineOpacity,
  scrambleGlyph,
  sweepProgress,
  sweepX,
} from "./glitch.ts";

const SEED = 20260813;

// Times spanning a whole play, including the moments before and after it.
const TIMELINE = Array.from({length: 241}, (_, i) => (i * INTRO.totalMs) / 200 - 100);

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
  it("starts a full scramble band clear of the wordmark", () => {
    // Otherwise characters at the left edge would already be rolling when the
    // sweep begins, and the "before" beat would not be still.
    assert.equal(sweepX(INTRO.sweepStartMs, 0, 564.44), -INTRO.leadX);
  });

  it("ends past the far side", () => {
    assert.equal(sweepX(INTRO.sweepEndMs, 0, 564.44), 564.44);
  });
});

describe("charStateAt", () => {
  const lead = INTRO.leadX;

  it("converts a character once the edge has passed it", () => {
    assert.deepEqual(charStateAt(200, 150, lead), {phase: "mono", slide: 1});
  });

  it("leaves a character alone until the edge is within the band", () => {
    assert.deepEqual(charStateAt(0, lead + 1, lead), {phase: "helvetica", slide: 0});
  });

  it("slides a character across the band, ending on its monospace anchor", () => {
    const entering = charStateAt(0, lead - 1, lead);
    const leaving = charStateAt(0, 1, lead);
    assert.equal(entering.phase, "scrambling");
    assert.equal(leaving.phase, "scrambling");
    assert.ok(entering.slide < 0.05);
    assert.ok(leaving.slide > 0.95);
  });

  it("has converted every character of a line by the end of the sweep", () => {
    // The tagline is the line that starts furthest left and ends furthest
    // right, so if its characters are all through, so is everything.
    const centers = evenCenters(0.67, 563.77, 43);
    const edge = sweepX(INTRO.sweepEndMs, 0, 564.44);
    for (const center of centers) {
      assert.equal(charStateAt(edge, center, INTRO.leadX).phase, "mono");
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
  it("are all off before the drop and after the mark settles", () => {
    for (const t of [-50, 0, INTRO.holdMs - 1, INTRO.settleEndMs + 1, INTRO.totalMs]) {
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
    assert.equal(slices[0].t0, INTRO.holdMs, "the first slice is the signal drop");
    for (const slice of slices) {
      assert.ok(slice.y >= 0 && slice.y + slice.height <= height, "slice outside the frame");
      assert.ok(slice.t1 > slice.t0);
      assert.ok(slice.t1 < INTRO.settleEndMs + 100, "slice outlasts the glitch");
      assert.ok(Math.abs(slice.dx) >= 5, "slice displacement too small to read");
    }
  });

  it("put both inversions inside the sweep", () => {
    for (const flash of makeFlashes(SEED)) {
      assert.ok(flash.t0 >= INTRO.sweepStartMs);
      assert.ok(flash.t1 <= INTRO.sweepEndMs + 55);
    }
  });
});

describe("cursorVisible", () => {
  it("is dark until the sweep lands and after the intro", () => {
    assert.equal(cursorVisible(INTRO.sweepEndMs - 1), false);
    assert.equal(cursorVisible(INTRO.cursorEndMs + 1), false);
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

  it("spans the same ground the Helvetica line did", () => {
    // First and last advance edges, which is what a line's width means.
    const n = 4;
    const centers = evenCenters(122.04, 442.4, n);
    const advance = 442.4 / n;
    assert.ok(Math.abs(centers[0] - advance / 2 - 122.04) < 1e-9);
    assert.ok(Math.abs(centers[n - 1] + advance / 2 - (122.04 + 442.4)) < 1e-9);
  });
});

describe("fitFontSize", () => {
  it("leaves a line that already fits at its nominal size", () => {
    // "CASM" in Roboto Mono is much narrower than in Helvetica.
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
