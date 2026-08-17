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
  AXIS_OVERHANG,
  axisDrawing,
  axisSegment,
  axisShadow,
  cellScale,
  inversionPoint,
  operationAxis,
  pointsShadow,
  spanSegment,
} from "./symmetryElements.ts";
import type {SymmetryAxis} from "./symmetryElements.ts";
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
