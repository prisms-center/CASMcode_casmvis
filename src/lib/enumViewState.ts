// The enumerations viewer's state as text, to copy out and restore.
//
// The prim viewer's `primViewState.ts` with one group more and two fewer, and
// written in the same form -- see `viewStateText.ts`, which both call for the
// layout and the readers. What is different is what the state is *of*: this
// view is opened on a configuration, so the state names one, and the reader
// who is handed the text can see which.
//
// **The configuration is the group the prim viewer has no counterpart for.**
// A prim is the project's and the route names it; a configuration is one row
// of one listing of one enumeration, and none of that is in the route. So the
// state carries the four things that find it again -- the enumeration, whether
// it is being read as a set or as a list, and the configuration's own name,
// which is the supercell and the id joined.
//
// **There is no `symmetry` group and no `applied`.** Neither is built here:
// the viewer has no Symmetry section and applies no operations, so there is
// nothing to write and nothing that could be pasted in. Both are in
// `Enumerations_viewer_design.md` under "Still to do"; when they arrive they
// take the names the prim viewer already gives them.

import {
  ROTATION_ANGLE_MAX,
  ROTATION_ANGLE_MIN,
  VIEW_AXES_MODE_LABELS,
  VIEW_AXES_ORDERS,
  makeViewAxes,
} from "./viewAxes.ts";
import type {ViewAxes, ViewAxesMode, ViewAxesOrder} from "./viewAxes.ts";
import {ROTATION_BASES} from "./rotationBasis.ts";
import {BACKGROUND_GRID_CELL_LABELS} from "./backgroundGrid.ts";
import type {BackgroundGridCell} from "./backgroundGrid.ts";
import type {EnumSource} from "./enumGeometry.ts";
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
import type {ProjectionAxesSettings, RotationSettings} from "./primViewState.ts";
import {
  formatViewStateText,
  group,
  members,
  readBoolean,
  readChoice,
  readMatrix,
  readNumber,
  readObject,
  readString,
  readVector,
} from "./viewStateText.ts";

// What the state says, group by group. Every field is optional: a state
// written by this view has all of them, and one written by hand may name as
// few as one.
export interface EnumViewState {
  // Which project the state was taken from. Not a setting -- the view is
  // opened at a project by its route -- but worth carrying, since an
  // enumeration or a highlight means something else in another project.
  project?: string;

  // The prim the configuration is of -- the lattice every index in here is
  // against, so that the text says what it means on its own.
  //
  // Written and never read back: the prim belongs to the project, and pasting
  // one view's lattice into another view would not make it true.
  prim?: {lattice_vectors?: number[][]};

  // Which configuration is on screen, and where it was found.
  //
  // `name` is the configuration's full name, the supercell and the id joined
  // -- the name it has in the enumeration, in a file and in a query, and the
  // one thing here a reader would recognise or type. It is split back into
  // its two halves when the state is put on; see `configurationParts`.
  //
  // `source` is carried because the same enumeration read as a set and as a
  // list is two different listings with two different orders, and a name found
  // in one is not at the same place in the other.
  configuration?: {
    enum_id?: string;
    source?: EnumSource;
    name?: string;
  };

  // `show_vacancies` is here rather than in `view_options` because it is a
  // rule about which sites are drawn at all, which is what the rest of this
  // group is: see the Highlighting section.
  highlighting?: {key?: string; value?: string; show_vacancies?: boolean};

  markers?: {
    scale?: number;
    unhighlighted_scale?: number;
    outline_width?: number;
  };

  // `U->S`, what the configuration's own cell is repeated by.
  //
  // The matrix and nothing about how it was being typed: which of the three
  // modes the toggle was on is worked out afresh from the matrix when a state
  // is put on, as it is on the prim viewer and for the same reason -- a mode
  // read back from text could contradict the matrix under it.
  //
  // `P->U` is not here at all. It is the cell the configuration was enumerated
  // in, which the configuration fixes and nobody types; naming it in a state
  // would be naming something that cannot be set.
  repetition?: {matrix?: number[][]};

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

  // What the row of rotate presses under the drawing is set to. The prim
  // viewer's group and the prim viewer's type: the two viewers draw the same
  // three cells, so the same five bases are on offer and the same angle turns
  // by them, and a state copied out of one names the row in the other.
  //
  // Written out field by field here as every group is, rather than shared out
  // of `viewStateText.ts`, which carries the layout and the readers and names
  // no setting. What could drift in *meaning* -- which bases there are, and
  // how far an angle may go -- is single-sourced in `rotationBasis.ts` and
  // `viewAxes.ts`, which both readers call.
  rotation?: RotationSettings;

