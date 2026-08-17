// The path atoms take when a symmetry operation is applied to the structure
// they are drawn in.
//
// An operation carries an atom at Cartesian x to `R x + tau`, and a view can
// simply redraw the structure there. This works out the way between the two
// instead, so that the atoms can be seen travelling: they turn about the
// operation's own axis at a steady rate, sliding along it as they go -- which
// is what a screw is -- while a mirror carries them through its plane, and the
// inversion, and the turn of a rotoinversion once it is done, through a point.
//
// The operation is taken apart into the pieces that have a path between them,
// rather than interpolated end to end. A straight line from x to `R x + tau`
// would cut the chord of every turn, so a rotation would read as the structure
// collapsing inward and springing back out; and it would put a screw's atoms
// nowhere near the helix they actually travel. So the axis is placed where it
// really is -- a screw axis or a glide plane generally does not pass through
// the origin -- and the turn about it is what the path follows.
//
// The whole structure moves as one, so the path is a single affine map and a
// frame of the animation costs one 3x4 matrix however many atoms are drawn.

// How fast the atoms turn, in degrees per second.
//
// The rate is what is held fixed rather than the duration: a 2-fold turns
// through 180 degrees and so takes twice as long as a 4-fold's 90, and every
// operation appears to turn at the same speed. How far the structure turned is
// then something the eye can read off the motion.
export const ANGULAR_SPEED_DEG_PER_S = 200.0;

// How long the part of a motion that is not a turn takes instead: a mirror, a
// pure glide, or an inversion. There is no angle to set the pace, so this
// stands in for one. Near a 4-fold's, so that a mirror does not read as slower
// than the rotations it sits among.
//
// A rotoinversion has both, one after the other, and so takes this *and* the
// time its turn is due: it is a rotation and an inversion, and each is shown
// at the speed it is shown at on its own.
export const MOTION_WITHOUT_TURN_MS = 450.0;

// How long the structure is held still between the two, having turned and not
// yet begun to invert. A rotoinversion only.
//
// Without it the collapse starts on the frame the turn stops, and the two run
// together as one movement: the eye is still following the turn when the atoms
// begin to leave for the center, and how far the structure turned -- which is
// what the operation is named for -- is lost in the collapse. A beat between
// them lets the turn finish and be seen to have finished.
//
// Short enough to read as a beat rather than a stall: a fifth of what either
// piece around it takes.
export const PAUSE_BEFORE_INVERSION_MS = 150.0;

// Angles below this are no rotation at all. Well above the rounding in a
// Cartesian matrix built from a lattice, and far below the smallest angle a
// crystallographic operation can turn through, which is 60 degrees.
const ANGLE_TOLERANCE = 1e-6;

// Below this a translation is zero. Cartesian, in Angstroms, so this is a
// small fraction of any bond length.
const LENGTH_TOLERANCE = 1e-9;

// How an improper operation reverses the structure's handedness, which is the
// one thing about it that no path through the rotations can do.
//
// "reflection" carries the atoms through a plane, which is what a mirror or a
// glide does and the only sensible reading of it. "inversion" carries them
// through a point, which is what the inversion does, and what a rotoinversion
// does once its turn is over.
export type ImproperPath = "none" | "reflection" | "inversion";

// A symmetry operation, taken apart into the path its atoms follow.
//
// The atoms turn about the line through `center` along `axis`, through
// `angle`, while sliding along `slide` -- and, for an improper operation, are
// carried through the plane at `center` normal to `axis` on the way, or
// through `center` itself once the turn is done.
export interface SiteMotion {
  // A point on the operation's axis: a point of the rotation axis, of the
  // screw axis, or of the mirror or glide plane. Generally not the origin --
  // the 2-fold axes of a screw-bearing space group are offset from it, and
  // putting the turn at the origin instead would swing the atoms around a line
  // the operation does not turn about.
  //
  // Where the operation is carried through a point, this is that point: the
  // center of the inversion, or of the inversion that finishes a
  // rotoinversion, which sits on its axis.
  center: [number, number, number];

  // Unit vector along the axis of the rotation, or the normal of the mirror
  // plane. All zeros for the inversion, which has neither and whose atoms
  // simply pass through `center`.
  axis: [number, number, number];

  // How far the structure turns about `axis`, in radians, signed by the right
  // hand rule about it. Zero for a mirror, a pure glide, and the inversion.
  //
  // For a rotoinversion this is the turn that pairs with an inversion, which
  // is the turn its name is given for: CASM calls the operation `-4⁺` about an
  // axis and reports an angle of +90 degrees about it, and this is that angle.
  // Pairing the same operation with a *reflection* instead would need the turn
  // the other way, which is why the arrow drawn along the axis used to point
  // against the operation's own sign.
  angle: number;

