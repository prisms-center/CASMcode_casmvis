// Fixed cases for the atom motion path.
//
// Every expected value here is worked out by hand from the definitions rather
// than captured from a run of the code, so these say what the answers should
// be and not merely what they are.
//
// Two things are checked throughout. The path has to *arrive*: at `t = 1` the
// affine map must be the operation itself, `R x + tau`, or the atoms would
// land somewhere the structure is not. And it has to arrive *the right way*:
// the halfway point is what says whether a screw's atoms travelled along its
// axis or swung around the origin, and no end-point check would catch the
// difference.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {SiteMotion} from "./siteMotion.ts";
import {
  ANGULAR_SPEED_DEG_PER_S,
  MOTION_WITHOUT_TURN_MS,
  PAUSE_BEFORE_INVERSION_MS,
  makeSiteMotion,
  siteMotionAffine,
} from "./siteMotion.ts";

const TOLERANCE = 1e-9;

const IDENTITY = [
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, 1.0],
];

// A quarter turn about x_3, taking x_1 to x_2. As rows, so the first row is
// the first row of the matrix and not its first column.
const FOURFOLD_Z = [
  [0.0, -1.0, 0.0],
  [1.0, 0.0, 0.0],
  [0.0, 0.0, 1.0],
];

// A half turn about x_3.
const TWOFOLD_Z = [
  [-1.0, 0.0, 0.0],
  [0.0, -1.0, 0.0],
  [0.0, 0.0, 1.0],
];

// A mirror in the plane normal to x_3.
const MIRROR_Z = [
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, -1.0],
];

// A four-fold rotoinversion about x_3: the quarter turn, inverted.
const FOURBAR_Z = [
  [0.0, 1.0, 0.0],
  [-1.0, 0.0, 0.0],
  [0.0, 0.0, -1.0],
];

// The three-fold about [1 1 1] that cycles x_1 to x_2 to x_3.
const THREEFOLD_111 = [
  [0.0, 0.0, 1.0],
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
];

const INVERSION = [
  [-1.0, 0.0, 0.0],
  [0.0, -1.0, 0.0],
  [0.0, 0.0, -1.0],
];

const Z_AXIS = [0.0, 0.0, 1.0];
const NO_AXIS = [0.0, 0.0, 0.0];
const AXIS_111 = [
  1.0 / Math.sqrt(3.0),
  1.0 / Math.sqrt(3.0),
  1.0 / Math.sqrt(3.0),
];

function closeTo(actual: number, expected: number, what: string): void {
  assert.ok(
    Math.abs(actual - expected) < TOLERANCE,
    `${what}: expected ${expected}, got ${actual}`,
  );
}

function vectorCloseTo(actual: number[], expected: number[], what: string): void {
  for (let i = 0; i < expected.length; i++) {
    closeTo(actual[i], expected[i], `${what}[${i}]`);
  }
}

// Where an atom at `x` is, a fraction `t` of the way through the motion.
function at(motion: SiteMotion, t: number, x: number[]): number[] {
  const a = siteMotionAffine(motion, t);
  return [0, 1, 2].map(
    (i) =>
      a[4 * i] * x[0] + a[4 * i + 1] * x[1] + a[4 * i + 2] * x[2] + a[4 * i + 3],
  );
}

// Where the operation itself puts an atom at `x`.
function image(matrix: number[][], translation: number[], x: number[]): number[] {
  return [0, 1, 2].map(
    (i) =>
      matrix[i][0] * x[0] +
      matrix[i][1] * x[1] +
      matrix[i][2] * x[2] +
      translation[i],
  );
}

// A handful of points in general position, so that a coincidence at one of
// them does not pass for agreement.
const PROBES = [
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, 1.0],
  [1.3, -2.7, 0.4],
  [-0.6, 0.2, 3.1],
];

