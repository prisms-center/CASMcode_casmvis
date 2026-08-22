// The prim view's state as text, to copy out and restore.
//
// One JSON object: everything the settings rail is set to, what the applied
// symmetry operations have done to the crystal, and where the camera is. Enough
// to put a view back as it was later, to send to someone else, or to read -- or
// to hand to an assistant along with the question of whether what is on screen
// is right.
//
// Grouped as the rail is grouped, and read tolerantly in one way and strictly
// in another. A group or a field that is not there is left as it stands, so a
// fragment names one thing and says nothing about the rest; but a value that is
// not one of the choices, or a matrix that is not three by three, is an error
// and not a setting quietly dropped -- the point of restoring is to know what
// the view is now, and a control silently left where it was would be a lie
// about that.
//
// Everything here is data: the readers take `unknown` and say what they found,
// and nothing reaches a setter until all of it has been read. See
// `parsePrimViewState`.

import {
  ROTATION_ANGLE_MAX,
  ROTATION_ANGLE_MIN,
  VIEW_AXES_MODE_LABELS,
  VIEW_AXES_ORDERS,
  makeViewAxes,
} from "./viewAxes.ts";
import type {ViewAxes, ViewAxesMode, ViewAxesOrder} from "./viewAxes.ts";
import {ROTATION_BASES} from "./rotationBasis.ts";
import type {RotationBasis} from "./rotationBasis.ts";
import {BACKGROUND_GRID_CELL_LABELS} from "./backgroundGrid.ts";
import type {BackgroundGridCell} from "./backgroundGrid.ts";
import type {PrimSitePlacement, SiteCoordinateRepData} from "./primGeometry.ts";
import {
  MARKER_SCALE_MAX,
  MARKER_SCALE_MIN,
  OUTLINE_WIDTH_MAX,
  OUTLINE_WIDTH_MIN,
  UNHIGHLIGHTED_SCALE_MAX,
  UNHIGHLIGHTED_SCALE_MIN,
} from "./primViewOptions.ts";
import type {
  PrimBackgroundGrid,
  PrimCellLines,
  PrimLatticeVectors,
  PrimMasterGrid,
  PrimOriginPlacement,
  PrimPeriodicImages,
  PrimProjection,
} from "./primViewOptions.ts";

// What the "Projection axes" panel is set to. Its own, since that panel keeps
// its state rather than the page keeping it for it: see
// `ProjectionAxesControl`, which reports these and takes them back.
export interface ProjectionAxesSettings {
  mode?: ViewAxesMode;
  order?: ViewAxesOrder;
  max_index?: number;
}

// What the row of rotate presses under the drawing is set to: which three axes
// a press turns about, and how far one press goes. Not the panel's any more --
// turning the view left the Projection axes section for a row of its own, and
// its settings left with it. See `RotationControl`.
export interface RotationSettings {
  basis?: RotationBasis;
  angle?: number;
}

// What the state says, group by group. Every field is optional: a state
// written by this view has all of them, and one written by hand may name as
// few as one.
export interface PrimViewState {
  // Which prim the state was taken from. Not a setting -- the view is opened
  // at a project by its route -- but worth carrying, since a supercell matrix
  // or a highlight means something else in another prim.
  project?: string;

  // The prim the state was taken from -- the lattice every index in here is
  // against, so that the text says what it means on its own, to a reader or
  // to whoever is asked whether the picture is right.
  //
  // Written and never read back: the prim belongs to the project, and pasting
  // one view's lattice into another view would not make it true. Anything else
  // this view does not know is ignored the same way.
  prim?: {lattice_vectors?: number[][]};

  highlighting?: {key?: string; value?: string};

  markers?: {
    scale?: number;
    unhighlighted_scale?: number;
    outline_width?: number;
  };

  // The two matrices the Supercell settings hold: the cell the drawing is read
  // in, and the supercell drawn. `U->S` is not among them because it follows
  // from the two, and neither is which box was being typed into -- see
  // `currentState` in the page for why.
  //
  // `transformation` and `mult` are what a state written before `U->S` was a
  // matrix carries, and are still read: they name the same two cells, the
  // second being the first repeated `mult` times along each of its vectors.
  supercell?: {
    prim_to_unit?: number[][];
    prim_to_super?: number[][];
    transformation?: number[][];
    mult?: number;
  };