  // Whether the operation reverses handedness, and how the path shows it.
  improper: ImproperPath;

  // When the turn is over, and when the inversion begins, as fractions of the
  // motion. Between the two the structure stands still, having turned and not
  // yet begun to invert.
  //
  // A rotoinversion is shown as its pieces one after the other rather than
  // both at once. Blended, the structure would be at a point exactly halfway
  // through the turn -- so the turn, which is the thing the axis and its arrow
  // are claiming, would be hidden at the moment it is fastest. Split, the turn
  // happens in full, is held a moment, and is then inverted.
  //
  // Everything else has one piece and no boundary to speak of: both are 1 for
  // an operation that only turns, and both are 0 for the inversion, which has
  // no turn to take first.
  turnEnds: number;
  inversionBegins: number;

  // What is left to translate once the axis has been placed: along the axis
  // for a screw, within the plane for a glide, and zero for everything else.
  // Applied at a steady rate alongside the turn, which is what makes a screw's
  // path a helix.
  slide: [number, number, number];

  // How long the atoms take to travel, in milliseconds.
  durationMs: number;
}

type Vector = [number, number, number];

function dot(u: number[], v: number[]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function cross(u: number[], v: number[]): Vector {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}

function norm(u: number[]): number {
  return Math.sqrt(dot(u, u));
}

// `matrix` times `v`, for a matrix held as its rows.
function apply(matrix: number[][], v: number[]): Vector {
  return [dot(matrix[0], v), dot(matrix[1], v), dot(matrix[2], v)];
}

function determinant(matrix: number[][]): number {
  const [a, b, c] = matrix;
  return (
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0])
  );
}

// A unit vector at right angles to `n`, whichever one is well conditioned:
// crossing with the Cartesian axis that `n` leans on least.
function perpendicularTo(n: Vector): Vector {
  const away = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])];
  const smallest = away.indexOf(Math.min(...away));
  const axis = [0.0, 0.0, 0.0];
  axis[smallest] = 1.0;
  const u = cross(n, axis);
  const length = norm(u);
  return [u[0] / length, u[1] / length, u[2] / length];
}

