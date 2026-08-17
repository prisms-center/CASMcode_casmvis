// Where a symmetry element sits, and how much of it to draw.
//
// An operation of the prim factor group has a place as well as an effect: a
// rotation turns the crystal about a particular line, and that line is
// somewhere -- generally not through the origin, since the screw axes of a
// space group are offset from it. `makeSiteMotion` already finds that line, as
// the axis the atoms are carried around; what is left is saying which
// operations have one and which part of an infinite line to put on screen.
//
// Those two are separate because they are known in different places. Which
// operation is chosen is the page's business, and the block it is drawn in is
// the view's, so the page names the line and the view measures it.
//
// Kept clear of the view so that the geometry can be tested without a canvas.

// The extension is explicit so that `node --test` can resolve this module.
import type {SiteMotion} from "./siteMotion.ts";

// The line a symmetry operation turns the crystal about: a point it passes
// through, and the direction it runs in.
export interface SymmetryAxis {
  center: [number, number, number];

  // Which way along the line to call forward: the direction the crystal turns
  // counterclockwise about, by the right hand rule. This is what separates a
  // 4⁺ from a 4⁻ -- the same line, turned about the opposite way -- so an
  // arrow drawn along it tells the two apart, and looking down it is looking
  // at a turn that runs counterclockwise on the screen.
  direction: [number, number, number];

  // Whether that direction means anything.
  //
  // A half turn is the same turn seen from either end -- it is its own reverse
  // -- so there is no sense to point at, and which way `direction` happens to
  // run is only where `atan2` landed on an angle of pi. Every other order
  // turns one way seen from the head and the other way seen from the tail.
  hasSense: boolean;

  // Whether the operation turns the crystal end for end along this line.
  //
  // A rotation and a screw leave every point's coordinate *along* the axis as
  // it was; a rotoinversion negates it about the point on the axis it inverts
  // through, so what was above that point comes back below it. True for the
  // rotoinversions and nothing else, and it is what decides how far the line
  // has to run -- see `axisSegment`.
  reversesAlong: boolean;
}

// A line segment in Cartesian coordinates, as its two ends.
export type Segment = [
  [number, number, number],
  [number, number, number],
];

// Below this an axis is no direction at all: the identity and the inversion,
// which have no axis, are given the zero vector.
const LENGTH_TOLERANCE = 1e-9;

// How near pi an angle has to be to be a half turn. Wide beside the rounding
// in a Cartesian matrix built from a lattice, which runs to a few parts in a
// billion, and far narrower than the gap to the next crystallographic angle,
// which is the 120 degrees of a 3-fold.
const HALF_TURN_TOLERANCE = 1e-6;

// How far past the block a symmetry axis is drawn, at each end, as a fraction
// of the extent it spans. The line is a fact about the crystal and not about
// the cells that happen to be on screen, and running it out beyond them says
// so.
//
// A floor rather than the whole story: what has to fit past the block is the
// arrowhead, and a share of the block does not measure that. See
// `axisDrawing`.
export const AXIS_OVERHANG = 0.2;

// The arrowhead on a symmetry axis, as fractions of the prim cell's own size.
// Long enough beside its width to read as a point rather than a bead, and wide
// enough that end-on -- looking down the axis, which is the view a rotation
// reads best from -- the disc it becomes is still a mark on the screen.
//
// Sized from the prim cell and not from the line it caps, so that it stays the
// same size as the drawn block grows. A head that were a fixed share of the
// line would be right for one cell and a spike for a hundred: the line is as
// long as the block is deep, while the axis it marks is a feature of the
// crystal, at the crystal's own scale.
export const AXIS_HEAD_LENGTH = 0.25;
export const AXIS_HEAD_RADIUS = 0.09;

// Clear space between the atoms and the base of the arrowhead, as a fraction
// of the head's own length -- so the head and the room around it grow and
// shrink together, being one mark between them.
export const AXIS_HEAD_GAP = 0.4;

// What the head is sized from when the prim has no size to give: a degenerate
// cell, whose volume is zero. A share of what the line reaches across, which
// is the same rule the line itself once used throughout.
export const AXIS_HEAD_FALLBACK_SHARE = 0.15;

