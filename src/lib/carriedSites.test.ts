// The atoms an operation carries are still sites of the crystal.
//
// This is the invariant the drawing rests on, and the one thing that must not
// break however many operations are applied: an atom is drawn where the
// infinite crystal has a site, or the picture is of nothing. It holds because
// every operation applied is an operation of the space group -- `R x + tau`
// takes a site onto a site -- and because the running rotation and translation
// are the composition of them all, which is another such operation.
//
// What makes it worth a test of its own is how easily it is lost. The rotation
// of a screw or a glide is *not* by itself an operation of the space group, so
// the two halves cannot be treated separately: subtract the accumulated
// translation and leave the rotation in place -- an inviting way to write
// "reset the position" -- and every atom lands where the crystal has nothing.
// The last case here is that mistake, kept as a test so that the reason for
// dropping both together is written down.
//
// The crystal: a cubic lattice with a = 4 and two basis sites related by a 2_1
// screw along x_3 through the origin, at 1/4 and 3/4 of a. Off the axis, so the
// half turn moves them rather than leaving them where they are.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {PrimGeometryData} from "./primGeometry.ts";
import {makeDrawnSites} from "./drawnSites.ts";
import {accumulateTranslation, composeRotations} from "./cellTranslation.ts";
import {invert, latticeMatrix} from "./viewAxes.ts";

const A = 4.0;

const GEOMETRY = {
  proj_id: "test",
  lattice_vectors: [
    [A, 0.0, 0.0],
    [0.0, A, 0.0],
    [0.0, 0.0, A],
  ],
  sites: [
    {sublattice: 0, coordinate_cart: [0.25 * A, 0.0, 0.0]},
    {sublattice: 1, coordinate_cart: [0.75 * A, 0.0, 0.5 * A]},
  ],
  species: {},
} as unknown as PrimGeometryData;

// `2 (0 0 1/2) 0, 0, z`: a half turn about x_3, sliding half of c along it.
// It carries site 0 onto site 1 and site 1 onto site 0 of the next cell up.
const SCREW = [
  [-1.0, 0.0, 0.0],
  [0.0, -1.0, 0.0],
  [0.0, 0.0, 1.0],
];
const SCREW_TAU = [0.0, 0.0, 0.5 * A];

const IDENTITY = [
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, 1.0],
];

const CELLS = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 0, 1],
];

// Whether a Cartesian point is a site of the crystal: some basis site, at some
// integral lattice translation. Which basis site is not fixed -- an operation
// carries a site of one sublattice onto a site of another -- so every one is
// tried.
const SITE_TOLERANCE = 1e-9;

function isCrystalSite(point: number[]): boolean {
  const inverse = invert(latticeMatrix(GEOMETRY.lattice_vectors));
  assert.ok(inverse !== null, "the test lattice is degenerate");
  const frac = [0, 1, 2].map(
    (d) =>
      inverse![d][0] * point[0] +
      inverse![d][1] * point[1] +
      inverse![d][2] * point[2],
  );
  return GEOMETRY.sites.some((site) => {
    const basis = [0, 1, 2].map(
      (d) =>
        inverse![d][0] * site.coordinate_cart[0] +
        inverse![d][1] * site.coordinate_cart[1] +
        inverse![d][2] * site.coordinate_cart[2],
    );
    return [0, 1, 2].every((d) => {
      const n = frac[d] - basis[d];
      return Math.abs(n - Math.round(n)) < SITE_TOLERANCE;
    });
  });
}

// The atoms as the page draws them: the block carried by what the applied
// operations add up to.
function drawnUnder(matrix: number[][], translation: number[]): number[][] {
  return makeDrawnSites(GEOMETRY, CELLS, null, {matrix, translation}).map(
    (item) => item.coordinate_cart,
  );
}

function everyAtomOnASite(matrix: number[][], translation: number[], what: string) {
  for (const point of drawnUnder(matrix, translation)) {
    assert.ok(
      isCrystalSite(point),
      `${what}: (${point.map((x) => x.toFixed(3)).join(", ")}) is not a site`,
    );
  }
}

describe("the block as it is first drawn", () => {
  it("draws every atom on a site", () => {
    everyAtomOnASite(IDENTITY, [0, 0, 0], "at rest");
  });

  it("stays on sites when the block is centred, which is whole cells", () => {
    // What `centeringOffset` gives: a lattice translation and never a fraction
    // of one, which is the whole reason it is rounded.
    everyAtomOnASite(IDENTITY, [-A, 0.0, -A], "centred");
  });
});

describe("applying a screw again and again", () => {
  it("keeps every atom on a site, however many times", () => {
    let rotation = IDENTITY;
    let translation = [0.0, 0.0, 0.0];
    for (let applied = 1; applied <= 5; applied++) {
      rotation = composeRotations(SCREW, rotation);
      translation = accumulateTranslation(translation, SCREW, SCREW_TAU);
      everyAtomOnASite(rotation, translation, `after ${applied} application(s)`);
    }
  });
});

describe("putting the structure back", () => {
  it("is on sites when both the turn and the translation are dropped", () => {
    // What "Reset position" does: the block is drawn again from the matrix the
    // atoms set off from, with nothing carried at all.
    everyAtomOnASite(IDENTITY, [0, 0, 0], "reset");
  });

  it("is off them when only the translation is dropped", () => {
    // The mistake this guards: a half turn alone is not an operation of this
    // crystal's space group, so the atoms land where it has no sites -- at
    // -1/4 of a, where nothing is.
    const rotation = composeRotations(SCREW, IDENTITY);
    const points = drawnUnder(rotation, [0, 0, 0]);
    assert.ok(
      points.some((point) => !isCrystalSite(point)),
      "a screw's rotation without its translation should leave atoms off the crystal",
    );
  });
});
