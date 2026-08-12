// Aiming a 3-D view along given crystallographic directions.
//
// The react counterpart of the Bokeh prim view's "Projection Axes" tab. Two of
// the three view axes are typed in, in fractional, Cartesian, or
// Miller-Bravais coordinates, and the view turns to face them; the axes it is
// currently looking along are shown beside the input, in the same coordinates,
// along with the nearest directions with whole indices, which the view can be
// snapped to.
//
// The mouse turns the view, but not finely: the rotate buttons step it about
// its own axes, as that view's do, which is how a zone axis found by orbiting
// is brought upright without being lost.

import {useEffect, useMemo, useRef, useState} from "react";

import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import * as THREE from "three";

import {
  CameraOrientationLink,
  subscribeToCameraOrientation,
  viewAxesFromCamera,
} from "./PrimStructureView";
import {PrimGeometryData} from "./primGeometry";
import {
  MAX_INDEX_DEFAULT,
  MAX_INDEX_LIMIT,
  MAX_INDEX_MIN,
  ROTATION_ANGLE_DEFAULT,
  VIEW_AXES_MODE_LABELS,
  VIEW_AXES_ORDERS,
  ViewAxes,
  ViewAxesMode,
  ViewAxesOrder,
  fromCartesian,
  integerDirections,
  invert,
  latticeMatrix,
  makeViewAxes,
  modeSize,
  nearestIntegerDirection,
  rotateViewAxes,
  scaleToIntIfPossible,
  toCartesian,
} from "./viewAxes";

// What the axes to set mean, in the words of the Bokeh view's own tooltip.
const ORDER_HELP =
  "The horizontal axis (b1), the vertical axis (b2), and the out-of-plane " +
  "axis (b3), set in the order given: the first exactly, the second made " +
  "orthogonal to the first, and the third orthogonal to those.";

// Numbers typed in, per mode: three axes, each of three or four components.
// Kept as text so that a half-typed number -- "-", "0." -- is not parsed and
// written back over what is being typed.
type AxesInput = Record<ViewAxesMode, string[][]>;

function emptyInput(): AxesInput {
  const rows = (size: number) =>
    [0, 1, 2].map(() => new Array<string>(size).fill("0"));
  return {frac: rows(3), cart: rows(3), miller_bravais: rows(4)};
}

function formatInput(x: number): string {
  return Number.isInteger(x) ? String(x) : String(Number(x.toFixed(4)));
}

// The axes are laid out as a table, one row per axis, so that b1 as it is,
// b1 as it could be, and b1 as it is being typed all sit on one line. Every
// column is a fixed width, in pixels, so the headings stand over what they
// name however many indices the mode takes.
const LABEL_WIDTH = 32;
const CELL_WIDTH = 72;
const NEARBY_CELL_WIDTH = 52;
const ANGLE_WIDTH = 52;
// Wide enough for a negative index with four decimals, which is what an axis
// that cannot be reduced to whole indices is written back as. A number field
// spends about 17px of that on its stepper arrows.
const INPUT_WIDTH = 116;
const CELL_GAP = 8;

// Between the three sections, which want telling apart at a glance rather
// than reading as one long row of numbers.
const SECTION_GAP = 36;

// The nearby section carries its index limit in the heading, so it is at
// least wide enough for that.
const NEARBY_MIN_WIDTH = 250;
const MAX_INDEX_WIDTH = 104;

function groupWidth(count: number, cell: number): number {
  return count * cell + (count - 1) * CELL_GAP;
}

// A number written into the DOM as the view turns, rather than rendered.
function Cell({
  width,
  dim,
  innerRef,
}: {
  width: number;
  dim?: boolean;
  innerRef: (node: HTMLSpanElement | null) => void;
}) {
  return (
    <span
      ref={innerRef}
      style={{
        // Inline-block, or the width is ignored and the columns shift about
        // as the numbers change width.
        display: "inline-block",
        width,
        textAlign: "right",
        fontFamily: "monospace",
        fontSize: 13,
        opacity: dim ? 0.6 : 1,
      }}
    />
  );
}

export interface ProjectionAxesControlProps {
  geometry: PrimGeometryData | null;