// The line an operation turns the crystal about, or null when it has none.
//
// Only the operations that turn about a line have one: a rotation, a screw,
// and a rotoinversion, whose turn is the first half of what it does -- the
// inversion that finishes it is a point on the same line, from
// `inversionPoint`. A mirror and a glide carry an axis too, but it is the
// normal of their plane and not a line the crystal turns about -- drawn as a
// line it would show a plane's worth of symmetry as a stick through the middle
// of it. The identity and the inversion have no axis at all.
//
// The point the line is named by is the motion's own center, which is where
// the atoms are actually carried around: a screw axis offset from the origin
// is found by solving `(I - Rot) c = tau_perp`, and taking the same answer
// here is what keeps the drawn line and the travelling atoms in agreement.
export function operationAxis(
  motion: SiteMotion | null,
  opType: string,
): SymmetryAxis | null {
  if (motion === null) {
    return null;
  }
  if (opType !== "rotation" && opType !== "screw" && opType !== "rotoinversion") {
    return null;
  }
  const n = motion.axis;
  if (Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) < LENGTH_TOLERANCE) {
    return null;
  }

  // `makeSiteMotion` measures the turn by the right hand rule about the axis
  // it was given, so the sign of the angle says which end of that axis the
  // turn runs counterclockwise about -- and turning the direction around for a
  // negative angle is the whole of what separates a 4⁺ from a 4⁻ here.
  //
  // The direction does not depend on which end CASM named the axis by: flip
  // that and the measured angle changes sign with it, and the two cancel.
  //
  // A rotoinversion's turn is the one that pairs with an inversion, which is
  // the turn CASM reports and the turn its ⁺ or ⁻ names -- so the arrow agrees
  // with the symbol, and with the atoms, which travel that way and are then
  // carried through the point on the axis. Pairing the turn with a reflection
  // instead would reverse it, and the arrow would point against the operation's
  // own sign.
  const forward = motion.angle < 0.0 ? -1.0 : 1.0;
  return {
    center: [...motion.center],
    direction: [forward * n[0], forward * n[1], forward * n[2]],
    hasSense: Math.abs(Math.abs(motion.angle) - Math.PI) > HALF_TURN_TOLERANCE,
    // The rotoinversions are the operations with an axis that reverse along
    // it, and `improper` names them exactly.
    reversesAlong: motion.improper === "inversion",
  };
}

// The point an operation carries the crystal through, or null when it carries
// it through none.
//
// The inversion has one, and so does a rotoinversion: it turns the crystal
// about its axis and then inverts it through a point on that axis, which is
// the point every atom passes through on its way to the far side. Both are the
// operation's own fixed point, which is what `makeSiteMotion` already finds --
// so the marker drawn here sits exactly where the travelling atoms converge.
//
// A mirror and a glide are the improper operations that do *not* have one:
// they reverse the crystal through a plane, and every point of that plane is
// fixed. A rotation and a screw reverse nothing.
//
// Taken from the path rather than from the operation's name, unlike
// `operationAxis`, and for a reason worth keeping: the mark is a claim about
// where the atoms are about to go, so it should be read off the very thing
// that sends them there. The two agree -- `improper` is "inversion" for
// exactly CASM's "inversion" and "rotoinversion" -- but only one of them
// cannot come apart.
export function inversionPoint(
  motion: SiteMotion | null,
): [number, number, number] | null {
  if (motion === null || motion.improper !== "inversion") {
    return null;
  }
  return [...motion.center];
}

// One length standing for the size of a cell: the edge of the cube holding the
// same volume.
//
// What it is for is sizing the marks drawn on a symmetry axis. Those belong to
// the crystal and not to the block of cells that happens to be on screen, so
// they are sized from the prim cell, and a supercell drawn ten cells deep gets
// the same arrowhead a single cell does rather than one ten times as long.
//
// The volume, rather than the longest vector or the mean of the three, because
// it is one number for the cell however the cell is turned, and it does not
// swing about when a lattice is described by a differently shaped cell of the
// same size.
export function cellScale(vectors: number[][]): number {
  const [a, b, c] = vectors;
  const volume =
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0]);
  return Math.cbrt(Math.abs(volume));
}

