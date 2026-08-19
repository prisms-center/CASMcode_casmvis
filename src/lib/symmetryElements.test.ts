// Fixed cases for where a symmetry axis is drawn and how far it reaches.
//
// The behaviour these pin down: the segment spans the drawn block along the
// axis and nothing more, it sits on the axis wherever the axis really is, and
// -- the property the whole choice rests on -- it does not move when the block
// is turned by the operation the axis belongs to.
//
// The lattice used is cubic with a = 4, so a fractional coordinate and a
// Cartesian one differ only by that factor and the arithmetic can be read.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  AXIS_HEAD_GAP,
  AXIS_HEAD_LENGTH,
  AXIS_HEAD_RADIUS,
  AXIS_OVERHANG,
  GLIDE_HEAD_SHARE,
  PLANE_MITER_LIMIT,
  PLANE_OVERHANG,
  axisDrawing,
  axisSegment,
  axisShadow,
  blockCorners,
  cellScale,
  inversionPoint,
  operationAxis,
  operationPlane,
  planeDrawing,
  planeShadow,
  pointsShadow,
  spanSegment,
} from "./symmetryElements.ts";
import type {
  PlaneFrame,
  SymmetryAxis,
  SymmetryPlane,
} from "./symmetryElements.ts";
import {makeSiteMotion} from "./siteMotion.ts";

const A = 4.0;

// Rows a, b, c, as the prim geometry payload holds them.
const CUBIC = [
  [A, 0.0, 0.0],
  [0.0, A, 0.0],
  [0.0, 0.0, A],
];

const AT_ORIGIN = [0.0, 0.0, 0.0];

// A quarter turn about x_3, as its rows.
const FOURFOLD_Z = [
  [0.0, -1.0, 0.0],
  [1.0, 0.0, 0.0],
  [0.0, 0.0, 1.0],
];

const IDENTITY = [
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, 1.0],
];

// A mirror across the plane normal to x_1.
const MIRROR_X = [
  [-1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, 1.0],
];

const NO_TAU = [0.0, 0.0, 0.0];
const AXIS_Z = [0.0, 0.0, 1.0];

const TOLERANCE = 1e-9;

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

// An axis named directly, for the cases that are about the measuring rather
// than about which operation has one. The sense plays no part in the measuring.
function axisAt(
  center: [number, number, number],
  direction: [number, number, number],
): SymmetryAxis {
  return {center, direction, hasSense: true, reversesAlong: false};
}

// The same, for an operation that turns the block end for end along the line:
// a rotoinversion, whose center is the point it inverts through.
function reversingAxisAt(
  center: [number, number, number],
  direction: [number, number, number],
): SymmetryAxis {
  return {...axisAt(center, direction), reversesAlong: true};
}

// Where the ends of a segment fall along its own direction, as multiples of
// the block's extent, so the overhang can be read off. 0 and 1 are the ends of
// the shadow itself.
function endsInExtents(
  segment: [number[], number[]],
  center: number[],
  direction: number[],
  extent: number,
): [number, number] {
  const length = Math.hypot(direction[0], direction[1], direction[2]);
  const along = (point: number[]) =>
    [0, 1, 2].reduce(
      (sum, d) => sum + (point[d] - center[d]) * (direction[d] / length),
      0.0,
    ) / extent;
  return [along(segment[0]), along(segment[1])];
}

describe("an axis reaches as far as the block it is drawn in", () => {
  // The overhang past each end of the shadow, for a block one cell deep.
  const OVER = AXIS_OVERHANG * A;

  it("spans one cell along the axis it runs down, and a little past it", () => {
    // The c edge at the cell origin: the block reaches from 0 to a along it,
    // and the line runs out beyond both ends.
    const segment = axisSegment(
      axisAt([0.0, 0.0, 0.0], [0.0, 0.0, 1.0]),
      CUBIC,
      AT_ORIGIN,
    );
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [0.0, 0.0, -OVER], "start");
    vectorCloseTo(segment[1], [0.0, 0.0, A + OVER], "end");
  });

  it("is drawn where the axis is, not where the block is", () => {
    // A 2-fold through the middle of the a-b face, which is where a screw axis
    // sits in a good many space groups. The segment keeps the axis' own
    // position across it and takes only its extent from the block.
    const segment = axisSegment(
      axisAt([A / 2.0, A / 2.0, 0.0], [0.0, 0.0, 1.0]),
      CUBIC,
      AT_ORIGIN,
    );
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [A / 2.0, A / 2.0, -OVER], "start");
    vectorCloseTo(segment[1], [A / 2.0, A / 2.0, A + OVER], "end");
  });

  it("is drawn for an axis that runs alongside the block, not through it", () => {
    // Well clear of the cell. There is still a segment, spanning the same
    // extent -- which is the whole reason for projecting rather than clipping,
    // since a clip would have nothing to return here.
    const segment = axisSegment(
      axisAt([10.0 * A, 0.0, 0.0], [0.0, 0.0, 1.0]),
      CUBIC,
      AT_ORIGIN,
    );
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [10.0 * A, 0.0, -OVER], "start");
    vectorCloseTo(segment[1], [10.0 * A, 0.0, A + OVER], "end");
  });

  it("reaches past the far corners of a body diagonal", () => {
    // Down [111], where the block is longest: the shadow is the whole diagonal.
    const d = 1.0 / Math.sqrt(3.0);
    const segment = axisSegment(axisAt([0.0, 0.0, 0.0], [d, d, d]), CUBIC, AT_ORIGIN);
    assert.ok(segment !== null);
    const [start, end] = endsInExtents(
      segment,
      [0.0, 0.0, 0.0],
      [d, d, d],
      A * Math.sqrt(3.0),
    );
    closeTo(start, -AXIS_OVERHANG, "start, in extents");
    closeTo(end, 1.0 + AXIS_OVERHANG, "end, in extents");
  });

  it("takes the extent from the corners a sheared cell really has", () => {
    // A cell leaning along a, whose corners are not those of a box: the top
    // reaches 2a in x, which a box of the same vectors would not. The overhang
    // is a fifth of that longer extent, not of one cell.
    const sheared = [
      [A, 0.0, 0.0],
      [0.0, A, 0.0],
      [A, 0.0, A],
    ];
    const segment = axisSegment(
      axisAt([0.0, 0.0, 0.0], [1.0, 0.0, 0.0]),
      sheared,
      AT_ORIGIN,
    );
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [-2.0 * OVER, 0.0, 0.0], "start");
    vectorCloseTo(segment[1], [2.0 * A + 2.0 * OVER, 0.0, 0.0], "end");
  });

  it("follows the block when the block is moved", () => {
    const segment = axisSegment(
      axisAt([0.0, 0.0, 0.0], [0.0, 0.0, 1.0]),
      CUBIC,
      [0.0, 0.0, A],
    );
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [0.0, 0.0, A - OVER], "start");
    vectorCloseTo(segment[1], [0.0, 0.0, 2.0 * A + OVER], "end");
  });

  it("measures a direction that is not a unit vector the same way", () => {
    const segment = axisSegment(
      axisAt([0.0, 0.0, 0.0], [0.0, 0.0, 7.0]),
      CUBIC,
      AT_ORIGIN,
    );
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [0.0, 0.0, -OVER], "start");
    vectorCloseTo(segment[1], [0.0, 0.0, A + OVER], "end");
  });

  it("runs from tail to head, so the far end is the way it points", () => {
    // Which end is which is what the arrowhead is placed by, so the order the
    // ends come back in is part of the answer and not an accident of the loop.
    const segment = axisSegment(
      axisAt([0.0, 0.0, 0.0], [0.0, 0.0, -1.0]),
      CUBIC,
      AT_ORIGIN,
    );
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [0.0, 0.0, A + OVER], "start");
    vectorCloseTo(segment[1], [0.0, 0.0, -OVER], "end");
  });

  it("has no segment where there is no direction", () => {
    assert.equal(
      axisSegment(axisAt([0.0, 0.0, 0.0], [0.0, 0.0, 0.0]), CUBIC, AT_ORIGIN),
      null,
    );
  });
});