const CASES: {
  name: string;
  matrix: number[][];
  translation: number[];
  axis: number[];
}[] = [
  {name: "4-fold about x_3", matrix: FOURFOLD_Z, translation: [0, 0, 0], axis: Z_AXIS},
  {name: "2-fold about x_3", matrix: TWOFOLD_Z, translation: [0, 0, 0], axis: Z_AXIS},
  {
    name: "2_1 screw along x_3",
    matrix: TWOFOLD_Z,
    translation: [0.0, 0.0, 2.5],
    axis: Z_AXIS,
  },
  {
    name: "2-fold about an axis away from the origin",
    matrix: TWOFOLD_Z,
    translation: [4.0, 0.0, 0.0],
    axis: Z_AXIS,
  },
  {name: "mirror normal to x_3", matrix: MIRROR_Z, translation: [0, 0, 0], axis: Z_AXIS},
  {
    name: "glide in the plane normal to x_3",
    matrix: MIRROR_Z,
    translation: [1.5, 0.0, 0.0],
    axis: Z_AXIS,
  },
  {
    name: "glide in a plane away from the origin",
    matrix: MIRROR_Z,
    translation: [1.5, 0.0, 2.0],
    axis: Z_AXIS,
  },
  {name: "4-bar about x_3", matrix: FOURBAR_Z, translation: [0, 0, 0], axis: Z_AXIS},
  {
    name: "4-bar about an axis away from the origin",
    matrix: FOURBAR_Z,
    translation: [4.0, 0.0, 2.0],
    axis: Z_AXIS,
  },
  {
    name: "3-fold about [1 1 1]",
    matrix: THREEFOLD_111,
    translation: [0, 0, 0],
    axis: AXIS_111,
  },
  {name: "inversion", matrix: INVERSION, translation: [0, 0, 0], axis: NO_AXIS},
  {
    name: "inversion about a center away from the origin",
    matrix: INVERSION,
    translation: [1.0, 2.0, 3.0],
    axis: NO_AXIS,
  },
];

describe("the path arrives where the operation does", () => {
  for (const item of CASES) {
    it(item.name, () => {
      const motion = makeSiteMotion(item.matrix, item.translation, item.axis);
      assert.ok(motion !== null, "an operation that moves atoms has a motion");

      for (const x of PROBES) {
        vectorCloseTo(at(motion, 0.0, x), x, `${item.name} at t = 0`);
        vectorCloseTo(
          at(motion, 1.0, x),
          image(item.matrix, item.translation, x),
          `${item.name} at t = 1`,
        );
      }
    });
  }
});

describe("the identity", () => {
  it("has no motion to show", () => {
    assert.equal(makeSiteMotion(IDENTITY, [0.0, 0.0, 0.0], NO_AXIS), null);
  });
});

describe("rotations turn at a steady rate", () => {
  it("a 4-fold turns through a right angle", () => {
    const motion = makeSiteMotion(FOURFOLD_Z, [0, 0, 0], Z_AXIS)!;
    closeTo(motion.angle, Math.PI / 2.0, "angle");
    closeTo(motion.durationMs, (90.0 / ANGULAR_SPEED_DEG_PER_S) * 1000.0, "duration");

    // Halfway through, halfway turned: 45 degrees about x_3.
    const half = Math.sqrt(0.5);
    vectorCloseTo(at(motion, 0.5, [1.0, 0.0, 0.0]), [half, half, 0.0], "halfway");
  });

  it("a 2-fold takes twice as long as a 4-fold", () => {
    const twofold = makeSiteMotion(TWOFOLD_Z, [0, 0, 0], Z_AXIS)!;
    const fourfold = makeSiteMotion(FOURFOLD_Z, [0, 0, 0], Z_AXIS)!;
    closeTo(twofold.angle, Math.PI, "angle");
    closeTo(twofold.durationMs, 2.0 * fourfold.durationMs, "duration");

    // Halfway through a half turn is a quarter turn, which is where a
    // straight line from x_1 to -x_1 would not be.
    vectorCloseTo(at(twofold, 0.5, [1.0, 0.0, 0.0]), [0.0, 1.0, 0.0], "halfway");
  });

  it("a 3-fold turns through 120 degrees, whatever its axis", () => {
    const motion = makeSiteMotion(THREEFOLD_111, [0, 0, 0], AXIS_111)!;
    closeTo(motion.angle, (2.0 * Math.PI) / 3.0, "angle");
    closeTo(motion.durationMs, (120.0 / ANGULAR_SPEED_DEG_PER_S) * 1000.0, "duration");
  });

  it("a 4-bar turns through the right angle its name is given for", () => {
    // FOURBAR_Z is `-Rot(x_3, +90)`, so it is a quarter turn counterclockwise
    // about x_3 followed by an inversion -- which is what CASM calls it: for
    // this matrix `SymInfo` reports the axis +x_3 and an angle of +90 degrees,
    // and names it -4⁺.
    //
    // The same operation is a quarter turn the *other* way followed by a
    // mirror, and taking it that way is what used to leave the arrow drawn
    // along the axis pointing against the operation's own sign.
    const motion = makeSiteMotion(FOURBAR_Z, [0, 0, 0], Z_AXIS)!;
    assert.equal(motion.improper, "inversion");
    closeTo(motion.angle, Math.PI / 2.0, "angle");

    // The turn takes what the same turn takes on its own, the inversion after
    // it takes what the inversion takes on its own, and a beat separates them.
    const turnMs = (90.0 / ANGULAR_SPEED_DEG_PER_S) * 1000.0;
    const total = turnMs + PAUSE_BEFORE_INVERSION_MS + MOTION_WITHOUT_TURN_MS;
    closeTo(motion.durationMs, total, "duration");
    closeTo(motion.turnEnds, turnMs / total, "the turn ends");
    closeTo(
      motion.inversionBegins,
      (turnMs + PAUSE_BEFORE_INVERSION_MS) / total,
      "the inversion begins",
    );
  });

  it("a 3-bar turns the way its own sign says", () => {
    // -3⁻ about [1 1 1]: the three-fold the other way round -- its transpose,
    // an orthogonal matrix' inverse -- and then inverted. So the turn shown is
    // 120 degrees clockwise about [1 1 1]. As a rotoreflection it would be 60
    // degrees counterclockwise, the opposite sense and the wrong arrow.
    const threeBarMinus = THREEFOLD_111.map((_, i) =>
      THREEFOLD_111.map((row) => -row[i]),
    );
    const motion = makeSiteMotion(threeBarMinus, [0, 0, 0], AXIS_111)!;
    assert.equal(motion.improper, "inversion");
    closeTo(motion.angle, (-2.0 * Math.PI) / 3.0, "angle");
  });
});