// How far a symmetry axis reaches: the shadow the drawn block casts on it.
//
// The block is projected onto the axis and the shadow runs from the least to
// the greatest of the eight corners -- so the line drawn from it is as long as
// what is on screen is deep in that direction, and no longer than it has to be
// past that.
//
// The projection, and not the axis clipped to the faces of the block, and the
// reason is the operation itself. A rotation about an axis leaves every point's
// coordinate *along* that axis untouched: it moves things only in the plane
// across it. So the block's shadow on the axis is the one measurement of the
// block that the operation cannot change, and the segment drawn from it stands
// still while the block turns about it -- which is what an axis has to do to
// be believed. Clipping to the faces would give a segment that grew and shrank
// with each step, and would give no segment at all for an axis that runs
// alongside the block rather than through it, which is where a good many of
// them are: the 2-fold axes of a screw-bearing space group pass along the cell
// edges.
//
// Returned as the two distances from the point the axis is named by, least
// first, or null for an axis with no direction.
export function axisShadow(
  axis: SymmetryAxis,
  cellVectors: number[][],
  origin: number[],
): [number, number] | null {
  const n = unitDirection(axis);
  if (n === null) {
    return null;
  }
  const {center} = axis;

  // How far along the axis a point lies, measured from the point the axis is
  // named by. Only this component matters: how far a corner stands off to the
  // side of the axis says nothing about where the segment starts and stops.
  const along = (point: number[]): number =>
    (point[0] - center[0]) * n[0] +
    (point[1] - center[1]) * n[1] +
    (point[2] - center[2]) * n[2];

  // The eight corners, which for a sheared cell are not those of a box, so
  // every one is taken rather than the extremes assumed.
  let least = Infinity;
  let greatest = -Infinity;
  for (const i of [0, 1]) {
    for (const j of [0, 1]) {
      for (const k of [0, 1]) {
        const corner = [0, 1, 2].map(
          (d) =>
            origin[d] +
            i * cellVectors[0][d] +
            j * cellVectors[1][d] +
            k * cellVectors[2][d],
        );
        const t = along(corner);
        least = Math.min(least, t);
        greatest = Math.max(greatest, t);
      }
    }
  }
  return [least, greatest];
}

// The shadow a set of points casts on the axis, as the two distances from the
// point the axis is named by.
//
// What the axis is measured against, in preference to the block's corners:
// the atoms are carried by the operation exactly -- each one lands on a site
// of the crystal, and a rotoinversion's fixed point sends the whole set to its
// mirror image about that point -- while the *outline* is placed by the whole
// cells of an accumulated translation, and a non-symmorphic operation leaves
// it a fraction of a cell away from the atoms it belongs to. Measured against
// the outline, an axis breathes by that fraction at every step; measured
// against the atoms, it stands still.
export function pointsShadow(
  axis: SymmetryAxis,
  points: number[][],
): [number, number] | null {
  const n = unitDirection(axis);
  if (n === null || points.length === 0) {
    return null;
  }
  const {center} = axis;
  let least = Infinity;
  let greatest = -Infinity;
  for (const point of points) {
    const t =
      (point[0] - center[0]) * n[0] +
      (point[1] - center[1]) * n[1] +
      (point[2] - center[2]) * n[2];
    least = Math.min(least, t);
    greatest = Math.max(greatest, t);
  }
  return [least, greatest];
}

// The line to draw for a symmetry axis: its block's shadow, run out past the
// block at each end.
//
// `clearance` is how much room the caller needs past the block -- what the
// arrowhead and the atoms it must not sit on take up, from `axisDrawing`. The
// overhang is the greater of that and `AXIS_OVERHANG`, so a block deep enough
// to give the line room on its own is drawn exactly as before.
//
// A line that reverses along itself is drawn symmetric about the point it
// reverses about, and that is the whole of what a rotoinversion needs.
// Applying one carries the block's shadow `[a, b]` to `[-b, -a]` -- the
// coordinate along the axis is negated about the inversion point -- and
// applying it again brings it back, so the shadows of every image in the
// cycle, however long the cycle is, are those two. Their hull is what a
// symmetric line spans. Nothing has to be known about the cycle to work this
// out, and the segment does not merely cover the images: it is *the same
// segment* for each of them, so the line no longer shifts back and forth as
// the operation is applied. That is the property a rotation gets for free,
// its shadow being unmoved.
export function axisSegment(
  axis: SymmetryAxis,
  cellVectors: number[][],
  origin: number[],
  clearance: number = 0.0,
): Segment | null {
  const shadow = axisShadow(axis, cellVectors, origin);
  return shadow === null ? null : spanSegment(axis, shadow, clearance);
}