describe("the size of a cell, for sizing what is drawn on an axis", () => {
  it("is the edge of a cube", () => {
    closeTo(cellScale(CUBIC), A, "cubic");
  });

  it("does not grow with the block the axis is drawn across", () => {
    // The point of it: the arrowheads are sized from the prim cell, so a
    // supercell four cells along each vector leaves them exactly as they were.
    const supercell = CUBIC.map((v) => v.map((x) => 4.0 * x));
    closeTo(cellScale(CUBIC), A, "prim");
    closeTo(cellScale(supercell), 4.0 * A, "supercell");
  });

  it("is one number for a cell however the cell is turned", () => {
    // A quarter turn about x_3 applied to every vector.
    const turned = CUBIC.map((v) => [-v[1], v[0], v[2]]);
    closeTo(cellScale(turned), A, "turned");
  });

  it("is the same for a sheared cell of the same volume", () => {
    // Shearing moves the corners a long way and the volume not at all, so a
    // lattice described by a differently shaped cell gets the same size.
    const sheared = [
      [A, 0.0, 0.0],
      [A, A, 0.0],
      [2.0 * A, -A, A],
    ];
    closeTo(cellScale(sheared), A, "sheared");
  });

  it("is a size for a left-handed cell too, not a negative one", () => {
    const left = [CUBIC[1], CUBIC[0], CUBIC[2]];
    closeTo(cellScale(left), A, "left-handed");
  });
});

describe("an axis stands still while the block turns about it", () => {
  // The cell vectors after the operation has been applied to them.
  const turned = (vectors: number[][]): number[][] =>
    vectors.map((v) =>
      [0, 1, 2].map(
        (i) =>
          FOURFOLD_Z[i][0] * v[0] +
          FOURFOLD_Z[i][1] * v[1] +
          FOURFOLD_Z[i][2] * v[2],
      ),
    );

  it("gives the same segment for the block and for its image", () => {
    // This is the property the projection was chosen for. The drawn block is
    // replaced by its image every time the operation is applied, and the axis
    // has to be the same line, the same length, in the same place -- otherwise
    // it is not the crystal's axis but a decoration of one particular cell.
    const axis = axisAt([0.0, 0.0, 0.0], [0.0, 0.0, 1.0]);
    const before = axisSegment(axis, CUBIC, AT_ORIGIN);
    const after = axisSegment(axis, turned(CUBIC), AT_ORIGIN);
    assert.ok(before !== null && after !== null);
    vectorCloseTo(after[0], before[0], "start");
    vectorCloseTo(after[1], before[1], "end");
  });

  it("holds for a sheared cell too, where the corners really move", () => {
    // The corners of this one are carried to quite different places by the
    // turn; only their shadow on the axis is unchanged.
    const sheared = [
      [A, 0.0, 0.0],
      [A / 2.0, A, 0.0],
      [0.0, A / 3.0, A],
    ];
    const axis = axisAt([0.0, 0.0, 0.0], [0.0, 0.0, 1.0]);
    const before = axisSegment(axis, sheared, AT_ORIGIN);
    const after = axisSegment(axis, turned(sheared), AT_ORIGIN);
    assert.ok(before !== null && after !== null);
    vectorCloseTo(after[0], before[0], "start");
    vectorCloseTo(after[1], before[1], "end");
  });

  it("holds for an axis away from the origin, which the turn moves", () => {
    // The block is turned about the origin here, so a cell corner that was on
    // the axis is carried off it. The shadow is still the same.
    const axis = axisAt([A / 3.0, A / 5.0, 0.0], [0.0, 0.0, 1.0]);
    const before = axisSegment(axis, CUBIC, AT_ORIGIN);
    const after = axisSegment(axis, turned(CUBIC), AT_ORIGIN);
    assert.ok(before !== null && after !== null);
    vectorCloseTo(after[0], before[0], "start");
    vectorCloseTo(after[1], before[1], "end");
  });
});

describe("a rotoinversion's line covers where the block is going", () => {
  // Applying one negates the coordinate along the axis about the point it
  // inverts through, so the block's shadow is thrown to the other side of that
  // point and comes back on the next application. Two shadows, however long
  // the cycle of supercells is, and the line spans both.

  // The block at the origin, so the c edge runs from 0 to A along the axis and
  // the inversion point at the origin is at one end of it -- the lopsided case
  // this exists for, and the usual one, inversion centers sitting on cell
  // corners.
  const UP: [number, number, number] = [0.0, 0.0, 1.0];
  const AT_ZERO: [number, number, number] = [0.0, 0.0, 0.0];

  // The block after the operation: every cell vector carried by -Rot(x_3, 90),
  // which for the corner at the origin leaves the origin where it is.
  const FOURBAR_Z = FOURFOLD_Z.map((row) => row.map((x) => -x));
  const inverted = (vectors: number[][]): number[][] =>
    vectors.map((v) =>
      [0, 1, 2].map(
        (i) => FOURBAR_Z[i][0] * v[0] + FOURBAR_Z[i][1] * v[1] + FOURBAR_Z[i][2] * v[2],
      ),
    );

  it("reaches as far the other way as the block reaches this way", () => {
    const over = AXIS_OVERHANG * A;
    const segment = axisSegment(reversingAxisAt(AT_ZERO, UP), CUBIC, AT_ORIGIN);
    assert.ok(segment !== null);
    // The block only occupies 0 to A, but its image occupies -A to 0.
    vectorCloseTo(segment[0], [0.0, 0.0, -A - over], "start");
    vectorCloseTo(segment[1], [0.0, 0.0, A + over], "end");
  });

  it("is the same line before and after the operation", () => {
    // Not merely long enough for both -- the same segment for both, so the
    // line does not shift back and forth as the operation is applied. A
    // rotation gets this for free, its shadow being unmoved; a rotoinversion
    // gets it from the symmetry.
    const axis = reversingAxisAt(AT_ZERO, UP);
    const before = axisSegment(axis, CUBIC, AT_ORIGIN);
    const after = axisSegment(axis, inverted(CUBIC), AT_ORIGIN);
    assert.ok(before !== null && after !== null);
    vectorCloseTo(after[0], before[0], "start");
    vectorCloseTo(after[1], before[1], "end");
  });

  it("holds for a block that straddles the point unevenly", () => {
    // Two cells deep with the point a cell along it: the shadow is -A to A in
    // one and the same in its image, but a block from -A to 3A would not be.
    const deep = [
      [A, 0.0, 0.0],
      [0.0, A, 0.0],
      [0.0, 0.0, 3.0 * A],
    ];
    const axis = reversingAxisAt(AT_ZERO, UP);
    const at = [0.0, 0.0, -A];
    const before = axisSegment(axis, deep, at);
    const after = axisSegment(axis, inverted(deep), [0.0, 0.0, A]);
    assert.ok(before !== null && after !== null);
    vectorCloseTo(after[0], before[0], "start");
    vectorCloseTo(after[1], before[1], "end");
    // Reaching twice as far as the block does past the point, on both sides.
    closeTo(before[1][2], 2.0 * A + AXIS_OVERHANG * 3.0 * A, "end");
  });

  it("leaves an axis that does not reverse alone", () => {
    // A rotation's shadow is unmoved by its own operation, so there is nothing
    // to cover and the line stays as short as the block.
    const over = AXIS_OVERHANG * A;
    const segment = axisSegment(axisAt(AT_ZERO, UP), CUBIC, AT_ORIGIN);
    assert.ok(segment !== null);
    vectorCloseTo(segment[0], [0.0, 0.0, -over], "start");
    vectorCloseTo(segment[1], [0.0, 0.0, A + over], "end");
  });

  it("is what `operationAxis` asks for, and only for a rotoinversion", () => {
    const axisFor = (matrix: number[][], tau: number[], type: string) =>
      operationAxis(makeSiteMotion(matrix, tau, AXIS_Z), type);
    assert.equal(axisFor(FOURBAR_Z, NO_TAU, "rotoinversion")?.reversesAlong, true);
    assert.equal(axisFor(FOURFOLD_Z, NO_TAU, "rotation")?.reversesAlong, false);
    assert.equal(
      axisFor(FOURFOLD_Z, [0.0, 0.0, A / 4.0], "screw")?.reversesAlong,
      false,
    );
  });
});