// Take a symmetry operation apart into the path its atoms follow.
//
// `matrix` is the Cartesian rotation R, as its rows, `translation` the
// Cartesian tau, and `axis` the operation's axis -- the rotation axis, or the
// normal of the mirror plane -- as CASM gives it, which is all zeros for the
// identity and the inversion. These are exactly the fields the equivalent
// supercells route serves per operation.
//
// Returns null when the operation moves no atom at all, which is the identity:
// there is nothing to show, and the caller should go straight to the answer.
export function makeSiteMotion(
  matrix: number[][],
  translation: number[],
  axis: number[],
): SiteMotion | null {
  const tau = [translation[0], translation[1], translation[2]];
  const reversesHandedness = determinant(matrix) < 0.0;

  // The axis as a unit vector, or nothing when the operation has none.
  const length = norm(axis);
  const n: Vector | null =
    length > LENGTH_TOLERANCE
      ? [axis[0] / length, axis[1] / length, axis[2] / length]
      : null;

  if (n === null) {
    if (!reversesHandedness) {
      // The identity. A factor group operation with no rotation and no
      // translation moves nothing, and there is no motion to show.
      if (norm(tau) < LENGTH_TOLERANCE) {
        return null;
      }
      // A translation on its own, which a primitive prim's factor group does
      // not hold -- but if one arrives, sliding the structure is the honest
      // way to show it.
      return {
        center: [0.0, 0.0, 0.0],
        axis: [0.0, 0.0, 0.0],
        angle: 0.0,
        improper: "none",
        turnEnds: 1.0,
        inversionBegins: 1.0,
        slide: [tau[0], tau[1], tau[2]],
        durationMs: MOTION_WITHOUT_TURN_MS,
      };
    }

    // The inversion: every atom travels along the line through the center of
    // inversion and out the far side of it. The center is the fixed point of
    // `x -> -x + tau`. This is a rotoinversion with no turn to take first, and
    // the path treats it as exactly that.
    return {
      center: [0.5 * tau[0], 0.5 * tau[1], 0.5 * tau[2]],
      axis: [0.0, 0.0, 0.0],
      angle: 0.0,
      improper: "inversion",
      turnEnds: 0.0,
      inversionBegins: 0.0,
      slide: [0.0, 0.0, 0.0],
      durationMs: MOTION_WITHOUT_TURN_MS,
    };
  }

  // How far the operation turns the plane across its axis, and which way.
  //
  // A vector u at right angles to the axis lies in the plane an improper
  // operation reflects through, so the reflection leaves it alone and `R u` is
  // the turn alone -- which makes this one measurement serve rotations,
  // screws, mirrors, glides, and rotoinversions alike. It is how the operation
  // acts across the axis, and so it is what places the axis, below.
  //
  // It is not always the turn the atoms are *shown* making. For a
  // rotoinversion it is the turn that would pair with a reflection, and this
  // path pairs the turn with an inversion instead.
  const u = perpendicularTo(n);
  const w = cross(n, u);
  const turned = apply(matrix, u);
  const planeTurn = Math.atan2(dot(w, turned), dot(u, turned));

  // Which of the two improper paths this operation takes, if either.
  //
  // A mirror and a glide leave the plane across their normal exactly as it
  // was, so a turn there is what separates a rotoinversion from them.
  const improper: ImproperPath = !reversesHandedness
    ? "none"
    : Math.abs(planeTurn) > ANGLE_TOLERANCE
      ? "inversion"
      : "reflection";

  // The turn the atoms are shown making.
  //
  // Moving the improper part from a reflection to an inversion moves the turn
  // that goes with it by half a circle, since a reflection through the plane
  // is the inversion followed by a half turn about the normal. Taken the short
  // way round, so that a 4-bar turns through a right angle rather than three
  // of them, and so that the sign says which way the atoms are seen to go --
  // which is what the arrow drawn along the axis is taken from, and what CASM
  // itself reports as the operation's angle.
  const angle =
    improper === "inversion"
      ? planeTurn - Math.sign(planeTurn) * Math.PI
      : planeTurn;

  // Where the axis really is.
  //
  // Across the plane normal to the axis, an operation that turns has a fixed
  // point, and that point is where its axis passes through: solving
  // `(I - Rot) c = tau_perp` in the plane is what places a screw axis off the
  // origin. An operation that does not turn there -- a mirror or a glide --
  // has no such point, and what is left over is the glide's own translation.
  const alongAxis = dot(tau, n);
  const across = [
    tau[0] - alongAxis * n[0],
    tau[1] - alongAxis * n[1],
    tau[2] - alongAxis * n[2],
  ];

  const center: Vector = [0.0, 0.0, 0.0];
  if (Math.abs(planeTurn) > ANGLE_TOLERANCE) {
    const cosine = Math.cos(planeTurn);
    const sine = Math.sin(planeTurn);
    const p = dot(across, u);
    const q = dot(across, w);
    // The inverse of `I - Rot(planeTurn)` written in the (u, w) basis of the
    // plane. Its determinant is `2 (1 - cos)`, which is nonzero for every
    // angle but zero -- the case just excluded.
    const scale = 2.0 * (1.0 - cosine);
    const cu = ((1.0 - cosine) * p - sine * q) / scale;
    const cw = (sine * p + (1.0 - cosine) * q) / scale;
    for (let d = 0; d < 3; d++) {
      center[d] = cu * u[d] + cw * w[d];
    }
  }
  if (improper !== "none") {
    // Along the axis an improper operation reverses, so it has a fixed point
    // there too: that is the plane it reflects through, halfway along the
    // translation. This is what puts a d-glide's plane off the origin.
    for (let d = 0; d < 3; d++) {
      center[d] += 0.5 * alongAxis * n[d];
    }
  }

  // Whatever the placed axis does not account for. Taken as the difference
  // between the operation and the turn about that axis, so it comes out right
  // without having to reason about which parts cancelled: along the axis for a
  // screw, in the plane for a glide, and zero for an operation with a fixed
  // point.
  const turnedCenter = apply(matrix, center);
  const slide: Vector = [0.0, 0.0, 0.0];
  for (let d = 0; d < 3; d++) {
    slide[d] = tau[d] + turnedCenter[d] - center[d];
  }

  // The turn sets the pace wherever there is one, and the inversion that
  // follows it -- a rotoinversion's, and only a rotoinversion's -- takes the
  // time an inversion takes on its own, after it and after a beat between the
  // two. An operation with neither has nothing to set the pace and is given
  // the fixed time.
  const turnMs =
    Math.abs(angle) > ANGLE_TOLERANCE
      ? ((Math.abs(angle) * 180.0) / Math.PI / ANGULAR_SPEED_DEG_PER_S) * 1000.0
      : 0.0;
  const inversionMs = improper === "inversion" ? MOTION_WITHOUT_TURN_MS : 0.0;
  // Only between two pieces: an inversion with no turn before it has nothing
  // to pause after.
  const pauseMs =
    turnMs > 0.0 && inversionMs > 0.0 ? PAUSE_BEFORE_INVERSION_MS : 0.0;
  const total = turnMs + pauseMs + inversionMs;
  const durationMs = total > 0.0 ? total : MOTION_WITHOUT_TURN_MS;
  const turnEnds = inversionMs > 0.0 ? turnMs / durationMs : 1.0;
  const inversionBegins =
    inversionMs > 0.0 ? (turnMs + pauseMs) / durationMs : 1.0;

  return {
    center,
    axis: n,
    angle,
    improper,
    turnEnds,
    inversionBegins,
    slide,
    durationMs,
  };
}

