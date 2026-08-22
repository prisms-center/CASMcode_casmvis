// Fixed cases for the view axes math.
//
// Every expected value here is worked out by hand from the definitions, not
// captured from a run of the code, so these hold whatever the implementation
// does. The companion `viewAxes.reference.test.ts` checks the same code
// against the Bokeh prim view's own, over a wide sweep of input; this file is
// what says what the answers should be in the first place.
//
// The lattice used throughout is hexagonal, a = 3 and c = 5, so that
// Miller-Bravais indices mean something:
//
//     a1 = ( 3,      0,      0)
//     a2 = (-1.5,  3sqrt(3)/2, 0)
//     c  = ( 0,      0,      5)

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {ViewAxes, ViewAxesMode, ViewAxesOrder} from "./viewAxes.ts";
import {
  MAX_INDEX_LIMIT,
  VIEW_AXES_MODE_CELL,
  VIEW_AXES_MODE_LABELS,
  VIEW_AXES_ORDERS,
  fromCartesian,
  fromMillerBravais,
  integerDirections,
  invert,
  latticeMatrix,
  makeViewAxes,
  modeSize,
  nearestIntegerDirection,
  ROTATION_ANGLE_DEFAULT,
  ROTATION_ANGLE_MAX,
  ROTATION_ANGLE_MIN,
  clampRotationAngle,
  rotateViewAxes,
  rotateViewAxesAbout,
  scaleToIntIfPossible,
  toCartesian,
  toMillerBravais,
} from "./viewAxes.ts";

const SQRT3_HALF = Math.sqrt(3) / 2;

// Rows a, b, c, as the prim geometry payload holds them.
const HEX_ROWS = [
  [3.0, 0.0, 0.0],
  [-1.5, 3.0 * SQRT3_HALF, 0.0],
  [0.0, 0.0, 5.0],
];
const HEX = latticeMatrix(HEX_ROWS);
const HEX_INV = invert(HEX)!;

const TOL = 1e-12;

function assertClose(actual: number[], expected: number[], tol = TOL) {
  assert.equal(actual.length, expected.length, `length of ${actual}`);
  for (let i = 0; i < expected.length; i++) {
    assert.ok(
      Math.abs(actual[i] - expected[i]) < tol,
      `component ${i}: ${actual[i]} != ${expected[i]}`,
    );
  }
}