describe("the line is measured against the atoms, not the outline", () => {
  // Why it has to be. The atoms are carried by the operation exactly, so a
  // rotoinversion sends them to their mirror image about the point it inverts
  // through, and the symmetrized span is the same for both. The outline is
  // placed by the *whole cells* of an accumulated translation, so a
  // non-symmorphic operation -- SiGe_o's -3⁺ translates by an eighth of a cell
  // -- leaves it a fraction of a cell adrift, by a different fraction at each
  // step. Measured against the outline the line breathed; against the atoms it
  // stands still.
  const UP: [number, number, number] = [0.0, 0.0, 1.0];
  const axis = reversingAxisAt([0.0, 0.0, 0.0], UP);

  // Atoms spanning 0 to A along the axis, and their image under a
  // rotoinversion about the origin: the same span the other way up.
  const atoms = [
    [0.0, 0.0, 0.0],
    [1.0, 2.0, A / 2.0],
    [0.0, 1.0, A],
  ];
  const image = atoms.map((x) => [-x[0], -x[1], -x[2]]);

  it("gives the same line for the atoms and for their image", () => {
    const before = pointsShadow(axis, atoms);
    const after = pointsShadow(axis, image);
    assert.ok(before !== null && after !== null);
    // The shadows are mirror images, and neither is the other.
    vectorCloseTo([before[0], before[1]], [0.0, A], "before");
    vectorCloseTo([after[0], after[1]], [-A, 0.0], "after");

    const one = spanSegment(axis, before);
    const two = spanSegment(axis, after);
    assert.ok(one !== null && two !== null);
    vectorCloseTo(two[0], one[0], "start");
    vectorCloseTo(two[1], one[1], "end");
  });

  it("moves when the outline it used to follow slips a fraction of a cell", () => {
    // What the atoms' span refuses to do. The outline for this step sits an
    // eighth of a cell along the axis from the atoms, and measuring against it
    // would give a different line for the same structure.
    const slipped = axisShadow(axis, CUBIC, [0.0, 0.0, -A / 8.0]);
    assert.ok(slipped !== null);
    const drifted = spanSegment(axis, slipped);
    const held = spanSegment(axis, pointsShadow(axis, atoms)!);
    assert.ok(drifted !== null && held !== null);
    assert.ok(
      Math.abs(drifted[1][2] - held[1][2]) > A / 16.0,
      "the outline-measured line is somewhere else",
    );
  });

  it("falls back to nothing when there are no atoms to measure", () => {
    // The caller then measures the block instead; an axis with no direction
    // gives nothing either way.
    assert.equal(pointsShadow(axis, []), null);
    assert.equal(pointsShadow(axisAt([0, 0, 0], [0, 0, 0]), atoms), null);
  });
});

describe("an arrowhead is drawn clear of the atoms", () => {
  // A middling atom: a species of 120 pm is drawn at `radius_pm / 200`, and
  // the largest is passed in with its highlight outline counted.
  const SITE = 0.6;

  // The c edge at the cell origin, which is where a good many axes are, and
  // where the corner atoms are right up against the line.
  const UP = axisAt([0.0, 0.0, 0.0], [0.0, 0.0, 1.0]);

  // How far the drawn line runs past the block, at the end the arrowhead is
  // on: everything the head has to share with the atoms.
  const overhangOf = (drawing: {segment: [number[], number[]]}, cells: number) =>
    drawing.segment[1][2] - cells * A;

  const deep = (cells: number) => [
    [A, 0.0, 0.0],
    [0.0, A, 0.0],
    [0.0, 0.0, cells * A],
  ];

  // The drawing for a block that deep. The clearance is what is under test
  // here rather than what the shadow was measured from, so the block's own
  // corners stand in for the atoms.
  const blockDrawing = (cells: number, largestSite: number) =>
    axisDrawing(
      UP,
      axisShadow(UP, deep(cells), AT_ORIGIN)!,
      CUBIC,
      largestSite,
    );

  it("leaves a gap between the biggest atom and the base of the head", () => {
    // One cell is the case this rule exists for. The old line ran past the
    // block by a fifth of its depth -- 0.8 here -- while the head is 1.0 long,
    // so the head began inside the cell and sat on the corner atoms.
    const drawing = blockDrawing(1, SITE);
    assert.ok(drawing !== null);

    // Between the surface of an atom on the top corner and the base of the
    // head: what is left of the overhang once both have taken their share.
    const clear = overhangOf(drawing, 1) - SITE - drawing.headLength;
    assert.ok(clear > 0.0, `the head clears the atoms, by ${clear}`);
    closeTo(clear, AXIS_HEAD_GAP * drawing.headLength, "the gap");
  });

  it("keeps the head the same size as the block grows", () => {
    // The head is a mark on the crystal's own scale, so `Mult.` does not
    // change it -- only how far the line has to run to carry it.
    const one = blockDrawing(1, SITE);
    const five = blockDrawing(5, SITE);
    assert.ok(one !== null && five !== null);
    closeTo(five.headLength, AXIS_HEAD_LENGTH * A, "the head is the cell's own size");
    closeTo(five.headLength, one.headLength, "head length");
    closeTo(five.headRadius, one.headRadius, "head radius");
  });

  it("is left as it was once the block is deep enough on its own", () => {
    // Five cells deep, a fifth of the block is 4.0 and the head and its gap
    // and the atoms come to 2.0, so the line is drawn exactly as it was before
    // any of this: the rule is a floor, not a change of policy.
    const drawing = blockDrawing(5, SITE);
    const plain = axisSegment(UP, deep(5), AT_ORIGIN);
    assert.ok(drawing !== null && plain !== null);
    vectorCloseTo(drawing.segment[0], plain[0], "start");
    vectorCloseTo(drawing.segment[1], plain[1], "end");
    closeTo(overhangOf(drawing, 5), AXIS_OVERHANG * 5.0 * A, "overhang");
  });

  it("still keeps its shape when the atoms are enormous", () => {
    // `markerScale` can be turned up until the atoms swallow the cell. The
    // line grows to keep the head outside them; the head itself does not.
    const drawing = blockDrawing(1, 10.0);
    assert.ok(drawing !== null);
    closeTo(drawing.headLength, AXIS_HEAD_LENGTH * A, "head length");
    closeTo(
      overhangOf(drawing, 1) - 10.0 - drawing.headLength,
      AXIS_HEAD_GAP * drawing.headLength,
      "the gap",
    );
  });

  it("is the same at both ends, so the operation still cannot move it", () => {
    // The head end and the tail end are grown alike. A 2-fold is drawn with a
    // head at each end and needs the room at both, and an axis that shifted
    // one way when the atoms grew would no longer be a line the turn leaves
    // alone.
    const drawing = blockDrawing(1, SITE);
    assert.ok(drawing !== null);
    closeTo(
      -drawing.segment[0][2],
      drawing.segment[1][2] - A,
      "the same overhang at each end",
    );
  });
});