  symmetry?: {
    // The operation's own index in the prim factor group, as the view names
    // it, or null for none chosen.
    operation?: number | null;
    hold_camera?: boolean;
    show_element?: boolean;
  };

  view_options?: {
    projection?: PrimProjection;
    cell_lines?: PrimCellLines;
    master_grid?: PrimMasterGrid;
    origin?: PrimOriginPlacement;
    primitive_lattice_vectors?: PrimLatticeVectors;
    unit_cell_lattice_vectors?: PrimLatticeVectors;
    periodic_images?: PrimPeriodicImages;
  };

  background_grid?: {
    lattice?: PrimBackgroundGrid;
    cell?: BackgroundGridCell;
    chosen?: number[][];
    vectors?: PrimLatticeVectors;
  };

  projection_axes?: ProjectionAxesSettings;

  rotation?: RotationSettings;

  // What the operations applied so far have done to the crystal, or null for
  // none applied -- which is what "Reset position" puts the view back to.
  //
  // A state and not a history: the run of operations composes into one
  // rotation, one translation and one site coordinate rep, and those are what
  // the drawing is made from. Absent leaves whatever is applied alone; null
  // takes it off.
  applied?: AppliedOperations | null;

  // Where the camera is: which way it faces, what it looks at, and how much it
  // takes in -- the aim, the pan and the zoom.
  view?: {
    // b1 to the right on screen, b2 up, b3 out of the screen toward the
    // viewer. Read back through `makeViewAxes`, so a set typed by hand comes
    // out orthonormal; see `readView`.
    axes?: ViewAxes;

    // The point the camera looks at, in Cartesian coordinates.
    target?: number[];

    // The world height taken in at that point, in Angstroms.
    height?: number;
  };
}

// The state a run of applied symmetry operations leaves behind.
//
// Named whole or not at all: a rotation without the site rep that goes with it
// is a drawing whose atoms and whose readout disagree, and there is no way to
// work one of these out from another here -- they come of applying operations,
// which is CASM's answer to give.
export interface AppliedOperations {
  // What the run has turned the crystal by, in Cartesian coordinates.
  rotation: number[][];

  // Where the block is centred, or null for wherever the centering setting
  // puts it.
  centering: number[] | null;

  // How far the atoms have travelled, in Cartesian coordinates.
  travelled: number[];

  // The same run as CASM's integer site coordinate rep, which is what says
  // exactly which site an atom is on now.
  site_rep: SiteCoordinateRepData;

  // The block the atoms are carried *from*, frozen when the first operation
  // was applied: the supercell to ask the server for again, and how its sites
  // were placed. Not the supercell now drawn, which is the one the run has
  // landed on -- that is `supercell.transformation` above.
  from: {transformation: number[][]; placement: PrimSitePlacement};
}

// The version this view writes. Nothing reads it: fields are read one at a
// time and an unknown one is ignored, so a state from another version gives
// up whatever it still has in common. It is written for a reader, and
// against the day a field has to change its meaning rather than its name.
export const PRIM_VIEW_STATE_VERSION = 1;

// Every value a choice may take, kept as a record of its type rather than a
// list: adding a choice to one of these unions without adding it here does not
// compile. Type-only imports above, so none of this reaches for the view
// itself -- which would bring three.js along and put this module out of reach
// of a test.
function members<T extends string>(all: Record<T, null>): T[] {
  return Object.keys(all) as T[];
}

const PROJECTIONS = members<PrimProjection>({
  "single-point": null,
  orthographic: null,
});
const CELL_LINES = members<PrimCellLines>({
  primitive: null,
  unit: null,
  supercell: null,
  none: null,
});
const GRIDS = members<PrimMasterGrid>({
  none: null,
  primitive: null,
  unit: null,
  supercell: null,
});
const ORIGINS = members<PrimOriginPlacement>({corner: null, center: null});
const LATTICE_VECTORS = members<PrimLatticeVectors>({
  origin: null,
  none: null,
  cartesian: null,
});
const PERIODIC_IMAGES = members<PrimPeriodicImages>({on: null, off: null});
const PLACEMENTS = members<PrimSitePlacement>({cell: null, supercell: null});
const GRID_CELLS = Object.keys(BACKGROUND_GRID_CELL_LABELS) as BackgroundGridCell[];
const AXES_MODES = Object.keys(VIEW_AXES_MODE_LABELS) as ViewAxesMode[];
const AXES_ORDERS = Object.keys(VIEW_AXES_ORDERS) as ViewAxesOrder[];

