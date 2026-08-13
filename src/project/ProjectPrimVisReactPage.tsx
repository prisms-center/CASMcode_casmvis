// The prim view, drawn in the browser with react-three-fiber, at
// /project/<proj_id>/prim/react/vis.
//
// The react counterpart of ProjectPrimVisPage, which embeds the Bokeh prim
// dashboard. Both show the same prim; this one keeps the durable part of the
// work in `lib/PrimStructureView.tsx`, which takes a prim geometry and draws
// it, and leaves only the controls here.

import {useEffect, useMemo, useState} from "react";
import {useNavigate, useParams} from "react-router-dom";

import Alert, {AlertColor} from "@mui/material/Alert";
import Box from "@mui/material/Box";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Snackbar from "@mui/material/Snackbar";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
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
  PrimGeometryData,
  PrimSiteAttribute,
  SITE_ATTRIBUTES,
  defaultAttributeValue,
  fetchPrimGeometry,
  getSiteAttribute,
  siteAttributeValues,
} from "../lib/primGeometry";
import ProjectionAxesControl from "../lib/ProjectionAxesControl";
import {ViewAxes} from "../lib/viewAxes";
import PrimStructureView, {
  CELL_LINES_LABELS,
  LATTICE_VECTORS_LABELS,
  MARKER_SCALE_MAX,
  MARKER_SCALE_MIN,
  PROJECTION_LABELS,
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

const VIEW_CAPTION =
  "Each basis site of the prim is drawn as its first allowed occupant, at that " +
  "species' size and color, in the unit cells shown. A site at a cell corner or " +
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

// The groups the settings are divided into, in the order they are shown.
const SETTINGS_TABS = [
  {value: "markers", label: "Markers"},
  {value: "supercell", label: "Supercell"},
  {value: "view", label: "View options"},
  {value: "highlighting", label: "Highlighting"},
  {value: "axes", label: "Projection axes"},
];

// The settings of one tab.
//
// Hidden rather than left out while another tab is showing, so that what has
// been typed into it is still there on the way back.
function TabPanel({
  value,
  active,
  children,
}: {
  value: string;
  active: string | false;
  children: React.ReactNode;
}) {
  return (
    <Box
      role="tabpanel"
      hidden={value !== active}
      sx={{paddingTop: 2, paddingBottom: 1}}
    >
      {children}
    </Box>
  );
}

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
  const [repeats, setRepeats] = useState<[number, number, number]>([1, 1, 1]);
  // Multiplies all three, as the Bokeh view's "Mult." does: the block drawn is
  // `diag(a, b, c) * m` unit cells.
  const [mult, setMult] = useState<number>(1);
  const [highlightKey, setHighlightKey] = useState<string>(NO_HIGHLIGHT);
  const [highlightValue, setHighlightValue] = useState<string>("");
  const [projection, setProjection] = useState<PrimProjection>("single-point");
  const [cellLines, setCellLines] = useState<PrimCellLines>("all");
  const [latticeVectors, setLatticeVectors] =
    useState<PrimLatticeVectors>("origin");

  // Which group of settings is showing, if any: clicking the open tab closes
  // it again, leaving only the strip itself above the view.
  const [tab, setTab] = useState<string | false>(false);
  const toggleTab = (value: string) =>
    setTab((current) => (current === value ? false : value));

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

  const setRepeat = (index: number, value: number) => {
    const count = asCount(value);
    if (count === null) {
      return;
    }
    const next: [number, number, number] = [...repeats];
    next[index] = count;
    setRepeats(next);
  };

  // What is actually drawn: the cells along each lattice vector, multiplied.
  const drawnRepeats: [number, number, number] = [
    repeats[0] * mult,
    repeats[1] * mult,
    repeats[2] * mult,
  ];

  const main = (
    <Box sx={{padding: 3}}>
      <Typography variant="h5" gutterBottom>
        Prim
      </Typography>

      {/* The settings, as a strip of tabs rather than a stack of panels: only
          the group being used takes any room, and what it costs does not
          depend on how many groups there are. Clicking the open tab closes
          it, which gives the view the whole page. */}
      <Box sx={{borderBottom: 1, borderColor: "divider"}}>
        {/* Selection is handled by each tab's own click, not by `onChange`:
            both fire for a click, and the toggle below would then see the
            selection `onChange` had just made and undo it. */}
        <Tabs value={tab} variant="scrollable" scrollButtons="auto">
          {SETTINGS_TABS.map(({value, label}) => (
            <Tab
              key={value}
              value={value}
              label={label}
              onClick={() => toggleTab(value)}
            />
          ))}
        </Tabs>
      </Box>

      <TabPanel value="markers" active={tab}>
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
      </TabPanel>

      {/* The block of cells drawn: `diag(a, b, c) * m` of them. */}
      <TabPanel value="supercell" active={tab}>
        <Box sx={{display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap"}}>
          {["a", "b", "c"].map((label, index) => (
            <TextField
              key={label}
              label={`Cells along ${label}`}
              type="number"
              size="small"
              value={repeats[index]}
              onChange={(event) => setRepeat(index, Number(event.target.value))}
              inputProps={{min: MIN_REPEAT, step: 1}}
              sx={{width: 130}}
            />
          ))}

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
            sx={{width: 100}}
          />
        </Box>
      </TabPanel>

      {/* How the prim is drawn, rather than what is picked out in it. */}
      <TabPanel value="view" active={tab}>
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
            <InputLabel id="prim-lattice-vectors-label">Lattice vectors</InputLabel>
            <Select
              labelId="prim-lattice-vectors-label"
              label="Lattice vectors"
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
        </Box>
      </TabPanel>

      <TabPanel value="highlighting" active={tab}>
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
      </TabPanel>

      <TabPanel value="axes" active={tab}>
        <ProjectionAxesControl
          geometry={geometry}
          visible={tab === "axes"}
          link={orientationLink}
          onApply={setViewAxes}
        />
      </TabPanel>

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
        repeats={drawnRepeats}
        cellLines={cellLines}
        latticeVectors={latticeVectors}
        colorBy={COLOR_BY}
        highlight={highlight}
        projection={projection}
        markerScale={markerScale}
        unhighlightedScale={unhighlightedScale}
        height={560}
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
        {VIEW_CAPTION}
      </Typography>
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