describe("which operations have an axis to draw", () => {
  const axisFor = (matrix: number[][], tau: number[], axis: number[], type: string) =>
    operationAxis(makeSiteMotion(matrix, tau, axis), type);

  it("gives a rotation's", () => {
    const axis = axisFor(FOURFOLD_Z, NO_TAU, AXIS_Z, "rotation");
    assert.ok(axis !== null);
    vectorCloseTo(axis.center, [0.0, 0.0, 0.0], "center");
    vectorCloseTo(axis.direction, [0.0, 0.0, 1.0], "direction");
  });

  it("gives a screw's, placed where the turn really is", () => {
    // A 4_1 screw along x_3 through the middle of the a-b face. The turn is
    // about that line, not about the origin, and the axis says so.
    const axis = axisFor(FOURFOLD_Z, [A / 2.0, A / 2.0, A / 4.0], AXIS_Z, "screw");
    assert.ok(axis !== null);
    // Solving `(I - Rot) c = tau_perp` puts the axis at (0, a/2), which is
    // where a quarter turn plus that in-plane shift has its fixed point.
    closeTo(axis.center[0], 0.0, "axis x");
    closeTo(axis.center[1], A / 2.0, "axis y");

    // The screw's own slide is along the axis and so does not lengthen it: the
    // segment is one cell deep plus the overhang, the same as a plain
    // rotation's.
    const segment = axisSegment(axis, CUBIC, AT_ORIGIN);
    assert.ok(segment !== null);
    closeTo(
      segment[1][2] - segment[0][2],
      A * (1.0 + 2.0 * AXIS_OVERHANG),
      "extent along the axis",
    );
  });

  it("gives a rotoinversion's, pointing the way the operation's own sign says", () => {
    // `-Rot(x_3, +90)`, which CASM names -4⁺ about +x_3: a quarter turn
    // counterclockwise about that direction, and then an inversion. The arrow
    // has to agree, since that is the turn the atoms are seen to make.
    //
    // Taking the operation apart as a rotoreflection instead makes the turn a
    // quarter the other way, and the arrow then pointed along -x_3 -- against
    // both the symbol and the path.
    const matrix = FOURFOLD_Z.map((row) => row.map((x) => -x));
    const axis = axisFor(matrix, NO_TAU, AXIS_Z, "rotoinversion");
    assert.ok(axis !== null);
    vectorCloseTo(axis.direction, [0.0, 0.0, 1.0], "direction");
    assert.equal(axis.hasSense, true);
  });

  it("gives no line for a mirror or a glide", () => {
    // Their axis is the normal of a plane, not a line the crystal turns
    // about; a line drawn along it would show a plane's worth of symmetry as
    // a stick through the middle of it.
    assert.equal(axisFor(MIRROR_X, NO_TAU, [1.0, 0.0, 0.0], "mirror"), null);
    assert.equal(
      axisFor(MIRROR_X, [0.0, 0.0, A / 2.0], [1.0, 0.0, 0.0], "glide"),
      null,
    );
  });

  it("points the opposite way for the opposite turn", () => {
    // What the arrowhead is for: 4⁺ and 4⁻ are the same line, and the only
    // thing that separates them is which end the turn runs counterclockwise
    // about. The right hand rule about a direction is what says so, and
    // reversing the direction is what reverses the turn.
    const plus = axisFor(FOURFOLD_Z, NO_TAU, AXIS_Z, "rotation");
    const minus = axisFor(
      // The transpose, which is the quarter turn the other way.
      [0, 1, 2].map((i) => [0, 1, 2].map((j) => FOURFOLD_Z[j][i])),
      NO_TAU,
      AXIS_Z,
      "rotation",
    );
    assert.ok(plus !== null && minus !== null);
    vectorCloseTo(plus.direction, [0.0, 0.0, 1.0], "4+ direction");
    vectorCloseTo(minus.direction, [0.0, 0.0, -1.0], "4- direction");
    assert.equal(plus.hasSense, true);
    assert.equal(minus.hasSense, true);
  });

  it("points the same way whichever end CASM names the axis by", () => {
    // The axis is a line, and CASM is free to name it by either end. The turn
    // is not free: measured about the axis as given, the angle changes sign
    // with it, and the two cancel.
    const named = axisFor(FOURFOLD_Z, NO_TAU, AXIS_Z, "rotation");
    const flipped = axisFor(FOURFOLD_Z, NO_TAU, [0.0, 0.0, -1.0], "rotation");
    assert.ok(named !== null && flipped !== null);
    vectorCloseTo(flipped.direction, named.direction, "direction");
  });

  it("reports no sense for a half turn, which is its own reverse", () => {
    // Seen from either end a 2-fold turns the same way, so there is nothing
    // for an arrow to say, and which way `atan2` lands on an angle of pi is
    // not something to draw.
    const twofold = [
      [-1.0, 0.0, 0.0],
      [0.0, -1.0, 0.0],
      [0.0, 0.0, 1.0],
    ];
    const axis = axisFor(twofold, NO_TAU, AXIS_Z, "rotation");
    assert.ok(axis !== null);
    assert.equal(axis.hasSense, false);
  });

  it("reports no sense for a 2_1 screw either", () => {
    // The slide gives it a direction of travel, but not a sense of turn: half
    // a turn is half a turn from either end.
    const twofold = [
      [-1.0, 0.0, 0.0],
      [0.0, -1.0, 0.0],
      [0.0, 0.0, 1.0],
    ];
    const axis = axisFor(twofold, [0.0, 0.0, A / 2.0], AXIS_Z, "screw");
    assert.ok(axis !== null);
    assert.equal(axis.hasSense, false);
  });

  it("reports a sense for a 3-fold, the nearest order to a half turn", () => {
    // 120 degrees is the closest a crystallographic angle comes to 180, and it
    // is nowhere near: the tolerance that separates them has room to spare.
    const c = Math.cos((2.0 * Math.PI) / 3.0);
    const s = Math.sin((2.0 * Math.PI) / 3.0);
    const threefold = [
      [c, -s, 0.0],
      [s, c, 0.0],
      [0.0, 0.0, 1.0],
    ];
    const axis = axisFor(threefold, NO_TAU, AXIS_Z, "rotation");
    assert.ok(axis !== null);
    assert.equal(axis.hasSense, true);
  });

  it("gives nothing for the identity or the inversion", () => {
    // The identity has no motion at all, and the inversion has a motion with
    // no axis in it: both arrive here as nothing to draw. The inversion is not
    // left unmarked, though -- it has a point, from `inversionPoint`.
    assert.equal(axisFor(IDENTITY, NO_TAU, [0, 0, 0], "identity"), null);
    const inversion = IDENTITY.map((row) => row.map((x) => -x));
    assert.equal(axisFor(inversion, NO_TAU, [0, 0, 0], "inversion"), null);
  });
});

