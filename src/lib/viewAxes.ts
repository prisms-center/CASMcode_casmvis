// Setting the view axes of a 3-D view exactly, from crystallographic input.
//
// The view axes are b1, b2, b3: b1 runs to the right on screen, b2 up, and b3
// out of the screen toward the viewer. They are orthonormal and right-handed,
// so b1 = b2 x b3.
//
// The react counterpart of the Bokeh prim view's "Projection Axes" controls
// (`ProjectionAxesInput` and `ViewControl.set_projection_view_axes` in
// casm.project.plot). Two of the three axes are given, in whichever order and
// coordinates are convenient: the first is matched exactly, the second is made
// orthogonal to it, and the third completes the set. The view can also be
// turned a step at a time about its own axes, as it can there.
//
// Beyond that view: fractional indices can be given in the unit cell or the
// supercell of the settings as well as in the prim, which the Bokeh view, of
// the prim alone, has no counterpart for.

// Coordinates a view axis can be given in.
//
// Fractional and Miller-Bravais are directions in a lattice, so they follow
// the crystal: [1 0 0] is that lattice's a axis whatever shape the cell is.
// Cartesian is the frame the structure is drawn in.
//
// Fractions of which cell is the caller's to say: the prim's P, the unit cell
// U, or the supercell S -- the same three the hover readout gives a site's
// coordinate in. See `VIEW_AXES_MODE_CELL`.
export type ViewAxesMode =
  | "frac_prim"
  | "frac_unit"
  | "frac_supercell"
  | "cart"
  | "miller_bravais";

export const VIEW_AXES_MODE_LABELS: Record<ViewAxesMode, string> = {
  frac_prim: "Fractional (prim)",
  frac_unit: "Fractional (unit)",
  frac_supercell: "Fractional (supercell)",
  cart: "Cartesian",
  miller_bravais: "Miller-Bravais",
};

// Which cell a mode's numbers are fractions of.
//
// The arithmetic is the same for all three -- L times the indices -- so what
// tells them apart is only which lattice is handed to the functions below,
// and this says which that is. Cartesian does not use a lattice at all;
// Miller-Bravais indices are the prim's, being a way of writing directions in
// a hexagonal or trigonal *prim* lattice, so both name the prim here and the
// caller has one lattice to look up rather than a special case to remember.
export type ViewAxesCell = "prim" | "unit" | "supercell";

export const VIEW_AXES_MODE_CELL: Record<ViewAxesMode, ViewAxesCell> = {
  frac_prim: "prim",
  frac_unit: "unit",
  frac_supercell: "supercell",
  cart: "prim",
  miller_bravais: "prim",
};

// How many numbers an axis takes in each mode. Miller-Bravais is the four
// index form (U V T W), for hexagonal and trigonal lattices, where the three
// coplanar indices make the symmetry between them plain -- at the cost of one
// redundant number, since T = -(U + V).
export function modeSize(mode: ViewAxesMode): number {
  return mode === "miller_bravais" ? 4 : 3;
}

// Which two axes are set, and in which order. The first named is matched
// exactly, the second is made orthogonal to it, and the third -- the one not
// named -- is whatever completes a right-handed set.
//
// Given as the axis numbers in the order they are decided, so "b3, b1" is
// [3, 1, 2]: look down b3 from a chosen direction, put b1 as near as it can be
// to what was asked for, and let b2 fall where it must.
export type ViewAxesOrder = "b1, b2" | "b1, b3" | "b3, b1" | "b3, b2" | "b2, b1" | "b2, b3";

export const VIEW_AXES_ORDERS: Record<ViewAxesOrder, [number, number, number]> = {
  "b1, b2": [1, 2, 3],
  "b1, b3": [1, 3, 2],
  "b3, b1": [3, 1, 2],
  "b3, b2": [3, 2, 1],
  "b2, b1": [2, 1, 3],
  "b2, b3": [2, 3, 1],
};

// A set of view axes, in Cartesian coordinates: right, up, and out of the
// screen.
export interface ViewAxes {
  b1: [number, number, number];
  b2: [number, number, number];
  b3: [number, number, number];
}

