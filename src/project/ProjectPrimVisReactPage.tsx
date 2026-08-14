// The prim view, drawn in the browser with react-three-fiber, at
// /project/<proj_id>/prim/react/vis.
//
// The react counterpart of ProjectPrimVisPage, which embeds the Bokeh prim
// dashboard. Both show the same prim; this one keeps the durable part of the
// work in `lib/PrimStructureView.tsx`, which takes a prim geometry and draws
// it, and leaves only the controls here.

import {useEffect, useMemo, useRef, useState} from "react";
import {useNavigate, useParams} from "react-router-dom";

import Alert, {AlertColor} from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Divider from "@mui/material/Divider";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import StopIcon from "@mui/icons-material/Stop";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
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
  SupercellData,
  SupercellOperationData,
  TransformationMatrix,
  defaultAttributeValue,
  fetchPrimGeometry,
  EquivalentSupercellsData,
  fetchCanonicalSupercell,
  fetchEquivalentSupercells,
  fetchSupercell,
  getSiteAttribute,
  siteAttributeValues,
  transformationDeterminant,
} from "../lib/primGeometry";
import ProjectionAxesControl from "../lib/ProjectionAxesControl";
import SettingsPanel from "../lib/SettingsPanel";
import {ViewAxes, makeViewAxes} from "../lib/viewAxes";
import PrimStructureView, {
  CELL_LINES_LABELS,
  LATTICE_VECTORS_LABELS,
  MARKER_SCALE_MAX,
  MARKER_SCALE_MIN,
  PROJECTION_LABELS,
  SITE_PLACEMENT_FOR_CELL_LINES,
  PrimCellLines,
  PrimColorBy,
  PrimHighlight,
  PrimLatticeVectors,
  PrimProjection,
  UNHIGHLIGHTED_SCALE_DEFAULT,
  UNHIGHLIGHTED_SCALE_MAX,
  UNHIGHLIGHTED_SCALE_MIN,
  makeCameraOrientationLink,
} from "../lib/PrimStructureView";

// Which cells hold the sites is what the cell lines choice decides, so the
// caption follows it: primitive cells keep each site in the cell that carries
// it, and anything else brings the sites inside what is outlined. See
// SITE_PLACEMENT_FOR_CELL_LINES.
const viewCaption = (cellLines: PrimCellLines): string =>
  "Each basis site of the prim is drawn as its first allowed occupant, at that " +
  "species' size and color, in the " +
  (cellLines === "primitive" ? "primitive cells" : "cells") +
  " shown. A site at a cell corner or " +
  "face is drawn once, in its own cell, not repeated at the equivalent positions " +
  "of the neighboring cells.";

// The "no highlight" option, which is the default.
const NO_HIGHLIGHT = "none";

// How sites are colored. The view can color them three ways, but the picker
// for it is gone for now: sites are drawn as their first allowed occupant, in
// the color of that occupant's chemical name.
const COLOR_BY: PrimColorBy = "default_chemical_name";

// Smallest number of unit cells to draw along a lattice vector, and smallest
// multiplier. There is no largest: the Bokeh view's own spinners are
// `low=1, high=None`, and a block big enough to be slow is the caller's to
// judge -- the view reports how many sites it is drawing.
const MIN_REPEAT = 1;

// How long to wait before asking the server which unit cells a supercell
// holds. Typing "12" passes through "1", and the supercell that names is not
// worth a request of its own.
const SUPERCELL_DEBOUNCE_MS = 250;

// How long each equivalent supercell is shown for while touring them.
const TOUR_INTERVAL_MS = 1200;

// How wide one entry of the transformation matrix is. Three of them and the
// multiplier beside them have to fit the rail, and each keeps its spinner
// arrows, which is most of what the width is for.
const ENTRY_WIDTH = 72;

// How wide the settings rail is. Enough for four Miller-Bravais indices
// across, which is the widest thing in it.
const RAIL_WIDTH = 372;