  // Where the view publishes the axes it is looking along.
  link: CameraOrientationLink;

  // Hand new axes to the view. A new object each time, so that the view aims
  // again even at axes it has been given before.
  onApply: (axes: ViewAxes) => void;
}

export function ProjectionAxesControl({
  geometry,
  link,
  onApply,
}: ProjectionAxesControlProps) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<ViewAxesMode>("cart");
  const [order, setOrder] = useState<ViewAxesOrder>("b1, b2");
  const [input, setInput] = useState<AxesInput>(emptyInput);
  const [error, setError] = useState<string | null>(null);
  const [maxIndexText, setMaxIndexText] = useState(String(MAX_INDEX_DEFAULT));
  const [angleText, setAngleText] = useState(String(ROTATION_ANGLE_DEFAULT));

  const size = modeSize(mode);
  const priority = VIEW_AXES_ORDERS[order];

  // The table's columns, which are as wide as the mode makes them.
  const currentWidth = groupWidth(size, CELL_WIDTH);
  const nearbyWidth = Math.max(
    groupWidth(size, NEARBY_CELL_WIDTH) + CELL_GAP + ANGLE_WIDTH,
    NEARBY_MIN_WIDTH,
  );
  const newWidth = groupWidth(size, INPUT_WIDTH);

  // How large an index the nearby axes may have. Held as text so the field
  // can be cleared and retyped, and read as a number within the limits.
  const maxIndex = useMemo(() => {
    const parsed = Number(maxIndexText);
    if (maxIndexText.trim() === "" || !Number.isFinite(parsed)) {
      return MAX_INDEX_DEFAULT;
    }
    return Math.max(MAX_INDEX_MIN, Math.min(Math.round(parsed), MAX_INDEX_LIMIT));
  }, [maxIndexText]);

  // How far one step of the rotate buttons turns the view.
  const angle = useMemo(() => {
    const parsed = Number(angleText);
    return angleText.trim() === "" || !Number.isFinite(parsed)
      ? ROTATION_ANGLE_DEFAULT
      : parsed;
  }, [angleText]);

  // The lattice, as the column vector matrix and its inverse: what carries a
  // direction between fractional or Miller-Bravais indices and Cartesian
  // coordinates.
  const {L, L_inv} = useMemo(() => {
    if (!geometry) {
      return {L: null, L_inv: null};
    }
    const matrix = latticeMatrix(geometry.lattice_vectors);
    return {L: matrix, L_inv: invert(matrix)};
  }, [geometry]);

  // Every direction with whole indices the nearby axes may be chosen from.
  // Worked out once per lattice, mode, and index limit, rather than on every
  // frame of a drag: the search itself is then only a dot product each.
  const candidates = useMemo(
    () => (L === null ? [] : integerDirections(mode, L, maxIndex)),
    [L, mode, maxIndex],
  );

  // -- The current and nearby axes --
  //
  // Written straight into the DOM as the view turns, rather than held in
  // state: the view draws a frame for every step of a drag, and putting a
  // couple of dozen numbers through react on each of them would re-render the
  // whole view with them. One cell per index, filled in by the subscriber
  // below.
  const currentRefs = useRef<(HTMLSpanElement | null)[][]>([[], [], []]);
  const nearbyRefs = useRef<(HTMLSpanElement | null)[][]>([[], [], []]);
  const angleRefs = useRef<(HTMLSpanElement | null)[]>([null, null, null]);

  useEffect(() => {
    if (!expanded || L_inv === null) {
      return;
    }
    const draw = (quaternion: THREE.Quaternion) => {
      const axes = viewAxesFromCamera(quaternion);
      for (const [row, axis] of [axes.b1, axes.b2, axes.b3].entries()) {
        const shown = scaleToIntIfPossible(fromCartesian(axis, mode, L_inv));
        for (let i = 0; i < shown.length; i++) {
          const cell = currentRefs.current[row][i];
          if (cell) {
            cell.textContent = shown[i].toFixed(3);
          }
        }

        // The nearest direction with whole indices, per axis and on its own,
        // so that all three read as directions in the crystal. Snapping uses
        // only the two the order names, and squares up the rest.
        const nearest = nearestIntegerDirection(axis, candidates);
        for (let i = 0; i < size; i++) {
          const cell = nearbyRefs.current[row][i];
          if (cell) {
            cell.textContent = nearest ? String(nearest.indices[i]) : "";
          }
        }
        const angle = angleRefs.current[row];
        if (angle) {
          angle.textContent = nearest ? `${nearest.angle.toFixed(1)}°` : "";
        }
      }
    };
    return subscribeToCameraOrientation(link, draw);
  }, [expanded, link, mode, size, L_inv, candidates]);

  // -- The axes to set --
  //
  // Started from the axes the view is looking along now, so that the input is
  // a valid set to begin with and pressing Update view without editing leaves
  // the view where it is. Refilled whenever which axes are being set, or the
  // coordinates they are given in, changes.
  const fill = (axes: ViewAxes) => {
    if (L_inv === null) {
      return;
    }
    const byAxis = [axes.b1, axes.b2, axes.b3];
    setInput((previous) => {
      const rows = previous[mode].map((row) => [...row]);
      for (const axis of [priority[0], priority[1]]) {
        const shown = scaleToIntIfPossible(
          fromCartesian(byAxis[axis - 1], mode, L_inv),
        );
        rows[axis - 1] = shown.map(formatInput);
      }
      return {...previous, [mode]: rows};
    });
  };

  useEffect(() => {
    if (!expanded) {
      return;
    }
    fill(viewAxesFromCamera(link.quaternion));
    setError(null);
  }, [expanded, mode, order, geometry, link]);

  // The same, from indices already worked out rather than from axes.
  const fillIndices = (byAxis: [number, number[]][]) => {
    setInput((previous) => {
      const rows = previous[mode].map((row) => [...row]);
      for (const [axis, indices] of byAxis) {
        rows[axis - 1] = indices.map(formatInput);
      }
      return {...previous, [mode]: rows};
    });
  };

  const setComponent = (axis: number, index: number, value: string) => {
    setInput((previous) => {
      const rows = previous[mode].map((row) => [...row]);
      rows[axis - 1][index] = value;
      return {...previous, [mode]: rows};
    });
  };

  // Turn the view a step about one of its own axes.
  //
  // Fine control the mouse does not give: having found a zone axis by
  // orbiting, turning about b3 brings b1 and b2 to where they read well
  // without disturbing the zone axis. Always from the axes the camera has now,
  // so a step is a step from what is on screen. The typed axes are left alone.
  const rotate = (about: number, sign: number) => {
    setError(null);
    onApply(rotateViewAxes(viewAxesFromCamera(link.quaternion), about, sign * angle));
  };

  // Take the two axes the order names to the nearest directions with whole
  // indices, and build the view axes from those.
  //
  // Only those two: the second is made orthogonal to the first and the third
  // completes them, as they are for typed input, so the view ends up looking
  // exactly along the first and as near as it can be to the second. The other
  // rows of the nearby axes are what each axis is closest to on its own,
  // which is worth reading but is not a set of axes.
  const snap = () => {
    if (L === null) {
      return;
    }
    const axes = viewAxesFromCamera(link.quaternion);
    const byAxis = [axes.b1, axes.b2, axes.b3];

    const first = nearestIntegerDirection(byAxis[priority[0] - 1], candidates);
    if (first === null) {
      setError(`No direction with indices up to ${maxIndex} to snap to.`);
      return;
    }
    const second = nearestIntegerDirection(
      byAxis[priority[1] - 1],
      candidates,
      first.direction,
    );
    if (second === null) {
      setError(`No direction with indices up to ${maxIndex} to snap to.`);
      return;
    }

    const result = makeViewAxes(first.direction, second.direction, order);
    if (result.axes === null) {
      setError(result.error);
      return;
    }

    setError(null);
    onApply(result.axes);
    fillIndices([
      [priority[0], first.indices],
      [priority[1], second.indices],
    ]);
  };

  const apply = () => {
    if (L === null) {
      return;
    }
    const read = (axis: number): number[] | null => {
      const values = input[mode][axis - 1].slice(0, size).map(Number);
      return values.some((x) => !Number.isFinite(x)) ? null : values;
    };

    const first = read(priority[0]);
    const second = read(priority[1]);
    if (first === null || second === null) {
      setError("Axes must be given as numbers.");
      return;
    }

    const result = makeViewAxes(
      toCartesian(first, mode, L),
      toCartesian(second, mode, L),
      order,
    );
    if (result.axes === null) {
      setError(result.error);
      return;
    }

    setError(null);
    onApply(result.axes);
    // The axes that were asked for are not quite the axes that result: the
    // second was made orthogonal to the first. Show what was actually done.
    fill(result.axes);
  };

  return (
    <Accordion
      expanded={expanded}
      onChange={(_event, isExpanded) => setExpanded(isExpanded)}
      disableGutters={true}
      sx={{marginBottom: 2}}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon/>}>
        <Typography>Projection axes</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Box
          sx={{display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap"}}
        >
          <FormControl sx={{minWidth: 180}} size="small">
            <InputLabel id="prim-axes-mode-label">Mode</InputLabel>
            <Select
              labelId="prim-axes-mode-label"
              label="Mode"
              value={mode}
              onChange={(event: SelectChangeEvent<string>) =>
                setMode(event.target.value as ViewAxesMode)
              }
            >
              {(Object.keys(VIEW_AXES_MODE_LABELS) as ViewAxesMode[]).map((key) => (
                <MenuItem key={key} value={key}>
                  {VIEW_AXES_MODE_LABELS[key]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl sx={{minWidth: 150}} size="small">
            <InputLabel id="prim-axes-order-label">Axes to set</InputLabel>
            <Select
              labelId="prim-axes-order-label"
              label="Axes to set"
              value={order}
              onChange={(event: SelectChangeEvent<string>) =>
                setOrder(event.target.value as ViewAxesOrder)
              }
            >
              {(Object.keys(VIEW_AXES_ORDERS) as ViewAxesOrder[]).map((key) => (
                <MenuItem key={key} value={key}>
                  {key}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

        </Box>

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{display: "block", marginTop: 1}}
        >
          {ORDER_HELP}
        </Typography>

        {error && (
          <Alert severity="warning" sx={{marginTop: 1}}>
            {error}
          </Alert>
        )}

        {/* One row per axis, so that each is read across: where it points now,
            the nearest direction with whole indices and how far off that is,
            and the box it is typed into. Scrolls sideways rather than
            wrapping, which would break the rows apart. */}
        {/* `overflow-x` other than visible makes the cross axis clip too, and
            the floating label of the field in the heading stands above it, so
            the scrolling box is given room for it. */}
        <Box sx={{marginTop: 2, paddingTop: "10px", overflowX: "auto"}}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: `${SECTION_GAP}px`,
              minWidth: "fit-content",
              marginBottom: 1,
            }}
          >
            <Box sx={{width: LABEL_WIDTH}}/>
            <Typography variant="subtitle2" sx={{width: currentWidth}}>
              Current axes
            </Typography>
            <Box
              sx={{
                width: nearbyWidth,
                display: "flex",
                alignItems: "center",
                gap: 1,
              }}
            >
              <Typography variant="subtitle2">Nearby axes</Typography>
              <TextField
                label="Max index"
                type="number"
                size="small"
                value={maxIndexText}
                onChange={(event) => setMaxIndexText(event.target.value)}
                inputProps={{min: MAX_INDEX_MIN, max: MAX_INDEX_LIMIT, step: 1}}
                sx={{width: MAX_INDEX_WIDTH}}
              />
            </Box>
            <Typography variant="subtitle2" sx={{width: newWidth}}>
              New axes
            </Typography>
          </Box>

          {[1, 2, 3].map((axis) => {
            const isSet = axis === priority[0] || axis === priority[1];
            return (
              <Box
                key={axis}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: `${SECTION_GAP}px`,
                  minWidth: "fit-content",
                  // Room for the input fields, so the rows are evenly spaced
                  // whether or not this one has any.
                  height: 52,
                }}
              >
                <Typography
                  variant="body2"
                  sx={{width: LABEL_WIDTH, fontWeight: 600}}
                >
                  {`b${axis}`}
                </Typography>

                <Box sx={{display: "flex", gap: `${CELL_GAP}px`, width: currentWidth}}>
                  {Array.from({length: size}, (_unused, i) => (
                    <Cell
                      key={i}
                      width={CELL_WIDTH}
                      innerRef={(node) => {
                        currentRefs.current[axis - 1][i] = node;
                      }}
                    />
                  ))}
                </Box>

                <Box sx={{display: "flex", gap: `${CELL_GAP}px`, width: nearbyWidth}}>
                  {Array.from({length: size}, (_unused, i) => (
                    <Cell
                      key={i}
                      width={NEARBY_CELL_WIDTH}
                      innerRef={(node) => {
                        nearbyRefs.current[axis - 1][i] = node;
                      }}
                    />
                  ))}
                  <Cell
                    width={ANGLE_WIDTH}
                    dim={true}
                    innerRef={(node) => {
                      angleRefs.current[axis - 1] = node;
                    }}
                  />
                </Box>

                <Box sx={{display: "flex", gap: `${CELL_GAP}px`, width: newWidth}}>
                  {isSet ? (
                    Array.from({length: size}, (_unused, i) => (
                      <TextField
                        key={i}
                        label={`b${axis}${i + 1}`}
                        type="number"
                        size="small"
                        value={input[mode][axis - 1][i] ?? "0"}
                        onChange={(event) =>
                          setComponent(axis, i, event.target.value)
                        }
                        inputProps={{step: mode === "cart" ? 0.1 : 1}}
                        sx={{width: INPUT_WIDTH}}
                      />
                    ))
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      set by the other two
                    </Typography>
                  )}
                </Box>
              </Box>
            );
          })}

          {/* Each button under the section it acts on, and both in the same
              style: neither is the lesser way to set the view. */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: `${SECTION_GAP}px`,
              minWidth: "fit-content",
              marginTop: 1,
            }}
          >
            <Box sx={{width: LABEL_WIDTH + SECTION_GAP + currentWidth}}/>
            <Box sx={{width: nearbyWidth}}>
              <Button
                variant="contained"
                onClick={snap}
                disabled={geometry === null || L === null}
              >
                Snap view
              </Button>
            </Box>
            <Box sx={{width: newWidth}}>
              <Button
                variant="contained"
                onClick={apply}
                disabled={geometry === null || L_inv === null}
              >
                Update view
              </Button>
            </Box>
          </Box>
        </Box>

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{display: "block", marginTop: 1}}
        >
          Nearby axes are the nearest direction with whole indices to each axis
          on its own, and how far away it is. Snapping sets the two axes named
          above and squares up the third.
        </Typography>

        {/* Turning the view a step at a time, about its own axes. */}
        <Box
          sx={{
            display: "flex",
            gap: 2,
            alignItems: "center",
            marginTop: 2,
            flexWrap: "wrap",
          }}
        >
          <Typography variant="subtitle2">Rotate</Typography>
          <TextField
            label="Angle (°)"
            type="number"
            size="small"
            value={angleText}
            onChange={(event) => setAngleText(event.target.value)}
            inputProps={{step: 1}}
            sx={{width: 110}}
          />
          {[1, 2, 3].map((about) => (
            <Box
              key={about}
              sx={{display: "flex", alignItems: "center", gap: 0.5}}
            >
              <Typography variant="body2" sx={{fontWeight: 600, width: 24}}>
                {`b${about}`}
              </Typography>
              {[-1, 1].map((sign) => (
                <Button
                  key={sign}
                  variant="outlined"
                  size="small"
                  onClick={() => rotate(about, sign)}
                  disabled={geometry === null}
                  sx={{minWidth: 36, paddingX: 0}}
                >
                  {sign < 0 ? "−" : "+"}
                </Button>
              ))}
            </Box>
          ))}
          <Typography variant="caption" color="text.secondary">
            Right-handed about the axis named, which stays where it is: about
            b3, the view turns in the plane of the screen.
          </Typography>
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}

export default ProjectionAxesControl;