// The lattice as a column vector matrix: the columns are a, b, c, so `L`
// times a fractional coordinate is a Cartesian one.
//
// `lattice_vectors` from the prim geometry holds a, b, c as rows, hence the
// transpose; the unit cell's and the supercell's vectors are given the same
// way, so any of the three cells reaches its lattice through here.
export type Matrix3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];

export function latticeMatrix(latticeVectors: number[][]): Matrix3 {
  return [
    [latticeVectors[0][0], latticeVectors[1][0], latticeVectors[2][0]],
    [latticeVectors[0][1], latticeVectors[1][1], latticeVectors[2][1]],
    [latticeVectors[0][2], latticeVectors[1][2], latticeVectors[2][2]],
  ];
}

function apply(M: Matrix3, v: number[]): [number, number, number] {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}

// Written out rather than taken from a library: three by three is small
// enough that the cofactors are shorter than the general case, and this is the
// only inverse the view needs.
export function invert(M: Matrix3): Matrix3 | null {
  const c00 = M[1][1] * M[2][2] - M[1][2] * M[2][1];
  const c01 = M[1][2] * M[2][0] - M[1][0] * M[2][2];
  const c02 = M[1][0] * M[2][1] - M[1][1] * M[2][0];
  const det = M[0][0] * c00 + M[0][1] * c01 + M[0][2] * c02;
  if (det === 0 || !Number.isFinite(det)) {
    return null;
  }
  return [
    [c00 / det, (M[0][2] * M[2][1] - M[0][1] * M[2][2]) / det, (M[0][1] * M[1][2] - M[0][2] * M[1][1]) / det],
    [c01 / det, (M[0][0] * M[2][2] - M[0][2] * M[2][0]) / det, (M[0][2] * M[1][0] - M[0][0] * M[1][2]) / det],
    [c02 / det, (M[0][1] * M[2][0] - M[0][0] * M[2][1]) / det, (M[0][0] * M[1][1] - M[0][1] * M[1][0]) / det],
  ];
}

// (U V T W) -> (u v w). T is redundant, and dropping it is a shear: the two
// in-plane indices are measured from different axes in the two conventions.
export function fromMillerBravais(uvtw: number[]): [number, number, number] {
  const [U, V, T, W] = uvtw;
  return [U - T, V - T, W];
}

// (u v w) -> (U V T W).
export function toMillerBravais(uvw: number[]): [number, number, number, number] {
  const [u, v, w] = uvw;
  const U = (2 * u - v) / 3;
  const V = (2 * v - u) / 3;
  return [U, V, -(U + V), w];
}

// A view axis as given, in Cartesian coordinates.
//
// `L` is the lattice of the cell the mode names -- `VIEW_AXES_MODE_CELL[mode]`
// -- so a direction in the unit cell is this same call against U.
export function toCartesian(
  v: number[],
  mode: ViewAxesMode,
  L: Matrix3,
): [number, number, number] {
  if (mode === "cart") {
    return [v[0], v[1], v[2]];
  }
  if (mode === "miller_bravais") {
    return apply(L, fromMillerBravais(v));
  }
  return apply(L, v);
}

// A Cartesian view axis in the coordinates it is being shown in. The inverse
// of `toCartesian`, against the same lattice, so a length four result in
// Miller-Bravais mode.
export function fromCartesian(
  v: number[],
  mode: ViewAxesMode,
  L_inv: Matrix3,
): number[] {
  if (mode === "cart") {
    return [v[0], v[1], v[2]];
  }
  const frac = apply(L_inv, v);
  return mode === "miller_bravais" ? toMillerBravais(frac) : frac;
}

function almostInt(value: number, tol = 1e-5): boolean {
  return Math.abs(value - Math.round(value)) < tol;
}