describe("a rotoinversion turns, waits, and is then inverted", () => {
  // The turn happens in full before the inversion begins, rather than the two
  // running together. Blended, the structure would be at a point exactly
  // halfway through the turn, hiding the turn at the moment it is fastest.
  const motion = makeSiteMotion(FOURBAR_Z, [0, 0, 0], Z_AXIS)!;
  const {turnEnds, inversionBegins} = motion;

  it("is halfway through the turn, and not yet shrinking, halfway to it", () => {
    const half = Math.sqrt(0.5);
    vectorCloseTo(
      at(motion, 0.5 * turnEnds, [1.0, 0.0, 0.0]),
      [half, half, 0.0],
      "an eighth of a turn, at full size",
    );
  });

  it("has turned the whole way when the turn ends", () => {
    vectorCloseTo(
      at(motion, turnEnds, [1.0, 0.0, 0.0]),
      [0.0, 1.0, 0.0],
      "a quarter turn",
    );
    // And along the axis nothing has happened yet: the turn is about it.
    vectorCloseTo(at(motion, turnEnds, [0.0, 0.0, 3.0]), [0.0, 0.0, 3.0], "on the axis");
  });

  it("stands still between the two", () => {
    // The beat that separates them. Nothing moves anywhere in it -- not at the
    // ends and not in the middle -- so the turn is seen to have finished
    // before the collapse takes it away.
    assert.ok(inversionBegins > turnEnds, "there is a pause to check");
    for (const x of PROBES) {
      const held = at(motion, turnEnds, x);
      for (const t of [turnEnds, 0.5 * (turnEnds + inversionBegins), inversionBegins]) {
        vectorCloseTo(at(motion, t, x), held, `held at t = ${t}`);
      }
    }
  });

  it("gathers every atom at the inversion point halfway through that", () => {
    const t = 0.5 * (1.0 + inversionBegins);
    for (const x of PROBES) {
      vectorCloseTo(at(motion, t, x), motion.center, "at the point");
    }
  });

  it("puts the point of an offset one where the atoms meet", () => {
    // The operation's own fixed point, `c = R c + tau`. Across the axis that
    // is `c_1 = c_2 + 4`, `c_2 = -c_1`, so `c_1 = 2`; along it the operation
    // reverses, `c_3 = -c_3 + 2`, so the point is halfway along that part of
    // the translation.
    const offset = makeSiteMotion(FOURBAR_Z, [4.0, 0.0, 2.0], Z_AXIS)!;
    vectorCloseTo(offset.center, [2.0, -2.0, 1.0], "center");
    vectorCloseTo(offset.slide, [0.0, 0.0, 0.0], "slide");

    const t = 0.5 * (1.0 + offset.inversionBegins);
    for (const x of PROBES) {
      vectorCloseTo(at(offset, t, x), offset.center, "at the point");
    }
  });

  it("holds nothing back for an inversion with no turn before it", () => {
    // There is nothing to pause after, so the plain inversion is unchanged: it
    // begins collapsing at once and takes only its own time.
    const inversion = makeSiteMotion(INVERSION, [0, 0, 0], NO_AXIS)!;
    closeTo(inversion.turnEnds, 0.0, "the turn ends");
    closeTo(inversion.inversionBegins, 0.0, "the inversion begins");
    closeTo(inversion.durationMs, MOTION_WITHOUT_TURN_MS, "duration");
  });
});

