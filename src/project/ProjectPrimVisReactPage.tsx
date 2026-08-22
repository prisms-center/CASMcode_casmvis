// The prim view, drawn in the browser with react-three-fiber, at
// /project/<proj_id>/prim/react/vis.
//
// The react counterpart of ProjectPrimVisPage, which embeds the Bokeh prim
// dashboard. Both show the same prim; this one keeps the durable part of the
// work in `lib/PrimStructureView.tsx`, which takes a prim geometry and draws
// it, and leaves only the controls here.

import {useEffect, useMemo, useRef, useState} from "react";
import type {ReactNode} from "react";
import {useNavigate, useParams} from "react-router-dom";

import Alert, {AlertColor} from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import StopIcon from "@mui/icons-material/Stop";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import {useColorScheme} from "@mui/material/styles";

import CenteredProjectLayout from "./CenteredProjectLayout.tsx";
import ProjectAppBar from "./ProjectAppBar.tsx";
import {ProjectProvider, useProject} from "./ProjectContext";
import ProjectSidebar from "./ProjectSideBar";
import NotFound from "../components/NotFound.tsx";
import SelectForm from "../components/SelectForm.tsx";
import {ProjectData} from "../lib/model.ts";
import {
  IDENTITY_TRANSFORMATION,
  PrimGeometryData,
  PrimSiteAttribute,
  SITE_ATTRIBUTES,
  CellSymmetryData,
  PrimSymmetryData,
  SiteCoordinateRepData,
  SupercellData,
  SupercellOperationData,
  TransformationMatrix,
  defaultAttributeValue,
  fetchPrimGeometry,
  EquivalentSupercellsData,
  fetchCanonicalSupercell,
  fetchEquivalentSupercells,
  fetchPrimSymmetry,
  fetchSupercell,
  fetchSupercellSymmetry,
  transformationParam,
  formatCoordinate,
  getSiteAttribute,
  siteAttributeValues,
  transformationDeterminant,
} from "../lib/primGeometry";
import {
  NO_CELL_SHIFT,
  NO_TRANSLATION,
  NO_ROTATION,
  accumulateTranslation,
  centeringOffset,
  composeRotations,
  invertOperation,
  splitCellTranslation,
} from "../lib/cellTranslation";
import {
  composeSiteReps,
  identitySiteRep,
  invertSiteRep,
} from "../lib/siteCoordinateRep";
import ProjectionAxesControl from "../lib/ProjectionAxesControl";
import MatrixField from "../lib/MatrixField";
import SegmentedCaps from "../lib/SegmentedCaps";
import SettingsPanel from "../lib/SettingsPanel";
import SummaryBlock from "../lib/SummaryBlock";
import {
  countedSymmetry,
  determinant,
  primSummary,
  volumeRatio,
} from "../lib/primSummary";
import type {CellSymmetry} from "../lib/primSummary";
import {
  SUPER_EDIT_CAPS,
  SUPER_MODE_CAPS,
  UNIT_CELL_TYPE_LABELS,
  cellVectorsOf,
  equalMatrix,
  isIntegerMatrix,
  modeOf,
  narrowedTo,
  primToSuperOf,
  roundMatrix,
  turnedBy,
  unitCellTypeOf,
  unitToSuperOf,
  widenedTo,
  withEntry,
} from "../lib/supercellMatrices";
import type {
  SuperEdit,
  SuperMode,
  UnitCellType,
} from "../lib/supercellMatrices";
import {usePrimChrome} from "../lib/primViewChrome";
import {
  backgroundGridValue,
  highlightingValue,
  symmetryValue,
  viewOptionsValue,
} from "../lib/sectionValues";
import {SiteMotion, makeSiteMotion} from "../lib/siteMotion";
import {
  inversionPoint,
  operationAxis,
  operationPlane,
} from "../lib/symmetryElements";
import {
  MAX_INDEX_DEFAULT,
  ROTATION_ANGLE_DEFAULT,
  VIEW_AXES_MODE_CELL,
  ViewAxes,
  makeViewAxes,
} from "../lib/viewAxes";
import ProjectionAxesValue from "../lib/ProjectionAxesValue";
import RotationControl from "../lib/RotationControl";
import type {RotationBasis} from "../lib/rotationBasis";
import {formatPrimViewState, parsePrimViewState} from "../lib/primViewState";
import {CHIP_HOVER, primViewChips} from "../lib/primViewChips";
import type {PrimDrawnCounts} from "../lib/primViewChips";
import type {
  PrimViewState,
  ProjectionAxesSettings,
} from "../lib/primViewState";
import {BACKGROUND_GRID_CELL_LABELS} from "../lib/backgroundGrid";
import type {BackgroundGridCell} from "../lib/backgroundGrid";
import PrimStructureView, {
  BACKGROUND_GRID_CHOSEN_DEFAULT,
  BACKGROUND_GRID_LABELS,
  BACKGROUND_VECTORS_LABELS,
  CELL_LINES_LABELS,
  LATTICE_VECTORS_LABELS,
  MASTER_GRID_LABELS,
  MARKER_SCALE_DEFAULT,
  OUTLINE_WIDTH_DEFAULT,
  ORIGIN_PLACEMENT_LABELS,
  SITE_PLACEMENT_FOR_CELL_LINES,
  PrimBackgroundGrid,
  PrimCellLines,
  PrimColorBy,
  PrimMasterGrid,
  PrimHighlight,
  PERIODIC_IMAGES_LABELS,
  PrimLatticeVectors,
  PrimOriginPlacement,
  PrimPeriodicImages,
  PrimProjection,
  UNHIGHLIGHTED_SCALE_DEFAULT,
  VIEW_RADIUS,
  CameraStand,
  makeCameraOrientationLink,
  viewAxesFromCamera,
} from "../lib/PrimStructureView";
import MarkersSettings from "../lib/MarkersSettings";
import {primLegendEntries} from "../lib/drawnOccupants";

const VIEW_CAPTION =
  "Each basis site of the prim is drawn as its first allowed occupant.";

// The "no highlight" option, which is the default.
const NO_HIGHLIGHT = "none";

// How sites are colored. The view can color them three ways, but the picker
// for it is gone for now: sites are drawn as their first allowed occupant, in
// the color of that occupant's chemical name.
const COLOR_BY: PrimColorBy = "default_chemical_name";

// How long to wait before asking the server which unit cells a supercell
// holds. Typing "12" passes through "1", and the supercell that names is not
// worth a request of its own.
const SUPERCELL_DEBOUNCE_MS = 250;

// How long each equivalent supercell is shown for while touring them.
const TOUR_INTERVAL_MS = 1200;

// How long the structure is held still between applications, while an
// operation is being applied over and over.
//
// A pause and not an interval: the operation sets its own pace, since the
// atoms turn at a fixed rate and a 2-fold takes twice as long to travel as a
// 4-fold. Timing the next step from where the last one stopped gives the same
// pause whatever the operation, instead of a clock that has to be slow enough
// for the slowest of them.
const APPLY_PAUSE_MS = 500;

// Below this a translation counts as having nothing left over for the atoms to
// carry on their own, in Angstroms. The split has already taken off the whole
// cells, with a tolerance of its own; this has only to tell a real fraction of
// a cell from the rounding a long chain of Cartesian operations leaves behind.
const REMAINDER_TOLERANCE = 1e-6;

// Where the drawing stands relative to the cells the server describes.
//
// `centering` is the offset that puts the block around the origin, carried
// from one supercell to the next once operations start being applied, or null
// to take the drawn supercell's own answer. `travelled` is what the operations
// have carried the atoms by on top of it. Both are Cartesian.
interface CarriedOffsets {
  // What the applied operations have turned the structure by, all told. The
  // atoms are carried by it rather than asked for again -- see
  // `makeDrawnSites` for why the server cannot describe where they went.
  rotation: number[][];

  centering: number[] | null;
  travelled: number[];

  // The same run of operations, read as CASM's exact integer site coordinate
  // rep instead of a Cartesian rotation -- what the hover readout applies to
  // a site's own `(b, i, j, k)` to say where it is now. Null for the
  // identity, the same way `centering` null means nothing is carried: no
  // prim is loaded yet to build one from, and none is needed while it would
  // only be the identity.
  siteRep: SiteCoordinateRepData | null;
}

// Nothing carried: the block sits where the drawn supercell says, and the
// atoms have not travelled.
const AT_HOME: CarriedOffsets = {
  rotation: NO_ROTATION,
  centering: null,
  travelled: NO_TRANSLATION,
  siteRep: null,
};

// What `U->S` reads as when there is no answer to be had: a unit cell with no
// volume cannot be divided into, and a matrix of zeros says the supercell is
// no number of it at all. The settings allow such a cell to be typed on the
// way to one that has volume, and the message under the view names it.
const NO_CELL = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

// How wide the settings rail is. Enough for four Miller-Bravais indices
// across, which is the widest thing in it.
const RAIL_WIDTH = 372;

// How far the rail scrolls past its own end. See where it is used.
const RAIL_SCROLL_PAST = "50vh";

// How tall the state text box is, in rows, and how much room is kept under it
// for what came of the last press.
//
// Both are fixed, and the box is fewer rows than it was in the rail: it now
// spans the width of the drawing rather than a 372px column, so a line of the
// state wraps far less and six rows show as much as ten did. Fixed because
// what is below the strip is the drawing itself -- a box that grew with what
// was pasted into it, or a fault that appeared under one, would push the view
// down the page while it was being read. A long state scrolls inside the box
// and a long fault scrolls under it.
const STATE_BOX_ROWS = 6;
const STATE_MESSAGE_HEIGHT = 40;

// The bar above the drawing.
//
// `CAP_*` is the shape every press in it takes: flat, outlined, and small
// capitals, so that five of them in a row over the drawing read as a set of
// controls rather than as the loudest thing on the page.
const CAP_RADIUS = 6;
const CAP_FONT_SIZE = 11;
const CAP_LETTER_SPACING = "0.6px";

// The eyebrow over the prim's name, at the same size and tracking as the
// rail's own `SETTINGS`: both name what is under them once and are not meant
// to be read again.
const EYEBROW_FONT_SIZE = 10;
const EYEBROW_LETTER_SPACING = "1.8px";

// The prim's name. Bold, not the 500 the drawings carry: the face is
// monospaced and so has no narrow letters to darken a word, and at 500 the
// name is barely a step off the eyebrow above it. The same reason the rail's
// section titles ship at 700 -- see the design notes.
const TITLE_FONT_SIZE = 20;
const TITLE_WEIGHT = 700;

// What the two projections are called on the toggle in the bar, and what the
// pointer resting on each says.
//
// Not `PROJECTION_LABELS`, which names a choice in a list ("Single point"): a
// cap has room for one word, and the pair is read as one control rather than
// as two entries of a menu.
//
// A cap is five small capitals, which is room for what it is called and none
// for what it does -- so each carries a hover, as the chips beside them do.
// The two here say what the choice does to the drawing rather than naming the
// projection again, since the label is the name already.
const PROJECTION_CAPS: {key: PrimProjection; label: string; hover: string}[] = [
  {
    key: "single-point",
    label: "PERSP",
    hover: "draw in perspective, so a cell shrinks with distance",
  },
  {
    key: "orthographic",
    label: "ORTHO",
    hover: "draw without perspective, so equal lengths stay equal",
  },
];

// What the three presses beside the toggle say.
//
// `RESET` names the camera, because that is the whole of what it moves and the
// rail's own settings are what a reader would fear for. The default position
// is worked out rather than stored -- `FrameCamera` aims along
// `INITIAL_VIEW_DIRECTION` and backs off far enough to hold whatever is drawn
// -- so a supercell comes back further out than a prim does.
//
// The other two name the state, which their group already names above them --
// so what the hover adds is where the state goes and where it comes from.
const RESET_HOVER = "reset to the default camera position";
const COPY_STATE_HOVER = "copy viewer state to the clipboard";
const PASTE_STATE_HOVER = "paste viewer state";

// How wide a setting's select is. Only one fits across the rail, so they share
// a width and read as a column rather than as a ragged stack. What decides the
// number is the longest label and the longest choice under one -- "Primitive
// lattice vectors" over "With the Cartesian axes" -- neither of which is to be
// ellipsized. The operation select is deliberately narrower; see it for why.
const SELECT_WIDTH = 300;

// A matrix from a payload, or from the arithmetic, as the three-by-three the
// settings hold. The rows are copied rather than adopted: what comes back from
// a request is the response's, and what is typed next must not write into it.
function asMatrix(m: number[][]): TransformationMatrix {
  return [
    [m[0][0], m[0][1], m[0][2]],
    [m[1][0], m[1][1], m[1][2]],
    [m[2][0], m[2][1], m[2][2]],
  ];
}

// The named symmetry of the two drawn cells, as the last answer gave it.
//
// Kept as a pair rather than as a map of every matrix ever asked about: two
// cells is all a drawing has. Which matrices the pair answers is deliberately
// not kept -- see the merge below, where a row holds what it has whether or
// not the answer is still the current cell's.
interface NamedCells {
  unit: CellSymmetryData;
  super: CellSymmetryData;
}

// One cell's symmetry as the Summary block reads it.
//
// The names differ on the two sides on purpose: the payload is CASM's, whose
// field names are its own, and the block's are the block's. This is the one
// place the two meet.
function asCellSymmetry(
  data: CellSymmetryData | null | undefined,
): CellSymmetry | null {
  return data === null || data === undefined
    ? null
    : {
        spaceGroup: data.space_group,
        spaceGroupNumber: data.space_group_number,
        pointGroup: data.point_group,
        ops: data.n_operations,
      };
}

// A state pasted from another project, waiting for that project's page.
//
// Module scope, and not a ref, because the page it is waiting for is not this
// page: a state naming another prim sends the view to that project, and a
// change of project builds the page again from nothing -- which is the whole
// of the rule and is what the `key` at the foot of this file does. This is the
// one thing that crosses that boundary, and it crosses because the reader
// asked for it: they pressed PASTE on a state naming another prim, and the
// answer to that press cannot die with the page it was pressed on.
//
// The text is carried with it so the box on the other side can be filled with
// what was pasted: an answer has to be readable beside what caused it.
//
// Read once and cleared, so a change of project that nobody asked a question
// with -- or a reload -- starts with nothing pending.
let pendingRestore: {state: PrimViewState; text: string} | null = null;