// The direction scaled so its indices come out whole, where that can be done
// without any of them exceeding `cutoff`; otherwise the direction unchanged.
//
// A view axis is stored normalized, which makes for an unreadable set of
// indices: what a crystallographer wants to see of [0.577 0.577 0.577] is
// [1 1 1]. Ported from `scale_to_int_if_possible` in casm.project.plot, with
// an iteration cap added -- the loop is only bounded by the cutoff, and a hung
// browser tab is worse than an unscaled direction.
export function scaleToIntIfPossible(v: number[], cutoff = 10): number[] {
  const largest = Math.max(...v.map((x) => Math.abs(x)));
  if (largest === 0 || !Number.isFinite(largest)) {
    return v;
  }
  let scaled = v.map((x) => x / largest);

  for (let iteration = 0; iteration < 100; iteration++) {
    let fractions = false;
    // By index, and reading `scaled` afresh each time: a division below
    // rewrites every element, and the next element to be tested is the one
    // that division left behind.
    for (let i = 0; i < scaled.length; i++) {
      if (!almostInt(scaled[i])) {
        // Divide through by the fractional part, which turns this element
        // into a whole number and may leave others fractional.
        const magnitude = Math.abs(scaled[i]);
        const part = magnitude - Math.floor(magnitude);
        if (part === 0) {
          return v;
        }
        scaled = scaled.map((y) => y / part);
        fractions = true;
      }
    }
    if (scaled.some((x) => Math.abs(x) > cutoff)) {
      return v;
    }
    if (!fractions) {
      return scaled.map((x) => Math.round(x));
    }
  }
  return v;
}

// Largest and smallest index the "nearby axes" search will consider, and
// where it starts. Six reaches directions like [3 2 1] while keeping the
// search to a few thousand candidates.
export const MAX_INDEX_DEFAULT = 6;
export const MAX_INDEX_MIN = 1;
export const MAX_INDEX_LIMIT = 20;

// A direction whose indices are whole numbers, with no common factor.
export interface IntegerDirection {
  // In the coordinates the search was run in: three indices, or four for
  // Miller-Bravais.
  indices: number[];

  // The same direction in Cartesian coordinates, normalized.
  direction: [number, number, number];
}

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b > 0) {
    [a, b] = [b, a % b];
  }
  return a;
}

// Every direction with whole indices no larger than `maxIndex`, in the given
// coordinates.
//
// Only directions with no common factor: [2 2 0] is [1 1 0] said twice, and
// the pair would only be a tie in any search over them.
//
// The Miller-Bravais set is not the fractional one written differently. Whole
// (U V T W) with T = -(U + V) is (u v w) = (2U + V, U + 2V, W), which is one
// in three of the whole (u v w) -- so a direction can have whole indices in
// one and thirds in the other, and the limit applies to whichever four or
// three indices are being read.
export function integerDirections(
  mode: ViewAxesMode,
  L: Matrix3,
  maxIndex: number,
): IntegerDirection[] {
  const limit = Math.max(
    MAX_INDEX_MIN,
    Math.min(Math.round(maxIndex), MAX_INDEX_LIMIT),
  );
  const directions: IntegerDirection[] = [];

  const add = (indices: number[]) => {
    if (indices.every((x) => x === 0)) {
      return;
    }
    if (indices.reduce(gcd, 0) !== 1) {
      return;
    }
    const cart = toCartesian(indices, mode, L);
    const length = norm(cart);
    if (length < 1e-10) {
      return;
    }
    directions.push({
      indices,
      direction: [cart[0] / length, cart[1] / length, cart[2] / length],
    });
  };

  for (let i = -limit; i <= limit; i++) {
    for (let j = -limit; j <= limit; j++) {
      for (let k = -limit; k <= limit; k++) {
        if (mode === "miller_bravais") {
          // The third in-plane index is fixed by the first two, and counts
          // against the limit like any other. Spelled out to keep negative
          // zero, which negating zero would give, out of the indices.
          const t = i + j === 0 ? 0 : -(i + j);
          if (Math.abs(t) > limit) {
            continue;
          }
          add([i, j, t, k]);
        } else {
          add([i, j, k]);
        }
      }
    }
  }
  return directions;
}

export interface NearestDirection extends IntegerDirection {
  // How far it is from the direction asked for, in degrees.
  angle: number;
}