describe("which operations carry the crystal through a point", () => {
  const pointFor = (matrix: number[][], tau: number[], axis: number[]) =>
    inversionPoint(makeSiteMotion(matrix, tau, axis));

  const INVERSION = IDENTITY.map((row) => row.map((x) => -x));
  const FOURBAR_Z = FOURFOLD_Z.map((row) => row.map((x) => -x));

  it("gives the inversion's center", () => {
    // `x -> -x + tau` fixes tau/2, which is the point every atom passes
    // through: with a lattice of 4, an inversion center at the middle of the
    // a edge is a translation of a whole cell along it.
    const point = pointFor(INVERSION, [A, 0.0, 0.0], [0.0, 0.0, 0.0]);
    assert.ok(point !== null);
    vectorCloseTo(point, [A / 2.0, 0.0, 0.0], "point");
  });

  it("gives a rotoinversion's, on its own axis", () => {
    // The operation's fixed point, which for -4 along the c edge through the
    // middle of the a-b face sits on that line.
    const tau = [A, 0.0, 0.0];
    const point = pointFor(FOURBAR_Z, tau, AXIS_Z);
    assert.ok(point !== null);

    const axis = operationAxis(
      makeSiteMotion(FOURBAR_Z, tau, AXIS_Z),
      "rotoinversion",
    );
    assert.ok(axis !== null);
    // The point is on the line: what separates them is along the direction and
    // nothing across it.
    const off = [0, 1, 2].map((d) => point[d] - axis.center[d]);
    closeTo(Math.hypot(off[0], off[1], off[2]), 0.0, "distance from the axis");
  });

  it("gives none for a mirror, a glide, a rotation, or a screw", () => {
    // A mirror and a glide reverse the crystal through a plane, every point of
    // which is fixed, so there is no one point to mark; a rotation and a screw
    // reverse nothing at all.
    assert.equal(pointFor(MIRROR_X, NO_TAU, [1.0, 0.0, 0.0]), null);
    assert.equal(pointFor(MIRROR_X, [0.0, 0.0, A / 2.0], [1.0, 0.0, 0.0]), null);
    assert.equal(pointFor(FOURFOLD_Z, NO_TAU, AXIS_Z), null);
    assert.equal(pointFor(FOURFOLD_Z, [0.0, 0.0, A / 4.0], AXIS_Z), null);
  });

  it("gives none for the identity, which has no motion at all", () => {
    assert.equal(pointFor(IDENTITY, NO_TAU, [0.0, 0.0, 0.0]), null);
  });
});

// The normal of the mirror and glide planes used below: x_1, so the plane they
// reflect through is the b-c face of the cell and the atoms cross it along a.
const NORMAL_X = [1.0, 0.0, 0.0];

// Where a point of the plane's own coordinates really is.
function lifted(frame: PlaneFrame, point: [number, number]): number[] {
  return [0, 1, 2].map(
    (d) => frame.origin[d] + point[0] * frame.u[d] + point[1] * frame.w[d],
  );
}

// A plane named directly, for the cases that are about the measuring rather
// than about which operation has one.
function planeAt(
  point: [number, number, number],
  normal: [number, number, number],
  glide: [number, number, number] = [0.0, 0.0, 0.0],
): SymmetryPlane {
  return {point, normal, glide};
}

// How far inside the outline the nearest of `points` lies: the least distance
// from any of them to any edge, measured across the edge into the patch.
//
// The one measurement that says the patch really does cover what it was drawn
// for. A negative answer is a point outside the outline, and anything short of
// the margin is a point the patch does not stand clear of.
function clearanceOf(
  outline: [number, number][],
  points: [number, number][],
): number {
  let least = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const from = outline[i];
    const to = outline[(i + 1) % outline.length];
    const edge = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(edge[0], edge[1]);
    for (const p of points) {
      // Positive to the left of the edge, which for a counterclockwise loop is
      // the inside.
      const across =
        (edge[0] * (p[1] - from[1]) - edge[1] * (p[0] - from[0])) / length;
      least = Math.min(least, across);
    }
  }
  return least;
}

// How far the outline reaches in a direction of the plane's own coordinates.
function supportOf(outline: [number, number][], direction: [number, number]): number {
  const length = Math.hypot(direction[0], direction[1]);
  return Math.max(
    ...outline.map(
      (p) => (p[0] * direction[0] + p[1] * direction[1]) / length,
    ),
  );
}

describe("which operations have a plane to draw", () => {
  const planeFor = (matrix: number[][], tau: number[], axis: number[], type: string) =>
    operationPlane(makeSiteMotion(matrix, tau, axis), type);

  it("gives a mirror's, through the origin", () => {
    const plane = planeFor(MIRROR_X, NO_TAU, NORMAL_X, "mirror");
    assert.ok(plane !== null);
    vectorCloseTo(plane.point, [0.0, 0.0, 0.0], "point");
    vectorCloseTo(plane.normal, [1.0, 0.0, 0.0], "normal");
    vectorCloseTo(plane.glide, [0.0, 0.0, 0.0], "glide");
  });

  it("gives a mirror's where the operation really reflects, not at the origin", () => {
    // A translation along the normal is not a glide: it is the same reflection
    // through a plane half of it away, which is what puts the mirror at x = a/2
    // and every atom back on a site. The plane has to be drawn there, since
    // that is the plane the atoms are carried through.
    const plane = planeFor(MIRROR_X, [A, 0.0, 0.0], NORMAL_X, "mirror");
    assert.ok(plane !== null);
    vectorCloseTo(plane.point, [A / 2.0, 0.0, 0.0], "point");
    vectorCloseTo(plane.glide, [0.0, 0.0, 0.0], "glide");
  });

  it("gives a glide's, carrying the translation that lies in it", () => {
    // A c-glide across the b-c face: reflect through x = 0 and slide half a
    // cell along c. The slide is the whole of what separates it from the
    // mirror above, and it is what the arrow in the patch is drawn along.
    const plane = planeFor(MIRROR_X, [0.0, 0.0, A / 2.0], NORMAL_X, "glide");
    assert.ok(plane !== null);
    vectorCloseTo(plane.point, [0.0, 0.0, 0.0], "point");
    vectorCloseTo(plane.glide, [0.0, 0.0, A / 2.0], "glide");
  });

  it("splits a glide's translation between placing the plane and sliding along it", () => {
    // The part along the normal places the plane and the part across it is the
    // glide, and nothing is left over: the two together are the operation's
    // own translation.
    const tau = [A, 0.0, A / 2.0];
    const plane = planeFor(MIRROR_X, tau, NORMAL_X, "glide");
    assert.ok(plane !== null);
    vectorCloseTo(plane.point, [A / 2.0, 0.0, 0.0], "point");
    vectorCloseTo(plane.glide, [0.0, 0.0, A / 2.0], "glide");
  });

  it("gives none for the operations whose element is a line or a point", () => {
    // A rotation and a screw turn the crystal about a line, and a
    // rotoinversion turns it about one and carries it through a point on that
    // line; the inversion has the point alone. None of them reflects through a
    // plane, and `operationAxis` and `inversionPoint` have them covered.
    assert.equal(planeFor(FOURFOLD_Z, NO_TAU, AXIS_Z, "rotation"), null);
    assert.equal(planeFor(FOURFOLD_Z, [0.0, 0.0, A / 4.0], AXIS_Z, "screw"), null);
    const fourbar = FOURFOLD_Z.map((row) => row.map((x) => -x));
    assert.equal(planeFor(fourbar, NO_TAU, AXIS_Z, "rotoinversion"), null);
    const inversion = IDENTITY.map((row) => row.map((x) => -x));
    assert.equal(planeFor(inversion, NO_TAU, [0.0, 0.0, 0.0], "inversion"), null);
    assert.equal(planeFor(IDENTITY, NO_TAU, [0.0, 0.0, 0.0], "identity"), null);
  });
});