function ProjectPrimVisReactPageImpl({proj_id}: {proj_id: string}) {
  useColorScheme();
  const chrome = usePrimChrome();
  const navigate = useNavigate();
  const toolbar_height = 80;

  // -- Context from ProjectProvider --
  const {fetchProjects} = useProject();

  // -- Project selection state --
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>(proj_id);

  // -- Prim geometry --
  const [geometry, setGeometry] = useState<PrimGeometryData | null>(null);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  // -- View state --
  // The three lattices the drawing is built from are carried as two integer
  // matrices, and the third follows from them. See `supercellMatrices.ts`.
  //
  // The unit cell -- `P->U`, the cell the drawing is read and outlined in.
  // Which kind was asked for is held apart from the matrix, because an
  // operation turns the matrix without changing what kind of cell it is: the
  // image of a primitive cell is a primitive cell, written in turned
  // coordinates.
  // `unitMode` is how much of the matrix the boxes offer, as it is for the
  // supercell below: a cell of the reader's own is typed under the same
  // constraints, and a unit cell is a supercell of the prim like any other.
  const [unitCellType, setUnitCellType] = useState<UnitCellType>("primitive");
  const [unitMode, setUnitMode] = useState<SuperMode>("scale");
  const [primToUnit, setPrimToUnit] = useState<TransformationMatrix>(
    IDENTITY_TRANSFORMATION,
  );

  // The supercell. `superMatrix` is whichever of `U->S` and `P->S` the SET
  // toggle is on -- the one being typed into -- and the other is worked out
  // from it and the unit cell. `superMode` is how much of it the boxes offer:
  // one repeat count, a diagonal, or every entry.
  const [superEdit, setSuperEdit] = useState<SuperEdit>("unit_to_super");
  const [superMode, setSuperMode] = useState<SuperMode>("scale");
  const [superMatrix, setSuperMatrix] = useState<TransformationMatrix>(
    IDENTITY_TRANSFORMATION,
  );

  // Which unit cells the supercell holds, from the server.
  const [supercell, setSupercell] = useState<SupercellData | null>(null);

  // What the prim's symmetry and its lattice's are called, and what each
  // drawn cell's factor group is called. The first is settled by the prim and
  // is asked for once; the second follows the matrices and is asked for as
  // they settle, keyed by the matrix it answers so that an answer for a cell
  // that has since changed is not read onto the new one. Two keys at most --
  // the unit cell and the supercell -- and the pair is replaced rather than
  // added to, so nothing accumulates over a session.
  const [primSymmetry, setPrimSymmetry] = useState<PrimSymmetryData | null>(null);

  // The conventional cell of the prim lattice, as the matrix `C = P T`, or null
  // for a lattice that is not centred -- whose conventional cell is the prim
  // cell, and where the choice would do nothing. It arrives with the prim's
  // symmetry, one request per project.
  const conventionalCell =
    primSymmetry?.conventional?.transformation_matrix_to_conventional ?? null;
  const [namedCells, setNamedCells] = useState<NamedCells | null>(null);

  // The block the atoms are carried from, frozen at the first operation
  // applied since the last time the structure was put back. Null while nothing
  // has been applied, when the latest answer is the block and the atoms are
  // simply drawn where it says.
  const [frozenBase, setFrozenBase] = useState<SupercellData | null>(null);
  const [supercellError, setSupercellError] = useState<string>("");

  // The supercells equivalent to this one, and which of them this is.
  const [equivalents, setEquivalents] =
    useState<EquivalentSupercellsData | null>(null);

  // Whether to walk through the equivalents on a timer.
  const [touring, setTouring] = useState(false);

  // The prim factor group operation chosen to apply, by its index in that
  // group, and whether to keep applying it on a timer.
  const [operationIndex, setOperationIndex] = useState<number | null>(null);
  const [applying, setApplying] = useState(false);

  // Whether choosing an operation leaves the camera where it is. Off by
  // default, so that choosing one aims the view at it -- which is the whole
  // point of the aiming -- but a view set on purpose is worth keeping, and
  // there is no way to ask for the aim back once it has been overridden (a
  // `Select` reports nothing when the value it is given does not change, so
  // choosing the same operation again cannot restore it).
  const [holdCamera, setHoldCamera] = useState(false);

  // Whether to draw the chosen operation's own symmetry element -- the line it
  // turns the crystal about, the point it carries the crystal through, or
  // both. On by default: it is where the operation *is*, and the arrows below
  // it are about to swing the atoms around it.
  const [showElement, setShowElement] = useState(true);

  // The atoms travelling under an operation, and what is waiting on them: the
  // supercell the operation lands on, and the operation itself, whose
  // translation is added to the running total once they arrive.
  const [motion, setMotion] = useState<SiteMotion | null>(null);
  const pendingRef = useRef<{
    transformation: TransformationMatrix;
    matrix: number[][];
    translation: number[];
    centering: number[];
    siteRep: SiteCoordinateRepData;
  } | null>(null);

  // Whether an application is under way: set the instant one starts and
  // cleared when the atoms land. See `applyOperation` for why a ref and not
  // `motion` alone.
  const applyInFlightRef = useRef(false);

  // How long to wait before asking about the matrix now named -- which cells it
  // holds, and what the operations do to it. The debounce is there for typing,
  // and an applied operation is not typing: its matrix arrives whole, and until
  // both answers come back the step cannot be followed by another. Waiting a
  // quarter second to start asking is a quarter second of that, twice, every
  // step.
  const supercellDelayRef = useRef(SUPERCELL_DEBOUNCE_MS);
  const equivalentsDelayRef = useRef(SUPERCELL_DEBOUNCE_MS);

  // Where the drawing stands, in Cartesian coordinates: what centering asks
  // for, and what the applied operations have carried the atoms by on top of
  // it.
  //
  // The atoms are left where the operations put them rather than being brought
  // back inside the cell, so `travelled` grows by the translation of each
  // operation applied -- turned by that operation first, as composing two
  // space group operations turns the translation of the first. Whole cells of
  // the total are passed to the lattice, which can follow them and stay on its
  // own points; the fraction left over is what the atoms stand off their
  // corners by, and it is the translation of a screw or a glide made visible.
  //
  // `centering` is *carried* rather than worked out afresh for each supercell.
  // An operation carries the block bodily, centering and all, and a rotation
  // about the origin takes a block centred on the origin to another centred on
  // it -- so the image of the shift in effect is the shift that keeps the
  // block where the operation left it. A fresh answer for the new cell is half
  // its diagonal rounded, which is a different whole number of cells, and
  // drawing that against atoms carried by the operation is what made the block
  // hop. Null means nothing is being carried and the drawn supercell's own
  // answer is used.
  //
  // Two of each are kept, because an offset and the supercell it belongs to
  // have to take effect in the same breath. Which cells a supercell holds is a
  // request, so the answer for the one an operation lands on arrives a moment
  // after the operation is applied; an offset that moved ahead of it would be
  // drawn against the *previous* supercell, dropping the atoms back into the
  // lattice they had just left. So `settled` goes with what is on screen and
  // `requested` waits for its answer, and they change places when it arrives.
  const [carried, setCarried] = useState<{
    settled: CarriedOffsets;
    requested: CarriedOffsets;
  }>({settled: AT_HOME, requested: AT_HOME});
  const [highlightKey, setHighlightKey] = useState<string>(NO_HIGHLIGHT);
  const [highlightValue, setHighlightValue] = useState<string>("");
  const [projection, setProjection] = useState<PrimProjection>("single-point");
  const [cellLines, setCellLines] = useState<PrimCellLines>("unit");
  const [originPlacement, setOriginPlacement] =
    useState<PrimOriginPlacement>("corner");
  const [latticeVectors, setLatticeVectors] =
    useState<PrimLatticeVectors>("origin");
  const [unitLatticeVectors, setUnitLatticeVectors] =
    useState<PrimLatticeVectors>("none");

  // The fixed reference lattice drawn behind the cell lines, and what starts it
  // over: it covers where the drawing has been since the last time the
  // structure was put back.
  const [masterGrid, setMasterGrid] = useState<PrimMasterGrid>("none");
  const [backgroundGrid, setBackgroundGrid] = useState<PrimBackgroundGrid>("none");
  const [backgroundGridCell, setBackgroundGridCell] =
    useState<BackgroundGridCell>("axes");
  const [backgroundGridChosen, setBackgroundGridChosen] = useState<number[][]>(
    BACKGROUND_GRID_CHOSEN_DEFAULT,
  );
  const [backgroundGridVectors, setBackgroundGridVectors] =
    useState<PrimLatticeVectors>("origin");
  const [gridReset, setGridReset] = useState(0);

  // On by default: a cell drawn with an atom at one corner and none at the
  // other seven is the stranger of the two pictures.
  const [periodicImages, setPeriodicImages] =
    useState<PrimPeriodicImages>("on");

  // Whether the projection axes section is open, which is when its readouts
  // are worth keeping up with the camera.
  const [axesOpen, setAxesOpen] = useState(false);

  // Aiming the view: the axes last asked for, and how the projection axes
  // panel is told which axes the view is looking along now.
  const [viewAxes, setViewAxes] = useState<ViewAxes | null>(null);
  const orientationLink = useMemo(makeCameraOrientationLink, []);

  // The projection axes panel keeps its own settings; these are what it last
  // reported, for the settings text to carry, and what it is to be given back
  // when a settings text is applied. A new object is what asks it to take
  // them, so `axesSettingsToApply` is only ever replaced, never edited.
  // Where the camera is to stand, when a settings text has said: a new object
  // is what asks the view to take it, as `viewAxes` is.
  const [viewStand, setViewStand] = useState<CameraStand | null>(null);

  const [axesSettings, setAxesSettings] = useState<ProjectionAxesSettings>({});
  const [axesSettingsToApply, setAxesSettingsToApply] =
    useState<ProjectionAxesSettings | undefined>(undefined);

  // The row of rotate presses under the drawing: which three axes a press
  // turns about, and how far one press goes. Kept here rather than in the row
  // itself, since the settings text carries both -- see `RotationControl`.
  const [rotationBasis, setRotationBasis] = useState<RotationBasis>("view");
  const [rotationAngle, setRotationAngle] = useState(ROTATION_ANGLE_DEFAULT);

  // The settings as text, in the strip under the bar above the view: what was
  // last copied out or pasted in, what was wrong with it, and what became of
  // it. `stateOpen` is whether the strip is drawn at all -- see it for why it
  // is not always.
  const [stateText, setStateText] = useState("");
  const [stateProblems, setStateProblems] = useState<string[]>([]);
  const [stateNote, setStateNote] = useState("");
  const [stateOpen, setStateOpen] = useState(false);

  // How much of the prim is on screen, as the view counts it: what the chips
  // in the bar carry. Null until the view has drawn anything.
  //
  // `setCounts` is what is handed to the view, and nothing else: it is stable
  // across renders, and the view reports only when the counts change, so this
  // costs one render per change to the drawing and none at all to the camera.
  const [counts, setCounts] = useState<PrimDrawnCounts | null>(null);

  // Bumped by RESET VIEW, which the view watches as `viewReset`: a press is
  // not a state to hold, so what is passed is a number that has gone up.
  const [viewReset, setViewReset] = useState(0);
  const [markerScale, setMarkerScale] = useState<number>(MARKER_SCALE_DEFAULT);
  const [unhighlightedScale, setUnhighlightedScale] = useState<number>(
    UNHIGHLIGHTED_SCALE_DEFAULT,
  );
  const [outlineWidth, setOutlineWidth] = useState<number>(
    OUTLINE_WIDTH_DEFAULT,
  );

  // Snackbar state:
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage] = useState("");
  const [snackbarSeverity] = useState<AlertColor>("success");
  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
  };

  const handleProjectChange = (event: SelectChangeEvent<string>) => {
    setSelectedProject(event.target.value);
    navigate(`/project/${event.target.value}/prim/react/vis`);
  };

  // Fetch projects data
  useEffect(() => {
    const fetchData = async () => {
      const data = await fetchProjects();
      if (data) {
        setProjects(data.projects);
      }
    };
    fetchData();
  }, []);

  // Fetch the prim geometry.
  //
  // Nothing is dropped first, and nothing needs to be: this page belongs to
  // one project for as long as it is mounted -- see the `key` on it at the
  // foot of this file -- so there is no previous prim's answers to clear, and
  // no moment at which they could be read against this prim's basis.
  useEffect(() => {
    let isActive = true;
    const run = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchPrimGeometry(proj_id);
        if (isActive) {
          setGeometry(data);
        }
      } catch (e: any) {
        if (isActive) {
          const detail = e.response?.data?.detail;
          setError(detail ? String(detail) : String(e.message));
          setGeometry(null);
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };
    run();
    return () => {
      isActive = false;
    };
  }, [proj_id]);

  const projectSelectForm = useMemo(
    () => (
      <SelectForm
        id={"projects"}
        labelID={"projects-label"}
        label={"Projects"}
        value={selectedProject}
        setValue={setSelectedProject}
        items={projects.map((item: ProjectData) => ({value: item.id}))}
        handleChange={handleProjectChange}
      />
    ),
    [projects, selectedProject],
  );

  const highlightAttribute: PrimSiteAttribute | null =
    highlightKey === NO_HIGHLIGHT ? null : getSiteAttribute(highlightKey);

  const highlightValues = useMemo(() => {
    if (!geometry || highlightAttribute === null) {
      return [];
    }
    return siteAttributeValues(geometry.sites, highlightAttribute);
  }, [geometry, highlightAttribute]);

  const highlight: PrimHighlight | null =
    highlightAttribute !== null && highlightValue !== ""
      ? {attribute: highlightAttribute, value: highlightValue}
      : null;

  const handleHighlightKeyChange = (event: SelectChangeEvent<string>) => {
    const key = event.target.value;
    setHighlightKey(key);

    // Start on a value that matches something, so choosing an attribute
    // highlights sites immediately.
    const attribute = key === NO_HIGHLIGHT ? null : getSiteAttribute(key);
    if (!geometry || attribute === null) {
      setHighlightValue("");
      return;
    }
    setHighlightValue(defaultAttributeValue(geometry.sites, attribute));
  };

  // The running translation is an account of what the applied operations have
  // done to *these* atoms, so anything that draws a different set of them ends
  // it: a supercell typed by hand, a jump to another equivalent, a new
  // multiplier, a new prim.
  const forgetTranslation = () => {
    setCarried({settled: AT_HOME, requested: AT_HOME});
    setFrozenBase(null);
  };

  // Put the structure back where it started: nothing carried at all, and the
  // supercell now drawn drawn at rest. That is what the view's "Reset position"
  // asks for.
  //
  // Every applied operation is a space group operation, so it carries the atoms
  // from sites of the crystal onto sites of the crystal, and the accumulated
  // rotation and translation are the composition of them all. That is why the
  // two have to be dropped *together*: the rotation of a screw or a glide is
  // not by itself an operation of the space group, so keeping it while
  // subtracting the translation would leave the atoms nowhere the crystal has
  // sites at all. Zeroing both gives the drawing the page would make on being
  // opened at the matrix now in the boxes.
  //
  // The matrix itself is left alone. An operation lands on another supercell,
  // and that is where the stepping has got to; putting the atoms back is not a
  // reason to undo it.
  //
  // Anything in flight is cancelled first. Otherwise the operation whose atoms
  // are still travelling lands after the reset -- its motion ends the moment
  // the sites beneath it change -- and applies itself to the structure that has
  // just been put back.
  // Let go of whatever is under way: a step in flight, a run of them on a
  // timer, and the walk through the equivalent supercells. What both putting
  // the structure back and pasting a state have to do first, since either one
  // is about to say where the atoms are and a step landing afterwards would
  // compose itself onto that.
  const stopApplying = () => {
    pendingRef.current = null;
    applyInFlightRef.current = false;
    setApplying(false);
    setTouring(false);
    setMotion(null);
  };

  const resetPosition = () => {
    setGridReset((token) => token + 1);
    stopApplying();
    forgetTranslation();
  };

  // -- The settings as text --
  //
  // Everything the rail is set to, and where the camera is looking, as one
  // JSON object: enough to put the view back later, to hand to someone else,
  // or to read. See `primViewState.ts` for what is in it and what is not.

  const currentState = (): PrimViewState => ({
    project: proj_id,
    prim:
      geometry === null
        ? undefined
        : {lattice_vectors: geometry.lattice_vectors.map((row) => [...row])},
    highlighting: {key: highlightKey, value: highlightValue},
    markers: {
      scale: markerScale,
      unhighlighted_scale: unhighlightedScale,
      outline_width: outlineWidth,
    },
    // The two matrices that are set, and nothing about how they were being
    // typed. Which box the SET toggle was on and how much of it the mode
    // offered are not part of the picture, and a mode read back from text
    // could contradict the matrix under it; both are worked out afresh from
    // the matrices when a state is put on, as they are when the page opens.
    supercell: {
      prim_to_unit: primToUnit.map((row) => [...row]),
      prim_to_super: primToSuper.map((row) => [...row]),
    },
    symmetry: {
      operation: operationIndex,
      hold_camera: holdCamera,
      show_element: showElement,
    },
    view_options: {
      projection,
      cell_lines: cellLines,
      master_grid: masterGrid,
      origin: originPlacement,
      primitive_lattice_vectors: latticeVectors,
      unit_cell_lattice_vectors: unitLatticeVectors,
      periodic_images: periodicImages,
    },
    background_grid: {
      lattice: backgroundGrid,
      cell: backgroundGridCell,
      chosen: backgroundGridChosen.map((row) => [...row]),
      vectors: backgroundGridVectors,
    },
    projection_axes: axesSettings,
    rotation: {basis: rotationBasis, angle: rotationAngle},
    // What the operations applied so far have done, as one state: null while
    // nothing has been applied, which is what the block being unfrozen means.
    applied:
      frozenBase === null
        ? null
        : {
            rotation: carried.requested.rotation.map((row) => [...row]),
            centering:
              carried.requested.centering === null
                ? null
                : [...carried.requested.centering],
            travelled: [...carried.requested.travelled],
            site_rep:
              carried.requested.siteRep ??
              identitySiteRep(geometry?.sites.length ?? 0),
            from: {
              transformation: frozenBase.transformation_matrix_to_super.map(
                (row) => [...row],
              ),
              // How its sites were placed, read off the answer itself: the
              // per-site lattice points come back only when they were asked
              // to be brought inside the supercell.
              placement:
                frozenBase.site_lattice_points === null ? "cell" : "supercell",
            },
          },
    // Where the camera is *now*, which after a drag is not the axes last asked
    // for: `viewAxes` is the request and this is the answer.
    view: {
      axes: viewAxesFromCamera(orientationLink.quaternion),
      target: [
        orientationLink.target.x,
        orientationLink.target.y,
        orientationLink.target.z,
      ],
      // Zero until the camera has been placed for the first time, which is not
      // a height to put the view back to.
      height:
        orientationLink.viewHeight > 0 ? orientationLink.viewHeight : undefined,
    },
  });

  const copyState = () => {
    const text = formatPrimViewState(currentState());
    setStateText(text);
    setStateProblems([]);
    // Shown, not just written: the clipboard may refuse, and a press whose
    // whole result is hidden behind a closed strip is a press that did
    // nothing as far as the page shows.
    setStateOpen(true);
    // Written into the box either way: the clipboard needs the page to be
    // trusted with it, and a state that can be selected by hand is still a
    // state.
    setStateNote("Written below.");
    navigator.clipboard
      ?.writeText(text)
      .then(() => setStateNote("Copied to clipboard, and written above."))
      .catch(() =>
        setStateNote("Written below: the browser would not copy it."),
      );
  };

  // Put a state on, once it is known to belong to the prim now loaded. What
  // reads it and what applies it are apart because the two can be a project
  // change and a prim fetch away from each other; see `restoreState`.
  const applyState = (state: PrimViewState) => {
    if (state.highlighting?.key !== undefined) {
      setHighlightKey(state.highlighting.key);
    }
    if (state.highlighting?.value !== undefined) {
      setHighlightValue(state.highlighting.value);
    }
    if (state.markers?.scale !== undefined) {
      setMarkerScale(state.markers.scale);
    }
    if (state.markers?.unhighlighted_scale !== undefined) {
      setUnhighlightedScale(state.markers.unhighlighted_scale);
    }
    if (state.markers?.outline_width !== undefined) {
      setOutlineWidth(state.markers.outline_width);
    }
    if (state.supercell !== undefined) {
      // Through the same door typing a matrix goes through: a different
      // supercell is a different block, and what has been carried belongs to
      // the one being left.
      //
      // A state written before `U->S` was a matrix carries `transformation`
      // and a scalar `mult` instead, which name the same two cells: the unit
      // cell, and that cell repeated along each of its own vectors.
      const primToUnitRead =
        state.supercell.prim_to_unit ?? state.supercell.transformation;
      const primToSuperRead =
        state.supercell.prim_to_super ??
        (primToUnitRead === undefined || state.supercell.mult === undefined
          ? undefined
          : primToUnitRead.map((row) =>
              row.map((x) => x * state.supercell!.mult!),
            ));
      if (primToUnitRead !== undefined || primToSuperRead !== undefined) {
        restoreMatrices(
          primToUnitRead === undefined
            ? IDENTITY_TRANSFORMATION
            : asMatrix(primToUnitRead),
          primToSuperRead === undefined ? undefined : asMatrix(primToSuperRead),
        );
        forgetTranslation();
      }
    }
    if (state.symmetry?.operation !== undefined) {
      setOperationIndex(state.symmetry.operation);
    }
    if (state.symmetry?.hold_camera !== undefined) {
      setHoldCamera(state.symmetry.hold_camera);
    }
    if (state.symmetry?.show_element !== undefined) {
      setShowElement(state.symmetry.show_element);
    }
    if (state.view_options?.projection !== undefined) {
      setProjection(state.view_options.projection);
    }
    if (state.view_options?.cell_lines !== undefined) {
      setCellLines(state.view_options.cell_lines);
    }
    if (state.view_options?.master_grid !== undefined) {
      setMasterGrid(state.view_options.master_grid);
    }
    if (state.view_options?.origin !== undefined) {
      setOriginPlacement(state.view_options.origin);
    }
    if (state.view_options?.primitive_lattice_vectors !== undefined) {
      setLatticeVectors(state.view_options.primitive_lattice_vectors);
    }
    if (state.view_options?.unit_cell_lattice_vectors !== undefined) {
      setUnitLatticeVectors(state.view_options.unit_cell_lattice_vectors);
    }
    if (state.view_options?.periodic_images !== undefined) {
      setPeriodicImages(state.view_options.periodic_images);
    }
    if (state.background_grid?.lattice !== undefined) {
      setBackgroundGrid(state.background_grid.lattice);
    }
    if (state.background_grid?.cell !== undefined) {
      setBackgroundGridCell(state.background_grid.cell);
    }
    if (state.background_grid?.chosen !== undefined) {
      setBackgroundGridChosen(state.background_grid.chosen.map((row) => [...row]));
    }
    if (state.background_grid?.vectors !== undefined) {
      setBackgroundGridVectors(state.background_grid.vectors);
    }
    if (state.projection_axes !== undefined) {
      setAxesSettingsToApply({...state.projection_axes});
    }
    if (state.rotation?.basis !== undefined) {
      setRotationBasis(state.rotation.basis);
    }
    if (state.rotation?.angle !== undefined) {
      setRotationAngle(state.rotation.angle);
    }

    // What has been applied to the crystal, after the supercell above: both
    // say where the atoms are, and this is the one that means it.
    if (state.applied !== undefined) {
      stopApplying();
      if (state.applied === null) {
        setGridReset((token) => token + 1);
        forgetTranslation();
      } else {
        const applied = state.applied;
        const offsets: CarriedOffsets = {
          rotation: applied.rotation.map((row) => [...row]),
          centering: applied.centering === null ? null : [...applied.centering],
          travelled: [...applied.travelled],
          siteRep: applied.site_rep,
        };
        // Both, because both are this: `settled` goes with the supercell on
        // screen and `requested` with the one being fetched, and a state
        // pasted in is what the atoms are at either way.
        setCarried({settled: offsets, requested: offsets});
        // The block the atoms are carried from is the server's to describe,
        // and describing it is the same request the view makes for any other
        // supercell.
        fetchSupercell(
          proj_id,
          applied.from.transformation as TransformationMatrix,
          applied.from.placement,
        )
          .then(setFrozenBase)
          .catch((e) =>
            setStateNote(
              "Applied, but the block the atoms were carried from could not " +
                `be fetched: ${e?.response?.data?.detail ?? String(e)}`,
            ),
          );
      }
    }

    // Last, and new objects: the view goes where the settings say, over
    // anything above that would have aimed it somewhere else.
    if (state.view?.axes !== undefined) {
      setViewAxes({...state.view.axes});
    }
    if (state.view?.target !== undefined || state.view?.height !== undefined) {
      // Either alone is enough to ask with; what is not named is where the
      // camera stands now.
      setViewStand({
        target: state.view.target ?? [
          orientationLink.target.x,
          orientationLink.target.y,
          orientationLink.target.z,
        ],
        height: state.view.height ?? orientationLink.viewHeight,
      });
    }

  };

  const restoreState = () => {
    // Whatever comes of this is written into the strip, so the strip opens
    // first. An empty box is the ordinary first press -- there has to be
    // somewhere to paste a state before there is a state to restore -- and it
    // is answered by the box appearing with its own placeholder rather than
    // by a fault.
    setStateOpen(true);
    if (stateText.trim() === "") {
      setStateProblems([]);
      setStateNote("Paste a state above, then press PASTE again.");
      return;
    }

    const {state, problems} = parsePrimViewState(stateText);
    setStateProblems(problems);
    if (state === null) {
      setStateNote("");
      return;
    }

    // A state names the prim it was taken from, and its supercell matrix, its
    // highlight and everything it has applied mean something else in another
    // one. So the view goes to that project rather than putting another prim's
    // numbers on this one.
    if (state.project !== undefined && state.project !== proj_id) {
      // Only where the list has arrived: not knowing the projects is not the
      // same as knowing there is no such project.
      const known =
        projects.length === 0 ||
        projects.some((project) => project.id === state.project);
      if (!known) {
        // The alert the problems are shown in says nothing was applied.
        setStateProblems([
          `project: there is no project named "${state.project}" here.`,
        ]);
        setStateNote("");
        return;
      }
      pendingRestore = {state, text: stateText};
      setSelectedProject(state.project);
      navigate(`/project/${state.project}/prim/react/vis`);
      setStateNote(`Opening ${state.project}...`);
      return;
    }

    applyState(state);
    setStateNote("Restored.");
  };

  // The other half of a restore that changed project. This page is a fresh
  // one, so it opens the strip and fills it in as well as applying the state:
  // what was pressed happened on the page before this, and nothing of it would
  // otherwise be on screen to answer.
  useEffect(() => {
    const pending = pendingRestore;
    if (pending === null) {
      return;
    }
    if (geometry !== null && geometry.proj_id === pending.state.project) {
      pendingRestore = null;
      applyState(pending.state);
      setStateOpen(true);
      setStateText(pending.text);
      setStateProblems([]);
      setStateNote(`Restored, in ${pending.state.project}.`);
    } else if (error !== "") {
      pendingRestore = null;
      setStateOpen(true);
      setStateText(pending.text);
      setStateProblems([
        `project: ${pending.state.project} could not be opened: ${error}`,
      ]);
      setStateNote("");
    }
    // On the prim and the error alone: those are what say the project asked
    // for has arrived, or that it never will.
  }, [geometry, error]);

  // Step to another of the equivalent supercells, wrapping at either end.
  const stepEquivalent = (by: number) => {
    if (equivalents === null) {
      return;
    }
    const matrices = equivalents.transformation_matrices;
    if (matrices.length === 0) {
      return;
    }
    // From -1 -- the supercell is none of them, which should not happen --
    // stepping forward lands on the first.
    const from = equivalents.index < 0 ? -1 : equivalents.index;
    const next = (((from + by) % matrices.length) + matrices.length) % matrices.length;
    // The unit cell stays where it is: stepping is a different supercell of the
    // same crystal, and nothing has been carried anywhere.
    drawSupercell(asMatrix(matrices[next]));
    forgetTranslation();
  };

  // Every operation of the prim factor group, to choose one to apply. The
  // label carries how many distinct supercells stepping with it reaches from
  // where the supercell is now -- 1 for one that leaves it alone.
  //
  // Which one is chosen is the user's alone. The equivalents are ordered by
  // the cyclic subgroups relating them, and the operation a run steps by was
  // once chosen here on their behalf -- but editing the matrix asks a fresh
  // question about a different supercell, and answering it by moving the
  // operation select is the page choosing an operation nobody asked for.
  const operations = equivalents?.operations ?? [];
  const operation =
    operationIndex === null
      ? undefined
      : operations.find((other) => other.operation === operationIndex);

  // Aim the view at an operation, from where what it does is plainest.
  //
  // What decides the aim is where the operation *translates*, because a
  // translation along the line of sight cannot be seen at all. An operation
  // that only turns has no such direction and is looked down; one that slides
  // is turned side-on, so that the slide runs across the page.
  //
  // A rotation is looked down: its axis becomes b3, the direction the camera
  // looks from, so the plane it turns in faces the viewer and the turn reads
  // as a spin. A rotoinversion is aimed the same way -- it turns about its
  // axis before it inverts, and the inversion after that is a collapse toward
  // a point on the same axis, which is seen from anywhere. Neither of them
  // translates.
  //
  // A screw does. It slides along the very axis it turns about, so looking
  // down that axis would hide the slide entirely. Its axis becomes b2 instead
  // -- standing vertically in the plane of the page -- and the screw then
  // reads as it should: the atoms climb the screen while they swing about the
  // line they are climbing.
  //
  // A mirror is turned side-on for the same reason, and a glide with it. A
  // reflection moves points only along the normal -- which is what its axis is
  // -- so looking down that normal makes it the depth direction, and the
  // reflected cell lands back on its own footprint on screen. The plane is put
  // edge-on instead, the normal running to the right as b1, so it draws as a
  // vertical line and the reflection flips across it, carrying any glide
  // translation up or down that line.
  //
  // The second direction is free in every case, so it is +x_3, the view's own
  // vertical, unless the axis is too near it to be made orthogonal to, where
  // +x_2 stands in. It fills whichever slot the axis did not take: which way
  // is up for a rotation or a mirror, and where the camera stands for a screw.
  // The identity and the inversion have no axis, and there is nothing to aim
  // at, so the view is left alone.
  const aimAtOperation = (operation: SupercellOperationData) => {
    if (!operation.axis.some((x) => x !== 0.0)) {
      return;
    }
    const axis: [number, number, number] = [
      operation.axis[0],
      operation.axis[1],
      operation.axis[2],
    ];
    const other: [number, number, number] =
      Math.abs(axis[2]) > 0.99 ? [0.0, 1.0, 0.0] : [0.0, 0.0, 1.0];

    let result;
    if (operation.op_type === "mirror" || operation.op_type === "glide") {
      result = makeViewAxes(axis, other, "b1, b2");
    } else if (operation.op_type === "screw") {
      result = makeViewAxes(axis, other, "b2, b3");
    } else {
      result = makeViewAxes(axis, other, "b3, b2");
    }
    if (result.axes !== null) {
      setViewAxes(result.axes);
    }
  };

  // What there is to draw of the chosen operation itself: the line it turns
  // the crystal about, the plane it reflects the crystal across, and the point
  // it carries the crystal through.
  //
  // Taken apart the same way the travelling is, and by the same function, so
  // what is drawn is what the atoms will actually be carried around, across,
  // and through -- including a screw axis' or a glide plane's offset from the
  // origin, which `makeSiteMotion` finds by solving for the operation's fixed
  // points. Building it here rather than reusing the motion in flight is what
  // lets it be drawn before an operation is applied, and to stay drawn after
  // the atoms have landed.
  //
  // Every operation but the identity has one of the three, and one has two: a
  // rotation and a screw a line, a mirror and a glide a plane, the inversion a
  // point, and a rotoinversion a line and the point on it that it inverts
  // through.
  const chosenElement = useMemo(() => {
    if (!showElement || operation === undefined) {
      return {axis: null, plane: null, point: null};
    }
    const motion = makeSiteMotion(
      operation.matrix,
      operation.translation,
      operation.axis,
    );
    return {
      axis: operationAxis(motion, operation.op_type),
      plane: operationPlane(motion, operation.op_type),
      point: inversionPoint(motion),
    };
  }, [showElement, operation]);

  // Apply the chosen operation, or its inverse to step back. The supercell it
  // lands on is the operation's image, which the server has already worked
  // out, and asking again about that supercell gives the step after it -- so
  // pressing this repeatedly walks the cycle the operation makes.
  //
  // The atoms are shown travelling there rather than arriving there: the
  // matrix and translation the operation carries are the whole of what moves
  // them, and the supercell they land on is drawn once they have stopped.
  //
  // Stepping back takes only the supercell from the inverse operation's entry
  // -- which cell it is is a matter of the lattice, and no translation enters
  // it -- and builds the motion itself, by `invertOperation`. The entry's own
  // translation is the inverse's brought inside the unit cell, which moves the
  // atoms a lattice vector away from where they came.
  const applyOperation = (by: number) => {
    // One at a time, and not until the last step is on screen whole. See
    // `canApply`; the buttons are disabled by the same test, so a press that
    // would do nothing looks like it will do nothing.
    if (!canApply || applyInFlightRef.current) {
      return;
    }
    const applied =
      by < 0
        ? operations.find((other) => other.operation === operation.inverse)
        : operation;
    if (applied === undefined) {
      return;
    }
    const T = applied.transformation_matrix_to_super;
    const next: TransformationMatrix = [
      [T[0][0], T[0][1], T[0][2]],
      [T[1][0], T[1][1], T[1][2]],
      [T[2][0], T[2][1], T[2][2]],
    ];

    // What actually moves the atoms: the operation as it stands going forward,
    // and the step that undoes it going back. `siteRep` is built the same
    // way, and for the same reason `invertOperation` builds `matrix` and
    // `translation` rather than reading them off `applied`: CASM stores each
    // factor group element's translation brought inside the unit cell, so the
    // inverse operation's own entry does not always exactly undo `operation`.
    const {matrix, translation} =
      by < 0
        ? invertOperation(operation.matrix, operation.translation)
        : {matrix: applied.matrix, translation: applied.translation};
    const siteRep = by < 0 ? invertSiteRep(operation.site_rep) : applied.site_rep;

    // The identity moves no atom, and there is nothing to watch. The axis is a
    // line, and an operation and its inverse share it, so either entry's names
    // it; the direction along it only sets which way the angle is measured,
    // and the angle is read off `matrix`.
    const path = makeSiteMotion(matrix, translation, applied.axis);
    if (path === null) {
      turnMatrices(siteRep.matrix_frac, next);
      return;
    }
    pendingRef.current = {
      transformation: next,
      matrix,
      translation,
      siteRep,
      // What centering is asking for right now, so that the step can turn it
      // even when nothing is being carried yet.
      centering: homeCentering,
    };
    // Marked here and not left to `motion`, which is state: a press is a
    // discrete event and react renders between two of them, but the atoms
    // landing is written from a frame callback, and two presses either side of
    // that would both read the state as clear. The ref is true the instant an
    // application starts and false again only when one has finished.
    applyInFlightRef.current = true;
    setMotion(path);
  };

  // What an applied operation does to the two matrices.
  //
  // Both turn, because the operation turns the crystal and the cells the
  // drawing is read in go with it: `U' = R U` keeps the unit cell outline
  // around the atoms it held, and `S' = R S` is the image supercell the answer
  // already names. How many unit cells the supercell is does not move at all --
  // `S' = R U M = U' M` -- so `U->S` is left alone, and with it the shape of
  // the settings under the toggle.
  //
  // `matrix_frac` is the operation in the prim's own fractional coordinates,
  // which is the same product the server takes to name the image supercell.
  const turnMatrices = (
    matrixFrac: number[][],
    image: TransformationMatrix,
  ) => {
    const turned = turnedBy(matrixFrac, primToUnit);
    setPrimToUnit(asMatrix(turned));
    setUnitMode((mode) => widenedTo(mode, turned));
    if (superEdit === "prim_to_super") {
      setSuperMatrix(image);
      setSuperMode((mode) => widenedTo(mode, image));
    }
  };

  // The atoms have arrived. Drawing the supercell they landed on is a request,
  // so for a moment longer they stand where the operation left them, and the
  // structure is redrawn under them when the answer comes back.
  //
  // It is redrawn *where they are*: the running translation takes up the
  // operation's own, so the sites the answer describes are offset by exactly
  // what the atoms travelled, and the redraw lands on top of them rather than
  // moving them.
  const handleMotionEnd = () => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    applyInFlightRef.current = false;
    setMotion(null);
    if (pending !== null) {
      // Asked for at once rather than after the typing debounce: the atoms have
      // landed, and what is missing is the cells they landed in and the
      // operations that belong to those cells.
      supercellDelayRef.current = 0;
      equivalentsDelayRef.current = 0;
      turnMatrices(pending.siteRep.matrix_frac, pending.transformation);
      // What is in effect stays in effect until the supercell it belongs to is
      // replaced; its image waits alongside it. Both the centering and the
      // travelling are turned by the operation, because the operation turned
      // the block they place.
      // The atoms stop following the server's answers from here on; what is
      // on screen now is the block they are carried from.
      setFrozenBase((frozen) => frozen ?? supercell);
      setCarried((offsets) => {
        const before = offsets.requested;
        return {
          settled: before,
          requested: {
            rotation: composeRotations(pending.matrix, before.rotation),
            centering: accumulateTranslation(
              before.centering ?? pending.centering,
              pending.matrix,
              NO_TRANSLATION,
            ),
            travelled: accumulateTranslation(
              before.travelled,
              pending.matrix,
              pending.translation,
            ),
            siteRep: composeSiteReps(
              pending.siteRep,
              before.siteRep ?? identitySiteRep(geometry?.sites.length ?? 0),
            ),
          },
        };
      });
    }
    scheduleNextApply();
  };

  // The canonical form is CASM's to decide -- it needs the prim's symmetry, so
  // it is a request rather than a calculation here. Building a supercell to
  // answer is more work than drawing one, which is why this is asked only when
  // the button is pressed rather than kept up to date as the matrix is typed.
  //
  // Asked about `P->S`, because that is the matrix CASM defines a canonical
  // form for, and answered into whichever box is being set: `drawSupercell`
  // rewrites `U->S` so the pair still agrees with the unit cell.
  const makeCanonical = () => {
    if (!proj_id) {
      return;
    }
    fetchCanonicalSupercell(proj_id, primToSuper)
      .then((data) => {
        drawSupercell(asMatrix(data.canonical_transformation_matrix_to_super));
        forgetTranslation();
        setSupercellError("");
      })
      .catch((e) => {
        setSupercellError(e?.response?.data?.detail ?? String(e));
      });
  };

  // The same, for a unit cell of the reader's own. The unit cell is a supercell
  // of the prim like any other, so it has a canonical form on the same terms;
  // what multiplies it is left alone, and the supercell follows.
  const makeUnitCellCanonical = () => {
    if (!proj_id) {
      return;
    }
    fetchCanonicalSupercell(proj_id, primToUnit)
      .then((data) => {
        const T = data.canonical_transformation_matrix_to_super;
        setPrimToUnit(asMatrix(T));
        setUnitMode((mode) => widenedTo(mode, T));
        forgetTranslation();
        setSupercellError("");
      })
      .catch((e) => {
        setSupercellError(e?.response?.data?.detail ?? String(e));
      });
  };

  // Negate every entry of the matrix being set, which negates all three
  // supercell vectors and so flips the sign of its determinant -- what
  // `xtal::Lattice::make_right_handed` does to a left-handed lattice. The cell
  // is the reflection of the one it replaces, holding the same number of prim
  // cells.
  //
  // Either box does it: `P->S` is `P->U` times `U->S`, so negating whichever of
  // the two is being typed negates the product.
  const makeRightHanded = () => {
    setSuperMatrix(
      superMatrix.map((row) => row.map((x) => -x)) as TransformationMatrix,
    );
    forgetTranslation();
  };

  // -- Setting the three matrices --

  const setUnitCellEntry = (row: number, column: number, value: number) => {
    if (!Number.isFinite(value)) {
      return;
    }
    setPrimToUnit(
      withEntry(unitMode, primToUnit, row, column, Math.round(value)) as
        TransformationMatrix,
    );
    forgetTranslation();
  };

  const setSuperEntry = (row: number, column: number, value: number) => {
    if (!Number.isFinite(value)) {
      return;
    }
    setSuperMatrix(
      withEntry(superMode, superMatrix, row, column, Math.round(value)) as
        TransformationMatrix,
    );
    forgetTranslation();
  };

  // Which cell the drawing is read in. `General` is the matrix as it stands,
  // handed over to be typed on; the other two are matrices the page has.
  const chooseUnitCellType = (type: UnitCellType) => {
    setUnitCellType(type);
    if (type === "primitive") {
      setPrimToUnit(IDENTITY_TRANSFORMATION);
      forgetTranslation();
    } else if (type === "conventional" && conventionalCell !== null) {
      setPrimToUnit(asMatrix(conventionalCell));
      setUnitMode((mode) => widenedTo(mode, conventionalCell));
      forgetTranslation();
    }
  };

  // The unit cell's own mode, on the same terms as the supercell's below.
  //
  // It only ever widens on its own: a matrix the page decided -- the
  // conventional cell, a canonical form, the image an operation lands on -- has
  // to be writable by the mode it is met in, or the boxes would show entries
  // the mode says are zero. Narrowing is a press, and takes the matrix with it.
  const chooseUnitMode = (mode: SuperMode) => {
    setUnitMode(mode);
    const next = narrowedTo(mode, primToUnit) as TransformationMatrix;
    if (!equalMatrix(next, primToUnit)) {
      setPrimToUnit(next);
      forgetTranslation();
    }
  };

  const liveUnitEntry = (row: number, column: number): boolean =>
    unitMode === "full" || row === column;

  // How much of the matrix the boxes offer. Narrowing takes the entries the
  // narrower mode cannot write with it, on the press: a zero on screen that the
  // drawing is not using would be the settings saying something untrue.
  const chooseSuperMode = (mode: SuperMode) => {
    setSuperMode(mode);
    const next = narrowedTo(mode, superMatrix) as TransformationMatrix;
    if (!equalMatrix(next, superMatrix)) {
      setSuperMatrix(next);
      forgetTranslation();
    }
  };

  // Which of the two supercell matrices is typed into. What is drawn carries
  // over: the toggle says which box is live, not which supercell is on screen.
  //
  // The one exception is a `U->S` that is no whole number of unit cells, which
  // only `P->S` can hold. Taking the toggle off it rounds, and rounding is a
  // different supercell, so the atoms are put back with it.
  const chooseSuperEdit = (edit: SuperEdit) => {
    if (edit === superEdit) {
      return;
    }
    const next = (
      edit === "prim_to_super" ? primToSuper : roundMatrix(unitToSuper)
    ) as TransformationMatrix;
    setSuperEdit(edit);
    setSuperMatrix(next);
    setSuperMode(widenedTo(superMode, next));
    if (edit === "unit_to_super" && !isIntegerMatrix(unitToSuper)) {
      forgetTranslation();
    }
  };

  // Put both matrices on at once, from a state that was pasted.
  //
  // Which box is being set and how much of it is offered are worked out from
  // the matrices rather than read: the toggle goes to `U->S` when the supercell
  // is a whole number of unit cells -- the ordinary case, and the one a fresh
  // page opens on -- and to `P->S` when it is not, since only `P->S` can hold
  // such a supercell. The mode is the narrowest one that writes what it holds.
  //
  // The unit cell type follows the matrix for the same reason. A matrix that
  // is the identity is the prim's own cell however it was arrived at, and one
  // that is the conventional cell is that; anything else is the reader's own.
  //
  // A conventional cell pasted before the prim's symmetry has named one is met
  // as the reader's own, and stays that way. It costs a box that is typed into
  // rather than held, and nothing else: the matrix is what the state said, and
  // "a matrix of the reader's own" is a true description of one that arrived
  // in pasted text. The alternative -- settling the type when the answer lands
  // -- would take the boxes away from anyone who had typed that same matrix by
  // hand in the meantime.
  const restoreMatrices = (
    unitMatrix: TransformationMatrix,
    superMatrixRead: TransformationMatrix | undefined,
  ) => {
    const drawn = superMatrixRead ?? primToSuperOf(unitMatrix, superMatrix);
    const inUnits = unitToSuperOf(unitMatrix, drawn);
    const held = (
      inUnits !== null && isIntegerMatrix(inUnits)
        ? roundMatrix(inUnits)
        : drawn
    ) as TransformationMatrix;
    setPrimToUnit(unitMatrix);
    setUnitMode(modeOf(unitMatrix));
    setUnitCellType(unitCellTypeOf(unitMatrix, conventionalCell));
    setSuperEdit(
      inUnits !== null && isIntegerMatrix(inUnits)
        ? "unit_to_super"
        : "prim_to_super",
    );
    setSuperMatrix(held);
    setSuperMode(modeOf(held));
  };

  // Which entries of the matrix being set are typed into.
  //
  // The diagonal in both of the narrower modes -- "x n" writes all three from
  // whichever is typed, which `withEntry` does, and both leave the
  // off-diagonals at zero, which `narrowedTo` did on the press that chose the
  // mode. What a mode does not offer is read rather than greyed out; see
  // `MatrixField`.
  const liveSuperEntry = (row: number, column: number): boolean =>
    superMode === "full" || row === column;

  // Draw a supercell the page was handed rather than typed: a step to an
  // equivalent, a canonical form, the image an operation lands on.
  //
  // It lands in whichever box is being set, so that the toggle still says where
  // the supercell can be edited. A supercell that is no whole number of unit
  // cells can be held only by `P->S`, and moves the toggle there rather than
  // rounding itself into a cell nobody asked for.
  const drawSupercell = (next: TransformationMatrix) => {
    const inUnits = unitToSuperOf(primToUnit, next);
    if (superEdit === "unit_to_super" && inUnits !== null && isIntegerMatrix(inUnits)) {
      const asUnits = roundMatrix(inUnits) as TransformationMatrix;
      setSuperMatrix(asUnits);
      setSuperMode(widenedTo(superMode, asUnits));
      return;
    }
    setSuperEdit("prim_to_super");
    setSuperMatrix(next);
    setSuperMode(widenedTo(superMode, next));
  };

  // The two matrices that are not set, worked out from the two that are.
  //
  // `P->S` is what is drawn and the only one the server is asked about, and it
  // is exact whichever matrix was typed: it is either typed itself or a product
  // of two integer matrices. `U->S` is the one that can come out a fraction --
  // a supercell typed straight into `P->S` need be no whole number of the unit
  // cells it is being read in -- and it is only ever read, never asked about.
  const primToSuper = useMemo(
    () =>
      (superEdit === "prim_to_super"
        ? superMatrix
        : primToSuperOf(primToUnit, superMatrix)) as TransformationMatrix,
    [superEdit, superMatrix, primToUnit],
  );
  const unitToSuper = useMemo(
    () =>
      superEdit === "unit_to_super"
        ? (superMatrix as number[][])
        : (unitToSuperOf(primToUnit, superMatrix) ?? NO_CELL),
    [superEdit, superMatrix, primToUnit],
  );
  const unitVolume = transformationDeterminant(primToUnit);
  const superVolume = transformationDeterminant(primToSuper);

  // Whether the supercell is a whole number of unit cells, which is what makes
  // the unit cell a frame the drawing can be outlined in at all.
  //
  // A `U->S` of fractions says the supercell is not built of these cells --
  // half of one along a vector is not a cell the drawing is made of -- and an
  // outline of them would be a grid laid over the atoms rather than the cells
  // they fill. Better to say there is nothing there to draw: the choice is
  // disabled below, and a view already set to it is moved on.
  const unitCellsTile = isIntegerMatrix(unitToSuper);

  // Whether what is drawn is the supercell now asked for, rather than the one
  // before it: the response echoes back the matrix it answers, so this is what
  // says the drawing has caught up with the controls.
  const drawnIsCurrent = useMemo(() => {
    if (supercell === null) {
      return false;
    }
    const T = supercell.transformation_matrix_to_super;
    return primToSuper.every((row, i) => row.every((x, j) => x === T[i][j]));
  }, [supercell, primToSuper]);

  // Whether the operations on offer describe the supercell now named.
  //
  // They come with the equivalents, which are a request of their own, and what
  // each operation carries the supercell *onto* is an answer about the matrix
  // that was asked about. An operation applied from a stale answer moves the
  // atoms by the right operation -- its rotation and translation belong to the
  // prim, not to any supercell -- while naming an image the last step has
  // already landed on. The atoms take the step and the cell lines do not, and
  // two quick presses leave them two steps apart.
  const operationsAreCurrent = useMemo(() => {
    if (equivalents === null) {
      return false;
    }
    const T = equivalents.transformation_matrix_to_super;
    return primToSuper.every((row, i) => row.every((x, j) => x === T[i][j]));
  }, [equivalents, primToSuper]);

  // Whether an operation can be applied now: one at a time, and not until the
  // last is on screen whole.
  //
  // Whole means all of it. The atoms have to have landed; the supercell they
  // landed on has to have been drawn around them; and the operations have to
  // be the ones that belong to it. Each is a separate request, and each on its
  // own is enough to make the next step land somewhere other than where it
  // looks like it will.
  const canApply =
    operation !== undefined &&
    motion === null &&
    drawnIsCurrent &&
    operationsAreCurrent;

  // Moving the block around the Cartesian origin, when that is asked for.
  //
  // What centering asks of the supercell now drawn, used whenever nothing is
  // being carried. Taken from the supercell that is *drawn* -- the matrix the
  // response echoes back -- and not from the one asked for, since the two
  // differ for as long as a request is in flight.
  const homeCentering = useMemo(
    () =>
      originPlacement === "center" && supercell !== null && geometry !== null
        ? centeringOffset(
            supercell.transformation_matrix_to_super,
            geometry.lattice_vectors,
          )
        : NO_TRANSLATION,
    [originPlacement, supercell, geometry],
  );

  // The offsets that go with the supercell now drawn. Chosen during render and
  // not promoted by an effect, so that they and the answer they belong to
  // reach the drawing in the same pass -- an effect would leave one frame
  // showing the new cells under the old offsets.
  const inEffect = drawnIsCurrent ? carried.requested : carried.settled;

  // Where the whole drawing stands: what centering asks for, plus what the
  // operations have carried the atoms by.
  const drawingOffset = useMemo(() => {
    const centering = inEffect.centering ?? homeCentering;
    return [0, 1, 2].map((i) => centering[i] + inEffect.travelled[i]);
  }, [inEffect, homeCentering]);

  // Split into what the lattice can follow and what only the atoms can.
  const drawingSplit = useMemo(
    () =>
      geometry !== null
        ? splitCellTranslation(drawingOffset, geometry.lattice_vectors)
        : null,
    [drawingOffset, geometry],
  );

  // Whether anything of the drawing's translation was left for the atoms to
  // carry alone. Taken from what is on screen rather than from the travelling
  // alone, since it is the drawn cells the atoms are adrift from.
  const hasRemainder =
    drawingSplit !== null &&
    drawingSplit.remainder.some((x) => Math.abs(x) > REMAINDER_TOLERANCE);

  // `cellShift` is subtracted from the lattice points, so moving the drawing
  // *by* whole cells means taking them off it.
  const cellShift = useMemo(
    () => (drawingSplit?.cells ?? NO_CELL_SHIFT).map((n) => -n),
    [drawingSplit],
  );

  // The block the atoms are drawn from, and the operation carrying them from
  // it. Once anything has been applied the block is frozen and the server's
  // later answers describe only the cell -- a symmetry operation does not
  // carry a block onto one the server would describe, so the atoms have to be
  // carried rather than asked for. Taken from `requested` and not from what is
  // drawn: the atoms are where the operation left them from the moment it
  // finishes, and it is the cell that waits for its answer.
  const atomSource = frozenBase ?? supercell;

  // The images that close the cells, from the same block -- so they are frozen
  // when it is, and from then on they are carried by `siteTransform` with the
  // atoms rather than worked out again. They come with the supercell, so
  // turning them on and off is a matter of passing them or not: no request, and
  // nothing about the block or where it has travelled is disturbed.
  const ghosts = useMemo(
    () =>
      periodicImages === "on" && atomSource
        ? {
            sublattices: atomSource.ghost_sublattices ?? [],
            latticePoints: atomSource.ghost_lattice_points ?? [],
          }
        : null,
    [periodicImages, atomSource],
  );

  const siteTransform = useMemo(() => {
    const carriedNow = carried.requested;
    const centering = carriedNow.centering ?? homeCentering;
    return {
      matrix: carriedNow.rotation,
      translation: [0, 1, 2].map(
        (d) => centering[d] + carriedNow.travelled[d],
      ),
    };
  }, [carried.requested, homeCentering]);

  // The exact counterpart of `siteTransform`, for the hover readout: the same
  // run of operations, read as a site coordinate rep instead of a Cartesian
  // matrix and translation. The identity when nothing has been carried, or
  // before a prim has loaded to build one from.
  const siteRep = useMemo(
    () =>
      carried.requested.siteRep ??
      (geometry ? identitySiteRep(geometry.sites.length) : undefined),
    [carried.requested.siteRep, geometry],
  );

  // How far the operations alone have carried the atoms -- centering left out,
  // since that is where the block is meant to sit rather than travelling it
  // has done. This is what the readout reports and what "Reset position" puts
  // back.
  const travelledSplit = useMemo(
    () =>
      geometry !== null
        ? splitCellTranslation(carried.requested.travelled, geometry.lattice_vectors)
        : null,
    [carried.requested, geometry],
  );

  // Whether there is anything to put back: the block is frozen at the first
  // operation applied and released when the structure is reset, so it says so
  // on its own.
  //
  // Not measured by how far the atoms have travelled, which is nothing at all
  // for a pure rotation -- and a rotation carries the atoms as far as anything
  // does. That left "Reset position" disabled after a 4-fold had swung the
  // structure right round the origin.
  const hasApplied = frozenBase !== null;

  // Atoms fill whatever cells are outlined, so the cell lines decide where the
  // sites are placed -- and a change to them is a different question for the
  // server, not just a different way of drawing the same answer.
  const sitePlacement = SITE_PLACEMENT_FOR_CELL_LINES[cellLines];

  // The unit cell the drawing is read and outlined in, built here rather than
  // divided out of the supercell the server sent.
  //
  // In the naming the readout uses -- see `placeOf` in `PrimStructureView` --
  // this is U = P T, for P the prim's own vectors and T the prim -> unit
  // matrix. Built from the two it is exact whatever `U->S` is, including a
  // `U->S` that is no whole number of cells, and it needs no answer to have
  // come back; dividing the supercell by a scalar was only ever exact because
  // the multiplier was one.
  //
  // T is the matrix as it stands now, which an applied operation turns along
  // with the crystal, so U turns where P does not.
  const unitCellVectors = useMemo(
    () =>
      geometry ? cellVectorsOf(geometry.lattice_vectors, primToUnit) : undefined,
    [geometry, primToUnit],
  );

  // The three cells a rotate press may turn about, each as its vectors in
  // rows: the same three the hover readout gives a site's coordinate in, and
  // the same ones the Projection axes section reads directions against. The
  // prim's are the crystal's own and never move; the other two turn with the
  // crystal as operations are applied.
  const rotationLattices = useMemo(
    () => ({
      prim: geometry?.lattice_vectors,
      unit: unitCellVectors,
      supercell: supercell?.superlattice_vectors,
    }),
    [geometry, unitCellVectors, supercell],
  );

  // What the prim's symmetry is called. One request per project: none of it
  // moves for anything the viewer does. A failure leaves it unnamed rather
  // than reported -- the block falls back to counting operations, which is
  // enough to read the rail by, and a server too old to have the route is
  // exactly that case.
  useEffect(() => {
    if (!proj_id) {
      return;
    }
    let cancelled = false;
    fetchPrimSymmetry(proj_id)
      .then((data) => {
        if (!cancelled) {
          setPrimSymmetry(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPrimSymmetry(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [proj_id]);

  // What the two drawn cells' factor groups are called.
  //
  // Debounced: a matrix being typed in passes through cells nobody asked to
  // see, and a spinner held down passes through one per press. The two cells
  // are asked for together and land together, so the UNIT and SUPER rows never
  // disagree about which matrices they describe, and one request serves both
  // when the cells are the same -- which they are whenever `U->S` is 1.
  //
  // A failure clears what was named rather than leaving it: it is what tells
  // the rows to fall back to counting, and a server without the route fails
  // every time.
  useEffect(() => {
    if (!proj_id || unitVolume === 0) {
      return;
    }
    const cells: TransformationMatrix[] =
      transformationParam(primToUnit) === transformationParam(primToSuper)
        ? [primToUnit]
        : [primToUnit, primToSuper];

    let cancelled = false;
    const timer = setTimeout(() => {
      Promise.all(cells.map((T) => fetchSupercellSymmetry(proj_id, T)))
        .then((answers) => {
          if (!cancelled) {
            setNamedCells({
              unit: answers[0].symmetry,
              super: answers[answers.length - 1].symmetry,
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setNamedCells(null);
          }
        });
    }, SUPERCELL_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [proj_id, primToUnit, primToSuper, unitVolume]);

  // The equivalents of the supercell drawn, which is what the tour steps
  // through and what an operation carries onto its image.
  //
  // Of `P->S` and not of the unit cell: the two orbits correspond only while
  // `U->S` is a multiple of the identity, and a supercell built by shearing
  // `U->S` would otherwise be toured by the orientations of a cell nobody is
  // looking at -- one, for the prim's own.
  useEffect(() => {
    if (!proj_id || superVolume === 0) {
      return;
    }
    const delay = equivalentsDelayRef.current;
    equivalentsDelayRef.current = SUPERCELL_DEBOUNCE_MS;

    let cancelled = false;
    const timer = setTimeout(() => {
      fetchEquivalentSupercells(proj_id, primToSuper)
        .then((data) => {
          if (!cancelled) {
            setEquivalents(data);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setEquivalents(null);
          }
        });
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [proj_id, primToSuper, superVolume]);

  // The tour. Each step sets the matrix, which sends the fetches above after
  // it; the interval is long enough for those to land, and after one lap every
  // answer is served from the cache.
  //
  // The timer calls through a ref so that it depends on nothing but whether
  // the tour is running: taking `stepEquivalent` as a dependency would tear
  // the interval down and build it again on every render, and restarting a
  // 1.2 second timer that often is a timer that never fires.
  const stepRef = useRef(stepEquivalent);
  stepRef.current = stepEquivalent;

  useEffect(() => {
    if (!touring) {
      return;
    }
    const timer = setInterval(() => stepRef.current(1), TOUR_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [touring]);

  // Keeping one operation applied, through a ref for the same reason. It runs
  // until the operation's cycle is stopped, which is a loop: the powers of an
  // operation come back to where they started.
  //
  // Not on a timer of its own, unlike the tour above: each step takes as long
  // as its atoms take to travel, so the next one is scheduled when they land.
  // A fixed interval would have to be long enough for the slowest operation
  // and would then leave the quick ones waiting.
  const applyRef = useRef(applyOperation);
  applyRef.current = applyOperation;
  const applyingRef = useRef(applying);
  applyingRef.current = applying;
  const pauseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canApplyRef = useRef(false);
  canApplyRef.current = canApply;

  // The next step of the run: after a pause, and not until the last step is on
  // screen whole.
  //
  // Waiting is what keeps the steps honest, and it waits on the same test a
  // press does -- both of the answers a step needs, not just the cells. Asking
  // again rather than giving up, because a step of a run that stopped waiting
  // would end the run silently. The wait is usually no wait at all: after one
  // lap every answer is served from the cache.
  const scheduleNextApply = () => {
    if (!applyingRef.current) {
      return;
    }
    pauseRef.current = setTimeout(() => {
      pauseRef.current = null;
      if (!applyingRef.current) {
        return;
      }
      if (!canApplyRef.current) {
        scheduleNextApply();
        return;
      }
      applyRef.current(1);
    }, APPLY_PAUSE_MS);
  };

  useEffect(() => {
    if (!applying) {
      return;
    }
    // The first step now; every step after it is scheduled by `handleMotionEnd`.
    applyRef.current(1);
    return () => {
      if (pauseRef.current !== null) {
        clearTimeout(pauseRef.current);
        pauseRef.current = null;
      }
    };
  }, [applying]);

  // The unit cells come from the server, which asks CASM which ones a
  // supercell holds -- a sheared supercell's cells are not a box, and are not
  // something to work out twice in two languages.
  useEffect(() => {
    if (!proj_id) {
      return;
    }
    if (superVolume === 0) {
      setSupercellError("A singular transformation matrix is not a supercell.");
      return;
    }

    // Consumed here, so one application asks at once and the next keystroke
    // waits again.
    const delay = supercellDelayRef.current;
    supercellDelayRef.current = SUPERCELL_DEBOUNCE_MS;

    let cancelled = false;
    const timer = setTimeout(() => {
      fetchSupercell(proj_id, primToSuper, sitePlacement)
        .then((data) => {
          if (!cancelled) {
            setSupercell(data);
            setSupercellError("");
          }
        })
        .catch((e) => {
          if (!cancelled) {
            setSupercellError(e?.response?.data?.detail ?? String(e));
          }
        });
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [proj_id, primToSuper, sitePlacement, superVolume]);

  // A supercell that stops being a whole number of unit cells takes the unit
  // cell outline with it. Moved to the supercell rather than to nothing drawn,
  // since the block itself is still a cell and is what the atoms fill; the
  // choice comes back the moment the matrix does.
  //
  // Nothing is forgotten with it, unlike a change of cell lines made by hand.
  // Both of these outline what the atoms fill, so both ask the server to bring
  // the sites inside the supercell -- the same question, the same atoms -- and
  // a state pasted with operations already applied would lose them.
  useEffect(() => {
    if (cellLines === "unit" && !unitCellsTile) {
      setCellLines("supercell");
    }
  }, [cellLines, unitCellsTile]);

  // What the settings have to say about what is drawn, gathered in one place
  // and shown under the view rather than beside the control that raises it.
  //
  // A message that comes and goes among the controls moves every control below
  // it, and that is what made stepping through the operations of a symmetry
  // group unusable: the left-handed warning appeared and vanished with the
  // handedness of each cell the operation landed on, and the stepper walked out
  // from under the pointer between one press and the next. Nothing is below
  // these, so they can come and go freely.
  const messages: {text: string; color: string}[] = [];
  if (supercellError !== "") {
    messages.push({text: supercellError, color: "error"});
  }
  if (superVolume < 0) {
    messages.push({
      text: "A left-handed supercell: the determinant is negative.",
      color: "warning.main",
    });
  }
  // What the cell lines could not follow. They end on lattice points, so the
  // whole cells of a translation are theirs to take and the fraction a screw or
  // a glide leaves over is not; the atoms carry that alone. Said only while
  // there are lines to be adrift from, and it clears itself when the fraction
  // comes round to a whole cell and the lines catch up.
  if (cellLines !== "none" && hasRemainder) {
    messages.push({
      text:
        "Fractional translations are not applied to cell lines. Some atoms " +
        "may be drawn outside the cells shown.",
      color: "text.secondary",
    });
  }
  // Why "Show symmetry element" has drawn nothing. The identity is what is
  // left once the rest have their line, their plane, or their point: it moves
  // no atom, and there is nowhere it does so.
  if (
    showElement &&
    operation !== undefined &&
    chosenElement.axis === null &&
    chosenElement.plane === null &&
    chosenElement.point === null
  ) {
    messages.push({
      text: "This operation has no axis, plane, or point to draw.",
      color: "text.secondary",
    });
  }

  // The settings, in a rail down the right-hand side: they cost the view
  // width, which it has to spare, rather than height, which is what a tall
  // block of cells wants. Scrolls on its own, so a long rail never pushes the
  // view off the page.
  // Which lattice the Projection axes header reads its indices against. The
  // section says which coordinates it is working in; this is the cell those
  // are fractions of. Cartesian names the prim, whose lattice the arithmetic
  // ignores -- see `VIEW_AXES_MODE_CELL`.
  const axesMode = axesSettings.mode ?? "cart";
  const axesLatticeVectors = useMemo(() => {
    if (geometry === null) {
      return null;
    }
    switch (VIEW_AXES_MODE_CELL[axesMode]) {
      case "unit":
        return unitCellVectors ?? null;
      case "supercell":
        return supercell?.superlattice_vectors ?? null;
      default:
        return geometry.lattice_vectors;
    }
  }, [geometry, axesMode, unitCellVectors, supercell]);

  // How many operations each cell's factor group has, counted here rather than
  // asked for.
  //
  // The equivalents response carries every operation of the prim factor group
  // with its integer matrix in the prim's own fractional coordinates, and
  // which of them a cell keeps is a test on that matrix and the cell's
  // transformation -- so all three counts follow the matrix as it is typed,
  // with no request behind them. It is what the rows say until the symmetry
  // route has named the groups, and what they fall back to when it cannot.
  //
  // The operations do not depend on the supercell the response was asked
  // about, only on the prim, so a response still in flight for a newer matrix
  // is no reason to wait.
  const counted = useMemo(
    () =>
      equivalents === null
        ? null
        : countedSymmetry(
            equivalents.operations.map((operation) => operation.site_rep.matrix_frac),
            primToUnit,
            unitToSuper,
          ),
    [equivalents, primToUnit, unitToSuper],
  );

  // The two sources put together: what has been named, and what has been
  // counted.
  //
  // A row that has ever been named keeps its reading until the next answer
  // replaces it. It does not check whether the answer is still this matrix's,
  // and that is the point: pressing a spinner steps the matrix once per press
  // and starts the quarter-second wait over, and a row that dropped to its
  // count in between would churn between two shapes of reading for as long as
  // the pressing lasted. Held, it is a cell or two behind while a spinner is
  // going and settles a quarter of a second after it stops.
  //
  // It is safe to hold because an answer is always followed by another: every
  // change of either matrix sends a request, and a request that fails clears
  // what was named. So the count is what a row says when nothing has named it
  // -- a server without the route, or the moment before the first answer --
  // and not something it passes through on the way.
  //
  // The check that this replaced was a flag set in an effect, which react runs
  // *after* the browser has painted: the first frame of every press was drawn
  // with the flag still down and the count in the row, which is the flicker
  // this is written to prevent. Nothing here is state; it is all decided while
  // the row is being rendered.
  const symmetry = useMemo(
    () => ({
      latticePointGroup: primSymmetry?.lattice_point_group ?? null,
      conventional:
        primSymmetry?.conventional == null
          ? null
          : {latticeVectors: primSymmetry.conventional.lattice_vectors},
      prim: asCellSymmetry(primSymmetry?.prim) ?? counted?.prim ?? null,
      unit: asCellSymmetry(namedCells?.unit) ?? counted?.unit ?? null,
      super: asCellSymmetry(namedCells?.super) ?? counted?.super ?? null,
    }),
    [primSymmetry, namedCells, counted],
  );

  // What the Summary block at the head of the rail reads.
  const summary = useMemo(
    () =>
      primSummary({
        latticeVectors: geometry?.lattice_vectors ?? null,
        primToUnit,
        unitToSuper,
        symmetry,
      }),
    [geometry, primToUnit, unitToSuper, symmetry],
  );

  // What the legend in the corner of the view names.
  //
  // The default occupants of the basis, and nothing else the prim allows: a
  // binary prim whose sites all default to Mg draws Mg alone, and a legend
  // that also named Cd would be pointing at a marker that is not on screen.
  // The block does not enter it -- every basis site is drawn once per cell --
  // so it is settled by the prim and by how it is colored.
  const legend = useMemo(
    () => primLegendEntries(geometry, COLOR_BY),
    [geometry],
  );

  const rail = (
    <Box
      sx={{
        width: RAIL_WIDTH,
        flexShrink: 0,
        height: "100%",
        overflowY: "auto",
        backgroundColor: chrome.rail,
        borderLeft: `1px solid ${chrome.railBorder}`,
        // Room to scroll past the last setting. Without it the foot of an
        // expanded panel -- the rotate buttons of the projection axes, say --
        // can only ever be reached at the very bottom of the screen, which is
        // the hardest place to work in. Half the height, so anything in the
        // rail can be brought to the middle of the screen or above it.
        paddingBottom: RAIL_SCROLL_PAST,
      }}
    >
      <SummaryBlock summary={summary}/>

      {/* Titled, like the sidebar on the other side of the page, so the rail
          reads as a panel rather than a stack of loose sections. Small
          capitals rather than a heading: it names the rail once and is not
          meant to be read again, and at the weight of a heading it would
          compete with the eight section titles under it. */}
      <Box
        component="span"
        sx={{
          display: "block",
          fontSize: 10,
          letterSpacing: "1.8px",
          color: chrome.value,
          padding: "16px 16px 10px",
        }}
      >
        SETTINGS
      </Box>
      <Box sx={{borderTop: `1px solid ${chrome.railBorder}`}}/>

      <SettingsPanel
        title="Highlighting"
        value={
          highlightKey === NO_HIGHLIGHT
            ? null
            : highlightingValue(highlightKey, highlightValue)
        }
      >
        <Box sx={{display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap"}}>
          <FormControl sx={{width: SELECT_WIDTH}} size="small" disabled={!geometry}>
            <InputLabel id="prim-highlight-label">Highlight</InputLabel>
            <Select
              labelId="prim-highlight-label"
              label="Highlight"
              value={highlightKey}
              onChange={handleHighlightKeyChange}
            >
              <MenuItem value={NO_HIGHLIGHT}>(None)</MenuItem>
              {SITE_ATTRIBUTES.map((attribute) => (
                <MenuItem key={attribute.key} value={attribute.key}>
                  {attribute.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl
            sx={{width: SELECT_WIDTH}}
            size="small"
            disabled={highlightAttribute === null}
          >
            <InputLabel id="prim-highlight-value-label">Value</InputLabel>
            <Select
              labelId="prim-highlight-value-label"
              label="Value"
              value={highlightValues.includes(highlightValue) ? highlightValue : ""}
              onChange={(event: SelectChangeEvent<string>) =>
                setHighlightValue(event.target.value)
              }
            >
              {highlightValues.map((value) => (
                <MenuItem key={value} value={value}>
                  {value}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </SettingsPanel>

      {/* Shared with the enumerations viewer, as the view itself is: the three
          settings are about the markers and not about what they stand for. */}
      <MarkersSettings
        markerScale={markerScale}
        setMarkerScale={setMarkerScale}
        unhighlightedScale={unhighlightedScale}
        setUnhighlightedScale={setUnhighlightedScale}
        outlineWidth={outlineWidth}
        setOutlineWidth={setOutlineWidth}
        highlighting={highlight !== null}
      />

      {/* The supercell drawn, and the cell it is read in.
          The header carries no value, alone among the sections: every reading
          it could take -- the shape of the cell, the volume, the matrices
          themselves -- is in the Summary block at the head of the rail, and a
          reading written twice on one column is one to reconcile rather than
          to take in. */}
      <SettingsPanel title="Supercell">
        <Box sx={{display: "flex", flexDirection: "column", gap: 2}}>
          {/* Which cell the drawing is read and outlined in. This is what
              resetting the matrix by hand used to be: the prim's own cell is
              the identity, and General hands the matrix over to be typed on.
              Conventional is offered only where there is a conventional cell
              to tell from the prim's -- a centred lattice -- since anywhere
              else the choice would do nothing. */}
          <FormControl sx={{width: SELECT_WIDTH}} size="small">
            <InputLabel id="prim-unit-cell-label">Unit cell</InputLabel>
            <Select
              labelId="prim-unit-cell-label"
              label="Unit cell"
              value={unitCellType}
              onChange={(event: SelectChangeEvent<string>) =>
                chooseUnitCellType(event.target.value as UnitCellType)
              }
            >
              {(Object.keys(UNIT_CELL_TYPE_LABELS) as UnitCellType[]).map((key) => (
                <MenuItem
                  key={key}
                  value={key}
                  disabled={key === "conventional" && conventionalCell === null}
                >
                  {UNIT_CELL_TYPE_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Drawn for a cell that is not the prim's own, and typed into only
              for one that is the reader's. Not drawn at all for Primitive:
              nine boxes reading as the identity say nothing the select above
              them has not said already.

              A unit cell is a supercell of the prim like any other, so it is
              typed under the same control the supercell is: how much of the
              matrix is offered, and its own MAKE CANONICAL. The toggle is
              drawn only where there is something to type. */}
          {unitCellType !== "primitive" && (
            <Box sx={{display: "flex", flexDirection: "column", gap: 1}}>
              {unitCellType === "general" && (
                <SegmentedCaps
                  label="ENTRIES"
                  caps={SUPER_MODE_CAPS}
                  value={unitMode}
                  onChoose={chooseUnitMode}
                  said={{
                    scale: "one repeat count",
                    diag: "the diagonal",
                    full: "every entry",
                  }}
                />
              )}
              <MatrixField
                label="PRIM → UNIT"
                said="prim to unit"
                matrix={primToUnit}
                live={unitCellType === "general" ? liveUnitEntry : undefined}
                onEntry={setUnitCellEntry}
                aside={volumeRatio(Math.abs(unitVolume), "prim", "unit")}
              />
              {unitCellType === "general" && (
                <Button
                  variant="outlined"
                  size="small"
                  onClick={makeUnitCellCanonical}
                  sx={{alignSelf: "flex-start"}}
                >
                  Make canonical
                </Button>
              )}
            </Box>
          )}

          {/* The section sets two things -- which cell the drawing is read in,
              and the supercell drawn in it -- and this is where one ends and
              the other begins. A rule rather than a heading: the two halves
              name themselves, in the select above and the matrix labels below,
              and a section this tall wants somewhere for the eye to stop more
              than it wants two more words. Drawn whatever the unit cell is, so
              the half above it is a block of one row or of four and the half
              below it never moves. */}
          <Box sx={{borderTop: `1px solid ${chrome.railBorder}`}}/>

          {/* Which of the two supercell matrices is being typed into, and how
              much of it is offered. Both matrices are drawn below whichever is
              chosen: the one being set and the one that follows from it. */}
          <Box sx={{display: "flex", gap: 2, flexWrap: "wrap"}}>
            <SegmentedCaps
              label="SET"
              caps={SUPER_EDIT_CAPS}
              value={superEdit}
              onChoose={chooseSuperEdit}
              said={{
                unit_to_super: "set unit to super",
                prim_to_super: "set prim to super",
              }}
            />
            <SegmentedCaps
              label="ENTRIES"
              caps={SUPER_MODE_CAPS}
              value={superMode}
              onChoose={chooseSuperMode}
              said={{
                scale: "one repeat count",
                diag: "the diagonal",
                full: "every entry",
              }}
            />
          </Box>

          <MatrixField
            label="UNIT → SUPER"
            said="unit to super"
            matrix={unitToSuper}
            live={superEdit === "unit_to_super" ? liveSuperEntry : undefined}
            onEntry={setSuperEntry}
            aside={volumeRatio(
              Math.abs(determinant(unitToSuper)),
              "unit",
              "super",
            )}
          />

          <MatrixField
            label="PRIM → SUPER"
            said="prim to super"
            matrix={primToSuper}
            live={superEdit === "prim_to_super" ? liveSuperEntry : undefined}
            onEntry={setSuperEntry}
            aside={volumeRatio(Math.abs(superVolume), "prim", "super")}
          />

          {/* The same supercell in each of the orientations the prim's
              symmetry allows, to step through or watch. They are ordered by
              the cyclic subgroups relating them, so stepping turns the cell in
              place rather than jumping between unrelated orientations. */}
          {equivalents !== null && equivalents.transformation_matrices.length > 0 && (
            <Box sx={{display: "flex", gap: 0.5, alignItems: "center", flexWrap: "wrap"}}>
              <Typography variant="caption" color="text.secondary" sx={{marginRight: 0.5}}>
                {`${equivalents.index < 0 ? "?" : equivalents.index + 1}`}
                {` / ${equivalents.transformation_matrices.length} equivalents`}
              </Typography>
              <IconButton
                size="small"
                onClick={() => stepEquivalent(-1)}
                aria-label="previous equivalent supercell"
              >
                <ChevronLeftIcon fontSize="small"/>
              </IconButton>
              <IconButton
                size="small"
                onClick={() => stepEquivalent(1)}
                aria-label="next equivalent supercell"
              >
                <ChevronRightIcon fontSize="small"/>
              </IconButton>
              <IconButton
                size="small"
                onClick={() => {
                  setApplying(false);
                  setTouring(!touring);
                }}
                aria-label={touring ? "stop" : "play"}
              >
                {touring ? <StopIcon fontSize="small"/> : <PlayArrowIcon fontSize="small"/>}
              </IconButton>
            </Box>
          )}

          {/* Two one-press changes to the supercell, drawn as the view's own
              Reset buttons are, being the same kind of thing. Both act on
              `P->S`, which is the matrix CASM defines a canonical form for and
              the cell whose handedness is the drawing's.
              "Make canonical" gives CASM's canonical form, which is
              right-handed, so it settles the handedness too; it is offered
              whatever the matrix is, since pressing it on a cell that is
              already canonical leaves it alone. Nothing is wrong with a
              left-handed cell and CASM takes one, so "Make right-handed" is
              live only when there is one to turn over -- disabled rather than
              absent, so that editing a matrix does not move the controls under
              it. */}
          <Box sx={{display: "flex", alignItems: "center", gap: 1.5}}>
            <Button variant="outlined" size="small" onClick={makeCanonical}>
              Make canonical
            </Button>
            <Button
              variant="outlined"
              size="small"
              onClick={makeRightHanded}
              disabled={superVolume >= 0}
            >
              Make right-handed
            </Button>
          </Box>
        </Box>
      </SettingsPanel>

      {/* Applying the prim's symmetry to what is drawn: which operation to
          apply, and the element it turns the crystal about. How far the applied
          operations have carried the atoms is reported under the view, beside
          the button that undoes it. */}
      <SettingsPanel title="Symmetry" value={symmetryValue(operation?.description)}>
        <Box sx={{display: "flex", flexDirection: "column", gap: 1}}>
          {/* Any operation of the prim factor group, to apply by hand rather
              than only the ones the ordering of the equivalents is built from.
              Choosing one looks down its axis, which is the view its turn is
              the plainest from; the arrows apply it and its inverse, and play
              keeps applying it, which walks the cycle it makes and returns to
              where it started. */}
          {operations.length > 0 && (
            <Box sx={{display: "flex", gap: 0.5, alignItems: "center", flexWrap: "wrap"}}>
              {/* A fixed width, not a minimum: an axis written out in full is
                  long enough to push the buttons onto a line of their own, and
                  the label ellipsizes rather than the row rearranging. */}
              <FormControl sx={{width: 200}} size="small">
                <InputLabel id="prim-operation-label">Operation</InputLabel>
                <Select
                  labelId="prim-operation-label"
                  label="Operation"
                  value={operation === undefined ? "" : String(operation.operation)}
                  onChange={(event: SelectChangeEvent<string>) => {
                    const chosen = operations.find(
                      (other) => other.operation === Number(event.target.value),
                    );
                    if (chosen !== undefined) {
                      setOperationIndex(chosen.operation);
                      if (!holdCamera) {
                        aimAtOperation(chosen);
                      }
                    }
                  }}
                >
                  {operations.map((other) => (
                    <MenuItem key={other.operation} value={String(other.operation)}>
                      {`${other.description} · ${other.n_distinct}`}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {/* The two steps are disabled while one is still landing, so a
                  press that would be ignored looks ignored. Play is not: it is
                  also how the run is stopped, and it paces itself. */}
              <IconButton
                size="small"
                disabled={!canApply}
                onClick={() => applyOperation(-1)}
                aria-label="apply the inverse operation"
              >
                <ChevronLeftIcon fontSize="small"/>
              </IconButton>
              <IconButton
                size="small"
                disabled={!canApply}
                onClick={() => applyOperation(1)}
                aria-label="apply the operation"
              >
                <ChevronRightIcon fontSize="small"/>
              </IconButton>
              <IconButton
                size="small"
                disabled={operation === undefined}
                onClick={() => {
                  setTouring(false);
                  setApplying(!applying);
                }}
                aria-label={applying ? "stop" : "keep applying the operation"}
              >
                {applying ? <StopIcon fontSize="small"/> : <PlayArrowIcon fontSize="small"/>}
              </IconButton>
            </Box>
          )}

          {/* Choosing an operation aims the view at it, which is the wrong
              thing when the view has been set deliberately -- turned to catch a
              screw's translation, say, or left where the gizmo put it. Beside
              the select it governs, since that is the only thing it changes:
              applying an operation leaves the camera alone either way. */}
          {operations.length > 0 && (
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={holdCamera}
                  onChange={(event) => setHoldCamera(event.target.checked)}
                />
              }
              label={
                <Typography variant="caption" color="text.secondary">
                  Do not update camera
                </Typography>
              }
            />
          )}

          {/* The operation's own symmetry element: the line it turns the
              crystal about, drawn across the block; the plane it reflects the
              crystal across, drawn as a translucent patch with a glide's
              translation arrowed in it; and the point it carries the crystal
              through, drawn as an open circle. The identity has none of them
              -- which the messages below the view say, rather than the box
              looking broken when nothing appears. */}
          {operations.length > 0 && (
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={showElement}
                  onChange={(event) => setShowElement(event.target.checked)}
                />
              }
              label={
                <Typography variant="caption" color="text.secondary">
                  Show symmetry element
                </Typography>
              }
            />
          )}

        </Box>
      </SettingsPanel>

      {/* How the prim is drawn, rather than what is picked out in it. */}
      <SettingsPanel
        title="View options"
        value={viewOptionsValue(cellLines)}
      >
        <Box sx={{display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap"}}>
          {/* Projection is not here. It is one press in the bar above the
              drawing -- `PERSP | ORTHO` -- which is where a choice worth
              making while watching the view belongs, and a setting offered in
              two places is two places to look when it is not what you expect. */}
          <FormControl sx={{width: SELECT_WIDTH}} size="small">
            <InputLabel id="prim-cell-lines-label">Cell lines</InputLabel>
            <Select
              labelId="prim-cell-lines-label"
              label="Cell lines"
              value={cellLines}
              onChange={(event: SelectChangeEvent<string>) => {
                setCellLines(event.target.value as PrimCellLines);
                // A different question for the server, so a different set of
                // atoms: the block they are carried from is no longer the one
                // they set off in.
                forgetTranslation();
              }}
            >
              {(Object.keys(CELL_LINES_LABELS) as PrimCellLines[]).map((key) => (
                <MenuItem
                  key={key}
                  value={key}
                  disabled={key === "unit" && !unitCellsTile}
                >
                  {CELL_LINES_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* A fixed lattice drawn behind the cell lines, which turn with the
              crystal. Off by default: it is there to be asked for when an
              operation is being watched. */}
          <FormControl sx={{width: SELECT_WIDTH}} size="small">
            <InputLabel id="prim-master-grid-label">Master grid</InputLabel>
            <Select
              labelId="prim-master-grid-label"
              label="Master grid"
              value={masterGrid}
              onChange={(event: SelectChangeEvent<string>) =>
                setMasterGrid(event.target.value as PrimMasterGrid)
              }
            >
              {(Object.keys(MASTER_GRID_LABELS) as PrimMasterGrid[]).map((key) => (
                <MenuItem key={key} value={key}>
                  {MASTER_GRID_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Where the drawn block sits relative to the Cartesian origin. The
              symmetry is about the origin, so a block built around it is very
              nearly carried onto itself by an operation, and its atoms are
              seen to travel a short way rather than being swept off bodily. */}
          <FormControl sx={{width: SELECT_WIDTH}} size="small">
            <InputLabel id="prim-origin-placement-label">
              Cartesian origin
            </InputLabel>
            <Select
              labelId="prim-origin-placement-label"
              label="Cartesian origin"
              value={originPlacement}
              onChange={(event: SelectChangeEvent<string>) => {
                setOriginPlacement(event.target.value as PrimOriginPlacement);
                // A carried centering was worked out under the old choice, so
                // it is dropped and the drawn supercell answers afresh. What
                // the atoms have travelled is theirs and stays.
                setCarried((offsets) => ({
                  settled: {...offsets.settled, centering: null},
                  requested: {...offsets.requested, centering: null},
                }));
              }}
            >
              {(Object.keys(ORIGIN_PLACEMENT_LABELS) as PrimOriginPlacement[]).map(
                (key) => (
                  <MenuItem key={key} value={key}>
                    {ORIGIN_PLACEMENT_LABELS[key]}
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>

          <FormControl sx={{width: SELECT_WIDTH}} size="small">
            <InputLabel id="prim-lattice-vectors-label">
              Primitive lattice vectors
            </InputLabel>
            <Select
              labelId="prim-lattice-vectors-label"
              label="Primitive lattice vectors"
              value={latticeVectors}
              onChange={(event: SelectChangeEvent<string>) =>
                setLatticeVectors(event.target.value as PrimLatticeVectors)
              }
            >
              {(Object.keys(LATTICE_VECTORS_LABELS) as PrimLatticeVectors[]).map(
                (key) => (
                  <MenuItem key={key} value={key}>
                    {LATTICE_VECTORS_LABELS[key]}
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>

          {/* The same choice for a', b', c', the vectors of the unit cell the
              transformation matrix names. */}
          <FormControl sx={{width: SELECT_WIDTH}} size="small">
            <InputLabel id="prim-unit-lattice-vectors-label">
              Unit cell lattice vectors
            </InputLabel>
            <Select
              labelId="prim-unit-lattice-vectors-label"
              label="Unit cell lattice vectors"
              value={unitLatticeVectors}
              onChange={(event: SelectChangeEvent<string>) =>
                setUnitLatticeVectors(event.target.value as PrimLatticeVectors)
              }
            >
              {(Object.keys(LATTICE_VECTORS_LABELS) as PrimLatticeVectors[]).map(
                (key) => (
                  <MenuItem key={key} value={key}>
                    {LATTICE_VECTORS_LABELS[key]}
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>

          {/* The atoms a cell has at the faces its drawn sites sit on. A
              corner site is drawn at one corner of a cell that has eight, and
              this puts the other seven back. */}
          <FormControl sx={{width: SELECT_WIDTH}} size="small">
            <InputLabel id="prim-periodic-images-label">
              Periodic images
            </InputLabel>
            <Select
              labelId="prim-periodic-images-label"
              label="Periodic images"
              value={periodicImages}
              onChange={(event: SelectChangeEvent<string>) =>
                setPeriodicImages(event.target.value as PrimPeriodicImages)
              }
            >
              {(Object.keys(PERIODIC_IMAGES_LABELS) as PrimPeriodicImages[]).map(
                (key) => (
                  <MenuItem key={key} value={key}>
                    {PERIODIC_IMAGES_LABELS[key]}
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>
        </Box>
      </SettingsPanel>

      {/* The lattice drawn flat behind the structure: which lattice, which two
          of its vectors, and where those two are named.

          There is only a grid to draw while the view looks along a row of that
          lattice's points, which is what the projection axes are for: it is
          worked out when they are set, and comes down again when the view is
          orbited away. */}
      <SettingsPanel
        title="Background grid"
        value={backgroundGridValue(backgroundGrid)}
      >
        <Box sx={{display: "flex", flexDirection: "column", gap: 2}}>
          <FormControl size="small" fullWidth={true}>
            <InputLabel id="prim-background-grid-label">Lattice</InputLabel>
            <Select
              labelId="prim-background-grid-label"
              label="Lattice"
              value={backgroundGrid}
              onChange={(event: SelectChangeEvent<string>) =>
                setBackgroundGrid(event.target.value as PrimBackgroundGrid)
              }
            >
              {(Object.keys(BACKGROUND_GRID_LABELS) as PrimBackgroundGrid[]).map(
                (key) => (
                  <MenuItem key={key} value={key}>
                    {BACKGROUND_GRID_LABELS[key]}
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="prim-background-cell-label">Grid cell</InputLabel>
            <Select
              labelId="prim-background-cell-label"
              label="Grid cell"
              value={backgroundGridCell}
              onChange={(event: SelectChangeEvent<string>) =>
                setBackgroundGridCell(event.target.value as BackgroundGridCell)
              }
            >
              {(
                Object.keys(BACKGROUND_GRID_CELL_LABELS) as BackgroundGridCell[]
              ).map((key) => (
                <MenuItem key={key} value={key}>
                  {BACKGROUND_GRID_CELL_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Typography variant="caption" color="text.secondary">
            {backgroundGridCell === "axes"
              ? "The shortest lattice vectors in the plane of the screen " +
                "running along b1 and b2: the axes the view was set to. " +
                "Coarser than the finest, and square with the screen."
              : backgroundGridCell === "finest"
                ? "The two shortest lattice vectors whose shadows step " +
                  "between neighboring lattice points on screen. Every " +
                  "lattice point falls on the grid, and the cell may lie " +
                  "across the screen rather than square with it."
                : "Two lattice vectors, in the indices of the lattice above " +
                  "-- [1 0 0] is that lattice's first vector. Neither may lie " +
                  "along the view, and the two may not be parallel on screen."}
          </Typography>

          {/* Only where they are what is drawn: two rows of three, laid out
              like the axes to set in the projection axes panel. */}
          {backgroundGridCell === "chosen" &&
            [0, 1].map((row) => (
              <Box
                key={row}
                sx={{display: "flex", gap: 1, alignItems: "flex-start"}}
              >
                <Typography
                  variant="body2"
                  sx={{width: 26, fontWeight: 600, marginTop: "10px"}}
                >
                  {`g${row + 1}`}
                </Typography>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: 1,
                  }}
                >
                  {[0, 1, 2].map((i) => (
                    <TextField
                      key={i}
                      type="number"
                      size="small"
                      value={backgroundGridChosen[row][i]}
                      onChange={(event) =>
                        setBackgroundGridChosen((previous) => {
                          const next = previous.map((v) => [...v]);
                          const parsed = Number(event.target.value);
                          next[row][i] = Number.isFinite(parsed)
                            ? Math.round(parsed)
                            : 0;
                          return next;
                        })
                      }
                      inputProps={{step: 1}}
                    />
                  ))}
                </Box>
              </Box>
            ))}

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="prim-background-vectors-label">
              Grid vectors
            </InputLabel>
            <Select
              labelId="prim-background-vectors-label"
              label="Grid vectors"
              value={backgroundGridVectors}
              onChange={(event: SelectChangeEvent<string>) =>
                setBackgroundGridVectors(event.target.value as PrimLatticeVectors)
              }
            >
              {(Object.keys(BACKGROUND_VECTORS_LABELS) as PrimLatticeVectors[]).map(
                (key) => (
                  <MenuItem key={key} value={key}>
                    {BACKGROUND_VECTORS_LABELS[key]}
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>
        </Box>
      </SettingsPanel>

      <SettingsPanel
        title="Projection axes"
        value={
          <ProjectionAxesValue
            link={orientationLink}
            mode={axesMode}
            maxIndex={axesSettings.max_index ?? MAX_INDEX_DEFAULT}
            latticeVectors={axesLatticeVectors}
          />
        }
        onExpandedChange={setAxesOpen}
      >
        <ProjectionAxesControl
          geometry={geometry}
          unitCellVectors={unitCellVectors}
          superlatticeVectors={supercell?.superlattice_vectors}
          visible={axesOpen}
          link={orientationLink}
          onApply={setViewAxes}
          settings={axesSettingsToApply}
          onSettingsChange={setAxesSettings}
        />
      </SettingsPanel>

      {/* Copy and restore was the eighth section here. It is gone: its two
          buttons act on the whole view rather than on any one setting, so a
          section of the rail was never where they belonged, and they are caps
          in the bar above the drawing now. The box they act on went with
          them -- see `stateStrip`. */}
    </Box>
  );

  // -- The bar above the drawing --

  // A flat outlined cap: the shape every press in the bar takes.
  //
  // A plain `<button>` rather than MUI's `Button`, which arrives with a fill,
  // a ripple, a text transform and a minimum width, each of which would have
  // to be undone here. What a bare button does need is `fontFamily: inherit`:
  // the user agent puts a font of its own on one and does not inherit the
  // page's, which is how the rail's own section titles came to be drawn in
  // Arial once -- see `SettingsPanel`.
  const capSx = {
    fontFamily: "inherit",
    fontSize: CAP_FONT_SIZE,
    letterSpacing: CAP_LETTER_SPACING,
    lineHeight: 1,
    padding: "8px 11px",
    color: chrome.capInk,
    backgroundColor: "transparent",
    border: `1px solid ${chrome.capBorder}`,
    borderRadius: `${CAP_RADIUS}px`,
    cursor: "pointer",
    whiteSpace: "nowrap",
    "&:hover": {backgroundColor: chrome.capHover},
  };

  // A chip: one count, boxed, so a number that changes as the drawing does is
  // found without reading the bar. Untracked, unlike the caps around it: what
  // it carries is lower-case words and not small capitals.
  const chipSx = {
    display: "inline-block",
    fontSize: CAP_FONT_SIZE,
    lineHeight: 1,
    padding: "7px 9px",
    color: chrome.capInk,
    border: `1px solid ${chrome.capBorder}`,
    borderRadius: `${CAP_RADIUS}px`,
    whiteSpace: "nowrap",
  };

  // The tally of what is highlighted, in the colour the highlight is drawn in,
  // so that the chip and the rings it counts read as one subject.
  const highlightChipSx = {
    ...chipSx,
    color: chrome.highlightChipInk,
    backgroundColor: chrome.highlightChipGround,
    border: `1px solid ${chrome.highlightChipBorder}`,
  };

  // `PERSP | ORTHO`: one outline around both halves, divided by a hairline,
  // with the half in force washed with the accent.
  //
  // A pair of caps and not a select, and the only place projection is set.
  // There are only two choices, and the one not in force is worth reaching in
  // a single press while watching the drawing -- which is why it is here and
  // no longer in View options.
  const projectionToggle = (
    <Box
      sx={{
        display: "flex",
        border: `1px solid ${chrome.capBorder}`,
        borderRadius: `${CAP_RADIUS}px`,
        // The halves are square-cornered and this is what rounds the pair.
        overflow: "hidden",
      }}
    >
      {PROJECTION_CAPS.map((cap, index) => (
        <Tooltip key={cap.key} title={cap.hover} placement="bottom">
          <Box
            component="button"
            type="button"
            aria-pressed={projection === cap.key}
            onClick={() => setProjection(cap.key)}
            sx={{
              ...capSx,
              border: "none",
              borderRadius: 0,
              borderLeft:
                index === 0 ? "none" : `1px solid ${chrome.capBorder}`,
              backgroundColor:
                projection === cap.key ? chrome.segmentOn : "transparent",
              color: projection === cap.key ? "primary.main" : chrome.capInk,
              fontWeight: projection === cap.key ? TITLE_WEIGHT : 400,
              "&:hover": {
                backgroundColor:
                  projection === cap.key ? chrome.segmentOn : chrome.capHover,
              },
            }}
          >
            {cap.label}
          </Box>
        </Tooltip>
      ))}
    </Box>
  );

  // A named cluster of presses in the bar.
  //
  // The label is the noun the caps under it used to carry one each: `RESET
  // VIEW` and `COPY STATE` said their noun twice between them, and a cap has
  // room for one word. So the noun goes up into an eyebrow -- the same one the
  // prim's name wears at the other end of the bar -- and the caps keep the
  // verb, which is what a reader looking for one of them is looking for.
  //
  // The rule runs from the label out to the width of what is under it, and
  // that is the whole of the grouping: a box drawn around the presses would be
  // a second outline around buttons that already have one, and this bar is
  // read at a glance. What separates one group from the next is the gap, which
  // is twice the gap inside either.
  const capGroup = (label: string, presses: ReactNode) => (
    <Box sx={{display: "flex", flexDirection: "column", gap: "6px"}}>
      <Box sx={{display: "flex", alignItems: "center", gap: 0.75}}>
        <Box
          component="span"
          sx={{
            fontSize: EYEBROW_FONT_SIZE,
            letterSpacing: EYEBROW_LETTER_SPACING,
            lineHeight: 1,
            color: chrome.value,
          }}
        >
          {label}
        </Box>
        <Box
          sx={{flexGrow: 1, height: "1px", backgroundColor: chrome.capBorder}}
        />
      </Box>
      <Box sx={{display: "flex", gap: 1}}>{presses}</Box>
    </Box>
  );

  // The bar itself.
  //
  // What it holds is what is about the view as a whole rather than about any
  // one setting: which prim is on screen, how much of it is drawn, and the
  // presses that act on all of it. It is the full width of the view's own
  // ground below it, so the two line up at both edges and read as one column.
  //
  // The chips carry only what the Summary block will not -- the counts, which
  // change as the drawing does. See `primViewChips.ts`.
  const header = (
    <Box
      sx={{
        display: "flex",
        alignItems: "flex-end",
        flexWrap: "wrap",
        gap: 1.25,
        marginBottom: 1.25,
      }}
    >
      <Box sx={{minWidth: 0, marginRight: 0.5}}>
        <Box
          component="span"
          sx={{
            display: "block",
            fontSize: EYEBROW_FONT_SIZE,
            letterSpacing: EYEBROW_LETTER_SPACING,
            color: chrome.value,
            marginBottom: "3px",
          }}
        >
          PRIM
        </Box>
        {/* The prim is the project's, and the project's name is the only name
            it has. Taken from the geometry once it has arrived, and from the
            route until then, so the bar names what is being loaded rather
            than going blank while it loads. */}
        <Box
          component="span"
          sx={{
            display: "block",
            fontSize: TITLE_FONT_SIZE,
            fontWeight: TITLE_WEIGHT,
            lineHeight: 1.1,
            color: "text.primary",
          }}
        >
          {geometry?.proj_id ?? proj_id}
        </Box>
      </Box>

      {/* Only once there is a prim. The view counts what it is drawing
          whether or not it has anything, and `0 sites` while a prim is on its
          way -- or after one has failed to arrive -- is a count of a drawing
          that was never asked for. */}
      {geometry !== null &&
        counts !== null &&
        primViewChips(counts).map((chip, index) => (
          // Both chips count sites and neither counts images, which is the one
          // thing a bare number here cannot say for itself.
          <Tooltip key={chip} title={CHIP_HOVER} placement="bottom">
            <Box
              component="span"
              sx={{
                ...(index === 0 ? chipSx : highlightChipSx),
                marginBottom: "2px",
              }}
            >
              {chip}
            </Box>
          </Tooltip>
        ))}

      {/* Everything after this is right-aligned. */}
      <Box sx={{flexGrow: 1}}/>

      <Box sx={{display: "flex", alignItems: "flex-end", gap: 2}}>
        {capGroup(
          "VIEW",
          <>
            {projectionToggle}
            {/* Bumping the token changes the view's fit key, which is what
                starts the camera over rather than restoring it. */}
            <Tooltip title={RESET_HOVER} placement="bottom">
              <Box
                component="button"
                type="button"
                sx={capSx}
                onClick={() => setViewReset((token) => token + 1)}
              >
                RESET
              </Box>
            </Tooltip>
          </>,
        )}
        {capGroup(
          "STATE",
          <>
            <Tooltip title={COPY_STATE_HOVER} placement="bottom">
              <Box component="button" type="button" sx={capSx} onClick={copyState}>
                COPY
              </Box>
            </Tooltip>
            <Tooltip title={PASTE_STATE_HOVER} placement="bottom">
              <Box
                component="button"
                type="button"
                sx={capSx}
                onClick={restoreState}
              >
                PASTE
              </Box>
            </Tooltip>
          </>,
        )}
      </Box>
    </Box>
  );

  // The whole view as text: what COPY writes and what PASTE reads.
  //
  // Not a rail section any more, and not the clipboard either. Putting a state
  // back needs somewhere it can be *pasted*, and reading the clipboard back is
  // a permission the page is often not granted -- a PASTE that could not read
  // it would be a button that silently did nothing, which is also why the cap
  // opens the box rather than reaching for the clipboard itself. So the box
  // follows its two buttons and opens directly under them: it costs no height
  // until
  // one of them is pressed, and while it is open it is the width of the
  // drawing rather than the width of the rail, which is what a line of JSON
  // wants.
  //
  // It takes the view's own ground, edge and corner, so that what opens
  // between the bar and the drawing reads as part of the same column.
  const stateStrip = stateOpen && (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 1,
        marginBottom: 1.25,
        padding: 1.5,
        backgroundColor: chrome.viewGround,
        border: `1px solid ${chrome.viewBorder}`,
        borderRadius: `${VIEW_RADIUS}px`,
      }}
    >
      <Box sx={{display: "flex", alignItems: "center", gap: 1}}>
        <Box
          component="span"
          sx={{
            fontSize: EYEBROW_FONT_SIZE,
            letterSpacing: EYEBROW_LETTER_SPACING,
            color: chrome.value,
          }}
        >
          VIEW STATE
        </Box>
        <Box sx={{flexGrow: 1}}/>
        <Box
          component="button"
          type="button"
          sx={capSx}
          onClick={() => setStateOpen(false)}
        >
          CLOSE
        </Box>
      </Box>

      <TextField
        multiline={true}
        // Fixed, not grown to fit: what is under this strip is the drawing,
        // and a box that grew with what was pasted into it would push the
        // view down the page while it was being read. A longer state scrolls
        // inside the box.
        rows={STATE_BOX_ROWS}
        value={stateText}
        onChange={(event) => setStateText(event.target.value)}
        placeholder="Paste a state here, then press PASTE again"
        spellCheck={false}
        sx={{
          // Monospace and a step down, as the readouts are: this is a block
          // of numbers to be read, and its lines are long.
          "& .MuiInputBase-input": {
            fontFamily: "monospace",
            fontSize: 11,
            lineHeight: 1.4,
          },
        }}
      />

      {/* Room for what came of the last press, kept whether or not there is
          anything to say, and scrolled rather than grown when there is a lot:
          a message that appeared and disappeared would move the drawing. */}
      <Box sx={{height: STATE_MESSAGE_HEIGHT, overflowY: "auto"}}>
        <Typography
          variant="caption"
          color={stateProblems.length > 0 ? "warning.main" : "text.secondary"}
          sx={{display: "block", whiteSpace: "pre-line"}}
        >
          {stateProblems.length > 0
            ? `Nothing was applied.\n${stateProblems.join("\n")}`
            : stateNote}
        </Typography>
      </Box>

      <Typography variant="caption" color="text.secondary">
        The copied state can be used to restore the complete state of the
        viewer at a later time. Paste the entire state back in to put the view
        where it was, or paste in only the part to change: settings not
        included will not be changed. Using the state from a different project
        will cause the viewer to change projects and then restore the state.
      </Typography>
    </Box>
  );

  const main = (
    <Box sx={{display: "flex", height: "100vh", overflow: "hidden"}}>
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          overflowY: "auto",
          padding: 2,
        }}
      >
        {error && (
          <Alert severity="error" sx={{marginBottom: 2}}>
            {error}
          </Alert>
        )}
        {loading && (
          <Typography variant="body2" sx={{marginBottom: 1}}>
            Loading…
          </Typography>
        )}

        {header}
        {stateStrip}

        <PrimStructureView
          geometry={geometry}
          latticePoints={supercell?.lattice_points ?? [[0, 0, 0]]}
          siteCellPoints={atomSource?.lattice_points ?? null}
          siteLatticePoints={atomSource?.site_lattice_points ?? null}
          ghosts={ghosts}
          superlatticeVectors={supercell?.superlattice_vectors}
          unitCellVectors={unitCellVectors}
          unitLatticeVectors={unitLatticeVectors}
          cellLines={cellLines}
          masterGrid={masterGrid}
          backgroundGrid={backgroundGrid}
          backgroundGridCell={backgroundGridCell}
          backgroundGridChosen={backgroundGridChosen}
          backgroundGridVectors={backgroundGridVectors}
          gridReset={gridReset}
          viewReset={viewReset}
          onCounts={setCounts}
          cellShift={cellShift}
          siteTransform={siteTransform}
          siteRep={siteRep}
          latticeVectors={latticeVectors}
          colorBy={COLOR_BY}
          legend={legend}
          highlight={highlight}
          projection={projection}
          markerScale={markerScale}
          unhighlightedScale={unhighlightedScale}
          outlineWidth={outlineWidth}
          height={620}
          gutter={0}
          viewAxes={viewAxes}
          viewStand={viewStand}
          orientationLink={orientationLink}
          motion={motion}
          onMotionEnd={handleMotionEnd}
          symmetryAxis={chosenElement.axis}
          symmetryPlane={chosenElement.plane}
          inversionPoint={chosenElement.point}
        />

        {/* Aiming the camera, in a row of its own: which three axes a press
            turns about, a pair of presses per axis, and how far one press
            goes. Under the drawing rather than over it -- the view already
            carries a legend, a gizmo and a readout at the pointer -- and above
            the line below, which is a different subject: this moves nothing
            about the crystal, and that says how far the crystal has been
            moved. See `RotationControl`. */}
        <Box sx={{display: "flex", marginTop: 1}}>
          <RotationControl
            lattices={rotationLattices}
            link={orientationLink}
            onApply={setViewAxes}
            disabled={geometry === null}
            basis={rotationBasis}
            onBasisChange={setRotationBasis}
            angle={rotationAngle}
            onAngleChange={setRotationAngle}
          />
        </Box>

        {/* Where the structure is, rather than where it is looked at from: the
            two are separate, so that putting the atoms back does not disturb a
            view that has been aimed, and re-aiming the view does not undo the
            travelling. It sits under the view's own "Reset view" for that
            reason, and beside what it undoes -- how far the applied operations
            have carried the structure from where it started.

            A whole number of cells there means the lattice has caught up with
            the atoms and the two are drawn together again; anything else is the
            fraction a screw or a glide leaves the atoms standing off their
            corners by. Always shown, reading zero before anything is applied,
            so that the first step moves nothing on the page. */}
        <Box sx={{display: "flex", alignItems: "center", gap: 1.5, marginTop: 1}}>
          <Button
            variant="outlined"
            size="small"
            onClick={resetPosition}
            disabled={!hasApplied}
          >
            Reset position
          </Button>
          {travelledSplit !== null && (
            <Typography variant="caption" color="text.secondary">
              {`Total translation: ${formatCoordinate(travelledSplit.fractional)}`}
            </Typography>
          )}
        </Box>

        <Typography
          variant="body2"
          sx={{marginTop: 2, fontStyle: "italic", color: "text.secondary"}}
        >
          {VIEW_CAPTION}
        </Typography>

        {messages.length > 0 && (
          <Box
            sx={{
              marginTop: 1,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
            }}
          >
            {messages.map((message) => (
              <Typography key={message.text} variant="body2" color={message.color}>
                {message.text}
              </Typography>
            ))}
          </Box>
        )}
      </Box>

      {rail}
    </Box>
  );

  return (
    <div id={"project-prim-vis-react-page"}>
      <CenteredProjectLayout
        appbar={
          <ProjectAppBar toolbar_height={toolbar_height} selectFormOne={projectSelectForm}/>
        }
        sidebar={
          <ProjectSidebar
            toolbarHeight={toolbar_height}
            current_page={"Prim (react)"}
            project_id={proj_id}
          />
        }
        toolbar_height={toolbar_height}
      >
        {main}
      </CenteredProjectLayout>
      <Snackbar open={snackbarOpen} autoHideDuration={6000} onClose={handleSnackbarClose}>
        <Alert onClose={handleSnackbarClose} severity={snackbarSeverity} sx={{width: "100%"}}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </div>
  );
}

export default function ProjectPrimVisReactPage() {
  const {proj_id} = useParams<{proj_id: string}>();
  if (!proj_id) {
    return <NotFound/>;
  }

  // Keyed by the project, which is the whole of the rule for changing one:
  // **opening another prim leaves the page in the state a reload of it would.**
  // React drops this subtree and builds it again when the key changes, so
  // every setting, every answer from the server and every open section go back
  // to what a fresh page has, without a list of them to keep up to date -- and
  // it was such a list, quietly out of date, that once carried a supercell
  // matrix onto a prim that had never been asked for one.
  //
  // It also settles an older hazard for good. The previous prim's answers are
  // all described against a basis -- a supercell's site translations are
  // cell-major and basis-minor, and its periodic images name a sublattice
  // each -- and reading one against the next prim's basis threw inside a
  // `useMemo` and took the page down with it. There is no longer a moment at
  // which the two could meet: a prim's answers live and die with the page that
  // asked for them.
  //
  // The provider stays outside the key: the list of projects is the same list
  // whichever of them is open, and refetching it would be the one thing a
  // reload does that nobody asked for.
  return (
    <ProjectProvider>
      <ProjectPrimVisReactPageImpl key={proj_id} proj_id={proj_id}/>
    </ProjectProvider>
  );
}
