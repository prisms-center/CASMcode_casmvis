// The enumerations view, drawn in the browser with react-three-fiber, at
// /project/<proj_id>/enum/react/vis.
//
// The react counterpart of ProjectEnumVisPage, which embeds the Bokeh
// configuration dashboards. It is the prim viewer with a configuration on it:
// the rail, the Summary block, the bar above the drawing, the projection axes
// and the view itself are the same components, and what differs is what sits
// on the sites.
//
// Three things follow from that and are worth stating once here, since they
// are why this page is as short as it is beside `ProjectPrimVisReactPage`:
//
//   - **The geometry is the prim routes' answer, unchanged.** A configuration
//     names a supercell, and `/prim/supercell/?T=` says which unit cells that
//     supercell holds, where its sites sit and which periodic images close it.
//     The configuration adds an occupation and nothing else.
//   - **The configuration's own cell is the unit cell of the Summary chain.**
//     `P->U` is the matrix the configuration was enumerated in, which is fixed
//     and not typed; `U->S` is the repetition this page adds to see more than
//     one of it. So `primSummary` reads a configuration with no changes.
//   - **What is drawn comes from `configurationDrawing.ts`**, as a draw table
//     and a site expansion the view takes. Nothing about occupation reaches
//     `PrimStructureView`.

import {useEffect, useMemo, useRef, useState} from "react";
import type {ReactNode} from "react";
import {useNavigate, useParams, useSearchParams} from "react-router-dom";

import Alert, {AlertColor} from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBefore";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import Snackbar from "@mui/material/Snackbar";
import Switch from "@mui/material/Switch";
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
  PrimGeometryData,
  SupercellData,
  TransformationMatrix,
  fetchPrimGeometry,
  fetchSupercell,
  transformationDeterminant,
} from "../lib/primGeometry";
import {FALLBACK_COLOR, FALLBACK_RADIUS_PM} from "../lib/speciesColors";
import {siteAttributeValues} from "../lib/siteAttributes";
import type {PrimSiteAttribute} from "../lib/siteAttributes";
import {
  ConfigurationSymmetryData,
  EnumSource,
  EnumSupercellsData,
  EnumConfigurationsData,
  ENUM_SOURCE_LABELS,
  ENUM_SOURCE_PHRASES,
  asTransformationMatrix,
  configurationName,
  configurationParts,
  fetchConfigurationSymmetry,
  fetchEnumConfigurations,
  fetchEnumSupercells,
} from "../lib/enumGeometry";
import {
  CONFIGURATION_PRIM_ATTRIBUTES,
  CONFIGURATION_SYMMETRY_ATTRIBUTES,
  configurationSymmetryValues,
  getConfigurationSymmetryAttribute,
  symmetryAnswers,
} from "../lib/configurationSymmetry";
import {
  allOccupantNames,
  makeAtomDrawParams,
  parsePrimOccupants,
} from "../lib/primOccupants";
import {
  ConfigurationHighlight,
  highlightNeedsSymmetry,
  makeConfigurationDrawing,
} from "../lib/configurationDrawing";
import ProjectionAxesControl from "../lib/ProjectionAxesControl";
import ProjectionAxesValue from "../lib/ProjectionAxesValue";
import SettingsPanel from "../lib/SettingsPanel";
import SummaryBlock from "../lib/SummaryBlock";
import {multiply, primSummary} from "../lib/primSummary";
import {usePrimChrome} from "../lib/primViewChrome";
import {backgroundGridValue, viewOptionsValue} from "../lib/sectionValues";
import {
  MAX_INDEX_DEFAULT,
  ROTATION_ANGLE_DEFAULT,
  VIEW_AXES_MODE_CELL,
  ViewAxes,
} from "../lib/viewAxes";
import RotationControl from "../lib/RotationControl";
import type {RotationBasis} from "../lib/rotationBasis";
import type {ProjectionAxesSettings} from "../lib/primViewState";
import {CHIP_HOVER, primViewChips} from "../lib/primViewChips";
import type {PrimDrawnCounts} from "../lib/primViewChips";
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
  PERIODIC_IMAGES_LABELS,
  PrimBackgroundGrid,
  PrimCellLines,
  PrimLatticeVectors,
  PrimMasterGrid,
  PrimOriginPlacement,
  PrimPeriodicImages,
  PrimProjection,
  UNHIGHLIGHTED_SCALE_DEFAULT,
  VIEW_RADIUS,
  CameraStand,
  makeCameraOrientationLink,
  viewAxesFromCamera,
} from "../lib/PrimStructureView";
import {formatEnumViewState, parseEnumViewState} from "../lib/enumViewState";
import type {EnumViewState} from "../lib/enumViewState";
import {modeOf} from "../lib/supercellMatrices";
import MarkersSettings from "../lib/MarkersSettings";

const VIEW_CAPTION =
  "Each site is drawn as the occupant the configuration puts on it.";

// The "no highlight" option, which is the default.
// How tall the state box is, and how much room is kept under it for what came
// of the last press. Both fixed: what is under the strip is the drawing, and a
// box that grew with what was pasted into it would push the view down the page
// while it was being read.
const STATE_BOX_ROWS = 6;
const STATE_MESSAGE_HEIGHT = 40;

const NO_HIGHLIGHT = "none";

// The two highlight rules a configuration adds to the prim's site attributes.
// They are keyed alongside the attribute keys in one select, since a reader
// picking what to pick out does not care which of the two kinds it is.
const HIGHLIGHT_OCCUPANT = "occupant";
const HIGHLIGHT_CHEMICAL = "chemical";

const HIGHLIGHT_LABELS: Record<string, string> = {
  [HIGHLIGHT_OCCUPANT]: "Occupant",
  [HIGHLIGHT_CHEMICAL]: "Occupant (chemical name)",
};

// What the rule now chosen is called, for the closed section's header.
//
// Over all three kinds the one select holds, so the header reads back what was
// picked rather than the key underneath it -- "Site symmetry (International)
// 4/mmm", not "config.pointgroup_international 4/mmm".
function highlightLabel(key: string): string {
  return (
    HIGHLIGHT_LABELS[key] ??
    getConfigurationSymmetryAttribute(key)?.label ??
    CONFIGURATION_PRIM_ATTRIBUTES.find((a) => a.key === key)?.label ??
    key
  );
}

// How wide the settings rail is, and how far it scrolls past its own end.
// Both as the prim viewer has them, so the two pages line up when one is
// opened after the other.
const RAIL_WIDTH = 372;
const RAIL_SCROLL_PAST = "50vh";

// How wide a setting's select is.
const SELECT_WIDTH = 300;

// How wide one entry of the repetition matrix is.
const ENTRY_WIDTH = 72;

// The shape of every press in the bar above the drawing.
const CAP_RADIUS = 6;
const CAP_FONT_SIZE = 11;
const CAP_LETTER_SPACING = "0.6px";

const EYEBROW_FONT_SIZE = 10;
const EYEBROW_LETTER_SPACING = "1.8px";

const TITLE_FONT_SIZE = 20;
const TITLE_WEIGHT = 700;

// The same caps the prim viewer's bar carries, with the same hovers: the
// toggle is about the drawing and not about what is drawn, so a reader who
// learns it on one viewer has learned it on the other.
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

// What the presses in the bar say. `RESET` names the camera, because that is
// the whole of what it moves -- not the configuration on screen and not the
// rail beside it. The other two name the state, which their group already
// names above them, so what their hovers add is where the state goes and where
// it comes from.
const RESET_HOVER = "reset to the default camera position";
const COPY_STATE_HOVER = "copy viewer state to the clipboard";
const PASTE_STATE_HOVER = "paste viewer state";

// How a repetition is typed. The same three modes the redesigned Supercell
// settings are to carry, and for the same reason -- most repetitions are a
// single number, and the ones that are not are worth nine.
type RepeatMode = "xn" | "diag" | "full";

const REPEAT_MODE_CAPS: {key: RepeatMode; label: string}[] = [
  {key: "xn", label: "×n"},
  {key: "diag", label: "diag"},
  {key: "full", label: "3×3"},
];

const IDENTITY: number[][] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// How many configurations one page of the selects holds.
//
// A supercell can hold four thousand configurations and a list can hold any
// number, and a select with four thousand entries is not a control. The Bokeh
// view solves it with a page select beside the configuration select, which is
// what this copies: `Pg. 1: (0-99)` picks the hundred, and the second select
// picks one of them.
const PAGE_SIZE = 100;

// How many the browser holds at once.
//
// Independent of `PAGE_SIZE`: this is one request, and the pages are cut out
// of it with no request at all. Fifty pages at a time, which is every
// enumeration here in a single fetch -- the server's own default limit, and
// its cap is four times this.
const WINDOW_SIZE = 5000;

// What a page is called, over the configurations it covers.
function pageLabel(page: number, total: number): string {
  const begin = page * PAGE_SIZE;
  const end = Math.min(begin + PAGE_SIZE, total) - 1;
  return `Pg. ${page + 1}: (${begin}-${end})`;
}

// How long a typed repetition has to settle before it is drawn.
//
// Typing "12" passes through "1", and the block that names is not worth
// drawing. What waits is the *value*, not the request -- a request debounced
// instead would delay every other reason the block changes, and the loudest of
// those is stepping from one configuration to the next.
const SUPERCELL_DEBOUNCE_MS = 250;

// A value as it stands once it has stopped changing.
//
// Only what is typed goes through this. Everything chosen -- a configuration, a
// supercell, a collection -- is a complete choice the moment it is made and is
// drawn at once.
function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