describe("a plane is drawn in its own coordinates", () => {
  const plane = planeAt([0.0, 0.0, 0.0], [1.0, 0.0, 0.0]);

  it("measures along two directions that lie in it, at right angles", () => {
    const shadow = planeShadow(plane, blockCorners(CUBIC, AT_ORIGIN));
    assert.ok(shadow !== null);
    const {u, w} = shadow;
    closeTo(Math.hypot(u[0], u[1], u[2]), 1.0, "|u|");
    closeTo(Math.hypot(w[0], w[1], w[2]), 1.0, "|w|");
    closeTo(u[0] * w[0] + u[1] * w[1] + u[2] * w[2], 0.0, "u . w");
    // Both lie in the plane: neither has any part along the normal.
    closeTo(u[0], 0.0, "u along the normal");
    closeTo(w[0], 0.0, "w along the normal");
  });

  it("makes a right-handed frame with the normal, so the patch is not mirrored", () => {
    // `u × w` is the normal itself, which is what a caller placing the patch
    // by these three needs: a rotation, and not a reflection that would draw
    // the glide arrow the wrong way round.
    const shadow = planeShadow(plane, blockCorners(CUBIC, AT_ORIGIN));
    assert.ok(shadow !== null);
    const {u, w} = shadow;
    vectorCloseTo(
      [
        u[1] * w[2] - u[2] * w[1],
        u[2] * w[0] - u[0] * w[2],
        u[0] * w[1] - u[1] * w[0],
      ],
      [1.0, 0.0, 0.0],
      "u x w",
    );
  });

  it("takes the same frame for the same plane every time", () => {
    // The frame is a choice, and it has to be the same choice each time or the
    // patch would spin about its own normal between one drawing and the next.
    // Nothing but the normal goes into it.
    const one = planeShadow(plane, blockCorners(CUBIC, AT_ORIGIN));
    const two = planeShadow(
      planeAt([A, A, A], [1.0, 0.0, 0.0], [0.0, 0.0, A / 2.0]),
      [[0.0, 0.0, 0.0]],
    );
    assert.ok(one !== null && two !== null);
    vectorCloseTo(two.u, one.u, "u");
    vectorCloseTo(two.w, one.w, "w");
  });

  it("is measured from the plane's own point", () => {
    // The origin of the coordinates is where the plane is, so a patch drawn
    // from them lands on the plane and not near it.
    const offset = planeAt([A / 2.0, 0.0, 0.0], [1.0, 0.0, 0.0]);
    const shadow = planeShadow(offset, blockCorners(CUBIC, AT_ORIGIN));
    assert.ok(shadow !== null);
    vectorCloseTo(shadow.origin, [A / 2.0, 0.0, 0.0], "origin");
    for (const point of shadow.hull) {
      closeTo(lifted(shadow, point)[0], A / 2.0, "a hull point stays on the plane");
    }
  });

  it("has nothing to draw where there are no points, or no normal", () => {
    assert.equal(planeShadow(plane, []), null);
    assert.equal(
      planeShadow(planeAt([0, 0, 0], [0, 0, 0]), blockCorners(CUBIC, AT_ORIGIN)),
      null,
    );
  });
});

describe("a patch covers the block it is drawn in, and a little more", () => {
  // A middling atom, as `AXIS_HEAD_GAP`'s tests use.
  const SITE = 0.6;

  // The b-c face of the cell at the origin, and the eight corners of that
  // cell: their shadow on the plane is the square face, a on either side of it.
  const plane = planeAt([0.0, 0.0, 0.0], [1.0, 0.0, 0.0]);
  const corners = blockCorners(CUBIC, AT_ORIGIN);

  // What the margin comes to for that block: a share of the shadow's own
  // width, which is the diagonal of the square, against the atoms' radius.
  const MARGIN = Math.max(PLANE_OVERHANG * A * Math.sqrt(2.0), SITE);

  const flatCorners = (): [number, number][] => {
    const shadow = planeShadow(plane, corners)!;
    return corners.map((p) => {
      const away = [0, 1, 2].map((d) => p[d] - shadow.origin[d]);
      return [
        away[0] * shadow.u[0] + away[1] * shadow.u[1] + away[2] * shadow.u[2],
        away[0] * shadow.w[0] + away[1] * shadow.w[1] + away[2] * shadow.w[2],
      ];
    });
  };

  it("hugs the shadow before any margin is added", () => {
    // The shadow of a cube down one of its own axes is the square face, and
    // the hull keeps its four corners and nothing else -- the four corners
    // behind them project onto the same points, and the interior of an edge is
    // not a corner of the hull.
    const shadow = planeShadow(plane, corners);
    assert.ok(shadow !== null);
    assert.equal(shadow.hull.length, 4);
    // Each of them a corner of the face: nothing along the plane's normal, and
    // a corner of the cell in the two directions across it.
    for (const point of shadow.hull) {
      const at = lifted(shadow, point);
      assert.ok(
        at.every((x) => Math.abs(x) < TOLERANCE || Math.abs(x - A) < TOLERANCE),
        `a corner of the cell, not (${at.join(", ")})`,
      );
      closeTo(at[0], 0.0, "on the plane");
    }
  });

  it("stands clear of every atom by the margin", () => {
    // The property the whole outline is grown for: no atom sits on the rim,
    // and none hangs over it. Measured to every edge, so a patch that covered
    // the atoms but grazed one of them would fail.
    const drawing = planeDrawing(plane, corners, CUBIC, SITE);
    assert.ok(drawing !== null);
    const clear = clearanceOf(drawing.outline, flatCorners());
    assert.ok(
      clear > MARGIN - TOLERANCE,
      `every atom is ${MARGIN} inside the outline, but one is ${clear}`,
    );
  });

  it("runs exactly the margin past each edge of the shadow", () => {
    // Each edge of the patch is parallel to the edge of the shadow it came
    // from and exactly the margin beyond it -- what pushing the edges out and
    // running them on to meet again gives, and what a share of the block's own
    // size means here.
    const drawing = planeDrawing(plane, corners, CUBIC, SITE);
    assert.ok(drawing !== null);
    for (const direction of [
      [1.0, 0.0],
      [-1.0, 0.0],
      [0.0, 1.0],
      [0.0, -1.0],
    ] as [number, number][]) {
      const past =
        supportOf(drawing.outline, direction) -
        supportOf(flatCorners(), direction);
      closeTo(past, MARGIN, `the reach past the block, along (${direction})`);
    }
  });

  it("keeps the corners of the shadow as corners", () => {
    // The block casts a square shadow, and what is drawn for it is a square:
    // the margin does not round the corners off. Four vertices, and each of
    // them a right angle.
    const drawing = planeDrawing(plane, corners, CUBIC, SITE);
    assert.ok(drawing !== null);
    assert.equal(drawing.outline.length, 4);
    for (let i = 0; i < 4; i++) {
      const before = drawing.outline[(i + 3) % 4];
      const at = drawing.outline[i];
      const after = drawing.outline[(i + 1) % 4];
      const into = [at[0] - before[0], at[1] - before[1]];
      const outOf = [after[0] - at[0], after[1] - at[1]];
      closeTo(
        into[0] * outOf[0] + into[1] * outOf[1],
        0.0,
        `the turn at corner ${i} is a right angle`,
      );
    }
  });

  it("cuts a corner off square rather than run it out to a spike", () => {
    // Where two edges meet at a sharp angle they meet again a long way out --
    // far enough to swamp what the patch is drawn around. A thin sliver of
    // atoms has two such corners, and past `MITER_LIMIT` they are cut off.
    const sliver = [
      [0.0, 0.0, 0.0],
      [0.0, 20.0 * A, 0.0],
      [0.0, 10.0 * A, 0.1],
    ];
    const drawing = planeDrawing(plane, sliver, CUBIC, SITE);
    assert.ok(drawing !== null);
    const margin = Math.max(PLANE_OVERHANG * 20.0 * A, SITE);
    for (const point of drawing.outline) {
      const at = lifted(drawing, point);
      const outOf = Math.min(
        ...sliver.map((atom) =>
          Math.hypot(at[0] - atom[0], at[1] - atom[1], at[2] - atom[2]),
        ),
      );
      assert.ok(
        outOf <= PLANE_MITER_LIMIT * margin + TOLERANCE,
        `a corner stands ${outOf} out, past the ${PLANE_MITER_LIMIT} allowed`,
      );
    }
  });

  it("clears the atoms when they are larger than the block", () => {
    // `markerScale` can be turned up until the atoms swallow the cell, and the
    // share of the shadow's width is then no margin at all. The atoms' own
    // radius is the floor.
    const drawing = planeDrawing(plane, corners, CUBIC, 10.0);
    assert.ok(drawing !== null);
    assert.ok(
      clearanceOf(drawing.outline, flatCorners()) > 10.0 - TOLERANCE,
      "the patch clears an enormous atom",
    );
  });

  it("is drawn for a plane that runs alongside the block, not through it", () => {
    // Well clear of the cell, which is where a good many planes are: the patch
    // is the block's shadow on the plane, and a shadow is cast just as well
    // from beside it. A clip to the faces would have nothing to return here.
    const beside = planeAt([10.0 * A, 0.0, 0.0], [1.0, 0.0, 0.0]);
    const drawing = planeDrawing(beside, corners, CUBIC, SITE);
    assert.ok(drawing !== null);
    for (const point of drawing.outline) {
      closeTo(lifted(drawing, point)[0], 10.0 * A, "the patch stays on the plane");
    }
  });

  it("still has a patch where the shadow is a point or a line", () => {
    // A single atom, and a row of them: neither has a hull with an inside, and
    // the margin is what makes each of them something to draw.
    const one = planeDrawing(plane, [[0.0, 0.0, 0.0]], CUBIC, SITE);
    assert.ok(one !== null);
    assert.ok(one.outline.length >= 3, "a single atom gives a patch");
    assert.ok(
      clearanceOf(one.outline, [[0.0, 0.0]]) > SITE - TOLERANCE,
      "and it clears that atom",
    );

    const row = planeDrawing(
      plane,
      [0, 1, 2, 3].map((i) => [0.0, 0.0, i * A]),
      CUBIC,
      SITE,
    );
    assert.ok(row !== null);
    assert.ok(row.outline.length >= 3, "a row of atoms gives a patch");
  });
});

