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
import Slider from "@mui/material/Slider";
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
import {backgroundGridValue, markersValue, viewOptionsValue} from "../lib/sectionValues";
import {
  MAX_INDEX_DEFAULT,
  VIEW_AXES_MODE_CELL,
  ViewAxes,
} from "../lib/viewAxes";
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
  MARKER_SCALE_MAX,
  MARKER_SCALE_MIN,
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
  UNHIGHLIGHTED_SCALE_MAX,
  UNHIGHLIGHTED_SCALE_MIN,
  CameraStand,
  makeCameraOrientationLink,
} from "../lib/PrimStructureView";

const VIEW_CAPTION =
  "Each site is drawn as the occupant the configuration puts on it.";

// The "no highlight" option, which is the default.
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

const PROJECTION_CAPS: {key: PrimProjection; label: string}[] = [
  {key: "single-point", label: "PERSP"},
  {key: "orthographic", label: "ORTHO"},
];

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
  const [markerScale, setMarkerScale] = useState<number>(1.0);
  const [unhighlightedScale, setUnhighlightedScale] = useState<number>(
    UNHIGHLIGHTED_SCALE_DEFAULT,
  );
  const [viewReset, setViewReset] = useState(0);
  const [counts, setCounts] = useState<PrimDrawnCounts | null>(null);

  const [axesOpen, setAxesOpen] = useState(false);
  const [viewAxes, setViewAxes] = useState<ViewAxes | null>(null);
  const orientationLink = useMemo(makeCameraOrientationLink, []);
  const [viewStand] = useState<CameraStand | null>(null);
  const [axesSettings, setAxesSettings] = useState<ProjectionAxesSettings>({});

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
        const asked = searchParams.get("supercell_name");
        setSupercellName(
          asked && names.includes(asked) ? asked : (names[0] ?? ""),
        );
        setConfigIndex(0);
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
  }, [proj_id, enumId, source]);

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
        const asked = searchParams.get("configuration_id");
        const found =
          asked === null
            ? -1
            : data.configurations.findIndex((c) => c.configuration_id === asked);
        if (found >= 0) {
          setConfigIndex(data.offset + found);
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

      <SettingsPanel title="Markers" value={markersValue(markerScale)}>
        <Box sx={{display: "flex", gap: 4, flexWrap: "wrap"}}>
          <Box sx={{width: 220}}>
            <Typography variant="caption" color="text.secondary">
              Site size
            </Typography>
            <Slider
              size="small"
              value={markerScale}
              min={MARKER_SCALE_MIN}
              max={MARKER_SCALE_MAX}
              step={0.05}
              marks={[{value: 1.0, label: "1x"}]}
              valueLabelDisplay="auto"
              onChange={(_e, value) => setMarkerScale(value as number)}
            />
          </Box>
          <Box sx={{width: 220}}>
            <Typography variant="caption" color="text.secondary">
              Unhighlighted size
            </Typography>
            <Slider
              size="small"
              value={unhighlightedScale}
              min={UNHIGHLIGHTED_SCALE_MIN}
              max={UNHIGHLIGHTED_SCALE_MAX}
              step={0.05}
              marks={[{value: UNHIGHLIGHTED_SCALE_MAX, label: "same"}]}
              valueLabelDisplay="auto"
              disabled={highlight === null}
              onChange={(_e, value) => setUnhighlightedScale(value as number)}
            />
          </Box>
        </Box>
      </SettingsPanel>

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
        <Box
          key={cap.key}
          component="button"
          type="button"
          aria-pressed={projection === cap.key}
          onClick={() => setProjection(cap.key)}
          sx={{
            ...capSx,
            border: "none",
            borderRadius: 0,
            borderLeft: index === 0 ? "none" : `1px solid ${chrome.capBorder}`,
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
      ))}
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

      <Box sx={{flex: 1}} />

      {chips.map((chip, index) => (
        <Tooltip key={chip} title={CHIP_HOVER}>
          <Box sx={index === 1 ? highlightChipSx : chipSx}>{chip}</Box>
        </Tooltip>
      ))}

      <Box
        component="button"
        type="button"
        sx={capSx}
        onClick={() => setViewReset((n) => n + 1)}
      >
        RESET VIEW
      </Box>

      {projectionToggle}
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
          unitCellRepeats={settledRepeat[0][0]}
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
          highlighting={highlight !== null}
          projection={projection}
          markerScale={markerScale}
          unhighlightedScale={unhighlightedScale}
          height={620}
          gutter={0}
          viewAxes={viewAxes}
          viewStand={viewStand}
          orientationLink={orientationLink}
        />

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