// What a supercell row in the select says: the name, and how many
// configurations are under it. The count is what tells a supercell worth
// opening from one holding a single configuration.
function supercellLabel(name: string, n: number): string {
  return `${name}  (${n})`;
}

function ProjectEnumVisReactPageImpl() {
  const {proj_id} = useParams<{proj_id: string}>();
  if (!proj_id) {
    return <NotFound />;
  }

  useColorScheme();
  const chrome = usePrimChrome();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toolbar_height = 80;

  const {fetchProjects, fetchProjectObjects} = useProject();

  // -- Project --
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>(proj_id);

  const [geometry, setGeometry] = useState<PrimGeometryData | null>(null);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  // -- The enumeration --
  const [enumIds, setEnumIds] = useState<string[]>([]);
  const [enumId, setEnumId] = useState<string>("");
  const [source, setSource] = useState<EnumSource>("set");

  const [supercells, setSupercells] = useState<EnumSupercellsData | null>(null);
  const [supercellName, setSupercellName] = useState<string>("");

  const [configurations, setConfigurations] =
    useState<EnumConfigurationsData | null>(null);
  // Where in the listing the view is, as a position in the *whole* listing and
  // not in the window held: stepping is what this is for, a position steps,
  // and the window it falls in is a consequence rather than a choice.
  const [configIndex, setConfigIndex] = useState<number>(0);

  // Which window of the listing the browser holds.
  const [windowOffset, setWindowOffset] = useState<number>(0);

  // -- The block drawn --
  //
  // `repeat` multiplies the configuration's own cell. The configuration's cell
  // is fixed by the configuration and is never edited here, which is the one
  // structural difference from the prim viewer's Supercell section.
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("xn");
  const [repeat, setRepeat] = useState<number[][]>(IDENTITY);
  const [supercell, setSupercell] = useState<SupercellData | null>(null);
  // The configuration's *own* cell, which the occupation is indexed against.
  // The same route and the same server-side cache as the block above; with no
  // repetition the two matrices are equal and the second request is free.
  const [configCell, setConfigCell] = useState<SupercellData | null>(null);
  const [supercellError, setSupercellError] = useState<string>("");

  // -- The configuration's own symmetry --
  //
  // A third answer arriving on its own, and the one that says which sites are
  // equivalent *under this occupation* -- which is not what the prim says, and
  // is the only thing that can label or pick out a site of a configuration
  // truthfully.
  const [symmetry, setSymmetry] = useState<ConfigurationSymmetryData | null>(
    null,
  );
  // The configuration the symmetry route would not answer for, by its full
  // name.
  //
  // Kept so the view stops waiting for an answer that is not coming: a
  // configuration past the route's size bound is refused, which is an ordinary
  // answer for a large cell and not a fault. Held as the name rather than as a
  // flag so a refusal cannot outlive the configuration it was about.
  const [symmetryRefused, setSymmetryRefused] = useState<string | null>(null);

  // -- Settings --
  const [highlightKey, setHighlightKey] = useState<string>(NO_HIGHLIGHT);
  const [highlightValue, setHighlightValue] = useState<string>("");
  const [showVacancies, setShowVacancies] = useState<boolean>(true);
  const [projection, setProjection] = useState<PrimProjection>("single-point");
  const [cellLines, setCellLines] = useState<PrimCellLines>("unit");
  const [originPlacement, setOriginPlacement] =
    useState<PrimOriginPlacement>("corner");
  const [latticeVectors, setLatticeVectors] =
    useState<PrimLatticeVectors>("origin");
  const [unitLatticeVectors, setUnitLatticeVectors] =
    useState<PrimLatticeVectors>("none");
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
  const [periodicImages, setPeriodicImages] =
    useState<PrimPeriodicImages>("on");
  const [markerScale, setMarkerScale] = useState<number>(MARKER_SCALE_DEFAULT);
  const [unhighlightedScale, setUnhighlightedScale] = useState<number>(
    UNHIGHLIGHTED_SCALE_DEFAULT,
  );
  const [outlineWidth, setOutlineWidth] = useState<number>(
    OUTLINE_WIDTH_DEFAULT,
  );
  const [viewReset, setViewReset] = useState(0);
  const [counts, setCounts] = useState<PrimDrawnCounts | null>(null);

  const [axesOpen, setAxesOpen] = useState(false);
  const [viewAxes, setViewAxes] = useState<ViewAxes | null>(null);
  const orientationLink = useMemo(makeCameraOrientationLink, []);
  // Where the camera is to stand, when a pasted state has said: a new object
  // is what asks the view to take it, as `viewAxes` is.
  const [viewStand, setViewStand] = useState<CameraStand | null>(null);
  // The projection axes panel keeps its own settings; these are what it last
  // reported, for the state text to carry, and what it is to be given back
  // when a state text is applied. A new object is what asks it to take them,
  // so `axesSettingsToApply` is only ever replaced, never edited.
  const [axesSettings, setAxesSettings] = useState<ProjectionAxesSettings>({});
  const [axesSettingsToApply, setAxesSettingsToApply] =
    useState<ProjectionAxesSettings | undefined>(undefined);

  // The row of rotate presses under the drawing: which three axes a press
  // turns about, and how far one press goes. Kept here rather than in the row
  // itself, since the state text carries both -- see `RotationControl`.
  const [rotationBasis, setRotationBasis] = useState<RotationBasis>("view");
  const [rotationAngle, setRotationAngle] = useState(ROTATION_ANGLE_DEFAULT);

  // The state as text, in the strip under the bar above the view: what was
  // last copied out or pasted in, what was wrong with it, and what became of
  // it. `stateOpen` is whether the strip is drawn at all -- see it for why it
  // is not always.
  const [stateText, setStateText] = useState("");
  const [stateProblems, setStateProblems] = useState<string[]>([]);
  const [stateNote, setStateNote] = useState("");
  const [stateOpen, setStateOpen] = useState(false);

  // The configuration a pasted state asked for, until the listing that can
  // find it arrives.
  //
  // A state names one by enumeration, source and full name, and none of that
  // can be put on at once: the enumerations arrive, then the supercells of
  // one, then a window of its configurations, and only the last of those can
  // say where a name sits in the listing. So the request is held here and the
  // two effects that read the route's own `?supercell_name=` and
  // `?configuration_id=` consult it first -- it is the same question, asked by
  // a press instead of by a URL.
  //
  // A ref and not state: nothing renders differently for it, and what reads it
  // is an effect that must not re-run when it is cleared.
  const wantedRef = useRef<{
    supercell_name: string;
    configuration_id: string;
    name: string;
  } | null>(null);

  // Bumped when a pasted state names a configuration, and watched by the
  // supercells effect below.
  //
  // Without it a state naming the enumeration already open would set nothing
  // that effect depends on, and the chain that ends in a configuration being
  // found would never start. A press is not a state to hold, so what is held
  // is a number that has gone up -- the same thing `viewReset` is.
  const [restoreToken, setRestoreToken] = useState(0);

  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState<AlertColor>("success");

  // Say something once, and let it go.
  //
  // For what a *different choice* would fix: a listing that would not load, a
  // configuration named in a link that the enumeration does not have. A
  // message that stays on the page after the reader has moved on is worse than
  // no message -- it goes on describing a state the page has left, and there
  // is nothing to press to dismiss it. What stays on the page instead is only
  // what is still true of what is on screen: the prim failing to load, and the
  // two "there is nothing here" notes below the bar, both of which are read
  // off the current state and so clear themselves.
  const notify = (message: string, severity: AlertColor) => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  // -- Loading the project and its prim --

  useEffect(() => {
    let active = true;
    fetchProjects().then((data) => {
      if (active && data) {
        setProjects(data.projects);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSelectedProject(proj_id);
  }, [proj_id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetchPrimGeometry(proj_id)
      .then((data) => {
        if (active) {
          setGeometry(data);
        }
      })
      .catch((e) => {
        if (active) {
          setGeometry(null);
          setError(`Could not load the prim: ${e}`);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [proj_id]);

  // Which enumerations the project has. The same route the Bokeh page uses.
  useEffect(() => {
    let active = true;
    // Everything below the project is the old project's until the new answers
    // arrive. Cleared here rather than left to go stale: a project with no
    // enumerations at all would otherwise keep showing the last one's.
    setSupercells(null);
    setSupercellName("");
    setConfigurations(null);
    setError("");
    fetchProjectObjects(proj_id, "enum").then((data) => {
      if (!active) {
        return;
      }
      const ids = (data ?? []).map((item) => item.id);
      setEnumIds(ids);
      // An enumeration named in the URL, when it is one the project has --
      // which is what makes a configuration linkable.
      const asked = searchParams.get("enum_id");
      const chosen = asked && ids.includes(asked) ? asked : (ids[0] ?? "");
      setEnumId(chosen);
      if (asked && chosen !== asked) {
        notify(`No enumeration ${asked}; showing ${chosen || "none"}.`, "warning");
      }
    });
    return () => {
      active = false;
    };
  }, [proj_id]);

  // -- The enumeration's supercells --

  useEffect(() => {
    if (!enumId) {
      setSupercells(null);
      setSupercellName("");
      return;
    }
    let active = true;
    fetchEnumSupercells(proj_id, enumId, source)
      .then((data) => {
        if (!active) {
          return;
        }
        setSupercells(data);
        const names = data.supercells.map((s) => s.supercell_name);
        // A pasted state's supercell first, then the route's. Both are asking
        // the same thing and only one of them can be in flight at a time.
        const wanted = wantedRef.current;
        const asked = wanted?.supercell_name ?? searchParams.get("supercell_name");
        const chosen = asked && names.includes(asked) ? asked : (names[0] ?? "");
        setSupercellName(chosen);
        setConfigIndex(0);
        // A state naming a supercell this enumeration does not have is a state
        // that cannot be finished. Said here rather than left to look like a
        // configuration that would not load, and the request is dropped: what
        // is on screen is the first supercell, not the one asked for.
        if (wanted !== null && asked !== chosen) {
          wantedRef.current = null;
          setStateNote(
            `Restored, but ${wanted.name} is not in this enumeration: ` +
              `showing ${chosen || "nothing"}.`,
          );
        }
      })
      .catch(() => {
        if (active) {
          setSupercells(null);
          setSupercellName("");
          notify(`Could not load enumeration ${enumId}.`, "error");
        }
      });
    return () => {
      active = false;
    };
    // `restoreToken` is here so that a state naming the enumeration already
    // open still starts the chain that finds its configuration. It costs one
    // listing refetch per paste, which is the same request the page makes when
    // the enumeration is changed by hand.
  }, [proj_id, enumId, source, restoreToken]);

  // What the listing is of: one supercell for a set, and the whole collection
  // in its own order for a list.
  //
  // A configuration list is a sequence, not a set grouped by supercell. The
  // same configuration can appear in it several times over, symmetrically
  // equivalent, sitting in different supercells and in whatever order it was
  // written -- so grouping it by supercell would scatter the very rows a
  // reader is comparing. Asked for flat, it keeps its order and each row names
  // its own cell.
  const listingSupercell = source === "list" ? null : supercellName;

  // -- The configurations of that listing --
  //
  // A window at a time, occupations included, which is what makes stepping
  // from one configuration to the next cost nothing. See `casm.vis.api.enum`.
  useEffect(() => {
    // Only ever ask for a supercell the *current* listing has -- and only
    // while that listing is the current one.
    //
    // Both halves matter, and each was learned from a request that failed.
    // `supercellName` outlives the listing it came from, so changing project
    // or enumeration leaves the old one set until a new listing replaces it.
    // And the listing itself outlives the selection: switching collection
    // re-runs this effect immediately, while the supercells for the new
    // collection are still on their way, so the old collection's listing is
    // what is in hand and it happily vouches for a supercell the new one has
    // never heard of. Both showed as a 422 the reader could do nothing with.
    //
    // The response echoes what it answers for, which is what makes this
    // checkable rather than guessable.
    const current =
      supercells !== null &&
      supercells.proj_id === proj_id &&
      supercells.enum_id === enumId &&
      supercells.source === source;
    // A flat listing names no supercell, so there is nothing to vouch for --
    // only the collection itself has to be the current one.
    const known =
      current &&
      (listingSupercell === null ||
        supercells.supercells.some(
          (sc) => sc.supercell_name === listingSupercell,
        ));
    if (!enumId || !known || (source !== "list" && !supercellName)) {
      setConfigurations(null);
      return;
    }
    let active = true;
    fetchEnumConfigurations(
      proj_id,
      enumId,
      listingSupercell,
      source,
      windowOffset,
      WINDOW_SIZE,
    )
      .then((data) => {
        if (!active) {
          return;
        }
        setConfigurations(data);
        const wanted = wantedRef.current;
        const asked =
          wanted?.configuration_id ?? searchParams.get("configuration_id");
        const found =
          asked === null || asked === undefined
            ? -1
            : data.configurations.findIndex((c) => c.configuration_id === asked);
        if (found >= 0) {
          setConfigIndex(data.offset + found);
        }
        // The request is answered either way, and the answer is said. A
        // configuration outside the window held is not found -- which is the
        // route's own limit as well, and is why this says so rather than
        // leaving the view on whatever it was showing without a word.
        if (wanted !== null) {
          wantedRef.current = null;
          setStateNote(
            found >= 0
              ? "Restored."
              : `Restored, but ${wanted.name} was not found in this listing.`,
          );
        }
      })
      .catch(() => {
        if (active) {
          setConfigurations(null);
          notify(
            listingSupercell === null
              ? `Could not load the configurations of ${enumId}.`
              : `Could not load the configurations of ${listingSupercell}.`,
            "error",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [proj_id, enumId, listingSupercell, source, supercells, windowOffset]);

  // Nothing here reframes the camera. `RESET VIEW` in the bar is the only
  // thing that does, as it is in the prim viewer.
  //
  // Not even a change of supercell. Keeping the orientation is the point: a
  // configuration list can hold the same configuration -- symmetrically
  // equivalent -- in several different supercells and in any order, and
  // telling those apart means seeing them from the same direction. A camera
  // that re-aimed itself on every cell would throw away exactly the context
  // that makes the comparison possible, and a viewer who wants a new framing
  // has one press to get it.

  // How many the listing holds, all told, and where the window sits in it.
  const configTotal = configurations?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(configTotal / PAGE_SIZE));
  const configPage = Math.floor(configIndex / PAGE_SIZE);

  // The configuration on screen, found by its position in the whole listing.
  const configuration = useMemo(() => {
    if (configurations === null) {
      return null;
    }
    return configurations.configurations[configIndex - configurations.offset] ?? null;
  }, [configurations, configIndex]);

  // Bring the window to wherever the position has moved to.
  //
  // Only ever when it has moved *out* of the window, which paging inside one
  // never does: a window is fifty pages, so this is the rare case and every
  // ordinary step is free.
  useEffect(() => {
    if (configurations === null || configTotal === 0) {
      return;
    }
    const held = configurations.configurations.length;
    if (
      configIndex >= configurations.offset &&
      configIndex < configurations.offset + held
    ) {
      return;
    }
    setWindowOffset(Math.floor(configIndex / WINDOW_SIZE) * WINDOW_SIZE);
  }, [configIndex, configurations, configTotal]);

  // -- The block drawn --

  // `T_config`, the cell this configuration was enumerated in. It plays the
  // part the prim viewer's typed `T` plays, and is fixed.
  //
  // From the configuration itself when the listing is flat, since there the
  // rows are not all of one cell -- which is the case that makes a list worth
  // reading in its own order.

  // -- The block drawn --

  // `T_config`, the cell the configuration was enumerated in. It plays the
  // part the prim viewer's typed `T` plays, and is fixed.
  const configTransformation = useMemo<TransformationMatrix | null>(() => {
    const T =
      configuration?.transformation_matrix_to_super ??
      configurations?.transformation_matrix_to_super ??
      null;
    return T === null ? null : asTransformationMatrix(T);
  }, [configuration, configurations]);

  // The supercell the configuration on screen is in, for its name.
  const configSupercellName =
    configuration?.supercell_name ?? configurations?.supercell_name ?? "";

  // The repetition as it stands once typing has stopped. The rail goes on
  // showing what was typed; this is what gets drawn.
  const settledRepeat = useSettled(repeat, SUPERCELL_DEBOUNCE_MS);

  // `T_config M`: the block on screen. The composition is in the order
  // `summaryChain` composes it, which is the order these matrices are held in.
  const drawnTransformation = useMemo<TransformationMatrix | null>(
    () =>
      configTransformation === null
        ? null
        : (multiply(configTransformation, settledRepeat) as TransformationMatrix),
    [configTransformation, settledRepeat],
  );

  const placement = SITE_PLACEMENT_FOR_CELL_LINES[cellLines];

  // The geometry of that block, from the prim routes -- unchanged, cached
  // server-side by the matrix, and shared with the prim viewer.
  useEffect(() => {
    if (drawnTransformation === null) {
      setSupercell(null);
      return;
    }
    if (transformationDeterminant(drawnTransformation) === 0) {
      setSupercellError("A repetition with no volume names no block.");
      return;
    }
    let active = true;
    // Asked for straight away. The matrix it is asked for has already settled,
    // and the route is cached server-side by that matrix, so stepping back and
    // forth through a listing asks the server once per cell and no more.
    fetchSupercell(proj_id, drawnTransformation, placement)
      .then((data) => {
        if (active) {
          setSupercell(data);
          setSupercellError("");
        }
      })
      .catch((e) => {
        if (active) {
          setSupercellError(String(e));
        }
      });
    return () => {
      active = false;
    };
  }, [proj_id, drawnTransformation, placement]);

  // The configuration's own cell, for reading the occupation.
  //
  // Asked for separately from the block because the block can be a repetition
  // of it, and the occupation belongs to this one. `within="cell"` always:
  // what is wanted from it is the list of unit cells, which the placement does
  // not change.
  useEffect(() => {
    if (configTransformation === null) {
      setConfigCell(null);
      return;
    }
    let active = true;
    fetchSupercell(proj_id, configTransformation, "cell")
      .then((data) => {
        if (active) {
          setConfigCell(data);
        }
      })
      .catch(() => {
        if (active) {
          setConfigCell(null);
        }
      });
    return () => {
      active = false;
    };
  }, [proj_id, configTransformation]);

  // The configuration's own symmetry.
  //
  // Asked for the configuration on screen and for no other -- the route costs
  // real work per configuration, where an occupation costs none, which is why
  // it is not part of the listing. Stepping through a listing therefore asks
  // once per step; the `Supercell` behind it is cached server-side by its
  // matrix, so every step within one supercell but the first is cheap.
  //
  // The full name is the ask: a set numbers its configurations from zero
  // within each supercell, so the id alone names one in every cell at once.
  const configurationId = configuration?.configuration_id ?? "";
  useEffect(() => {
    if (!enumId || configurationId === "") {
      setSymmetry(null);
      setSymmetryRefused(null);
      return;
    }
    let active = true;
    // Cleared, not left standing: a refusal is about one configuration, and
    // the next one is a fresh question.
    setSymmetryRefused(null);
    const name = configurationName(configSupercellName, configurationId);
    fetchConfigurationSymmetry(
      proj_id,
      enumId,
      configurationId,
      listingSupercell,
      source,
    )
      .then((data) => {
        if (active) {
          setSymmetry(data);
        }
      })
      .catch(() => {
        if (!active) {
          return;
        }
        // Not an error on the page: the drawing is unaffected and only the
        // symmetry is missing, which for a large cell is the route's ordinary
        // answer. Said once here, and said again -- derived, so it clears
        // itself -- in the Highlighting section, which is where it is still
        // true of what is on screen.
        setSymmetry(null);
        setSymmetryRefused(name);
        notify(`Could not get the symmetry of ${name}.`, "warning");
      });
    return () => {
      active = false;
    };
  }, [
    proj_id,
    enumId,
    source,
    listingSupercell,
    configSupercellName,
    configurationId,
  ]);

  // -- What sits on the sites --

  // Every occupant the prim allows, and what each is made of. Read off the
  // prim's own JSON, which the browser already holds with the project list --
  // see `primOccupants.ts`.
  const occupants = useMemo(() => {
    if (geometry === null) {
      return {};
    }
    const primStr =
      projects.find((p) => p.id === proj_id)?.prim_str ?? "";
    return parsePrimOccupants(
      primStr,
      allOccupantNames(geometry.sites),
      geometry.lattice_vectors,
    );
  }, [geometry, projects, proj_id]);

  const atomParams = useMemo(
    () =>
      geometry === null
        ? {}
        : makeAtomDrawParams(
            geometry.species,
            occupants,
            FALLBACK_COLOR,
            FALLBACK_RADIUS_PM,
          ),
    [geometry, occupants],
  );

  // Whether the symmetry in hand answers for the configuration on screen.
  //
  // The matched-pair rule, applied to the third answer that arrives on its
  // own. Everything below reads this and never `symmetry` itself, so no site
  // is ever ringed or labelled by another configuration's orbits.
  const symmetryCurrent = useMemo(
    () =>
      symmetryAnswers(symmetry, {
        proj_id,
        enum_id: enumId,
        source,
        supercell_name: configSupercellName,
        configuration_id: configurationId,
        transformation_matrix_to_super: configTransformation,
      })
        ? symmetry
        : null,
    [
      symmetry,
      proj_id,
      enumId,
      source,
      configSupercellName,
      configurationId,
      configTransformation,
    ],
  );

  // What the Highlighting section offers as a value, which depends on what is
  // being highlighted by.
  const highlightValues = useMemo(() => {
    if (geometry === null) {
      return [];
    }
    if (highlightKey === HIGHLIGHT_OCCUPANT) {
      return allOccupantNames(geometry.sites);
    }
    if (highlightKey === HIGHLIGHT_CHEMICAL) {
      const names: string[] = [];
      for (const occupant of Object.values(occupants)) {
        if (!names.includes(occupant.chemical_name)) {
          names.push(occupant.chemical_name);
        }
      }
      return names.sort();
    }
    // The configuration's own orbits, which only the symmetry answer knows --
    // and so an empty list until it arrives, rather than the prim's values
    // under a configuration's label.
    const symmetryAttribute = getConfigurationSymmetryAttribute(highlightKey);
    if (symmetryAttribute !== null) {
      return configurationSymmetryValues(symmetryCurrent, symmetryAttribute);
    }
    const attribute = CONFIGURATION_PRIM_ATTRIBUTES.find(
      (a) => a.key === highlightKey,
    );
    return attribute === undefined
      ? []
      : siteAttributeValues(geometry.sites, attribute);
  }, [geometry, highlightKey, occupants, symmetryCurrent]);

  const highlight = useMemo<ConfigurationHighlight>(() => {
    if (highlightKey === NO_HIGHLIGHT || highlightValue === "") {
      return null;
    }
    if (highlightKey === HIGHLIGHT_OCCUPANT) {
      return {kind: "occupant", value: highlightValue};
    }
    if (highlightKey === HIGHLIGHT_CHEMICAL) {
      return {kind: "chemical", value: highlightValue};
    }
    const symmetryAttribute = getConfigurationSymmetryAttribute(highlightKey);
    if (symmetryAttribute !== null) {
      return {
        kind: "symmetry",
        field: symmetryAttribute.field,
        value: highlightValue,
      };
    }
    const attribute: PrimSiteAttribute | undefined =
      CONFIGURATION_PRIM_ATTRIBUTES.find((a) => a.key === highlightKey);
    return attribute === undefined
      ? null
      : {kind: "site", attribute, value: highlightValue};
  }, [highlightKey, highlightValue]);

  // The configuration, repeated over the block on screen.
  //
  // The occupation describes the configuration's own cell; the block is that
  // cell repeated, so a site of the block takes the occupant of the cell it is
  // an image of. `makeConfigurationDrawing` is given the block's own lattice
  // points and matrix and does the wrapping, which is the same arithmetic a
  // periodic image needs -- so a repetition needs no second code path.
  const drawing = useMemo(() => {
    if (
      geometry === null ||
      configuration === null ||
      configCell === null ||
      configTransformation === null
    ) {
      return null;
    }
    // The cell answered for must be the cell asked about.
    //
    // The block and the configuration's own cell are fetched by effects of
    // their own, so between a change and its second answer they disagree --
    // and a mismatch is not visible as an error, it is visible as sites that
    // quietly draw nothing, because their lattice points wrap to a cell the
    // stale answer does not have. The response echoes the matrix it answers,
    // which is what makes that checkable.
    const answered = configCell.transformation_matrix_to_super;
    const matches = configTransformation.every((row, i) =>
      row.every((x, j) => x === answered[i][j]),
    );
    if (!matches) {
      return null;
    }
    // The occupation covers the configuration's cell. Over the block it
    // repeats, which is exactly what wrapping a lattice point back into the
    // configuration's own cell gives.
    return makeConfigurationDrawing({
      geometry,
      occupants,
      atomParams,
      occupation: configuration.occupation,
      configLatticePoints: configCell.lattice_points,
      configTransformation,
      // Only ever the answer that names this configuration. With none in hand
      // the symmetry rules pick out nothing and the hover card says nothing
      // about symmetry, which is the absence of an answer rather than a wrong
      // one.
      symmetry: symmetryCurrent,
      showVacancies,
      highlight,
      fallbackColor: FALLBACK_COLOR,
      fallbackRadius: FALLBACK_RADIUS_PM / 200.0,
    });
  }, [
    geometry,
    configuration,
    configCell,
    configTransformation,
    occupants,
    atomParams,
    symmetryCurrent,
    showVacancies,
    highlight,
  ]);

  // Whether the block in hand is the block now wanted.
  //
  // The response echoes the matrix it answers, which is what makes this a
  // check rather than a guess.
  const blockIsCurrent =
    supercell !== null &&
    drawnTransformation !== null &&
    drawnTransformation.every((row, i) =>
      row.every((x, j) => x === supercell.transformation_matrix_to_super[i][j]),
    );

  // What is handed to the view: an occupation and the block it belongs to,
  // together, and never one without the other.
  //
  // These arrive separately -- the occupation with the configuration, the block
  // from a request -- and pairing a new one with an old one does not look like
  // a delay, it looks like a different crystal. Stepping through a list, where
  // every configuration can be in a different cell, it showed as atoms
  // recolouring inside an outline that had not moved: the new configuration's
  // occupants read onto the old cell's sites, which is a picture of nothing at
  // all. Only a matched pair is ever shown, so a step that is still loading
  // holds the last whole picture rather than assembling half of the next one.
  //
  // The symmetry joins the pair only when the highlight is one it alone can
  // answer. It arrives later than the occupation and is wanted less often, so
  // making every step wait for it would slow the common case for nothing --
  // but with `Site symmetry` chosen, showing the new configuration before its
  // orbits are known would blank every ring, and blank rings read as "no site
  // has this symmetry" rather than as "not yet". A refusal counts as an
  // answer: the wait is for a reply, not for a particular one.
  const shownName = configurationName(configSupercellName, configurationId);
  const symmetryAnswered =
    symmetryCurrent !== null || symmetryRefused === shownName;
  const symmetryReady = !highlightNeedsSymmetry(highlight) || symmetryAnswered;

  // What has to be said about the symmetry answers while they are on screen.
  //
  // Both are derived and neither is remembered, so each clears itself the
  // moment it stops being true of what is being shown -- which is the rule
  // that decides the form. The refusal gets a snackbar too, since it is worth
  // hearing once without opening a section; this is the part of it that has to
  // stay.
  //
  // Non-primitive is the one worth spelling out. The route reports the
  // symmetry *within the supercell the configuration is written in*, which is
  // exactly the operations a drawing of that supercell can show -- so an
  // ordering written in a redundant cell reports less symmetry than it has,
  // for no reason but the cell it was written in. Reducing to the primitive
  // instead was considered and rejected: it would answer about a crystal other
  // than the one on screen.
  const symmetryNote =
    symmetryRefused === shownName
      ? `No symmetry for ${shownName} (${configuration?.occupation.length ?? 0}` +
        ` sites). The three symmetry rules pick out nothing, and the hover` +
        ` card names none.`
      : symmetryCurrent !== null && !symmetryCurrent.is_primitive
        ? "Not primitive: the ordering repeats within this cell, so the" +
          " symmetry here is lower than the ordering's own."
        : null;

  const shownRef = useRef<{
    drawing: ReturnType<typeof makeConfigurationDrawing>;
    supercell: SupercellData;
  } | null>(null);
  if (drawing !== null && blockIsCurrent && supercell !== null && symmetryReady) {
    shownRef.current = {drawing, supercell};
  } else if (configuration === null) {
    // Held across a change of cell, never across a change of *subject*: with
    // no configuration to draw, keeping the last one would leave the previous
    // collection's atoms on screen under a note saying this one is empty.
    shownRef.current = null;
  }
  const shown = shownRef.current;
  const shownDrawing = shown?.drawing ?? null;
  const shownSupercell = shown?.supercell ?? null;

  const ghosts = useMemo(() => {
    if (periodicImages === "off" || shownSupercell === null) {
      return null;
    }
    const sublattices = shownSupercell.ghost_sublattices ?? [];
    const latticePoints = shownSupercell.ghost_lattice_points ?? [];
    return sublattices.length === 0 ? null : {sublattices, latticePoints};
  }, [periodicImages, shownSupercell]);

  // U = P T_config, the configuration's own cell in Cartesian coordinates.
  const unitCellVectors = useMemo(() => {
    if (shownSupercell === null) {
      return undefined;
    }
    // S = U M, and the drawing was asked for as `T_config M`, so dividing the
    // superlattice by the repetition gives the configuration's cell back --
    // exact for the diagonal repetitions, which is what this divides.
    const m = settledRepeat[0][0];
    const diagonal =
      settledRepeat[0][1] === 0 &&
      settledRepeat[0][2] === 0 &&
      settledRepeat[1][0] === 0 &&
      settledRepeat[1][2] === 0 &&
      settledRepeat[2][0] === 0 &&
      settledRepeat[2][1] === 0 &&
      settledRepeat[1][1] === m &&
      settledRepeat[2][2] === m;
    if (!diagonal || m === 0) {
      return undefined;
    }
    return shownSupercell.superlattice_vectors.map((v) => v.map((x) => x / m));
  }, [shownSupercell, settledRepeat]);

  const axesMode = axesSettings.mode ?? "cart";
  const axesLatticeVectors = useMemo(() => {
    if (geometry === null) {
      return null;
    }
    switch (VIEW_AXES_MODE_CELL[axesMode]) {
      case "unit":
        return unitCellVectors ?? null;
      case "supercell":
        return shownSupercell?.superlattice_vectors ?? null;
      default:
        return geometry.lattice_vectors;
    }
  }, [geometry, axesMode, unitCellVectors, shownSupercell]);

  // The three cells a rotate press may turn about, each as its vectors in
  // rows: the same three the hover readout gives a site's coordinate in and
  // the Projection axes section reads directions against.
  //
  // `a', b', c'` is the configuration's own cell, which is what the unit cell
  // of the chain is here -- so it is gone whenever `unitCellVectors` is, under
  // a repetition too general to divide back out of the superlattice, and the
  // basis cannot be chosen while it is. `A, B, C` is gone until a
  // configuration has been drawn, for the same reason there is nothing else on
  // screen then. None of the three ever moves: this viewer applies no
  // operations to the crystal, so unlike the prim viewer's they are the cells
  // as enumerated and stay there.
  const rotationLattices = useMemo(
    () => ({
      prim: geometry?.lattice_vectors,
      unit: unitCellVectors,
      supercell: shownSupercell?.superlattice_vectors,
    }),
    [geometry, unitCellVectors, shownSupercell],
  );

  // -- The Summary block --
  //
  // The configuration's cell is the unit cell of the chain and the repetition
  // is what takes it to the supercell, so `primSummary` reads this page with
  // no changes: `P->U` is the matrix the configuration was enumerated in and
  // `U->S` is the repetition. With no repetition the chain collapses and the
  // block reads `PRIM`, `SUPER` and `P->S`, which is right -- the block on
  // screen *is* the configuration's cell.
  const summary = useMemo(
    () =>
      primSummary({
        latticeVectors: geometry?.lattice_vectors ?? null,
        primToUnit: configTransformation ?? IDENTITY,
        // What is drawn, not what is typed -- the block follows the settled
        // repetition, and the block is what this block of rows describes. The
        // Repetition header above still reads the live value, which is the
        // setting rather than its consequence.
        unitToSuper: settledRepeat,
        // Naming the groups is the symmetry routes' answer and is not asked
        // for here yet; the block falls back to saying nothing, which is what
        // it does before those routes answer on the prim page too.
        symmetry: null,
      }),
    [geometry, configTransformation, settledRepeat],
  );

  // Whether the collection now chosen is simply not there.
  //
  // An enumeration is written with a `ConfigurationSet`, a list, or both, so a
  // collection with nothing in it is an ordinary state and not a fault -- and
  // the useful thing to say is *which* one is missing, because that sends the
  // reader to the other option. Read off the listing rather than remembered,
  // so choosing the collection that does exist clears it with no one having to
  // dismiss anything.
  const emptyCollection =
    supercells !== null &&
    supercells.proj_id === proj_id &&
    supercells.enum_id === enumId &&
    supercells.source === source &&
    supercells.n_configurations === 0;

  // -- Stepping through configurations --

  const supercellIndex = useMemo(
    () =>
      supercells === null
        ? -1
        : supercells.supercells.findIndex(
            (sc) => sc.supercell_name === supercellName,
          ),
    [supercells, supercellName],
  );

  // One step through the listing.
  //
  // Within a listing it is a move of one position and costs nothing: the
  // configurations are already here. A *set* runs out at the ends of a
  // supercell and rolls over into the next, which is the walk the Bokeh view's
  // `Iterate` buttons make; a *list* is the whole collection already and
  // simply stops.
  const step = (delta: number) => {
    const next = configIndex + delta;
    if (next >= 0 && next < configTotal) {
      setConfigIndex(next);
      return;
    }
    if (source === "list" || supercells === null || supercellIndex < 0) {
      return;
    }
    const nextSupercell = supercellIndex + delta;
    if (nextSupercell < 0 || nextSupercell >= supercells.supercells.length) {
      return;
    }
    const landing = supercells.supercells[nextSupercell];
    setSupercellName(landing.supercell_name);
    // At the near end of the supercell stepped into, so stepping back returns
    // to where it came from. Its count is already known from the listing, so
    // this needs no answer to come back first.
    const last = Math.max(0, landing.n_configurations - 1);
    setConfigIndex(delta > 0 ? 0 : last);
    setWindowOffset(
      delta > 0 ? 0 : Math.floor(last / WINDOW_SIZE) * WINDOW_SIZE,
    );
  };

  const atFirst =
    configIndex <= 0 &&
    (source === "list" || supercellIndex <= 0 || supercells === null);
  const atLast =
    configIndex >= configTotal - 1 &&
    (source === "list" ||
      supercells === null ||
      supercellIndex >= supercells.supercells.length - 1);

  // The configurations on the page now shown, as (position, id) pairs.
  //
  // Cut out of the window already held, so turning a page asks nothing. A
  // page whose configurations fall outside the window comes up empty for the
  // moment it takes the new window to arrive, which is the only time this is
  // not instant.
  const pageEntries = useMemo(() => {
    if (configurations === null) {
      return [];
    }
    const begin = configPage * PAGE_SIZE;
    const end = Math.min(begin + PAGE_SIZE, configTotal);
    const entries: {position: number; id: string}[] = [];
    for (let i = begin; i < end; i++) {
      const entry = configurations.configurations[i - configurations.offset];
      if (entry !== undefined) {
        entries.push({position: i, id: entry.configuration_id});
      }
    }
    return entries;
  }, [configurations, configPage, configTotal]);

  // -- Project switching --

  const handleProjectChange = (event: SelectChangeEvent<string>) => {
    const next = event.target.value;
    setSelectedProject(next);
    navigate(`/project/${next}/enum/react/vis`);
  };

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

  // The enumeration and the source sit in the app bar, beside the project.
  //
  // All three answer the same question -- *what* is being looked at -- and all
  // three are chosen once and then left alone. Which configuration is on
  // screen is the same kind of question but not the same kind of answer: it is
  // changed constantly, while watching the drawing, so it stays in the row
  // under the bar with the stepper.
  //
  // This is also where the Bokeh enumerations page puts them, and it costs the
  // view no height, which a second row of controls would.
  const enumSelectForm = useMemo(
    () => (
      <SelectForm
        id={"enumerations"}
        labelID={"enumerations-label"}
        label={"Enumeration"}
        value={enumIds.includes(enumId) ? enumId : ""}
        setValue={setEnumId}
        items={enumIds.map((id) => ({value: id}))}
        handleChange={() => {}}
      />
    ),
    [enumIds, enumId],
  );

  // Not a `SelectForm`: that shows an option's value as its own label, and
  // these two are "set" and "list" underneath. Given the same shape by hand so
  // the three read as one row.
  const sourceSelectForm = useMemo(
    () => (
      <FormControl sx={{m: 1, minWidth: 120, maxWidth: 300}}>
        <InputLabel id="enum-source-label">Source</InputLabel>
        <Select
          labelId="enum-source-label"
          id="enum-source"
          label="Source"
          value={source}
          onChange={(event: SelectChangeEvent<string>) =>
            setSource(event.target.value as EnumSource)
          }
        >
          {(Object.keys(ENUM_SOURCE_LABELS) as EnumSource[]).map((key) => (
            <MenuItem key={key} value={key}>
              {ENUM_SOURCE_LABELS[key]}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    ),
    [source],
  );

  // -- The view as text --
  //
  // Everything the rail is set to, which configuration is on screen, and where
  // the camera is looking, as one JSON object: enough to put the view back
  // later, to hand to someone else, or to read. See `enumViewState.ts` for
  // what is in it and what is not.

  const currentState = (): EnumViewState => ({
    project: proj_id,
    prim:
      geometry === null
        ? undefined
        : {lattice_vectors: geometry.lattice_vectors.map((row) => [...row])},
    // Nothing at all while there is no configuration: an enumeration and a
    // source with no name under them would restore a view of whatever that
    // listing happens to open on, which is not what was on screen.
    configuration:
      configuration === null
        ? undefined
        : {enum_id: enumId, source, name: shownName},
    highlighting: {
      key: highlightKey,
      value: highlightValue,
      show_vacancies: showVacancies,
    },
    markers: {
      scale: markerScale,
      unhighlighted_scale: unhighlightedScale,
      outline_width: outlineWidth,
    },
    // The matrix that is set, and nothing about how it was being typed. Which
    // mode the toggle was on is worked out afresh from the matrix when a state
    // is put on, as it is when the page opens.
    repetition: {matrix: repeat.map((row) => [...row])},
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
    const text = formatEnumViewState(currentState());
    setStateText(text);
    setStateProblems([]);
    // Shown, not just written: the clipboard may refuse, and a press whose
    // whole result is hidden behind a closed strip is a press that did nothing
    // as far as the page shows.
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

  // Put a state on, once it is known to belong to the project now loaded.
  // What reads it and what applies it are apart because the two can be a
  // project change and a prim fetch away from each other; see `restoreState`.
  const applyState = (state: EnumViewState) => {
    // The configuration first: it is the one thing here that cannot be set in
    // a single go, and the settings below apply to whatever is on screen when
    // it arrives just as well as they do now.
    if (state.configuration !== undefined) {
      const name = state.configuration.name;
      const parts = name === undefined ? null : configurationParts(name);
      if (parts !== null && name !== undefined) {
        wantedRef.current = {...parts, name};
      }
      if (state.configuration.enum_id !== undefined) {
        setEnumId(state.configuration.enum_id);
      }
      if (state.configuration.source !== undefined) {
        setSource(state.configuration.source);
      }
      // The window is the one the wanted configuration is looked for in, so it
      // starts at the top of the listing rather than wherever the last one was
      // being read.
      setWindowOffset(0);
      setRestoreToken((token) => token + 1);
    }

    if (state.highlighting?.key !== undefined) {
      setHighlightKey(state.highlighting.key);
    }
    if (state.highlighting?.value !== undefined) {
      setHighlightValue(state.highlighting.value);
    }
    if (state.highlighting?.show_vacancies !== undefined) {
      setShowVacancies(state.highlighting.show_vacancies);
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
    if (state.repetition?.matrix !== undefined) {
      const matrix = state.repetition.matrix.map((row) => [...row]);
      setRepeat(matrix);
      // The narrowest mode that writes it, so the toggle cannot contradict the
      // boxes under it. `scale` is what this page calls `xn`.
      const mode = modeOf(asTransformationMatrix(matrix));
      setRepeatMode(mode === "scale" ? "xn" : mode);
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
    // is answered by the box appearing with its own placeholder rather than by
    // a fault.
    setStateOpen(true);
    if (stateText.trim() === "") {
      setStateProblems([]);
      setStateNote("Paste a state above, then press PASTE again.");
      return;
    }

    const {state, problems} = parseEnumViewState(stateText);
    setStateProblems(problems);
    if (state === null) {
      setStateNote("");
      return;
    }

    // A state names the project it was taken from, and its enumeration, its
    // configuration and its highlight mean something else in another one. So
    // the view goes to that project rather than putting another project's
    // names on this one.
    //
    // Unlike the prim viewer, this page is not built again by the change: its
    // route changes under it and its own effects fetch what the new project
    // has. So there is nothing to carry across and nothing to pick up on the
    // other side -- the request in `wantedRef` outlives the navigation, and
    // the listings that arrive answer it.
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
      setSelectedProject(state.project);
      navigate(`/project/${state.project}/enum/react/vis`);
      applyState(state);
      setStateNote(`Opening ${state.project}...`);
      return;
    }

    applyState(state);
    // A state naming a configuration is not restored until the listing that
    // holds it has arrived, and the effect that finds it says so then.
    setStateNote(
      state.configuration === undefined ? "Restored." : "Restoring...",
    );
  };

  // -- Typing a repetition --

  const setRepeatEntry = (row: number, column: number, value: number) => {
    setRepeat((current) =>
      current.map((r, i) =>
        r.map((x, j) => (i === row && j === column ? value : x)),
      ),
    );
  };

  const setRepeatScalar = (n: number) => {
    setRepeat([
      [n, 0, 0],
      [0, n, 0],
      [0, 0, n],
    ]);
  };

  // -- The rail --

  const rail = (
    <Box
      sx={{
        width: RAIL_WIDTH,
        flexShrink: 0,
        height: "100%",
        overflowY: "auto",
        backgroundColor: chrome.rail,
        borderLeft: `1px solid ${chrome.railBorder}`,
        paddingBottom: RAIL_SCROLL_PAST,
      }}
    >
      <SummaryBlock summary={summary} />

      <Box
        component="span"
        sx={{
          display: "block",
          fontSize: EYEBROW_FONT_SIZE,
          letterSpacing: EYEBROW_LETTER_SPACING,
          color: chrome.value,
          padding: "16px 16px 10px",
        }}
      >
        SETTINGS
      </Box>
      <Box sx={{borderTop: `1px solid ${chrome.railBorder}`}} />

      <SettingsPanel
        title="Highlighting"
        value={
          highlightKey === NO_HIGHLIGHT || highlightValue === ""
            ? null
            : `${highlightLabel(highlightKey)} ${highlightValue}`
        }
      >
        <Box sx={{display: "flex", gap: 2, flexDirection: "column"}}>
          <FormControl sx={{width: SELECT_WIDTH}} size="small" disabled={!geometry}>
            <InputLabel id="enum-highlight-label">Highlight</InputLabel>
            <Select
              labelId="enum-highlight-label"
              label="Highlight"
              value={highlightKey}
              onChange={(event: SelectChangeEvent<string>) => {
                setHighlightKey(event.target.value);
                setHighlightValue("");
              }}
            >
              <MenuItem value={NO_HIGHLIGHT}>(None)</MenuItem>
              {/* What a configuration adds, first: which occupant is on a
                  site is the question this view is opened to ask. */}
              <MenuItem value={HIGHLIGHT_OCCUPANT}>
                {HIGHLIGHT_LABELS[HIGHLIGHT_OCCUPANT]}
              </MenuItem>
              <MenuItem value={HIGHLIGHT_CHEMICAL}>
                {HIGHLIGHT_LABELS[HIGHLIGHT_CHEMICAL]}
              </MenuItem>
              {/* The configuration's own symmetry, in place of the prim's.
                  These three read exactly as the prim viewer's do and answer
                  a different crystal: an occupation breaks symmetry, so two
                  sites the prim calls equivalent generally are not, and a
                  site's own group is generally smaller. The prim's versions
                  are not offered here at all -- see
                  `isPrimSymmetryAttribute`. */}
              {CONFIGURATION_SYMMETRY_ATTRIBUTES.map((attribute) => (
                <MenuItem key={attribute.key} value={attribute.key}>
                  {attribute.label}
                </MenuItem>
              ))}
              {CONFIGURATION_PRIM_ATTRIBUTES.map((attribute) => (
                <MenuItem key={attribute.key} value={attribute.key}>
                  {attribute.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl
            sx={{width: SELECT_WIDTH}}
            size="small"
            disabled={highlightKey === NO_HIGHLIGHT}
          >
            <InputLabel id="enum-highlight-value-label">Value</InputLabel>
            <Select
              labelId="enum-highlight-value-label"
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

          {/* Two notes about the symmetry answers, both derived rather than
              remembered, so each clears itself when it stops being true of
              what is on screen -- the same split the snackbar rules draw. This
              is where they sit because this is where a reader asks the
              question they qualify; the hover card asks it too, and the
              Summary block will once its symmetry rows are wired.

              Only one can be showing: a configuration the route refused has no
              `is_primitive` to report. */}
          {symmetryNote !== null && (
            <Typography variant="caption" color="text.secondary">
              {symmetryNote}
            </Typography>
          )}
        </Box>
      </SettingsPanel>

      {/* Shared with the prim viewer, as the view itself is: the three
          settings are about the markers and not about what they stand for, so
          nothing here is a configuration's. */}
      <MarkersSettings
        markerScale={markerScale}
        setMarkerScale={setMarkerScale}
        unhighlightedScale={unhighlightedScale}
        setUnhighlightedScale={setUnhighlightedScale}
        outlineWidth={outlineWidth}
        setOutlineWidth={setOutlineWidth}
        highlighting={highlight !== null}
      />

      {/* Occupants, which the prim viewer has no section for: it draws every
          site as its first allowed occupant, and nothing about that is a
          choice. A configuration puts real occupants on the sites, and one of
          them is worth deciding about -- a vacancy is a site with nothing on
          it, and drawing a sphere for nothing hides the ordering that is being
          looked at. */}
      <SettingsPanel
        title="Occupants"
        value={showVacancies ? null : "vacancies hidden"}
      >
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={showVacancies}
              onChange={(event) => setShowVacancies(event.target.checked)}
            />
          }
          label={
            <Typography variant="body2">
              Draw vacancies
            </Typography>
          }
        />
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{display: "block", marginTop: 1}}
        >
          A vacancy is drawn as a marker of its own, as the Bokeh view draws
          it. Hidden, its site is left empty and the count above the drawing
          falls by as many.
        </Typography>
      </SettingsPanel>

      {/* The Supercell section of the prim viewer sets the cell. Here the cell
          is the configuration's own and is not a setting at all: what this
          sets is how many of it to draw. The matrix it multiplies is shown
          above, held, so the two can be read against each other -- and the
          product of them is what the Summary block's `P->S` carries. */}
      <SettingsPanel
        title="Repetition"
        value={
          repeat[0][0] === 1 &&
          repeat[1][1] === 1 &&
          repeat[2][2] === 1 &&
          repeatMode === "xn"
            ? null
            : `${Math.abs(Math.round(determinantOf(repeat)))} cells`
        }
      >
        <Box sx={{display: "flex", flexDirection: "column", gap: 2}}>
          <Typography variant="caption" color="text.secondary">
            The configuration is enumerated in the cell above; this repeats it.
          </Typography>

          <Box sx={{display: "flex", gap: 0.5}}>
            {REPEAT_MODE_CAPS.map((cap, index) => (
              <Box
                key={cap.key}
                component="button"
                type="button"
                aria-pressed={repeatMode === cap.key}
                onClick={() => {
                  setRepeatMode(cap.key);
                  if (cap.key === "xn") {
                    setRepeatScalar(repeat[0][0]);
                  }
                }}
                sx={{
                  fontFamily: "inherit",
                  fontSize: CAP_FONT_SIZE,
                  letterSpacing: CAP_LETTER_SPACING,
                  padding: "6px 10px",
                  cursor: "pointer",
                  border: `1px solid ${chrome.capBorder}`,
                  borderRadius: `${CAP_RADIUS}px`,
                  marginLeft: index === 0 ? 0 : "-1px",
                  backgroundColor:
                    repeatMode === cap.key ? chrome.segmentOn : "transparent",
                  color: repeatMode === cap.key ? "primary.main" : chrome.capInk,
                  fontWeight: repeatMode === cap.key ? TITLE_WEIGHT : 400,
                }}
              >
                {cap.label}
              </Box>
            ))}
          </Box>

          {repeatMode === "xn" ? (
            <TextField
              size="small"
              type="number"
              label="Repeat"
              sx={{width: ENTRY_WIDTH + 60}}
              value={repeat[0][0]}
              onChange={(event) => {
                const n = Number(event.target.value);
                if (Number.isFinite(n)) {
                  setRepeatScalar(Math.max(1, Math.round(n)));
                }
              }}
            />
          ) : (
            <Box sx={{display: "flex", flexDirection: "column", gap: 1}}>
              {[0, 1, 2].map((row) => (
                <Box key={row} sx={{display: "flex", gap: 1}}>
                  {[0, 1, 2].map((column) => (
                    <TextField
                      key={column}
                      size="small"
                      type="number"
                      sx={{width: ENTRY_WIDTH}}
                      disabled={repeatMode === "diag" && row !== column}
                      value={repeat[row][column]}
                      onChange={(event) => {
                        const n = Number(event.target.value);
                        if (Number.isFinite(n)) {
                          setRepeatEntry(row, column, Math.round(n));
                        }
                      }}
                    />
                  ))}
                </Box>
              ))}
            </Box>
          )}

          {supercellError && (
            <Alert severity="warning" sx={{marginTop: 1}}>
              {supercellError}
            </Alert>
          )}
        </Box>
      </SettingsPanel>

      <SettingsPanel title="View options" value={viewOptionsValue(cellLines)}>
        <Box sx={{display: "flex", flexDirection: "column", gap: 2}}>
          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-cell-lines-label">Cells outlined</InputLabel>
            <Select
              labelId="enum-cell-lines-label"
              label="Cells outlined"
              value={cellLines}
              onChange={(event: SelectChangeEvent<string>) =>
                setCellLines(event.target.value as PrimCellLines)
              }
            >
              {(Object.keys(CELL_LINES_LABELS) as PrimCellLines[]).map((key) => (
                <MenuItem key={key} value={key}>
                  {CELL_LINES_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-origin-label">Origin</InputLabel>
            <Select
              labelId="enum-origin-label"
              label="Origin"
              value={originPlacement}
              onChange={(event: SelectChangeEvent<string>) =>
                setOriginPlacement(event.target.value as PrimOriginPlacement)
              }
            >
              {(
                Object.keys(ORIGIN_PLACEMENT_LABELS) as PrimOriginPlacement[]
              ).map((key) => (
                <MenuItem key={key} value={key}>
                  {ORIGIN_PLACEMENT_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-images-label">Periodic images</InputLabel>
            <Select
              labelId="enum-images-label"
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

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-lattice-vectors-label">
              Primitive lattice vectors
            </InputLabel>
            <Select
              labelId="enum-lattice-vectors-label"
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

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-unit-vectors-label">
              Configuration cell vectors
            </InputLabel>
            <Select
              labelId="enum-unit-vectors-label"
              label="Configuration cell vectors"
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

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-master-grid-label">Reference lattice</InputLabel>
            <Select
              labelId="enum-master-grid-label"
              label="Reference lattice"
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
        </Box>
      </SettingsPanel>

      <SettingsPanel
        title="Background grid"
        value={backgroundGridValue(backgroundGrid)}
      >
        <Box sx={{display: "flex", flexDirection: "column", gap: 2}}>
          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-background-grid-label">Lattice</InputLabel>
            <Select
              labelId="enum-background-grid-label"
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
            <InputLabel id="enum-background-cell-label">Grid cell</InputLabel>
            <Select
              labelId="enum-background-cell-label"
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

          <FormControl size="small" fullWidth={true}>
            <InputLabel id="enum-background-vectors-label">
              Grid vectors
            </InputLabel>
            <Select
              labelId="enum-background-vectors-label"
              label="Grid vectors"
              value={backgroundGridVectors}
              onChange={(event: SelectChangeEvent<string>) =>
                setBackgroundGridVectors(event.target.value as PrimLatticeVectors)
              }
            >
              {(
                Object.keys(BACKGROUND_VECTORS_LABELS) as PrimLatticeVectors[]
              ).map((key) => (
                <MenuItem key={key} value={key}>
                  {BACKGROUND_VECTORS_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {backgroundGridCell === "chosen" && (
            <Box sx={{display: "flex", flexDirection: "column", gap: 1}}>
              {[0, 1].map((row) => (
                <Box key={row} sx={{display: "flex", gap: 1}}>
                  {[0, 1, 2].map((column) => (
                    <TextField
                      key={column}
                      size="small"
                      type="number"
                      sx={{width: 72}}
                      value={backgroundGridChosen[row][column]}
                      onChange={(event) => {
                        const n = Number(event.target.value);
                        if (!Number.isFinite(n)) {
                          return;
                        }
                        setBackgroundGridChosen((current) =>
                          current.map((r, i) =>
                            r.map((x, j) =>
                              i === row && j === column ? Math.round(n) : x,
                            ),
                          ),
                        );
                      }}
                    />
                  ))}
                </Box>
              ))}
            </Box>
          )}

          <Button
            variant="outlined"
            size="small"
            onClick={() => setGridReset((n) => n + 1)}
          >
            Reset grid
          </Button>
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
          superlatticeVectors={shownSupercell?.superlattice_vectors}
          visible={axesOpen}
          link={orientationLink}
          onApply={setViewAxes}
          settings={axesSettingsToApply}
          onSettingsChange={setAxesSettings}
        />
      </SettingsPanel>
    </Box>
  );

  // -- The bar above the drawing --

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

  const highlightChipSx = {
    ...chipSx,
    color: chrome.highlightChipInk,
    backgroundColor: chrome.highlightChipGround,
    border: `1px solid ${chrome.highlightChipBorder}`,
  };

  const projectionToggle = (
    <Box
      sx={{
        display: "flex",
        border: `1px solid ${chrome.capBorder}`,
        borderRadius: `${CAP_RADIUS}px`,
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

  // A named cluster of presses in the bar. The prim viewer's, unchanged: an
  // eyebrow carrying the noun with a rule running out to the width of the
  // presses under it, and each press left holding its verb. See the entry in
  // `Prim_viewer_design.md` for why the noun goes up.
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

  const chips = counts === null ? [] : primViewChips(counts);

  const header = (
    <Box
      sx={{
        display: "flex",
        alignItems: "flex-end",
        flexWrap: "wrap",
        gap: 1.25,
        // Enough to read as a rule between two different things: above it the
        // configuration's name and what acts on the whole view, below it the
        // controls that choose which configuration. At 10px they read as one
        // crowded block.
        marginBottom: 2.5,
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
          CONFIGURATION
        </Box>
        {/* The configuration's full name, which is the supercell and the id
            joined -- the name it has in the enumeration, in a file, and in a
            query, so it is the one thing on the bar worth copying. */}
        <Box
          component="span"
          sx={{
            display: "block",
            fontSize: TITLE_FONT_SIZE,
            fontWeight: TITLE_WEIGHT,
            lineHeight: 1.1,
          }}
        >
          {configuration === null
            ? "—"
            : configurationName(
                configSupercellName,
                configuration.configuration_id,
              )}
        </Box>
      </Box>

      {/* Beside the name, not across the bar from it. The chips count what is
          drawn *of this configuration*, so they read as a second line of the
          subject rather than as another group of presses -- which is what
          being flush against the caps at the far edge made them look like.
          The prim viewer's bar reads the same way. */}
      {configuration !== null &&
        chips.map((chip, index) => (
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
      <Box sx={{flexGrow: 1}} />

      <Box sx={{display: "flex", alignItems: "flex-end", gap: 2}}>
        {capGroup(
          "VIEW",
          <>
            {projectionToggle}
            <Tooltip title={RESET_HOVER} placement="bottom">
              <Box
                component="button"
                type="button"
                sx={capSx}
                onClick={() => setViewReset((n) => n + 1)}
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
              <Box
                component="button"
                type="button"
                sx={capSx}
                onClick={copyState}
              >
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
  // The prim viewer's strip, and it opens in the same place for the same
  // reasons: putting a state back needs somewhere it can be *pasted*, and
  // reading the clipboard back is a permission the page is often not granted
  // -- so PASTE opens the box rather than reaching for the clipboard itself.
  // It costs no height until one of the two caps is pressed, and while it is
  // open it is the width of the drawing rather than the width of the rail,
  // which is what a line of JSON wants.
  //
  // Above the row that chooses a configuration, not below it: the state names
  // which configuration is on screen, so it belongs on the side of the rule
  // that says what is being looked at.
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
        <Box sx={{flexGrow: 1}} />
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
        rows={STATE_BOX_ROWS}
        value={stateText}
        onChange={(event) => setStateText(event.target.value)}
        placeholder="Paste a state here, then press PASTE again"
        spellCheck={false}
        sx={{
          // Monospace and a step down, as the readouts are: this is a block of
          // numbers to be read, and its lines are long.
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
        viewer at a later time, including which configuration is on screen.
        Paste the entire state back in to put the view where it was, or paste
        in only the part to change: settings not included will not be changed.
        Using the state from a different project will cause the viewer to
        change projects and then restore the state.
      </Typography>
    </Box>
  );

  // What is being looked at, and the walk through it. Above the drawing rather
  // than in the rail: choosing a configuration is not a setting of the view,
  // it is what the view is *of* -- and stepping is done while watching the
  // drawing, which is the same argument that put `PERSP | ORTHO` in the bar.
  const navigation = (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        flexWrap: "wrap",
        marginBottom: 1.25,
      }}
    >
      {/* A set is read supercell by supercell, so it is chosen first. A list
          has no such handle -- it is one sequence, and the supercell a row
          happens to be in changes down it -- so the select is simply not
          there. Which cell the configuration on screen is in is still said,
          on the name above the drawing. */}
      {source !== "list" && (
        <FormControl size="small" sx={{minWidth: 260}}>
          <InputLabel id="enum-supercell-label">Supercell</InputLabel>
          <Select
            labelId="enum-supercell-label"
            label="Supercell"
            value={supercellName}
            onChange={(event: SelectChangeEvent<string>) => {
              setSupercellName(event.target.value);
              setConfigIndex(0);
              setWindowOffset(0);
            }}
          >
            {(supercells?.supercells ?? []).map((sc) => (
              <MenuItem key={sc.supercell_name} value={sc.supercell_name}>
                {supercellLabel(sc.supercell_name, sc.n_configurations)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}

      {/* The page, and then one of its hundred. A supercell can hold four
          thousand configurations and a list any number, and a select with
          four thousand entries is not a control -- so the pair, as the Bokeh
          view does it. Both are cut out of the window already held, so
          turning a page asks the server nothing. */}
      <FormControl size="small" sx={{minWidth: 170}} disabled={configTotal === 0}>
        <InputLabel id="enum-page-label">Page</InputLabel>
        <Select
          labelId="enum-page-label"
          label="Page"
          value={configTotal === 0 ? "" : String(configPage)}
          onChange={(event: SelectChangeEvent<string>) => {
            // The first configuration of the page turned to, which is where a
            // reader who turned a page expects to land.
            setConfigIndex(Number(event.target.value) * PAGE_SIZE);
          }}
        >
          {Array.from({length: pageCount}, (_unused, page) => (
            <MenuItem key={page} value={String(page)}>
              {pageLabel(page, configTotal)}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{minWidth: 152}} disabled={configTotal === 0}>
        <InputLabel id="enum-config-label">Configuration</InputLabel>
        <Select
          labelId="enum-config-label"
          label="Configuration"
          value={
            pageEntries.some((entry) => entry.position === configIndex)
              ? String(configIndex)
              : ""
          }
          onChange={(event: SelectChangeEvent<string>) =>
            setConfigIndex(Number(event.target.value))
          }
        >
          {pageEntries.map((entry) => (
            <MenuItem key={entry.position} value={String(entry.position)}>
              {entry.id}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {/* The walk. Within a supercell it costs no request at all -- the
          occupations are already here -- and at the ends it rolls over into
          the next supercell, which costs one. */}
      <Box sx={{display: "flex", alignItems: "center"}}>
        <Tooltip title="Previous configuration">
          <span>
            <IconButton size="small" onClick={() => step(-1)} disabled={atFirst}>
              <NavigateBeforeIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Next configuration">
          <span>
            <IconButton size="small" onClick={() => step(1)} disabled={atLast}>
              <NavigateNextIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Box>

      <Typography variant="caption" color="text.secondary">
        {configTotal === 0
          ? "no configurations"
          : `${configIndex + 1} of ${configTotal}`}
      </Typography>
    </Box>
  );

  const main = (
    <Box sx={{display: "flex", height: "100vh", overflow: "hidden"}}>
      <Box sx={{flex: 1, minWidth: 0, overflowY: "auto", padding: 2}}>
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
        {navigation}

        {/* A project with no enumerations is an ordinary state and not a
            fault: most of the projects registered here have none. Said
            plainly, once the listing has actually answered -- `enumIds` is
            empty before it does, and a message that flashed on every load
            would be worse than none. */}
        {enumIds.length === 0 && !loading && geometry !== null && (
          <Alert severity="info" sx={{marginBottom: 2}}>
            {`Project ${proj_id} has no enumerations. Enumerate configurations
              with casm.project to see them here.`}
          </Alert>
        )}

        {/* The chosen collection is empty. Names the collection and the
            enumeration, since between them they are the choice to change. */}
        {enumIds.length > 0 && emptyCollection && (
          <Alert severity="info" sx={{marginBottom: 2}}>
            {`No ${ENUM_SOURCE_PHRASES[source]} exists for ${enumId}.`}
          </Alert>
        )}

        <PrimStructureView
          geometry={geometry}
          // Nothing at all when there is no configuration: the fallback of a
          // single cell would draw the prim's own default occupants, which is
          // a picture of something the page is not showing.
          latticePoints={shownSupercell?.lattice_points ?? []}
          siteLatticePoints={shownSupercell?.site_lattice_points ?? null}
          ghosts={ghosts}
          superlatticeVectors={shownSupercell?.superlattice_vectors}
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
          latticeVectors={latticeVectors}
          siteExpansion={shownDrawing?.expansion ?? null}
          drawTable={shownDrawing?.table ?? null}
          // Given whenever a configuration is drawn, in hand or not: without
          // it the hover card falls back to the prim's asymmetric unit and
          // site point group, which describe a different crystal. With the
          // symmetry not yet in hand this answers null for every site and the
          // card leaves those out, which is the absence of an answer rather
          // than the wrong one.
          siteSymmetry={shownDrawing?.siteSymmetry ?? null}
          // From the same matched pair the atoms come from, so the legend
          // names the configuration on screen and not the one being fetched.
          // With no configuration drawn there is nothing to key, and the box
          // does not appear.
          legend={shownDrawing?.legend ?? null}
          highlighting={highlight !== null}
          projection={projection}
          markerScale={markerScale}
          unhighlightedScale={unhighlightedScale}
          outlineWidth={outlineWidth}
          height={620}
          gutter={0}
          viewAxes={viewAxes}
          viewStand={viewStand}
          orientationLink={orientationLink}
        />

        {/* Aiming the camera, in a row of its own: which three axes a press
            turns about, a pair of presses per axis, and how far one press
            goes. The prim viewer's row, in the prim viewer's place -- under
            the drawing rather than over it, since the view already carries a
            legend, a gizmo and a readout at the pointer.

            Above the caption and not below it: the caption says what the
            drawing means, and a control under it would read as a note on the
            note. There is no translation line to sit over here, which is the
            one part of the prim viewer's row that has no counterpart -- this
            viewer applies no operations, so nothing has carried the atoms
            anywhere to report. See `RotationControl`. */}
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

        <Typography
          variant="body2"
          sx={{marginTop: 2, fontStyle: "italic", color: "text.secondary"}}
        >
          {VIEW_CAPTION}
        </Typography>
      </Box>

      {rail}
    </Box>
  );

  return (
    <div id={"project-enum-vis-react-page"}>
      <CenteredProjectLayout
        appbar={
          <ProjectAppBar
            toolbar_height={toolbar_height}
            selectFormOne={projectSelectForm}
            selectFormTwo={enumSelectForm}
            selectFormThree={sourceSelectForm}
          />
        }
        sidebar={
          <ProjectSidebar
            toolbarHeight={toolbar_height}
            current_page={"Enumerations (react)"}
            project_id={proj_id}
          />
        }
        toolbar_height={toolbar_height}
      >
        {main}
      </CenteredProjectLayout>
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={6000}
        onClose={() => setSnackbarOpen(false)}
      >
        <Alert
          onClose={() => setSnackbarOpen(false)}
          severity={snackbarSeverity}
          sx={{width: "100%"}}
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </div>
  );
}

// The determinant of the repetition, which is how many configuration cells the
// block holds.
function determinantOf(m: number[][]): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

export default function ProjectEnumVisReactPage() {
  return (
    <ProjectProvider>
      <ProjectEnumVisReactPageImpl />
    </ProjectProvider>
  );
}