// The same, for a shadow already measured -- of the atoms, say, rather than of
// the block's corners.
export function spanSegment(
  axis: SymmetryAxis,
  shadow: [number, number],
  clearance: number = 0.0,
): Segment | null {
  const n = unitDirection(axis);
  if (n === null) {
    return null;
  }
  const [least, greatest] = shadow;
  const {center} = axis;

  const at = (t: number): [number, number, number] =>
    [0, 1, 2].map((d) => center[d] + t * n[d]) as [number, number, number];

  // The shadow itself, or the hull of it and its image where the operation
  // turns the structure end for end. The shadow is measured from the point the
  // axis is named by, which for a rotoinversion is the point it inverts
  // through, so reaching the same distance either side of zero is all the
  // symmetry takes -- and it holds exactly, since the atoms it is measured
  // from are carried onto their mirror image about that point.
  const reach = Math.max(Math.abs(least), Math.abs(greatest));
  const from = axis.reversesAlong ? -reach : least;
  const to = axis.reversesAlong ? reach : greatest;

  // The same overhang at each end, so the segment stays centered on what it
  // spans and keeps the one property it is drawn this way for: the operation
  // cannot move it. Measured as a share of what is being spanned rather than
  // of the symmetrized reach, since that is what the line is being run out
  // past, and the operation leaves its depth alone either way.
  const overhang = Math.max(AXIS_OVERHANG * (greatest - least), clearance);
  return [at(from - overhang), at(to + overhang)];
}

// The direction as a unit vector, or null where there is no direction to take.
function unitDirection(axis: SymmetryAxis): [number, number, number] | null {
  const {direction} = axis;
  const length = Math.sqrt(
    direction[0] * direction[0] +
      direction[1] * direction[1] +
      direction[2] * direction[2],
  );
  if (length < LENGTH_TOLERANCE) {
    return null;
  }
  return [
    direction[0] / length,
    direction[1] / length,
    direction[2] / length,
  ];
}

// A symmetry axis, measured out for drawing: where its line runs and how big
// the arrowheads that cap it are.
//
// What this settles that the line alone does not is that **the head has to
// clear the structure**. The head sits at the end of the line, and the line
// used to run past the block by a share of the block's own depth -- which for
// a single cell is a fraction of a cell, less than the head is long. The head
// then sat over the corner atoms, and only looked right once several cells had
// been asked for and the share had grown into something. The room it needs
// does not scale with the block: it is the head's own length, plus the atoms
// standing proud of the cell corner, plus a gap.
//
// So the line is grown to fit the head rather than the head cut to fit the
// line: the head keeps the crystal's own size at every block size, which is
// what it is sized from the prim cell for, and the whole mark reads the same
// at `Mult.` 1 as at 10.
export interface AxisDrawing {
  segment: Segment;

  // The cone at the end of the line: how long, and how wide at its base.
  headLength: number;
  headRadius: number;
}

// `shadow` is what the line has to span, from `pointsShadow` for the atoms or
// `axisShadow` for a block's corners. `largestSite` is the radius of the
// biggest atom drawn: an atom at the end of the shadow stands that far past it
// along the axis, and the head has to clear the atom, not its center.
export function axisDrawing(
  axis: SymmetryAxis,
  shadow: [number, number],
  primVectors: number[][],
  largestSite: number,
): AxisDrawing | null {
  // The crystal's own scale, with what is spanned standing in for a degenerate
  // cell that has none to give.
  const wanted = AXIS_HEAD_LENGTH * cellScale(primVectors);
  const headLength =
    wanted > 0.0
      ? wanted
      : AXIS_HEAD_FALLBACK_SHARE * (shadow[1] - shadow[0] + 2.0 * largestSite);
  const headRadius = (AXIS_HEAD_RADIUS / AXIS_HEAD_LENGTH) * headLength;

  // Everything that has to fit between the structure and the tip of the line:
  // the atom standing past the end of the shadow, the gap, and the head.
  const clearance =
    largestSite + AXIS_HEAD_GAP * headLength + headLength;
  const segment = spanSegment(axis, shadow, clearance);
  if (segment === null) {
    return null;
  }
  return {segment, headLength, headRadius};
}