  // Where the camera is: which way it faces, what it looks at, and how much it
  // takes in -- the aim, the pan and the zoom.
  view?: {
    // b1 to the right on screen, b2 up, b3 out of the screen toward the
    // viewer. Read back through `makeViewAxes`, so a set typed by hand comes
    // out orthonormal; see `readView`.
    axes?: ViewAxes;

    // The point the camera looks at, in Cartesian coordinates.
    target?: number[];

    // The world height taken in at that point.
    height?: number;
  };
}

// The version this view writes. Nothing reads it: fields are read one at a
// time and an unknown one is ignored, so a state from another version gives up
// whatever it still has in common. It is written for a reader, and against the
// day a field has to change its meaning rather than its name.
//
// Its own number, not the prim viewer's: the two states name different groups
// and neither is the other's to version.
export const ENUM_VIEW_STATE_VERSION = 1;

const SOURCES = members<EnumSource>({set: null, list: null});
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
const GRID_CELLS = Object.keys(BACKGROUND_GRID_CELL_LABELS) as BackgroundGridCell[];
const AXES_MODES = Object.keys(VIEW_AXES_MODE_LABELS) as ViewAxesMode[];
const AXES_ORDERS = Object.keys(VIEW_AXES_ORDERS) as ViewAxesOrder[];

// -- Writing --

export function formatEnumViewState(state: EnumViewState): string {
  return formatViewStateText(ENUM_VIEW_STATE_VERSION, state);
}

// -- Reading --

export interface ParsedEnumViewState {
  // What was read, or null if anything at all was wrong with it. All or
  // nothing: a state half applied leaves a view that is neither the one pasted
  // nor the one that was there.
  state: EnumViewState | null;

  // What was wrong, in the words to put under the box. One line per fault,
  // rather than the first one only, so a hand-written text can be fixed in one
  // pass.
  problems: string[];
}

export function parseEnumViewState(text: string): ParsedEnumViewState {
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

  const state: EnumViewState = {};
  let named = 0;

  const take = <T>(key: keyof EnumViewState, value: T | undefined) => {
    if (value !== undefined) {
      // The cast is the price of one assignment for eight differently typed
      // fields; each `value` is read by its own reader just above the call.
      (state as Record<string, unknown>)[key] = value;
      named += 1;
    }
  };

  take("project", readString(root.project, "project", problems));

  const configuration = readObject(root.configuration, "configuration", problems);
  if (configuration !== undefined) {
    take("configuration", group({
      enum_id: readString(configuration.enum_id, "configuration.enum_id", problems),
      source: readChoice(
        configuration.source,
        SOURCES,
        "configuration.source",
        problems,
      ),
      name: readConfigurationName(configuration.name, problems),
    }));
  }

  const highlighting = readObject(root.highlighting, "highlighting", problems);
  if (highlighting !== undefined) {
    take("highlighting", group({
      key: readString(highlighting.key, "highlighting.key", problems),
      value: readString(highlighting.value, "highlighting.value", problems),
      show_vacancies: readBoolean(
        highlighting.show_vacancies,
        "highlighting.show_vacancies",
        problems,
      ),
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

  const repetition = readObject(root.repetition, "repetition", problems);
  if (repetition !== undefined) {
    take("repetition", group({
      matrix: readMatrix(repetition.matrix, "repetition.matrix", problems),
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

// A configuration's full name, checked here rather than where it is applied.
//
// A name that will not split names no configuration, and the reader is owed
// that before anything is put on -- a bare id would otherwise be taken as a
// name, find nothing, and look like a configuration that had gone missing.
function readConfigurationName(
  value: unknown,
  problems: string[],
): string | undefined {
  const name = readString(value, "configuration.name", problems);
  if (name === undefined) {
    return undefined;
  }
  const cut = name.lastIndexOf("/");
  if (cut <= 0 || cut === name.length - 1) {
    problems.push(
      "configuration.name: expected a supercell and an id joined by a slash, " +
        'as in "SCEL4_2_2_1_0_0_0/12".',
    );
    return undefined;
  }
  return name;
}

// Where the camera is: the aim, the pan and the zoom, each on its own.
function readView(
  value: unknown,
  problems: string[],
): EnumViewState["view"] | undefined {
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