describe("a screw travels along its axis", () => {
  it("slides at a steady rate while it turns", () => {
    const motion = makeSiteMotion(TWOFOLD_Z, [0.0, 0.0, 2.5], Z_AXIS)!;
    vectorCloseTo(motion.center, [0.0, 0.0, 0.0], "center");
    vectorCloseTo(motion.slide, [0.0, 0.0, 2.5], "slide");

    // A quarter of the turn, and a quarter of the way along the axis.
    vectorCloseTo(
      at(motion, 0.25, [1.0, 0.0, 0.0]),
      [Math.sqrt(0.5), Math.sqrt(0.5), 0.625],
      "a quarter of the way",
    );
  });

  it("keeps its distance from the axis", () => {
    // What a straight line from x to `R x + tau` would not do: the atom would
    // pass through the axis rather than spiral about it.
    const motion = makeSiteMotion(TWOFOLD_Z, [0.0, 0.0, 2.5], Z_AXIS)!;
    for (const t of [0.0, 0.2, 0.5, 0.8, 1.0]) {
      const p = at(motion, t, [3.0, 0.0, 0.0]);
      closeTo(Math.hypot(p[0], p[1]), 3.0, `distance from the axis at t = ${t}`);
    }
  });
});

describe("an axis is placed where it really is", () => {
  it("a 2-fold with an in-plane translation turns about an offset axis", () => {
    // `x -> -x + 4` on x_1 fixes x_1 = 2, so this is a 2-fold about the line
    // through (2, 0, 0), not a 2-fold about x_3 with a translation after it.
    const motion = makeSiteMotion(TWOFOLD_Z, [4.0, 0.0, 0.0], Z_AXIS)!;
    vectorCloseTo(motion.center, [2.0, 0.0, 0.0], "center");
    vectorCloseTo(motion.slide, [0.0, 0.0, 0.0], "slide");

    // A point on the axis does not move at all, at any point in the motion.
    for (const t of [0.0, 0.3, 0.5, 1.0]) {
      vectorCloseTo(at(motion, t, [2.0, 0.0, 0.0]), [2.0, 0.0, 0.0], `on the axis at t = ${t}`);
    }
  });

  it("a glide with a translation along its normal has an offset plane", () => {
    const motion = makeSiteMotion(MIRROR_Z, [1.5, 0.0, 2.0], Z_AXIS)!;
    vectorCloseTo(motion.center, [0.0, 0.0, 1.0], "center");
    vectorCloseTo(motion.slide, [1.5, 0.0, 0.0], "slide");
  });
});

describe("improper operations pass through what they fix", () => {
  it("a mirror flattens the structure onto its plane halfway through", () => {
    const motion = makeSiteMotion(MIRROR_Z, [0, 0, 0], Z_AXIS)!;
    assert.equal(motion.improper, "reflection");
    closeTo(motion.angle, 0.0, "angle");
    closeTo(motion.durationMs, MOTION_WITHOUT_TURN_MS, "duration");

    for (const x of PROBES) {
      const p = at(motion, 0.5, x);
      vectorCloseTo(p, [x[0], x[1], 0.0], "halfway");
    }
  });

  it("a glide is halfway along its glide vector when it reaches the plane", () => {
    const motion = makeSiteMotion(MIRROR_Z, [1.5, 0.0, 0.0], Z_AXIS)!;
    vectorCloseTo(at(motion, 0.5, [1.0, 2.0, 3.0]), [1.75, 2.0, 0.0], "halfway");
  });

  it("the inversion carries every atom through its center", () => {
    const motion = makeSiteMotion(INVERSION, [0, 0, 0], NO_AXIS)!;
    closeTo(motion.durationMs, MOTION_WITHOUT_TURN_MS, "duration");
    for (const x of PROBES) {
      vectorCloseTo(at(motion, 0.5, x), [0.0, 0.0, 0.0], "halfway");
    }
  });

  it("an inversion center away from the origin is where the atoms meet", () => {
    const motion = makeSiteMotion(INVERSION, [1.0, 2.0, 3.0], NO_AXIS)!;
    vectorCloseTo(motion.center, [0.5, 1.0, 1.5], "center");
    for (const x of PROBES) {
      vectorCloseTo(at(motion, 0.5, x), [0.5, 1.0, 1.5], "halfway");
    }
  });
});