// The direction among `candidates` that comes closest to `target`.
//
// Closest by angle, and by direction rather than by axis: a candidate and its
// negative are both in the set, and the one pointing the same way as `target`
// wins. `avoid` drops the candidates parallel to a direction already chosen,
// which cannot serve as a second view axis alongside it.
export function nearestIntegerDirection(
  target: number[],
  candidates: IntegerDirection[],
  avoid?: number[] | null,
): NearestDirection | null {
  const length = norm(target);
  if (length < 1e-10) {
    return null;
  }
  const unit = [target[0] / length, target[1] / length, target[2] / length];

  let best: IntegerDirection | null = null;
  let bestDot = -Infinity;

  for (const candidate of candidates) {
    if (avoid) {
      const parallel =
        candidate.direction[0] * avoid[0] +
        candidate.direction[1] * avoid[1] +
        candidate.direction[2] * avoid[2];
      const perpendicular = norm([
        candidate.direction[0] - parallel * avoid[0],
        candidate.direction[1] - parallel * avoid[1],
        candidate.direction[2] - parallel * avoid[2],
      ]);
      if (perpendicular < 1e-6) {
        continue;
      }
    }

    const dot =
      candidate.direction[0] * unit[0] +
      candidate.direction[1] * unit[1] +
      candidate.direction[2] * unit[2];
    if (dot > bestDot) {
      bestDot = dot;
      best = candidate;
    }
  }

  if (best === null) {
    return null;
  }
  return {
    ...best,
    angle: (Math.acos(Math.min(1, Math.max(-1, bestDot))) * 180) / Math.PI,
  };
}

function norm(v: number[]): number {
  return Math.hypot(v[0], v[1], v[2]);
}

function cross(
  u: [number, number, number],
  v: [number, number, number],
): [number, number, number] {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}

// Whether the order is an even permutation of (1, 2, 3), which is what decides
// the sign of the third axis: it is the cross product of the first two, taken
// in the order the three axes are numbered rather than the order they were
// decided in.
function isEvenPermutation(order: [number, number, number]): boolean {
  const [p, q, r] = order;
  return (q - p) * (r - p) * (r - q) > 0;
}

// Degrees to turn by, when the view is turned a step at a time. The Bokeh
// prim view's own starting value.
export const ROTATION_ANGLE_DEFAULT = 10;

// What a step of that angle may be set to. The arrows step it by a degree,
// which is what a turn is usually asked for in; typing reaches a hundredth of
// one, for lining a drawing up with a figure it is going next to. Zero is not
// a turn at all and clamps to the floor.
export const ROTATION_ANGLE_STEP = 1;
export const ROTATION_ANGLE_MIN = 0.01;

// A whole turn, past which the angle says nothing a smaller one does not.
export const ROTATION_ANGLE_MAX = 360;

// How many decimals the angle is kept to, which is what the floor above is
// measured in. Enough that stepping by a degree from a typed 12.34 gives
// 13.34 and not 13.339999999999998.
const ROTATION_ANGLE_DECIMALS = 2;

// An angle brought within the bounds and to the precision above.
export function clampRotationAngle(angleDegrees: number): number {
  if (!Number.isFinite(angleDegrees)) {
    return ROTATION_ANGLE_DEFAULT;
  }
  const rounded = Number(
    Math.abs(angleDegrees).toFixed(ROTATION_ANGLE_DECIMALS),
  );
  return Math.max(ROTATION_ANGLE_MIN, Math.min(rounded, ROTATION_ANGLE_MAX));
}

// The view axes turned about one of themselves.
//
// `about` is 1, 2, or 3, for b1, b2, or b3, and the turn is right-handed about
// it: a positive angle about b3 carries b1 toward b2. The axis turned about is
// left where it is, so this is how a view already looking down a zone axis is
// brought upright without losing the zone axis.
//
// **The drawing turns the other way from the axes.** These are the *camera's*
// axes, and nothing in the structure moves: carrying the camera's right-hand
// axis toward its up axis swings the picture the opposite way round. So a
// positive angle about b3 -- the axis out of the screen -- reads on screen as
// the structure turning clockwise, not anticlockwise. b1 at (1, 0) on screen
// goes to (0, -1) under a positive quarter turn: three o'clock to six.
//
// The same turn as `ViewControl.rotate_projection_view_basis` in
// casm.project.plot, which takes the axis in view coordinates and
// right-multiplies the basis by the rotation.
export function rotateViewAxes(
  axes: ViewAxes,
  about: number,
  angleDegrees: number,
): ViewAxes {
  // The view's own axes are orthonormal, so the direction handed on is already
  // a unit vector and names a direction: the fallback is for a caller that has
  // built a set from nothing.
  const byAxis = [axes.b1, axes.b2, axes.b3];
  return rotateViewAxesAbout(axes, byAxis[about - 1], angleDegrees) ?? axes;
}