// `a` times `b`, both held as their rows, flattened.
function multiply(a: number[], b: number[]): number[] {
  const out = new Array<number>(9);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[3 * i + j] =
        a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
    }
  }
  return out;
}

// Where the atoms are, a fraction `t` of the way through the motion: the
// affine map carrying every atom from where it started to where it is now, as
// the twelve entries of a 3x4 matrix in row order.
//
// At `t = 0` this is the identity and at `t = 1` it is the operation itself,
// `R x + tau`. In between the structure has turned as far about the axis as it
// has got by then and slid `t` of the way along it. A mirror or a glide is
// scaled through its plane as it goes, reaching the plane exactly at
// `t = 0.5`; an operation carried through a point makes its whole turn first,
// stands still a moment, and is then scaled through the point, reaching it
// halfway through what is left.
export function siteMotionAffine(
  motion: SiteMotion,
  t: number,
  out: number[] = new Array<number>(12),
): number[] {
  const [nx, ny, nz] = motion.axis;
  const hasAxis = nx * nx + ny * ny + nz * nz > 0.5;

  // How far through the turn, and how far through the inversion that follows
  // it. Each runs from 0 to 1 across its own part of the motion and holds at
  // its end value outside it, so between the two -- where a rotoinversion
  // pauses -- the turn is complete and the inversion has not started. For
  // everything else one part is the whole motion and this is just `t` and
  // nothing, or nothing and `t`.
  const {turnEnds, inversionBegins} = motion;
  const turnedBy = turnEnds > 0.0 ? Math.min(t / turnEnds, 1.0) : 1.0;
  const invertedBy =
    inversionBegins < 1.0
      ? Math.max((t - inversionBegins) / (1.0 - inversionBegins), 0.0)
      : 0.0;

  let m: number[];
  if (!hasAxis) {
    // An operation with no turn to make: the inversion, or a bare translation.
    m = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];
  } else {
    // The turn so far, by Rodrigues' rotation formula.
    const a = turnedBy * motion.angle;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = 1.0 - c;
    m = [
      c + nx * nx * k,
      nx * ny * k - nz * s,
      nx * nz * k + ny * s,
      ny * nx * k + nz * s,
      c + ny * ny * k,
      ny * nz * k - nx * s,
      nz * nx * k - ny * s,
      nz * ny * k + nx * s,
      c + nz * nz * k,
    ];

    if (motion.improper === "reflection") {
      // The reflection, partway through: `I - 2 t n n'` leaves the plane alone
      // and takes what is off it down to the plane at `t = 0.5` and out to the
      // far side by `t = 1`, where it is the reflection itself.
      const f = 2.0 * turnedBy;
      m = multiply(m, [
        1.0 - f * nx * nx,
        -f * nx * ny,
        -f * nx * nz,
        -f * ny * nx,
        1.0 - f * ny * ny,
        -f * ny * nz,
        -f * nz * nx,
        -f * nz * ny,
        1.0 - f * nz * nz,
      ]);
    }
  }

  if (motion.improper === "inversion") {
    // The inversion, partway through, once the turn is over: the structure
    // shrinks toward the center, arrives there, and grows back out through it
    // the other way up. Scaling commutes with the turn, so where it is applied
    // does not matter -- it is the whole matrix, times a number that starts at
    // 1 and ends at -1.
    const s = 1.0 - 2.0 * invertedBy;
    for (let i = 0; i < 9; i++) {
      m[i] *= s;
    }
  }

  // The turn is about the axis, not about the origin, so what the matrix does
  // to the center has to be undone: `x -> M (x - center) + center + t slide`.
  //
  // The slide runs at a steady rate across the whole motion, turn and
  // inversion alike. Nothing that is carried through a point has one -- an
  // operation with a fixed point has nothing left over to slide -- so there is
  // no question of which of the two halves it should belong to.
  const [cx, cy, cz] = motion.center;
  for (let i = 0; i < 3; i++) {
    const moved = m[3 * i] * cx + m[3 * i + 1] * cy + m[3 * i + 2] * cz;
    out[4 * i] = m[3 * i];
    out[4 * i + 1] = m[3 * i + 1];
    out[4 * i + 2] = m[3 * i + 2];
    out[4 * i + 3] = motion.center[i] + t * motion.slide[i] - moved;
  }
  return out;
}