// -- Writing --

// The state as text: JSON, laid out to be read.
export function formatPrimViewState(state: PrimViewState): string {
  return stringify(rounded({version: PRIM_VIEW_STATE_VERSION, ...state}), "");
}

// How many decimals a number is written to.
//
// The camera's axes are the reason there is a limit at all: a view that has
// been dragged into place carries a tail of floating point with it, and
// "4.440892098500626e-16" is zero to anyone reading -- and to the view, which
// squares the axes up again when it takes them back. Six decimals is far finer
// than the tolerance any of this is worked out to.
const DECIMALS = 6;

function rounded(value: unknown): unknown {
  if (typeof value === "number") {
    return Number(value.toFixed(DECIMALS));
  }
  if (Array.isArray(value)) {
    return value.map(rounded);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, rounded(item)]),
    );
  }
  return value;
}

// JSON.stringify's own layout puts every number of a matrix on a line of its
// own, which turns a three by three into fifteen lines and hides the shape of
// it. Here a row of numbers stays on one line and nothing else does.
function stringify(value: unknown, indent: string): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }

  const inner = `${indent}  `;

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "[]";
    }
    if (value.every((item) => item === null || typeof item !== "object")) {
      return `[${value.map((item) => JSON.stringify(item)).join(", ")}]`;
    }
    const items = value.map((item) => `${inner}${stringify(item, inner)}`);
    return `[\n${items.join(",\n")}\n${indent}]`;
  }

  const entries = Object.entries(value).filter(([, item]) => item !== undefined);
  if (entries.length === 0) {
    return "{}";
  }
  const lines = entries.map(
    ([key, item]) => `${inner}${JSON.stringify(key)}: ${stringify(item, inner)}`,
  );
  return `{\n${lines.join(",\n")}\n${indent}}`;
}

// -- Reading --

export interface ParsedPrimViewState {
  // What was read, or null if anything at all was wrong with it. All or
  // nothing: a state half applied leaves a view that is neither the one pasted
  // nor the one that was there.
  state: PrimViewState | null;

  // What was wrong, in the words to put under the box. One line per fault,
  // rather than the first one only, so a hand-written text can be fixed in one
  // pass.
  problems: string[];
}

