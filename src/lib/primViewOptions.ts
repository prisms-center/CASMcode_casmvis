// What the prim view can be set to: the choices its settings offer, and the
// limits on the ones that are numbers.
//
// Apart from the view itself, which is react and three.js, so that the state
// text -- `primViewState.ts`, which has to know every value a choice may take
// -- can read them without any of that coming with it. What each choice is
// called on screen stays with the drawing, in `PrimStructureView.tsx`, and is
// re-exported from there: a caller that has one of these already has the
// labels.

// How the scene is projected: "single-point" has one vanishing point, so a
// cell shrinks with distance; "orthographic" has none, so parallel cell edges
// stay parallel and equal lengths stay equal, at the cost of the depth cue
// that perspective gives.
export type PrimProjection = "single-point" | "orthographic";

// Which cells are outlined. There are two cells to choose between and not one:
// the prim's own, and the unit cell the transformation matrix names -- which
// for a BCC prim and `[[0,1,1],[1,0,1],[1,1,0]]` is the conventional cubic
// cell, holding the two primitive cells its determinant counts. "supercell"
// draws only the block of cells as a whole.
export type PrimCellLines = "primitive" | "unit" | "supercell" | "none";

// A fixed reference lattice drawn behind the structure, in the orientation the
// cells had before anything was applied.
//
// The cell lines turn with the crystal, which is what keeps them around their
// atoms; this is the frame they turned in. Drawn over the whole volume the cell
// lines have covered since the drawing was last put back, so an operation can
// be watched against something that stands still.
export type PrimMasterGrid = "none" | "primitive" | "unit" | "supercell";

// The same lattice drawn flat behind the structure instead of through it: the
// pattern its lattice points make on the screen, on a plane past the far side
// of everything drawn. See `backgroundGrid.ts` for what the pattern is and when
// there is one.
//
// Which lattice, again, since it is a separate question from what the master
// grid is drawing -- the two can be shown together, or either alone.
export type PrimBackgroundGrid = PrimMasterGrid;

// Where the Cartesian origin sits in the drawn block: at the corner the cell is
// built from, or in the middle of it. See `ORIGIN_PLACEMENT_LABELS` for why the
// middle is worth having.
export type PrimOriginPlacement = "corner" | "center";

// Where a set of lattice vectors is shown: drawn to scale in the scene from
// the origin of the first cell, not shown, or as a dial in the corner of the
// view, beside the Cartesian axes.
export type PrimLatticeVectors = "origin" | "none" | "cartesian";

// Whether the periodic images that close the drawn cells are shown -- the
// atoms at the far corners and faces of a cell whose near ones hold a site.
//
// The view is not told this directly; the page answers it by asking the server
// for the images or not. It is one of the view's choices all the same.
export type PrimPeriodicImages = "on" | "off";

// Range offered for `markerScale`. At 1 a site is drawn at half its species'
// nominal atomic radius, as in the Bokeh view; the low end thins out a dense
// basis, and the high end gives touching spheres.
//
// Down to zero, which draws no sites at all. That is a real thing to ask for
// rather than a degenerate setting: what is left is the cell lines, the grids,
// the lattice vectors and the symmetry elements, and a plane or an axis
// running through a block is much easier to read with the atoms out of the
// way. It is reached by a slider and undone by the same one, so nothing is
// lost by allowing it.
export const MARKER_SCALE_MIN = 0.0;
export const MARKER_SCALE_MAX = 3.0;
export const MARKER_SCALE_DEFAULT = 1.0;

// Range offered for `unhighlightedScale`, the size of a site outside the
// highlight relative to one inside it. Capped at 1, so a highlighted site is
// never the smaller of the two.
//
// The default leaves them at full size, as the Bokeh view does. It is offered
// at all because this view has depth: shrinking the rest is what lets a
// highlighted site be seen inside a block of several cells. Zero is the end of
// that argument rather than a special case -- the highlight alone, standing in
// the cell it belongs to -- and it is the setting a dense block wants most.
export const UNHIGHLIGHTED_SCALE_MIN = 0.0;
export const UNHIGHLIGHTED_SCALE_MAX = 1.0;
export const UNHIGHLIGHTED_SCALE_DEFAULT = 1.0;

// Range offered for `outlineWidth`, the thickness of a highlighted site's
// outline, **in Angstroms** and not as a fraction of the site it surrounds.
//
// A fraction is what this was, and it was wrong in exactly the case the
// outline is for. Shrinking the markers is how a dense block is made readable
// -- it is what lets the sites behind the front ones be seen at all -- and a
// proportional outline shrinks with them, so the two sliders fight: the moment
// the highlight most needs to stand out is the moment it thins to nothing. The
// width a line is drawn at does not depend on the size of what it encloses,
// and neither should this.
//
// Still a width in the scene rather than a number of pixels: the outline is a
// shell around the site, so it is occluded by whatever is in front of it and
// it holds still against the crystal as the camera turns. Zooming scales it
// with everything else, which is the one way it is unlike a pen width -- and
// making it hold a pixel size instead would mean recomputing every instance
// every frame, since under perspective the scale differs per site.
//
// Zero draws no outline, leaving the darkened fill as the whole of what marks
// a highlighted site. The top of the range is about the radius of a small
// atom, which is a band no site can hide behind.
export const OUTLINE_WIDTH_MIN = 0.0;
export const OUTLINE_WIDTH_MAX = 0.5;

// Near the middle of what the fraction it replaced used to give: 0.12 of a
// radius, over the site radii these viewers draw, came to between 0.09 and
// 0.19 Angstroms. So a block at the default marker size looks as it did.
export const OUTLINE_WIDTH_DEFAULT = 0.12;
