// A standalone development page for the 3-D k-point view, at /dev/kpoint.
//
// Deliberately thin: the durable part of this work is `lib/KPointZoneView.tsx`,
// which takes a geometry and draws it. This page only picks a project and a
// grid, fetches, and offers an orbit to highlight, so the view can be exercised
// on its own before it is placed in a project page.

import {useEffect, useState} from "react";

import axios from "axios";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

import {getApiServerUrl} from "../functions";
import {KPointGeometryData, fetchKPointGeometry, formatKPointInt} from "../lib/kpointGeometry";
import KPointZoneView, {
  KPointProjection,
  MARKER_SCALE_MAX,
  MARKER_SCALE_MIN,
  PROJECTION_LABELS,
  UNSELECTED_SCALE_DEFAULT,
  UNSELECTED_SCALE_MAX,
  UNSELECTED_SCALE_MIN,
} from "../lib/KPointZoneView";

const VIEW_CAPTION =
  "The k-point view shows every k-point of every orbit, folded into the first " +
  "Brillouin zone -- the Voronoi cell of the reciprocal lattice -- with the " +
  "selected orbit highlighted. A k-point on the zone boundary has reciprocal " +
  "lattice images on the boundary too; one is drawn, and the images are shown " +
  "only with \"Show boundary images\".";

// An orbit is always selected; the first one is the Gamma point.
const FIRST_ORBIT = "0";

export function KPointVisDevPage() {
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [projId, setProjId] = useState<string>("");
  const [n, setN] = useState<number>(4);
  const [geometry, setGeometry] = useState<KPointGeometryData | null>(null);
  const [orbit, setOrbit] = useState<string>(FIRST_ORBIT);
  const [projection, setProjection] = useState<KPointProjection>("single-point");
  const [showGhosts, setShowGhosts] = useState<boolean>(true);
  const [markerScale, setMarkerScale] = useState<number>(1.0);
  const [unselectedScale, setUnselectedScale] = useState<number>(
    UNSELECTED_SCALE_DEFAULT,
  );
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  // Project list.
  useEffect(() => {
    const run = async () => {
      try {
        const apiServerUrl = await getApiServerUrl();
        const response = await axios.get(`${apiServerUrl}/casm/project/list/`);
        const ids = response.data.map((item: { id: string }) => item.id);
        setProjectIds(ids);
        if (ids.length > 0) {
          setProjId(ids[0]);
        }
      } catch (e: any) {
        setError(`Could not list projects: ${e.message}`);
      }
    };
    run();
  }, []);

  // Geometry, whenever the project or the grid changes.
  useEffect(() => {
    if (!projId) {
      return;
    }
    let isActive = true;
    const run = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchKPointGeometry(projId, n);
        if (isActive) {
          setGeometry(data);
          // The orbit list changes with the prim and the grid, so fall back to
          // the first orbit rather than keeping an index that may not exist.
          setOrbit(FIRST_ORBIT);
        }
      } catch (e: any) {
        if (isActive) {
          // The server reports a bad grid or a prim without the DoF as a 422.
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
  }, [projId, n]);

  const highlightOrbitIndex = Number(orbit);

  return (
    <Box sx={{padding: 3, maxWidth: 900}}>
      <Typography variant="h5" gutterBottom>
        k-point view (react-three-fiber)
      </Typography>

      <Box sx={{display: "flex", gap: 2, alignItems: "center", marginBottom: 2, flexWrap: "wrap"}}>
        <FormControl sx={{minWidth: 200}} size="small">
          <InputLabel id="kpoint-project-label">Project</InputLabel>
          <Select
            labelId="kpoint-project-label"
            label="Project"
            value={projId}
            onChange={(event: SelectChangeEvent<string>) => setProjId(event.target.value)}
          >
            {projectIds.map((id) => (
              <MenuItem key={id} value={id}>{id}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <TextField
          label="k-point grid size n"
          type="number"
          size="small"
          value={n}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (Number.isFinite(value)) {
              setN(value);
            }
          }}
          inputProps={{min: 1, max: 8, step: 1}}
          sx={{width: 160}}
        />

        <FormControl sx={{minWidth: 260}} size="small" disabled={!geometry}>
          <InputLabel id="kpoint-orbit-label">Orbit</InputLabel>
          <Select
            labelId="kpoint-orbit-label"
            label="Orbit"
            value={orbit}
            onChange={(event: SelectChangeEvent<string>) => setOrbit(event.target.value)}
          >
            {(geometry?.orbits ?? []).map((o) => (
              <MenuItem key={o.index} value={String(o.index)}>
                {`${o.index + 1}: k=${formatKPointInt(o.kpoint_int)}, ${o.multiplicity} k-point(s)`}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl sx={{minWidth: 180}} size="small">
          <InputLabel id="kpoint-projection-label">Projection</InputLabel>
          <Select
            labelId="kpoint-projection-label"
            label="Projection"
            value={projection}
            onChange={(event: SelectChangeEvent<string>) =>
              setProjection(event.target.value as KPointProjection)
            }
          >
            {(Object.keys(PROJECTION_LABELS) as KPointProjection[]).map((key) => (
              <MenuItem key={key} value={key}>{PROJECTION_LABELS[key]}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControlLabel
          control={
            <Checkbox
              checked={showGhosts}
              onChange={(event) => setShowGhosts(event.target.checked)}
            />
          }
          label="Show boundary images"
        />

        <Box sx={{width: 180}}>
          <Typography variant="caption" color="text.secondary">
            Point size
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

        <Box sx={{width: 180}}>
          <Typography variant="caption" color="text.secondary">
            Unselected size
          </Typography>
          <Slider
            value={unselectedScale}
            onChange={(_event, value) => setUnselectedScale(value as number)}
            min={UNSELECTED_SCALE_MIN}
            max={UNSELECTED_SCALE_MAX}
            step={0.05}
            marks={[{value: UNSELECTED_SCALE_MAX, label: "same"}]}
            valueLabelDisplay="auto"
            size="small"
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{marginBottom: 2}}>{error}</Alert>}
      {loading && <Typography variant="body2" sx={{marginBottom: 1}}>Loading…</Typography>}

      <KPointZoneView
        geometry={geometry}
        highlightOrbitIndex={highlightOrbitIndex}
        projection={projection}
        showGhosts={showGhosts}
        markerScale={markerScale}
        unselectedScale={unselectedScale}
      />

      {geometry && (
        <Typography variant="body2" sx={{marginTop: 1, color: "text.secondary"}}>
          {`dof_key=${geometry.dof_key}, ${geometry.orbits.length} orbit(s), `}
          {`zone: ${geometry.zone.facets.length} facets, ${geometry.zone.vertices.length} vertices`}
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
}

export default KPointVisDevPage;