export function parsePrimViewState(text: string): ParsedPrimViewState {
  if (text.trim() === "") {
    return {state: null, problems: ["Nothing to apply: the box is empty."]};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const said = error instanceof Error ? error.message : String(error);
    return {state: null, problems: [`Not JSON: ${said}`]};
  }

  const problems: string[] = [];
  const root = readObject(parsed, "the state", problems);
  if (root === undefined) {
    return {state: null, problems};
  }

  const state: PrimViewState = {};
  let named = 0;

  const take = <T>(key: keyof PrimViewState, value: T | undefined) => {
    if (value !== undefined) {
      // The cast is the price of one assignment for eight differently typed
      // fields; each `value` is read by its own reader just above the call.
      (state as Record<string, unknown>)[key] = value;
      named += 1;
    }
  };

  take("project", readString(root.project, "project", problems));

  const highlighting = readObject(root.highlighting, "highlighting", problems);
  if (highlighting !== undefined) {
    take("highlighting", group({
      key: readString(highlighting.key, "highlighting.key", problems),
      value: readString(highlighting.value, "highlighting.value", problems),
    }));
  }

  const markers = readObject(root.markers, "markers", problems);
  if (markers !== undefined) {
    take("markers", group({
      scale: readNumber(markers.scale, "markers.scale", problems, {
        min: MARKER_SCALE_MIN,
        max: MARKER_SCALE_MAX,
      }),
      unhighlighted_scale: readNumber(
        markers.unhighlighted_scale,
        "markers.unhighlighted_scale",
        problems,
        {min: UNHIGHLIGHTED_SCALE_MIN, max: UNHIGHLIGHTED_SCALE_MAX},
      ),
      outline_width: readNumber(
        markers.outline_width,
        "markers.outline_width",
        problems,
        {min: OUTLINE_WIDTH_MIN, max: OUTLINE_WIDTH_MAX},
      ),
    }));
  }

  const supercell = readObject(root.supercell, "supercell", problems);
  if (supercell !== undefined) {
    take("supercell", group({
      prim_to_unit: readMatrix(
        supercell.prim_to_unit,
        "supercell.prim_to_unit",
        problems,
      ),
      prim_to_super: readMatrix(
        supercell.prim_to_super,
        "supercell.prim_to_super",
        problems,
      ),
      transformation: readMatrix(
        supercell.transformation,
        "supercell.transformation",
        problems,
      ),
      mult: readNumber(supercell.mult, "supercell.mult", problems, {
        min: 1,
        integer: true,
      }),
    }));
  }

  const symmetry = readObject(root.symmetry, "symmetry", problems);
  if (symmetry !== undefined) {
    take("symmetry", group({
      operation:
        symmetry.operation === null
          ? null
          : readNumber(symmetry.operation, "symmetry.operation", problems, {
              min: 0,
              integer: true,
            }),
      hold_camera: readBoolean(symmetry.hold_camera, "symmetry.hold_camera", problems),
      show_element: readBoolean(
        symmetry.show_element,
        "symmetry.show_element",
        problems,
      ),
    }));
  }

  const options = readObject(root.view_options, "view_options", problems);
  if (options !== undefined) {
    take("view_options", group({
      projection: readChoice(
        options.projection,
        PROJECTIONS,
        "view_options.projection",
        problems,
      ),
      cell_lines: readChoice(
        options.cell_lines,
        CELL_LINES,
        "view_options.cell_lines",
        problems,
      ),
      master_grid: readChoice(
        options.master_grid,
        GRIDS,
        "view_options.master_grid",
        problems,
      ),
      origin: readChoice(options.origin, ORIGINS, "view_options.origin", problems),
      primitive_lattice_vectors: readChoice(
        options.primitive_lattice_vectors,
        LATTICE_VECTORS,
        "view_options.primitive_lattice_vectors",
        problems,
      ),
      unit_cell_lattice_vectors: readChoice(
        options.unit_cell_lattice_vectors,
        LATTICE_VECTORS,
        "view_options.unit_cell_lattice_vectors",
        problems,
      ),
      periodic_images: readChoice(
        options.periodic_images,
        PERIODIC_IMAGES,
        "view_options.periodic_images",
        problems,
      ),
    }));
  }

  const grid = readObject(root.background_grid, "background_grid", problems);
  if (grid !== undefined) {
    take("background_grid", group({
      lattice: readChoice(grid.lattice, GRIDS, "background_grid.lattice", problems),
      cell: readChoice(grid.cell, GRID_CELLS, "background_grid.cell", problems),
      chosen: readMatrix(grid.chosen, "background_grid.chosen", problems, 2),
      vectors: readChoice(
        grid.vectors,
        LATTICE_VECTORS,
        "background_grid.vectors",
        problems,
      ),
    }));
  }

  const axes = readObject(root.projection_axes, "projection_axes", problems);
  if (axes !== undefined) {
    take("projection_axes", group({
      mode: readChoice(axes.mode, AXES_MODES, "projection_axes.mode", problems),
      order: readChoice(axes.order, AXES_ORDERS, "projection_axes.order", problems),
      max_index: readNumber(axes.max_index, "projection_axes.max_index", problems, {
        min: 1,
        integer: true,
      }),
    }));
  }

  const rotation = readObject(root.rotation, "rotation", problems);
  if (rotation !== undefined) {
    take("rotation", group({
      basis: readChoice(rotation.basis, ROTATION_BASES, "rotation.basis", problems),
      angle: readNumber(rotation.angle, "rotation.angle", problems, {
        min: ROTATION_ANGLE_MIN,
        max: ROTATION_ANGLE_MAX,
      }),
    }));
  }

  take("applied", readApplied(root.applied, problems));
  take("view", readView(root.view, problems));

  if (problems.length > 0) {
    return {state: null, problems};
  }
  if (named === 0) {
    return {
      state: null,
      problems: ["Nothing in there: no part of it named anything this view has."],
    };
  }
  return {state, problems};
}