function ProjectPrimVisReactPageImpl() {
  useColorScheme();
  const navigate = useNavigate();
  const {proj_id} = useParams<{ proj_id: string }>();
  const toolbar_height = 80;

  if (!proj_id) {
    return <NotFound/>;
  }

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
  // The supercell drawn, as CASM names one: an integer transformation matrix
  // `T` with the superlattice `S = P T`. A plain block of cells is its
  // diagonal, `diag(a, b, c)`; everything off the diagonal is a supercell that
  // no count of cells along the lattice vectors could describe.
  const [transformation, setTransformation] = useState<TransformationMatrix>(
    IDENTITY_TRANSFORMATION,
  );
  // Multiplies the whole matrix, as the Bokeh view's "Mult." does.
  const [mult, setMult] = useState<number>(1);

  // Which unit cells the supercell holds, from the server.
  const [supercell, setSupercell] = useState<SupercellData | null>(null);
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
  const [highlightKey, setHighlightKey] = useState<string>(NO_HIGHLIGHT);
  const [highlightValue, setHighlightValue] = useState<string>("");
  const [projection, setProjection] = useState<PrimProjection>("single-point");
  const [cellLines, setCellLines] = useState<PrimCellLines>("unit");
  const [latticeVectors, setLatticeVectors] =
    useState<PrimLatticeVectors>("origin");
  const [unitLatticeVectors, setUnitLatticeVectors] =
    useState<PrimLatticeVectors>("none");

  // Whether the projection axes section is open, which is when its readouts
  // are worth keeping up with the camera.
  const [axesOpen, setAxesOpen] = useState(false);

  // Aiming the view: the axes last asked for, and how the projection axes
  // panel is told which axes the view is looking along now.
  const [viewAxes, setViewAxes] = useState<ViewAxes | null>(null);
  const orientationLink = useMemo(makeCameraOrientationLink, []);
  const [markerScale, setMarkerScale] = useState<number>(1.0);
  const [unhighlightedScale, setUnhighlightedScale] = useState<number>(
    UNHIGHLIGHTED_SCALE_DEFAULT,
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

  // Follow the route: the page component is reused when only `proj_id`
  // changes, so the select would otherwise keep showing the project it was
  // first mounted with.
  useEffect(() => {
    setSelectedProject(proj_id);
  }, [proj_id]);

  // Fetch the prim geometry
  useEffect(() => {
    let isActive = true;
    const run = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchPrimGeometry(proj_id);
        if (isActive) {
          setGeometry(data);
          // The attribute values change with the prim, so start over rather
          // than keeping a value the new prim may not have.
          setHighlightKey(NO_HIGHLIGHT);
          setHighlightValue("");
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

  const asCount = (value: number): number | null =>
    Number.isFinite(value) ? Math.max(Math.round(value), MIN_REPEAT) : null;

  const editTransformation = (
    edit: (next: TransformationMatrix) => void,
  ): void => {
    const next = transformation.map((row) => [...row]) as TransformationMatrix;
    edit(next);
    setTransformation(next);
  };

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
    const T = matrices[next];
    setTransformation([
      [T[0][0], T[0][1], T[0][2]],
      [T[1][0], T[1][1], T[1][2]],
      [T[2][0], T[2][1], T[2][2]],
    ]);
  };

  // Which run of equivalent supercells the current one falls in, and where it
  // sits within that run. The equivalents are ordered by the cyclic subgroups
  // relating them, so this names the operation the stepping turns by.
  const equivalentBlock = useMemo(() => {
    if (equivalents === null || equivalents.index < 0) {
      return null;
    }
    const blocks = equivalents.blocks ?? [];
    const which = blocks.findIndex(
      (block) =>
        equivalents.index >= block.first &&
        equivalents.index < block.first + block.size,
    );
    if (which < 0) {
      return null;
    }
    const block = blocks[which];
    const step = `${equivalents.index - block.first + 1} / ${block.size}`;
    return blocks.length > 1
      ? `${block.description} · ${step} · run ${which + 1} / ${blocks.length}`
      : `${block.description} · ${step}`;
  }, [equivalents]);

  // Every operation of the prim factor group, to choose one to apply. The
  // label carries how many distinct supercells stepping with it reaches from
  // where the supercell is now -- 1 for one that leaves it alone.
  const operations = equivalents?.operations ?? [];
  const operation =
    operationIndex === null
      ? undefined
      : operations.find((other) => other.operation === operationIndex);

  // Until one is chosen, the operation the run of equivalents the supercell is
  // in steps by, so that the controls open on the one the ordering itself
  // uses. Only ever set while nothing is chosen, so it does not fight a choice.
  //
  // A supercell with no equivalents is stepped through by the identity, which
  // would be a choice that goes nowhere -- and would then stick, since this
  // does not overwrite. Nothing is chosen until there is something to choose.
  useEffect(() => {
    if (equivalents === null || operationIndex !== null) {
      return;
    }
    const block = (equivalents.blocks ?? []).find(
      (other) =>
        equivalents.index >= other.first &&
        equivalents.index < other.first + other.size,
    );
    if (block === undefined) {
      return;
    }
    const generator = (equivalents.operations ?? []).find(
      (other) => other.operation === block.generator,
    );
    if (generator !== undefined && generator.n_distinct > 1) {
      setOperationIndex(generator.operation);
    }
  }, [equivalents, operationIndex]);

  // Aim the view at an operation, from where what it does is plainest.
  //
  // A rotation is looked down: its axis becomes b3, the direction the camera
  // looks from, so the plane it turns in faces the viewer and the turn reads
  // as a spin. A screw is aimed the same way -- it turns about that axis and
  // slides along it -- and so is a rotoinversion, its turn being half of what
  // it does.
  //
  // A mirror is the exception, and a glide with it. A reflection moves points
  // only along the normal -- which is what its axis is -- so looking down that
  // normal makes it the depth direction, and the reflected cell lands back on
  // its own footprint on screen. The plane is put edge-on instead, the normal
  // running to the right as b1, so it draws as a vertical line and the
  // reflection flips across it.
  //
  // Which way is up is free either way, so it is +x_3, the view's own
  // vertical, unless the axis is too near it to be made orthogonal to, where
  // +x_2 stands in. The identity and the inversion have no axis, and there is
  // nothing to aim at, so the view is left alone.
  const aimAtOperation = (operation: SupercellOperationData) => {
    if (!operation.axis.some((x) => x !== 0.0)) {
      return;
    }
    const axis: [number, number, number] = [
      operation.axis[0],
      operation.axis[1],
      operation.axis[2],
    ];
    const up: [number, number, number] =
      Math.abs(axis[2]) > 0.99 ? [0.0, 1.0, 0.0] : [0.0, 0.0, 1.0];
    const result =
      operation.op_type === "mirror" || operation.op_type === "glide"
        ? makeViewAxes(axis, up, "b1, b2")
        : makeViewAxes(axis, up, "b3, b2");
    if (result.axes !== null) {
      setViewAxes(result.axes);
    }
  };

  // Apply the chosen operation, or its inverse to step back. The supercell it
  // lands on is the operation's image, which the server has already worked
  // out, and asking again about that supercell gives the step after it -- so
  // pressing this repeatedly walks the cycle the operation makes.
  const applyOperation = (by: number) => {
    if (operation === undefined) {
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
    setTransformation([
      [T[0][0], T[0][1], T[0][2]],
      [T[1][0], T[1][1], T[1][2]],
      [T[2][0], T[2][1], T[2][2]],
    ]);
  };

  // The canonical form is CASM's to decide -- it needs the prim's symmetry, so
  // it is a request rather than a calculation here. Building a supercell to
  // answer is more work than drawing one, which is why this is asked only when
  // the button is pressed rather than kept up to date as the matrix is typed.
  const makeCanonical = () => {
    if (!proj_id) {
      return;
    }
    fetchCanonicalSupercell(proj_id, transformation)
      .then((data) => {
        const T = data.canonical_transformation_matrix_to_super;
        setTransformation([
          [T[0][0], T[0][1], T[0][2]],
          [T[1][0], T[1][1], T[1][2]],
          [T[2][0], T[2][1], T[2][2]],
        ]);
        setSupercellError("");
      })
      .catch((e) => {
        setSupercellError(e?.response?.data?.detail ?? String(e));
      });
  };

  // Negate every entry, which negates all three unit cell vectors and so
  // flips the sign of the determinant -- what `xtal::Lattice::make_right_handed`
  // does to a left-handed lattice. The cell is the reflection of the one it
  // replaces, holding the same number of primitive cells.
  const makeRightHanded = () => {
    editTransformation((next) => {
      for (const row of [0, 1, 2]) {
        for (const column of [0, 1, 2]) {
          next[row][column] = -next[row][column];
        }
      }
    });
  };

  const setEntry = (row: number, column: number, value: number) => {
    if (Number.isFinite(value)) {
      editTransformation((next) => {
        next[row][column] = Math.round(value);
      });
    }
  };

  // What is actually drawn: the transformation, multiplied.
  const drawnTransformation = useMemo(
    () =>
      transformation.map((row) => row.map((x) => x * mult)) as TransformationMatrix,
    [transformation, mult],
  );
  const determinant = transformationDeterminant(transformation);

  // Atoms fill whatever cells are outlined, so the cell lines decide where the
  // sites are placed -- and a change to them is a different question for the
  // server, not just a different way of drawing the same answer.
  const sitePlacement = SITE_PLACEMENT_FOR_CELL_LINES[cellLines];

  // The unit cell the matrix names, which is the supercell divided back down
  // by the multiplier: the supercell is `T * mult`, so its vectors are `mult`
  // times the unit cell's, and no second request is needed to find them.
  const unitCellVectors = useMemo(
    () =>
      supercell
        ? supercell.superlattice_vectors.map((v) => v.map((x) => x / mult))
        : undefined,
    [supercell, mult],
  );

  // The equivalents of the unit cell itself, not of the block that `Mult.`
  // makes of it: multiplying a cell does not change which orientations of it
  // the prim's symmetry allows.
  useEffect(() => {
    if (!proj_id || transformationDeterminant(transformation) === 0) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchEquivalentSupercells(proj_id, transformation)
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
    }, SUPERCELL_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [proj_id, transformation]);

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

  // Keeping one operation applied, on the same timer and through a ref for the
  // same reason. It runs until the operation's cycle is stopped, which is a
  // loop: the powers of an operation come back to where they started.
  const applyRef = useRef(applyOperation);
  applyRef.current = applyOperation;

  useEffect(() => {
    if (!applying) {
      return;
    }
    const timer = setInterval(() => applyRef.current(1), TOUR_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [applying]);

  // The unit cells come from the server, which asks CASM which ones a
  // supercell holds -- a sheared supercell's cells are not a box, and are not
  // something to work out twice in two languages.
  useEffect(() => {
    if (!proj_id) {
      return;
    }
    if (transformationDeterminant(drawnTransformation) === 0) {
      setSupercellError("A singular transformation matrix is not a supercell.");
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      fetchSupercell(proj_id, drawnTransformation, sitePlacement)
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
    }, SUPERCELL_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [proj_id, drawnTransformation, sitePlacement]);

  // The settings, in a rail down the right-hand side: they cost the view
  // width, which it has to spare, rather than height, which is what a tall
  // block of cells wants. Scrolls on its own, so a long rail never pushes the
  // view off the page.
  const rail = (
    <Box
      sx={{
        width: RAIL_WIDTH,
        flexShrink: 0,
        height: "100%",
        overflowY: "auto",
        borderLeft: 1,
        borderColor: "divider",
        paddingLeft: 2,
      }}
    >
      {/* Titled, like the sidebar on the other side of the page, so the rail
          reads as a panel rather than a stack of loose sections. */}
      <Typography variant="subtitle2" sx={{paddingY: 1}}>
        Settings
      </Typography>
      <Divider sx={{marginBottom: 1}}/>

      <SettingsPanel title="Markers">
        <Box sx={{display: "flex", gap: 4, flexWrap: "wrap"}}>
          <Box sx={{width: 220}}>
            <Typography variant="caption" color="text.secondary">
              Site size
            </Typography>
            <Slider
              value={markerScale}
              onChange={(_event, value) => setMarkerScale(value as number)}
              min={MARKER_SCALE_MIN}
              max={MARKER_SCALE_MAX}
              step={0.05}
              marks={[{value: 1.0, label: "1x"}]}
              valueLabelDisplay="auto"
              size="small"
            />
          </Box>

          <Box sx={{width: 220}}>
            <Typography variant="caption" color="text.secondary">
              Unhighlighted size
            </Typography>
            <Slider
              value={unhighlightedScale}
              onChange={(_event, value) => setUnhighlightedScale(value as number)}
              min={UNHIGHLIGHTED_SCALE_MIN}
              max={UNHIGHLIGHTED_SCALE_MAX}
              step={0.05}
              marks={[{value: UNHIGHLIGHTED_SCALE_MAX, label: "same"}]}
              valueLabelDisplay="auto"
              size="small"
              disabled={highlight === null}
            />
          </Box>
        </Box>
      </SettingsPanel>

      {/* The supercell drawn: the transformation matrix `T`, multiplied. */}
      <SettingsPanel title="Supercell">
        <Box sx={{display: "flex", flexDirection: "column", gap: 1}}>
          <Box sx={{display: "flex", justifyContent: "space-between"}}>
            <Typography variant="caption" color="text.secondary">
              Unit cell
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {`Unit vol. = ${determinant}`}
            </Typography>
          </Box>

          <Box sx={{display: "flex", gap: 1, alignItems: "center"}}>
            {/* Every entry of the matrix. A plain block of cells is the
                diagonal; everything else is a cell that no count of cells
                along the primitive vectors could describe. */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: `repeat(3, ${ENTRY_WIDTH}px)`,
                gap: 0.75,
              }}
            >
              {[0, 1, 2].map((row) =>
                [0, 1, 2].map((column) => (
                  <TextField
                    key={`${row}${column}`}
                    type="number"
                    size="small"
                    value={transformation[row][column]}
                    onChange={(event) =>
                      setEntry(row, column, Number(event.target.value))
                    }
                    inputProps={{
                      step: 1,
                      "aria-label": `T ${row + 1} ${column + 1}`,
                    }}
                  />
                )),
              )}
            </Box>

            {/* The supercell drawn is the unit cell this many times over along
                each of its own vectors. */}
            <Typography variant="body2" color="text.secondary">
              ×
            </Typography>

            <TextField
              label="Mult."
              type="number"
              size="small"
              value={mult}
              onChange={(event) => {
                const count = asCount(Number(event.target.value));
                if (count !== null) {
                  setMult(count);
                }
              }}
              inputProps={{min: MIN_REPEAT, step: 1}}
              sx={{width: ENTRY_WIDTH}}
            />
          </Box>

          {/* The same unit cell in each of the orientations the prim's
              symmetry allows, to step through or watch. They are ordered by
              the cyclic subgroups relating them, so stepping turns the cell in
              place rather than jumping between unrelated orientations. */}
          {equivalents !== null && equivalents.transformation_matrices.length > 0 && (
            <Box>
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
            {/* The operation this run of equivalents steps by, and how far
                through the run this one is. Nothing to say when the supercell
                is the only one of its kind: the operation is the identity and
                the run is the whole of it. */}
            {equivalents.transformation_matrices.length > 1 && equivalentBlock !== null && (
              <Typography variant="caption" color="text.secondary">
                {equivalentBlock}
              </Typography>
            )}
            </Box>
          )}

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
                      aimAtOperation(chosen);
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
              <IconButton
                size="small"
                disabled={operation === undefined}
                onClick={() => applyOperation(-1)}
                aria-label="apply the inverse operation"
              >
                <ChevronLeftIcon fontSize="small"/>
              </IconButton>
              <IconButton
                size="small"
                disabled={operation === undefined}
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

          {/* The canonical form of the unit cell, which is CASM's answer and
              is right-handed, so it settles the handedness too. Offered
              whatever the matrix is: pressing it on a cell that is already
              canonical simply leaves it alone. */}
          <Box>
            <Button size="small" onClick={makeCanonical}>
              Make canonical
            </Button>
          </Box>

          {supercellError !== "" && (
            <Typography variant="caption" color="error">
              {supercellError}
            </Typography>
          )}

          {/* Nothing is wrong with a left-handed cell, and CASM takes one --
              but not everything that reads one assumes it, so it is worth
              saying, with the one-click way out beside it. */}
          {determinant < 0 && (
            <Box sx={{display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap"}}>
              <Typography variant="caption" color="warning.main">
                A left-handed unit cell: the determinant is negative.
              </Typography>
              <Button size="small" onClick={makeRightHanded}>
                Make right-handed
              </Button>
            </Box>
          )}
        </Box>
      </SettingsPanel>

      {/* How the prim is drawn, rather than what is picked out in it. */}
      <SettingsPanel title="View options">
        <Box sx={{display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap"}}>
          <FormControl sx={{minWidth: 180}} size="small">
            <InputLabel id="prim-projection-label">Projection</InputLabel>
            <Select
              labelId="prim-projection-label"
              label="Projection"
              value={projection}
              onChange={(event: SelectChangeEvent<string>) =>
                setProjection(event.target.value as PrimProjection)
              }
            >
              {(Object.keys(PROJECTION_LABELS) as PrimProjection[]).map((key) => (
                <MenuItem key={key} value={key}>
                  {PROJECTION_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl sx={{minWidth: 180}} size="small">
            <InputLabel id="prim-cell-lines-label">Cell lines</InputLabel>
            <Select
              labelId="prim-cell-lines-label"
              label="Cell lines"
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

          <FormControl sx={{minWidth: 190}} size="small">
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
          <FormControl sx={{minWidth: 190}} size="small">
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
        </Box>
      </SettingsPanel>

      <SettingsPanel title="Highlighting">
        <Box sx={{display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap"}}>
          <FormControl sx={{minWidth: 240}} size="small" disabled={!geometry}>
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
            sx={{minWidth: 160}}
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

      <SettingsPanel title="Projection axes" onExpandedChange={setAxesOpen}>
        <ProjectionAxesControl
          geometry={geometry}
          visible={axesOpen}
          link={orientationLink}
          onApply={setViewAxes}
        />
      </SettingsPanel>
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

        <PrimStructureView
          geometry={geometry}
          latticePoints={supercell?.lattice_points ?? [[0, 0, 0]]}
          siteLatticePoints={supercell?.site_lattice_points ?? null}
          superlatticeVectors={supercell?.superlattice_vectors}
          unitCellVectors={unitCellVectors}
          unitCellRepeats={mult}
          unitLatticeVectors={unitLatticeVectors}
          cellLines={cellLines}
          latticeVectors={latticeVectors}
          colorBy={COLOR_BY}
          highlight={highlight}
          projection={projection}
          markerScale={markerScale}
          unhighlightedScale={unhighlightedScale}
          height={620}
          gutter={0}
          viewAxes={viewAxes}
          orientationLink={orientationLink}
        />

        {geometry && (
          <Typography variant="body2" sx={{marginTop: 1, color: "text.secondary"}}>
            {`${geometry.sites.length} basis site(s), `}
            {`${new Set(geometry.sites.map((site) => site.site_name)).size} `}
            {`asymmetric unit(s), species: ${Object.keys(geometry.species).join(", ")}`}
          </Typography>
        )}

        <Typography
          variant="body2"
          sx={{marginTop: 2, fontStyle: "italic", color: "text.secondary"}}
        >
          {viewCaption(cellLines)}
        </Typography>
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
  return (
    <ProjectProvider>
      <ProjectPrimVisReactPageImpl/>
    </ProjectProvider>
  );
}
