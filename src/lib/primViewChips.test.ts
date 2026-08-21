// Fixed cases for what the chips above the drawing say.
//
// The behaviour these pin down: periodic images are never counted as sites,
// and are named on the same chip while there are any; what is highlighted is
// a chip of its own, and there is none at all until something is highlighted.
//
// The worked examples are the table under "Taken on 2026-08-21" in
// `Prim_viewer_design.md`.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {CHIP_HOVER, primViewChips} from "./primViewChips.ts";

describe("the images are left off the chip entirely", () => {
  it("reads the same whether or not there are any", () => {
    assert.deepEqual(
      primViewChips({sites: 2, images: 0, highlighted: null}),
      ["2 sites"],
    );
    assert.deepEqual(
      primViewChips({sites: 2, images: 6, highlighted: null}),
      ["2 sites"],
    );
  });

  it("never adds them to the sites", () => {
    const [drawn] = primViewChips({sites: 2, images: 6, highlighted: null});
    assert.equal(drawn, "2 sites");
    assert.ok(!drawn.includes("8"));
  });

  it("says on the hover what the chip does not count", () => {
    assert.match(CHIP_HOVER, /periodic images/);
  });
});

describe("what is highlighted is a chip of its own", () => {
  it("is absent until something is highlighted", () => {
    assert.equal(
      primViewChips({sites: 2, images: 0, highlighted: null}).length,
      1,
    );
  });

  it("stands beside the others once something is", () => {
    assert.deepEqual(
      primViewChips({sites: 2, images: 6, highlighted: 2}),
      ["2 sites", "2 highlighted"],
    );
  });

  // Nothing matching is an answer, and a different one from not having asked.
  it("says zero rather than going away when nothing matches", () => {
    assert.deepEqual(
      primViewChips({sites: 4, images: 0, highlighted: 0}),
      ["4 sites", "0 highlighted"],
    );
  });
});

describe("a count is written out", () => {
  it("pluralises what it counts", () => {
    assert.deepEqual(
      primViewChips({sites: 1, images: 1, highlighted: null}),
      ["1 site"],
    );
    assert.deepEqual(
      primViewChips({sites: 0, images: 0, highlighted: null}),
      ["0 sites"],
    );
  });

  // An adjective, so it does not take one.
  it("leaves an adjective alone", () => {
    assert.deepEqual(
      primViewChips({sites: 1, images: 0, highlighted: 1}),
      ["1 site", "1 highlighted"],
    );
  });
});