describe("a patch stands still while the block is reflected across it", () => {
  // The property the shadow is measured for, and the plane's own version of
  // what `axisShadow` claims for a line. A reflection leaves every point's two
  // coordinates *within* the plane exactly as they were, so the shadow is the
  // same shadow -- and the patch cut from it does not so much as flicker as
  // the operation is applied.
  const plane = planeAt([0.0, 0.0, 0.0], [1.0, 0.0, 0.0]);
  const atoms = [
    [0.0, 0.0, 0.0],
    [1.0, 2.0, A / 2.0],
    [-2.0, A, A],
    [3.0, 1.0, -1.0],
  ];

  it("gives the same patch for the atoms and for their image", () => {
    const image = atoms.map((x) => [-x[0], x[1], x[2]]);
    const before = planeDrawing(plane, atoms, CUBIC, 0.6);
    const after = planeDrawing(plane, image, CUBIC, 0.6);
    assert.ok(before !== null && after !== null);
    assert.equal(after.outline.length, before.outline.length);
    for (let i = 0; i < before.outline.length; i++) {
      vectorCloseTo(after.outline[i], before.outline[i], `outline[${i}]`);
    }
  });

  it("follows a glide along the plane, since the atoms it is measured from do", () => {
    // How far the claim goes. It is about the reflection: a glide moves the
    // atoms *within* the plane as well as across it, and the shadow of a
    // finite block moves with them -- by half of c here. The crystal's own
    // shadow does not, being unbounded in the plane, but what is on screen is
    // a block of it. This is the same thing a screw does to the length of an
    // axis, and it is left alone for the same reason: the patch is where the
    // atoms are, and the atoms have gone there.
    const column = [0, 1, 2, 3].map((i) => [1.0, 0.0, i * (A / 2.0)]);
    const glided = column.map((x) => [-x[0], x[1], x[2] + A / 2.0]);
    const before = planeShadow(plane, column);
    const after = planeShadow(plane, glided);
    assert.ok(before !== null && after !== null);
    // A column projects onto a line, whose hull is its two ends. Both ends
    // have moved half a cell along the plane, and neither across it.
    assert.equal(before.hull.length, 2);
    assert.equal(after.hull.length, 2);
    for (let i = 0; i < 2; i++) {
      vectorCloseTo(
        after.hull[i],
        [before.hull[i][0] + A / 2.0, before.hull[i][1]],
        `hull[${i}]`,
      );
    }
  });
});