// Where the camera is: the aim, the pan and the zoom, each on its own.
function readView(
  value: unknown,
  problems: string[],
): PrimViewState["view"] | undefined {
  const view = readObject(value, "view", problems);
  if (view === undefined) {
    return undefined;
  }
  return group({
    axes: readViewAxes(view.axes, problems),
    target: readVector(view.target, "view.target", problems),
    height: readNumber(view.height, "view.height", problems, {min: 1e-9}),
  });
}

// The axes, rebuilt rather than taken as written.
//
// A set of view axes is orthonormal and right-handed, and three vectors typed
// into a text are not. `b3` is matched exactly -- it is the direction the view
// looks from, which is what a view is of -- `b1` is put as near as it can be to
// what was asked for, and `b2` follows from those two. Axes written out by this
// view are already such a set and come back unchanged.
function readViewAxes(value: unknown, problems: string[]): ViewAxes | undefined {
  const axes = readObject(value, "view.axes", problems);
  if (axes === undefined) {
    return undefined;
  }
  const b1 = readVector(axes.b1, "view.axes.b1", problems);
  const b3 = readVector(axes.b3, "view.axes.b3", problems);
  if (b1 === undefined || b3 === undefined) {
    if (axes.b1 === undefined || axes.b3 === undefined) {
      problems.push(
        "view.axes: needs b1 and b3, the axes across and out of the screen.",
      );
    }
    return undefined;
  }
  const built = makeViewAxes(
    [b3[0], b3[1], b3[2]],
    [b1[0], b1[1], b1[2]],
    "b3, b1",
  );
  if (built.axes === null) {
    problems.push(`view.axes: ${built.error}`);
    return undefined;
  }
  return built.axes;
}

// What the applied operations have done, whole or not at all.
//
// `null` is a state and not an absence: it says the crystal is where it
// started, which is what "Reset position" asks for.
function readApplied(
  value: unknown,
  problems: string[],
): AppliedOperations | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const applied = readObject(value, "applied", problems);
  if (applied === undefined) {
    return undefined;
  }

  const from = readObject(applied.from, "applied.from", problems);
  const read = {
    rotation: readMatrix(applied.rotation, "applied.rotation", problems, 3, {
      integer: false,
    }),
    centering:
      applied.centering === null
        ? null
        : readVector(applied.centering, "applied.centering", problems),
    travelled: readVector(applied.travelled, "applied.travelled", problems),
    site_rep: readSiteRep(applied.site_rep, problems),
    from:
      from === undefined
        ? undefined
        : {
            transformation: readMatrix(
              from.transformation,
              "applied.from.transformation",
              problems,
            ),
            placement: readChoice(
              from.placement,
              PLACEMENTS,
              "applied.from.placement",
              problems,
            ),
          },
  };

  if (
    read.rotation === undefined ||
    read.centering === undefined ||
    read.travelled === undefined ||
    read.site_rep === undefined ||
    read.from === undefined ||
    read.from.transformation === undefined ||
    read.from.placement === undefined
  ) {
    // Only where nothing else was said about it: a field that was there and
    // wrong has already named itself.
    if (problems.length === 0) {
      problems.push(
        "applied: needs rotation, centering, travelled, site_rep and from -- " +
          "or null for nothing applied.",
      );
    }
    return undefined;
  }

  return {
    rotation: read.rotation,
    centering: read.centering,
    travelled: read.travelled,
    site_rep: read.site_rep,
    from: {
      transformation: read.from.transformation,
      placement: read.from.placement,
    },
  };
}