// The view axes turned about a direction given in Cartesian coordinates.
//
// The general form of the turn above, and what lets the view be turned about
// something that is not one of its own axes: a lattice vector of the prim, the
// unit cell or the supercell, or a Cartesian axis. All of those reach here as
// Cartesian, so which basis the direction was named in is the caller's to know
// and nothing here has to.
//
// Right-handed about the direction, which is left where it is, and the same
// rotation carries all three axes -- so about b3 this is exactly the turn
// above, b1 toward b2. The direction need not be a unit vector; a lattice
// vector is used as it comes.
//
// Null for a direction that names none: zero, or one whose numbers are not
// finite -- a supercell being typed passes through lattices like that.
export function rotateViewAxesAbout(
  axes: ViewAxes,
  about: number[],
  angleDegrees: number,
): ViewAxes | null {
  if (about.length !== 3 || !about.every((x) => Number.isFinite(x))) {
    return null;
  }
  const length = norm(about);
  if (length < 1e-10) {
    return null;
  }
  const n: [number, number, number] = [
    about[0] / length,
    about[1] / length,
    about[2] / length,
  ];

  const radians = (angleDegrees * Math.PI) / 180;
  const c = Math.cos(radians);
  const s = Math.sin(radians);

  // Rodrigues: v cos t + (n x v) sin t + n (n . v) (1 - cos t). Written out
  // rather than built as a matrix, since it is applied to three vectors and
  // the matrix would be assembled to be used once.
  const turn = (v: [number, number, number]): [number, number, number] => {
    const perpendicular = cross(n, v);
    const along = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
    return [
      c * v[0] + s * perpendicular[0] + (1 - c) * along * n[0],
      c * v[1] + s * perpendicular[1] + (1 - c) * along * n[1],
      c * v[2] + s * perpendicular[2] + (1 - c) * along * n[2],
    ];
  };

  return {b1: turn(axes.b1), b2: turn(axes.b2), b3: turn(axes.b3)};
}

export interface ViewAxesResult {
  axes: ViewAxes | null;

  // What is wrong with the input, if anything: the axes could not be built.
  error: string | null;
}

// The view axes from two of them, given in Cartesian coordinates.
//
// The first is matched exactly, the second is made orthogonal to it -- only
// the part of it perpendicular to the first is kept -- and the third completes
// a right-handed set, so that b1 = b2 x b3 whichever two were given.
export function makeViewAxes(
  first: [number, number, number],
  second: [number, number, number],
  order: ViewAxesOrder,
): ViewAxesResult {
  const priority = VIEW_AXES_ORDERS[order];

  const firstNorm = norm(first);
  if (firstNorm < 1e-8) {
    return {axes: null, error: `The ${order.split(", ")[0]} axis cannot be zero.`};
  }
  const u: [number, number, number] = [
    first[0] / firstNorm,
    first[1] / firstNorm,
    first[2] / firstNorm,
  ];

  const dot = second[0] * u[0] + second[1] * u[1] + second[2] * u[2];
  const rejected: [number, number, number] = [
    second[0] - dot * u[0],
    second[1] - dot * u[1],
    second[2] - dot * u[2],
  ];
  const secondNorm = norm(rejected);
  if (secondNorm < 1e-8) {
    const [a, b] = order.split(", ");
    return {
      axes: null,
      error: `The ${b} axis cannot be zero or parallel to the ${a} axis.`,
    };
  }
  const v: [number, number, number] = [
    rejected[0] / secondNorm,
    rejected[1] / secondNorm,
    rejected[2] / secondNorm,
  ];

  // Right-handed: (b1, b2, b3) taken in that order, whatever order the two
  // given axes were decided in. Reading the two out in numbered order and
  // crossing them is the same as flipping the cross product for an odd
  // permutation, which is what the Bokeh view spells out case by case.
  const w = cross(u, v);
  const sign = isEvenPermutation(priority) ? 1 : -1;
  const third: [number, number, number] = [sign * w[0], sign * w[1], sign * w[2]];

  const byAxis: [number, number, number][] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  byAxis[priority[0] - 1] = u;
  byAxis[priority[1] - 1] = v;
  byAxis[priority[2] - 1] = third;

  return {
    axes: {b1: byAxis[0], b2: byAxis[1], b3: byAxis[2]},
    error: null,
  };
}