describe("a glide's arrow is the operation's own translation", () => {
  const SITE = 0.6;
  const corners = blockCorners(CUBIC, AT_ORIGIN);

  // A site off the plane, standing in for the first of the prim's basis, which
  // is what the arrow is hung on.
  const ANCHOR = [1.0, 2.0, 3.0];

  const drawingFor = (
    tau: number[],
    type: string,
    anchor: number[] | null = ANCHOR,
  ) => {
    const plane = operationPlane(makeSiteMotion(MIRROR_X, tau, NORMAL_X), type);
    assert.ok(plane !== null);
    return {plane, drawing: planeDrawing(plane, corners, CUBIC, SITE, anchor)};
  };

  it("is the operation's own translation, tail to head", () => {
    // Lifted back out of the plane's coordinates, what the arrow spans is
    // exactly the translation the operation carries: a c-glide's is half of c,
    // and the arrow says so at the crystal's own scale.
    const {plane, drawing} = drawingFor([0.0, 0.0, A / 2.0], "glide");
    assert.ok(drawing !== null && drawing.glide !== null);
    const [tail, tip] = drawing.glide.map((end) => lifted(drawing, end));
    vectorCloseTo(
      [0, 1, 2].map((d) => tip[d] - tail[d]),
      plane.glide,
      "the arrow, as a vector",
    );
    // And it lies in the plane, at both ends.
    closeTo(tail[0], plane.point[0], "the tail is on the plane");
    closeTo(tip[0], plane.point[0], "the tip is on the plane");
  });

  it("runs from a site's shadow to the shadow of the site it is carried to", () => {
    // Why the arrow is worth drawing among the atoms rather than beside them.
    // A reflection leaves every in-plane coordinate as it was, so the shadow
    // of a site and the shadow of its image differ by the glide translation
    // *exactly* -- and the arrow is then not a legend laid on the plane but a
    // measurement between two atoms.
    const tau = [0.0, 0.0, A / 2.0];
    const {drawing} = drawingFor(tau, "glide");
    assert.ok(drawing !== null && drawing.glide !== null);
    const [tail, tip] = drawing.glide.map((end) => lifted(drawing, end));

    // Where the operation sends the site the arrow is hung on.
    const carried = [0, 1, 2].map(
      (d) =>
        MIRROR_X[d][0] * ANCHOR[0] +
        MIRROR_X[d][1] * ANCHOR[1] +
        MIRROR_X[d][2] * ANCHOR[2] +
        tau[d],
    );
    // The plane is x = 0, so a shadow is that point with its x dropped.
    vectorCloseTo(tail, [0.0, ANCHOR[1], ANCHOR[2]], "the shadow of the site");
    vectorCloseTo(tip, [0.0, carried[1], carried[2]], "the shadow of its image");
  });

  it("is centered on the halfway point of that site's own travel", () => {
    // A property that comes with hanging the arrow on a site: the midpoint of
    // a site and its image is `shadow(x) + tau/2`, which lies in the plane and
    // is the middle of the arrow. So the arrow is not merely parallel to the
    // atom's path -- it is centered on where that atom crosses the plane.
    const tau = [0.0, 0.0, A / 2.0];
    const {drawing} = drawingFor(tau, "glide");
    assert.ok(drawing !== null && drawing.glide !== null);
    const [tail, tip] = drawing.glide.map((end) => lifted(drawing, end));

    const carried = [0, 1, 2].map(
      (d) =>
        MIRROR_X[d][0] * ANCHOR[0] +
        MIRROR_X[d][1] * ANCHOR[1] +
        MIRROR_X[d][2] * ANCHOR[2] +
        tau[d],
    );
    vectorCloseTo(
      [0, 1, 2].map((d) => 0.5 * (tail[d] + tip[d])),
      [0, 1, 2].map((d) => 0.5 * (ANCHOR[d] + carried[d])),
      "the middle of the arrow",
    );
  });

  it("falls back to the plane's own point when the prim has no sites", () => {
    // The shadow of the Cartesian origin, which is a point of the lattice's
    // own shadow on the plane -- still a point the crystal names, just not one
    // with an atom on it.
    const {plane, drawing} = drawingFor([0.0, 0.0, A / 2.0], "glide", null);
    assert.ok(drawing !== null && drawing.glide !== null);
    vectorCloseTo(lifted(drawing, drawing.glide[0]), plane.point, "the tail");
  });

  it("leaves the outline of the plane alone", () => {
    // The patch is the atoms' shadow and nothing else's. Where the arrow is
    // hung does not cut it, and neither does whether there is an arrow at all:
    // a mirror and a glide through the same plane, with the same atoms in
    // front of them, are drawn the same size.
    const mirror = drawingFor(NO_TAU, "mirror").drawing;
    const glide = drawingFor([0.0, 0.0, A / 2.0], "glide").drawing;
    // And with the arrow hung far outside the block, where growing the patch
    // around it would show plainly.
    const faraway = drawingFor([0.0, 0.0, A / 2.0], "glide", [
      0.0,
      0.0,
      50.0 * A,
    ]).drawing;
    assert.ok(mirror !== null && glide !== null && faraway !== null);

    assert.equal(glide.outline.length, mirror.outline.length);
    assert.equal(faraway.outline.length, mirror.outline.length);
    for (let i = 0; i < mirror.outline.length; i++) {
      vectorCloseTo(glide.outline[i], mirror.outline[i], `glide outline[${i}]`);
      vectorCloseTo(faraway.outline[i], mirror.outline[i], `far outline[${i}]`);
    }
  });

  it("steps along by one translation each time the glide is applied", () => {
    // The arrow is hung on an atom, and the atom moves. Applying the glide
    // lands it where the arrow's head was, so the arrow draws the next step of
    // the same row -- and the row it steps along is the orbit of that atom
    // under the operation, spaced by the glide translation.
    const tau = [0.0, 0.0, A / 2.0];
    const plane = operationPlane(makeSiteMotion(MIRROR_X, tau, NORMAL_X), "glide")!;

    // The atom the arrow is hung on, carried by the glide, over and over.
    let carried = ANCHOR;
    const heads: number[][] = [];
    for (let k = 0; k < 4; k++) {
      const drawing = planeDrawing(plane, corners, CUBIC, SITE, carried);
      assert.ok(drawing !== null && drawing.glide !== null);
      const [tail, tip] = drawing.glide.map((end) => lifted(drawing, end));
      if (k > 0) {
        // The tail of this step is the head of the last: the arrow has moved
        // on by exactly its own length, along its own direction.
        vectorCloseTo(tail, heads[k - 1], `step ${k} starts where step ${k - 1} ended`);
      }
      heads.push(tip);
      carried = [0, 1, 2].map(
        (d) =>
          MIRROR_X[d][0] * carried[0] +
          MIRROR_X[d][1] * carried[1] +
          MIRROR_X[d][2] * carried[2] +
          tau[d],
      );
    }

    // Four steps on, the arrow has walked four glide translations -- which for
    // a glide of half of c is two whole cells, and the atom is back on the
    // side of the plane it started on.
    vectorCloseTo(
      [0, 1, 2].map((d) => heads[3][d] - heads[0][d]),
      [0, 1, 2].map((d) => 3.0 * plane.glide[d]),
      "four steps of the arrow",
    );
  });

  it("caps the arrow with a head the crystal's own size", () => {
    // The same head an axis is capped with, and sized the same way -- a
    // symmetry element is a symmetry element, and the two should read as drawn
    // by the same hand.
    const {drawing} = drawingFor([0.0, 0.0, 2.0 * A], "glide");
    assert.ok(drawing !== null);
    closeTo(drawing.headLength, AXIS_HEAD_LENGTH * A, "head length");
    closeTo(drawing.headRadius, AXIS_HEAD_RADIUS * A, "head radius");
  });

  it("shortens the head rather than let it swallow the arrow", () => {
    // A d-glide slides by a quarter of a diagonal, which is shorter than the
    // head that would mark it: a head sized from the cell alone would leave an
    // arrow that was all point and no shaft.
    const short = A / 8.0;
    const {drawing} = drawingFor([0.0, 0.0, short], "glide");
    assert.ok(drawing !== null);
    closeTo(drawing.headLength, GLIDE_HEAD_SHARE * short, "head length");
    closeTo(
      drawing.headRadius,
      (AXIS_HEAD_RADIUS / AXIS_HEAD_LENGTH) * GLIDE_HEAD_SHARE * short,
      "head radius",
    );
    const [tail, tip] = drawing.glide!;
    assert.ok(
      drawing.headLength < Math.hypot(tip[0] - tail[0], tip[1] - tail[1]),
      "there is a shaft",
    );
  });

  it("draws no arrow for a mirror, which slides the crystal nowhere", () => {
    const {drawing} = drawingFor([A, 0.0, 0.0], "mirror");
    assert.ok(drawing !== null);
    assert.equal(drawing.glide, null);
    closeTo(drawing.headLength, 0.0, "head length");
  });
});