// CASM's integer site coordinate rep: one sublattice per sublattice, an
// integer matrix, and a translation in unit cells per sublattice. The two
// lists are as long as the prim's basis, whatever that is here, so what is
// checked is that they are the same length as each other.
function readSiteRep(
  value: unknown,
  problems: string[],
): SiteCoordinateRepData | undefined {
  const rep = readObject(value, "applied.site_rep", problems);
  if (rep === undefined) {
    return undefined;
  }
  const matrix = readMatrix(rep.matrix_frac, "applied.site_rep.matrix_frac", problems);
  if (!Array.isArray(rep.sublattice_after) || !Array.isArray(rep.tau_frac)) {
    problems.push(
      "applied.site_rep: expected sublattice_after and tau_frac, one entry each per basis site.",
    );
    return undefined;
  }
  if (rep.sublattice_after.length !== rep.tau_frac.length) {
    problems.push(
      "applied.site_rep: sublattice_after and tau_frac must be the same length.",
    );
    return undefined;
  }
  const sublattices = rep.sublattice_after.map((entry, i) =>
    readNumber(entry, `applied.site_rep.sublattice_after[${i}]`, problems, {
      min: 0,
      integer: true,
    }),
  );
  const taus = rep.tau_frac.map((entry, i) =>
    readVector(entry, `applied.site_rep.tau_frac[${i}]`, problems, {integer: true}),
  );
  if (
    matrix === undefined ||
    sublattices.some((entry) => entry === undefined) ||
    taus.some((entry) => entry === undefined)
  ) {
    return undefined;
  }
  return {
    sublattice_after: sublattices as number[],
    matrix_frac: matrix,
    tau_frac: taus as number[][],
  };
}

// A group with nothing read out of it is not a group: `{"markers": {}}` says
// nothing about the markers, and a field left undefined is one the state does
// not name. Neither belongs in what comes back, which is read field by field by
// whoever applies it.
function group<T extends object>(fields: T): T | undefined {
  const named = Object.entries(fields).filter(([, value]) => value !== undefined);
  return named.length === 0 ? undefined : (Object.fromEntries(named) as T);
}

function readObject(
  value: unknown,
  where: string,
  problems: string[],
): Record<string, unknown> | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    problems.push(`${where}: expected a group of settings, in braces.`);
    return undefined;
  }
  return value as Record<string, unknown>;
}

function readString(
  value: unknown,
  where: string,
  problems: string[],
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    problems.push(`${where}: expected text.`);
    return undefined;
  }
  return value;
}

function readBoolean(
  value: unknown,
  where: string,
  problems: string[],
): boolean | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "boolean") {
    problems.push(`${where}: expected true or false.`);
    return undefined;
  }
  return value;
}

function readChoice<T extends string>(
  value: unknown,
  allowed: T[],
  where: string,
  problems: string[],
): T | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    problems.push(`${where}: expected one of ${allowed.join(", ")}.`);
    return undefined;
  }
  return value as T;
}

function readNumber(
  value: unknown,
  where: string,
  problems: string[],
  bounds: {min?: number; max?: number; integer?: boolean},
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    problems.push(`${where}: expected a number.`);
    return undefined;
  }
  if (bounds.integer && !Number.isInteger(value)) {
    problems.push(`${where}: expected a whole number.`);
    return undefined;
  }
  if (
    (bounds.min !== undefined && value < bounds.min) ||
    (bounds.max !== undefined && value > bounds.max)
  ) {
    const range =
      bounds.max === undefined
        ? `${bounds.min} or more`
        : `between ${bounds.min} and ${bounds.max}`;
    problems.push(`${where}: expected ${range}.`);
    return undefined;
  }
  return value;
}

function readVector(
  value: unknown,
  where: string,
  problems: string[],
  options: {integer?: boolean} = {},
): number[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length !== 3) {
    problems.push(`${where}: expected three numbers.`);
    return undefined;
  }
  const read = value.map((entry, i) =>
    readNumber(entry, `${where}[${i}]`, problems, {integer: options.integer}),
  );
  return read.every((entry) => entry !== undefined)
    ? (read as number[])
    : undefined;
}

// Rows of three, whole numbers unless said otherwise: the matrices the
// settings name are a transformation to a supercell, the two vectors of a
// chosen grid cell, and a site coordinate rep, all of them integer -- and a
// Cartesian rotation, which is not.
function readMatrix(
  value: unknown,
  where: string,
  problems: string[],
  rows = 3,
  options: {integer?: boolean} = {},
): number[][] | undefined {
  const integer = options.integer ?? true;
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length !== rows) {
    const said: Record<number, string> = {2: "two", 3: "three"};
    problems.push(
      `${where}: expected ${said[rows] ?? rows} rows of three` +
        `${integer ? " whole" : ""} numbers.`,
    );
    return undefined;
  }
  const read = value.map((row, i) =>
    readVector(row, `${where}[${i}]`, problems, {integer}),
  );
  return read.every((row) => row !== undefined)
    ? (read as number[][])
    : undefined;
}