function dot(u: number[], v: number[]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function cross(u: number[], v: number[]): number[] {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}

describe("the lattice matrix", () => {
  it("holds the lattice vectors as columns, given them as rows", () => {
    // Column 0 is a, so the matrix times (1, 0, 0) is a.
    assertClose(toCartesian([1, 0, 0], "frac_prim", HEX), [3, 0, 0]);
    assertClose(toCartesian([0, 1, 0], "frac_prim", HEX), [-1.5, 3 * SQRT3_HALF, 0]);
    assertClose(toCartesian([0, 0, 1], "frac_prim", HEX), [0, 0, 5]);
  });

  it("inverts", () => {
    assertClose(fromCartesian([3, 0, 0], "frac_prim", HEX_INV), [1, 0, 0], 1e-12);
    assertClose(fromCartesian([0, 0, 5], "frac_prim", HEX_INV), [0, 0, 1], 1e-12);
    // A general direction, there and back.
    const frac = [0.3, -1.7, 2.2];
    const cart = toCartesian(frac, "frac_prim", HEX);
    assertClose(fromCartesian(cart, "frac_prim", HEX_INV), frac, 1e-12);
  });

  it("reports no inverse for a degenerate lattice", () => {
    assert.equal(
      invert(
        latticeMatrix([
          [1, 0, 0],
          [2, 0, 0],
          [0, 0, 1],
        ]),
      ),
      null,
    );
  });
});

describe("Miller-Bravais directions", () => {
  it("takes four indices", () => {
    assert.equal(modeSize("miller_bravais"), 4);
    assert.equal(modeSize("frac_prim"), 3);
    assert.equal(modeSize("cart"), 3);
  });

  it("converts to three indices by u = U - T, v = V - T, w = W", () => {
    assertClose(fromMillerBravais([2, -1, -1, 0]), [3, 0, 0]);
    assertClose(fromMillerBravais([1, 1, -2, 0]), [3, 3, 0]);
    assertClose(fromMillerBravais([0, 0, 0, 1]), [0, 0, 1]);
  });

  it("converts back by U = (2u - v)/3, V = (2v - u)/3, T = -(U + V)", () => {
    assertClose(toMillerBravais([3, 0, 0]), [2, -1, -1, 0]);
    assertClose(toMillerBravais([3, 3, 0]), [1, 1, -2, 0]);
    // a2 alone, the direction whose four index form is not obvious.
    assertClose(toMillerBravais([0, 1, 0]), [-1 / 3, 2 / 3, -1 / 3, 0]);
  });

  it("keeps the three in-plane indices summing to zero", () => {
    for (const uvw of [
      [1, 0, 0],
      [0, 1, 0],
      [2, -1, 3],
      [-1.5, 0.25, 0],
    ]) {
      const [U, V, T] = toMillerBravais(uvw);
      assert.ok(Math.abs(U + V + T) < TOL, `U + V + T = ${U + V + T}`);
    }
  });

  it("puts [2 -1 -1 0] along a1 and [0 0 0 1] along c", () => {
    assertClose(toCartesian([2, -1, -1, 0], "miller_bravais", HEX), [9, 0, 0]);
    assertClose(toCartesian([0, 0, 0, 1], "miller_bravais", HEX), [0, 0, 5]);
    // [1 1 -2 0] is 3a1 + 3a2, at 60 degrees to a1 and of length 9.
    assertClose(toCartesian([1, 1, -2, 0], "miller_bravais", HEX), [
      4.5,
      9 * SQRT3_HALF,
      0,
    ]);
  });

  it("round trips a Cartesian direction", () => {
    const cart = toCartesian([1, 0, -1, 2], "miller_bravais", HEX);
    assertClose(
      fromCartesian(cart, "miller_bravais", HEX_INV),
      [1, 0, -1, 2],
      1e-12,
    );
  });
});

describe("the cell a mode is read against", () => {
  // U = P T, for T = [[2, 1, 0], [0, 1, 0], [0, 0, 1]] by columns: a cell two
  // prim cells long along a1 and sheared, so that its second vector is a1 + a2
  // and lies along no vector of the prim.
  const UNIT_ROWS = [
    [6.0, 0.0, 0.0],
    [1.5, 3.0 * SQRT3_HALF, 0.0],
    [0.0, 0.0, 5.0],
  ];
  const UNIT = latticeMatrix(UNIT_ROWS);
  const UNIT_INV = invert(UNIT)!;

  // S = U m for m = 2, the supercell the multiplier makes of that cell.
  const SUPER = latticeMatrix(UNIT_ROWS.map((v) => v.map((x) => 2 * x)));
  const SUPER_INV = invert(SUPER)!;

  // a1 + a2, which is the unit cell's second vector.
  const A1_PLUS_A2 = [1.5, 3.0 * SQRT3_HALF, 0.0];

  it("names a cell for every mode", () => {
    assert.deepEqual(VIEW_AXES_MODE_CELL, {
      frac_prim: "prim",
      frac_unit: "unit",
      frac_supercell: "supercell",
      // Neither of these reads an index against a cell of the settings:
      // Cartesian needs no lattice, and Miller-Bravais indices are the prim's.
      cart: "prim",
      miller_bravais: "prim",
    });
    assert.deepEqual(
      Object.keys(VIEW_AXES_MODE_CELL).sort(),
      Object.keys(VIEW_AXES_MODE_LABELS).sort(),
    );
  });

  it("takes three indices in each of the fractional modes", () => {
    assert.equal(modeSize("frac_prim"), 3);
    assert.equal(modeSize("frac_unit"), 3);
    assert.equal(modeSize("frac_supercell"), 3);
  });

  it("reads the same indices as different directions in different cells", () => {
    // [0 1 0] is the second vector of whichever cell is handed in: a2 in the
    // prim, a1 + a2 in the unit cell, which do not even point the same way.
    assertClose(toCartesian([0, 1, 0], "frac_prim", HEX), [-1.5, 3 * SQRT3_HALF, 0]);
    assertClose(toCartesian([0, 1, 0], "frac_unit", UNIT), A1_PLUS_A2);
    // The supercell is that cell doubled, so the same indices are twice as far
    // along -- the same direction, which is all a view axis is.
    assertClose(toCartesian([0, 1, 0], "frac_supercell", SUPER), [
      2 * A1_PLUS_A2[0],
      2 * A1_PLUS_A2[1],
      0,
    ]);
  });

  it("reads one direction as different indices in different cells", () => {
    assertClose(fromCartesian(A1_PLUS_A2, "frac_prim", HEX_INV), [1, 1, 0]);
    assertClose(fromCartesian(A1_PLUS_A2, "frac_unit", UNIT_INV), [0, 1, 0]);
    assertClose(fromCartesian(A1_PLUS_A2, "frac_supercell", SUPER_INV), [0, 0.5, 0]);
  });

  it("searches for whole indices in the cell the mode names", () => {
    // [0 1 0] of the unit cell is a1 + a2, which has whole indices in the prim
    // as well; [0 0 1] of neither is anything but c.
    const inUnit = integerDirections("frac_unit", UNIT, 1);
    const along = (direction: number[]) =>
      inUnit.find((candidate) =>
        candidate.indices.every((x, i) => x === direction[i]),
      )!;
    const length = Math.hypot(A1_PLUS_A2[0], A1_PLUS_A2[1], 0);
    assertClose(
      along([0, 1, 0]).direction,
      A1_PLUS_A2.map((x) => x / length),
      1e-12,
    );
    assertClose(along([1, 0, 0]).direction, [1, 0, 0]);
  });
});

describe("building view axes", () => {
  it("matches the first axis exactly, normalized", () => {
    const {axes} = makeViewAxes([2, 0, 0], [0, 0, 1], "b1, b2");
    assertClose(axes!.b1, [1, 0, 0]);
  });

  it("keeps only the part of the second axis perpendicular to the first", () => {
    // b2 asked for at 45 degrees to b1; what is left of it is +z.
    const {axes} = makeViewAxes([1, 0, 0], [1, 0, 1], "b1, b2");
    assertClose(axes!.b1, [1, 0, 0]);
    assertClose(axes!.b2, [0, 0, 1]);
    assertClose(axes!.b3, [0, -1, 0]);
  });

  it("completes b3 = b1 x b2 when b1 and b2 are given", () => {
    const {axes} = makeViewAxes([1, 0, 0], [0, 0, 1], "b1, b2");
    assertClose(axes!.b1, [1, 0, 0]);
    assertClose(axes!.b2, [0, 0, 1]);
    assertClose(axes!.b3, [0, -1, 0]);
  });

  it("completes b2 = b3 x b1 when b3 and b1 are given", () => {
    const {axes} = makeViewAxes([0, 0, 1], [1, 0, 0], "b3, b1");
    assertClose(axes!.b3, [0, 0, 1]);
    assertClose(axes!.b1, [1, 0, 0]);
    assertClose(axes!.b2, [0, 1, 0]);
  });

  it("completes b1 = b2 x b3 when b2 and b3 are given", () => {
    const {axes} = makeViewAxes([0, 1, 0], [0, 0, 1], "b2, b3");
    assertClose(axes!.b2, [0, 1, 0]);
    assertClose(axes!.b3, [0, 0, 1]);
    assertClose(axes!.b1, [1, 0, 0]);
  });

  it("is right-handed and orthonormal for every order", () => {
    // Two directions with nothing special about them, so that any order can
    // take them and none of the axes come out along a coordinate direction.
    const first: [number, number, number] = [1, 2, 3];
    const second: [number, number, number] = [-2, 1, 0.5];

    for (const order of Object.keys(VIEW_AXES_ORDERS) as ViewAxesOrder[]) {
      const {axes, error} = makeViewAxes(first, second, order);
      assert.equal(error, null, `${order}: ${error}`);
      const {b1, b2, b3} = axes!;

      for (const [name, b] of [["b1", b1], ["b2", b2], ["b3", b3]] as const) {
        assert.ok(
          Math.abs(Math.hypot(...b) - 1) < 1e-12,
          `${order}: ${name} is not a unit vector`,
        );
      }
      assert.ok(Math.abs(dot(b1, b2)) < 1e-12, `${order}: b1 . b2`);
      assert.ok(Math.abs(dot(b1, b3)) < 1e-12, `${order}: b1 . b3`);
      assert.ok(Math.abs(dot(b2, b3)) < 1e-12, `${order}: b2 . b3`);
      // Right-handed: b1 = b2 x b3, which is what the view relies on to get
      // the horizontal from the up and out-of-screen directions it is given.
      assertClose(cross(b2, b3), b1, 1e-12);
    }
  });

  it("puts the axis named first where it was asked for, in every order", () => {
    const first: [number, number, number] = [1, 2, 3];
    const second: [number, number, number] = [-2, 1, 0.5];
    const length = Math.hypot(...first);
    const expected = first.map((x) => x / length);

    for (const order of Object.keys(VIEW_AXES_ORDERS) as ViewAxesOrder[]) {
      const {axes} = makeViewAxes(first, second, order);
      const byAxis = [axes!.b1, axes!.b2, axes!.b3];
      const named = VIEW_AXES_ORDERS[order][0];
      assertClose(byAxis[named - 1], expected, 1e-12);
    }
  });

  it("refuses a first axis of zero length, naming it", () => {
    const {axes, error} = makeViewAxes([0, 0, 0], [0, 0, 1], "b1, b2");
    assert.equal(axes, null);
    assert.match(error!, /b1/);

    // The name follows the order, not the position.
    assert.match(makeViewAxes([0, 0, 0], [1, 0, 0], "b3, b1").error!, /b3/);
    assert.match(makeViewAxes([0, 0, 0], [1, 0, 0], "b2, b3").error!, /b2/);
  });

  it("refuses a second axis that is zero or parallel to the first", () => {
    for (const second of [
      [0, 0, 0],
      [2, 0, 0],
      [-3, 0, 0],
    ] as [number, number, number][]) {
      const {axes, error} = makeViewAxes([1, 0, 0], second, "b1, b2");
      assert.equal(axes, null, `second = ${second}`);
      assert.match(error!, /b2/);
    }
  });

  it("takes input in any mode, for the same axes", () => {
    // c and a1 of the hexagonal lattice, said every way there is. The
    // fractional modes differ only in which cell's lattice is handed in --
    // here HEX for all three, so the same indices are the same direction. The
    // test below is the one that gives them different cells.
    const given: Record<ViewAxesMode, [number[], number[]]> = {
      cart: [
        [0, 0, 5],
        [3, 0, 0],
      ],
      frac_prim: [
        [0, 0, 1],
        [1, 0, 0],
      ],
      frac_unit: [
        [0, 0, 1],
        [1, 0, 0],
      ],
      frac_supercell: [
        [0, 0, 1],
        [1, 0, 0],
      ],
      miller_bravais: [
        [0, 0, 0, 1],
        [2, -1, -1, 0],
      ],
    };

    for (const mode of Object.keys(given) as ViewAxesMode[]) {
      const [first, second] = given[mode];
      const {axes} = makeViewAxes(
        toCartesian(first, mode, HEX),
        toCartesian(second, mode, HEX),
        "b3, b1",
      );
      assertClose(axes!.b3, [0, 0, 1], 1e-12);
      assertClose(axes!.b1, [1, 0, 0], 1e-12);
      assertClose(axes!.b2, [0, 1, 0], 1e-12);
    }
  });
});

describe("scaling a direction to whole indices", () => {
  it("reduces a normalized direction to its indices", () => {
    const third = 1 / Math.sqrt(3);
    assertClose(scaleToIntIfPossible([third, third, third]), [1, 1, 1]);

    const length = Math.hypot(2, 1, 3);
    assertClose(
      scaleToIntIfPossible([-2 / length, 1 / length, 3 / length]),
      [-2, 1, 3],
    );
  });

  it("leaves whole indices alone", () => {
    assertClose(scaleToIntIfPossible([1, 0, 0]), [1, 0, 0]);
    assertClose(scaleToIntIfPossible([0, 0, -1]), [0, 0, -1]);
  });

  it("scales four indices as readily as three", () => {
    const length = Math.hypot(3, 0, 0);
    assertClose(
      scaleToIntIfPossible([2 / length, -1 / length, -1 / length, 0]),
      [2, -1, -1, 0],
    );
  });

  it("gives back a direction it cannot reduce, unchanged", () => {
    // No small whole multiple of these exists, so the cutoff turns it away.
    const awkward = [1, 0.3712345, 0.1119];
    assert.deepEqual(scaleToIntIfPossible(awkward), awkward);
  });

  it("gives back the zero vector, rather than dividing by its length", () => {
    assert.deepEqual(scaleToIntIfPossible([0, 0, 0]), [0, 0, 0]);
  });

  it("honors the cutoff", () => {
    // [1 2 20] needs an index above the default cutoff of 10.
    const length = Math.hypot(1, 2, 20);
    const direction = [1 / length, 2 / length, 20 / length];
    assert.deepEqual(scaleToIntIfPossible(direction), direction);
    assertClose(scaleToIntIfPossible(direction, 50), [1, 2, 20]);
  });
});

describe("directions with whole indices", () => {
  // Simple cubic, so that fractional indices and Cartesian directions agree
  // up to the lattice parameter and the expected answers are plain.
  const CUBIC = latticeMatrix([
    [4, 0, 0],
    [0, 4, 0],
    [0, 0, 4],
  ]);

  it("leaves out the zero direction and any with a common factor", () => {
    const directions = integerDirections("frac_prim", CUBIC, 2);
    const indices = directions.map((d) => d.indices.join(" "));

    assert.ok(!indices.includes("0 0 0"));
    assert.ok(indices.includes("1 1 0"));
    assert.ok(!indices.includes("2 2 0"), "[2 2 0] is [1 1 0] said twice");
    assert.ok(indices.includes("2 1 0"), "[2 1 0] has no common factor");
    assert.ok(indices.includes("-1 0 0"), "both senses of a direction");
    // No duplicates.
    assert.equal(new Set(indices).size, indices.length);
  });

  it("counts the redundant Miller-Bravais index against the limit", () => {
    const directions = integerDirections("miller_bravais", HEX, 1);
    const indices = directions.map((d) => d.indices.join(" "));

    // T = -(U + V) is 2 for [1 1 T 0], which is over a limit of 1.
    assert.ok(!indices.includes("1 1 -2 0"));
    assert.ok(indices.includes("1 0 -1 0"));
    assert.ok(indices.includes("0 0 0 1"));
    for (const {indices: uvtw} of directions) {
      assert.equal(uvtw.length, 4);
      assert.ok(Math.abs(uvtw[0] + uvtw[1] + uvtw[2]) < TOL, uvtw.join(" "));
      assert.ok(Math.max(...uvtw.map(Math.abs)) <= 1, uvtw.join(" "));
    }
  });

  it("normalizes each direction", () => {
    for (const {direction} of integerDirections("frac_prim", HEX, 3)) {
      assert.ok(Math.abs(Math.hypot(...direction) - 1) < 1e-12);
    }
  });

  it("clamps the index limit rather than enumerating forever", () => {
    assert.deepEqual(
      integerDirections("frac_prim", CUBIC, 0).length,
      integerDirections("frac_prim", CUBIC, 1).length,
    );
    assert.deepEqual(
      integerDirections("frac_prim", CUBIC, 1000).length,
      integerDirections("frac_prim", CUBIC, MAX_INDEX_LIMIT).length,
    );
  });
});

describe("the nearest direction with whole indices", () => {
  const CUBIC = latticeMatrix([
    [4, 0, 0],
    [0, 4, 0],
    [0, 0, 4],
  ]);

  it("finds a direction it is given exactly, at no angle from it", () => {
    const candidates = integerDirections("frac_prim", CUBIC, 6);
    const third = 1 / Math.sqrt(3);
    const nearest = nearestIntegerDirection([third, third, third], candidates)!;

    assert.deepEqual(nearest.indices, [1, 1, 1]);
    assert.ok(nearest.angle < 1e-9, `angle ${nearest.angle}`);
  });

  it("reports the indices without a common factor", () => {
    const candidates = integerDirections("frac_prim", CUBIC, 6);
    // [2 2 0] as a direction; [1 1 0] as indices.
    const nearest = nearestIntegerDirection([2, 2, 0], candidates)!;
    assert.deepEqual(nearest.indices, [1, 1, 0]);
  });

  it("keeps the sense of the direction, not just its axis", () => {
    const candidates = integerDirections("frac_prim", CUBIC, 6);
    assert.deepEqual(
      nearestIntegerDirection([-1, 0, 0], candidates)!.indices,
      [-1, 0, 0],
    );
  });

  it("comes back with the angle it had to move", () => {
    const candidates = integerDirections("frac_prim", CUBIC, 6);
    // 10 degrees off [1 0 0], in the x-y plane, is nearer [1 0 0] than any
    // other direction: the next one round is [6 1 0], at 9.46 degrees.
    const radians = (10 * Math.PI) / 180;
    const nearest = nearestIntegerDirection(
      [Math.cos(radians), Math.sin(radians), 0],
      candidates,
    )!;
    assert.deepEqual(nearest.indices, [6, 1, 0]);
    assert.ok(
      Math.abs(nearest.angle - (10 - 9.462322208)) < 1e-6,
      `angle ${nearest.angle}`,
    );
  });

  it("is held to the index limit it was given", () => {
    const target = [5, 1, 0];
    assert.deepEqual(
      nearestIntegerDirection(target, integerDirections("frac_prim", CUBIC, 6))!
        .indices,
      [5, 1, 0],
    );
    // Out of reach at a limit of 3, so the nearest within it wins.
    assert.deepEqual(
      nearestIntegerDirection(target, integerDirections("frac_prim", CUBIC, 3))!
        .indices,
      [3, 1, 0],
    );
  });

  it("searches the coordinates it was given", () => {
    // +x of the hexagonal lattice is a1, which is [2 -1 -1 0] in four
    // indices and [1 0 0] in three.
    assert.deepEqual(
      nearestIntegerDirection(
        [1, 0, 0],
        integerDirections("miller_bravais", HEX, 6),
      )!.indices,
      [2, -1, -1, 0],
    );
    assert.deepEqual(
      nearestIntegerDirection([1, 0, 0], integerDirections("frac_prim", HEX, 6))!
        .indices,
      [1, 0, 0],
    );
    assert.deepEqual(
      nearestIntegerDirection(
        [0, 0, 1],
        integerDirections("miller_bravais", HEX, 6),
      )!.indices,
      [0, 0, 0, 1],
    );
  });

  it("skips candidates parallel to a direction already taken", () => {
    const candidates = integerDirections("frac_prim", CUBIC, 6);
    // Asked for [1 0 0] again, with [1 0 0] already spoken for: the nearest
    // usable direction is the next one round, which is not parallel to it.
    const nearest = nearestIntegerDirection([1, 0, 0], candidates, [1, 0, 0])!;
    assert.notDeepEqual(nearest.indices, [1, 0, 0]);
    assert.notDeepEqual(nearest.indices, [-1, 0, 0]);
    assert.ok(nearest.angle > 0);
  });

  it("has nothing to say about a direction of zero length", () => {
    assert.equal(
      nearestIntegerDirection([0, 0, 0], integerDirections("frac_prim", CUBIC, 6)),
      null,
    );
  });
});

describe("turning the view axes", () => {
  // The view as it starts: looking along -x_2 with +x_3 up, so +x_1 is to the
  // right. b3 points out of the screen, at the viewer.
  const START: ViewAxes = {
    b1: [1, 0, 0],
    b2: [0, 0, 1],
    b3: [0, -1, 0],
  };

  it("leaves the axis it turns about where it is", () => {
    for (const about of [1, 2, 3]) {
      const turned = rotateViewAxes(START, about, 37);
      const byAxis = [turned.b1, turned.b2, turned.b3];
      const before = [START.b1, START.b2, START.b3];
      assertClose(byAxis[about - 1], before[about - 1], 1e-12);
    }
  });

  it("carries b1 toward b2 for a positive turn about b3", () => {
    const turned = rotateViewAxes(START, 3, 90);
    assertClose(turned.b1, START.b2, 1e-12);
    // b2 goes on to where -b1 was.
    assertClose(turned.b2, START.b1.map((x) => -x), 1e-12);
  });

  it("carries b2 toward b3 about b1, and b3 toward b1 about b2", () => {
    const aboutB1 = rotateViewAxes(START, 1, 90);
    assertClose(aboutB1.b2, START.b3, 1e-12);

    const aboutB2 = rotateViewAxes(START, 2, 90);
    assertClose(aboutB2.b3, START.b1, 1e-12);
  });

  it("turns by the angle it is given", () => {
    const turned = rotateViewAxes(START, 3, 30);
    // b1 is 30 degrees along the way from b1 to b2.
    const cos = Math.cos((30 * Math.PI) / 180);
    const sin = Math.sin((30 * Math.PI) / 180);
    assertClose(
      turned.b1,
      START.b1.map((x, d) => cos * x + sin * START.b2[d]),
      1e-12,
    );
  });

  it("comes back when turned the other way, and after a full turn", () => {
    for (const about of [1, 2, 3]) {
      const there = rotateViewAxes(START, about, 23.5);
      const back = rotateViewAxes(there, about, -23.5);
      assertClose(back.b1, START.b1, 1e-12);
      assertClose(back.b2, START.b2, 1e-12);
      assertClose(back.b3, START.b3, 1e-12);

      const round = rotateViewAxes(START, about, 360);
      assertClose(round.b1, START.b1, 1e-12);
      assertClose(round.b2, START.b2, 1e-12);
      assertClose(round.b3, START.b3, 1e-12);
    }
  });

  it("keeps the axes orthonormal and right-handed", () => {
    // From axes that are not along the coordinate directions, so that a lost
    // term would show.
    const {axes} = makeViewAxes([1, 2, 3], [-2, 1, 0.5], "b1, b2");
    let turning = axes!;
    for (const about of [3, 1, 2, 3]) {
      turning = rotateViewAxes(turning, about, 17.5);
      const {b1, b2, b3} = turning;
      for (const b of [b1, b2, b3]) {
        assert.ok(Math.abs(Math.hypot(...b) - 1) < 1e-12);
      }
      assert.ok(Math.abs(dot(b1, b2)) < 1e-12);
      assert.ok(Math.abs(dot(b1, b3)) < 1e-12);
      assert.ok(Math.abs(dot(b2, b3)) < 1e-12);
      assertClose(cross(b2, b3), b1, 1e-12);
    }
  });
});

describe("turning the view about any direction", () => {
  const START: ViewAxes = {
    b1: [1, 0, 0],
    b2: [0, 0, 1],
    b3: [0, -1, 0],
  };

  it("is the turn about a view axis, when that is the direction given", () => {
    const byAxis = [START.b1, START.b2, START.b3];
    for (const about of [1, 2, 3]) {
      for (const angle of [10, -37.5, 90, 180]) {
        const named = rotateViewAxes(START, about, angle);
        const given = rotateViewAxesAbout(START, byAxis[about - 1], angle)!;
        assertClose(given.b1, named.b1);
        assertClose(given.b2, named.b2);
        assertClose(given.b3, named.b3);
      }
    }
  });

  it("takes the direction as it comes, however long it is", () => {
    // A lattice vector arrives with its own length, and that length says
    // nothing about the turn.
    const unit = rotateViewAxesAbout(START, [0, 0, 1], 30)!;
    const long = rotateViewAxesAbout(START, [0, 0, 7.25], 30)!;
    assertClose(long.b1, unit.b1);
    assertClose(long.b2, unit.b2);
    assertClose(long.b3, unit.b3);
  });

  it("turns right-handed about the direction, which stays where it is", () => {
    // A quarter turn about x_3 carries x_1 to x_2. b1 is along x_1 here, so it
    // ends up along x_2; b3, which is along -x_2, ends up along x_1.
    const turned = rotateViewAxesAbout(START, [0, 0, 1], 90)!;
    assertClose(turned.b1, [0, 1, 0]);
    assertClose(turned.b2, [0, 0, 1]);
    assertClose(turned.b3, [1, 0, 0]);
  });

  it("turns about a direction that is no axis of anything", () => {
    // The body diagonal: a third of a turn about it permutes the Cartesian
    // axes, so b1 along x_1 lands along x_2.
    const turned = rotateViewAxesAbout(START, [1, 1, 1], 120)!;
    assertClose(turned.b1, [0, 1, 0]);
    // b2 was along x_3 and goes on to x_1; b3 was along -x_2 and goes to -x_3.
    assertClose(turned.b2, [1, 0, 0]);
    assertClose(turned.b3, [0, 0, -1]);
  });

  it("keeps the axes orthonormal and right-handed", () => {
    let turning = makeViewAxes([1, 2, 3], [-2, 1, 0.5], "b1, b2").axes!;
    for (const about of [HEX_ROWS[0], HEX_ROWS[1], HEX_ROWS[2], [1, -2, 0.5]]) {
      turning = rotateViewAxesAbout(turning, about, 17.5)!;
      const {b1, b2, b3} = turning;
      for (const b of [b1, b2, b3]) {
        assert.ok(Math.abs(Math.hypot(...b) - 1) < TOL);
      }
      assert.ok(Math.abs(dot(b1, b2)) < TOL);
      assert.ok(Math.abs(dot(b1, b3)) < TOL);
      assert.ok(Math.abs(dot(b2, b3)) < TOL);
      assertClose(cross(b2, b3), b1);
    }
  });

  it("comes back when turned the other way", () => {
    const there = rotateViewAxesAbout(START, HEX_ROWS[1], 23.5)!;
    const back = rotateViewAxesAbout(there, HEX_ROWS[1], -23.5)!;
    assertClose(back.b1, START.b1);
    assertClose(back.b2, START.b2);
    assertClose(back.b3, START.b3);
  });

  it("has nothing to turn about for a direction that names none", () => {
    assert.equal(rotateViewAxesAbout(START, [0, 0, 0], 10), null);
    assert.equal(rotateViewAxesAbout(START, [1, Number.NaN, 0], 10), null);
    assert.equal(rotateViewAxesAbout(START, [1, 0], 10), null);
  });
});

describe("how far one press turns the view", () => {
  it("keeps a hundredth of a degree, and rounds past that", () => {
    assert.equal(clampRotationAngle(0.01), 0.01);
    assert.equal(clampRotationAngle(12.345), 12.35);
    assert.equal(clampRotationAngle(10), 10);
  });

  it("clamps to the floor rather than allowing no turn at all", () => {
    assert.equal(clampRotationAngle(0), ROTATION_ANGLE_MIN);
    assert.equal(clampRotationAngle(0.004), ROTATION_ANGLE_MIN);
  });

  it("reads a turn the other way as a turn: which way is the press's", () => {
    assert.equal(clampRotationAngle(-15), 15);
  });

  it("stops at a whole turn", () => {
    assert.equal(clampRotationAngle(1000), ROTATION_ANGLE_MAX);
  });

  it("falls back on a number that is not one", () => {
    assert.equal(clampRotationAngle(Number.NaN), ROTATION_ANGLE_DEFAULT);
    assert.equal(clampRotationAngle(Number.POSITIVE_INFINITY), ROTATION_ANGLE_DEFAULT);
  });

  it("steps by a degree from a value that is no whole number of them", () => {
    assert.equal(clampRotationAngle(12.34 + 1), 13.34);
  });
});

describe("the axes to set", () => {
  it("names two of the three, in the order they are decided", () => {
    for (const [order, priority] of Object.entries(VIEW_AXES_ORDERS)) {
      const named = order.split(", ").map((name) => Number(name.slice(1)));
      assert.deepEqual(priority.slice(0, 2), named, order);
      // The third is the one left over.
      assert.deepEqual([...priority].sort(), [1, 2, 3], order);
    }
  });
});
