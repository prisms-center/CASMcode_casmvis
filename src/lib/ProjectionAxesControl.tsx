// Aiming a 3-D view along given crystallographic directions.
//
// The react counterpart of the Bokeh prim view's "Projection Axes" tab. Two of
// the three view axes are typed in, in fractional, Cartesian, or
// Miller-Bravais coordinates, and the view turns to face them; the axes it is
// currently looking along are shown beside the input, in the same coordinates,
// along with the nearest directions with whole indices, which the view can be
// snapped to.
//
// Fractions of which cell is a choice: the prim, the unit cell, or the
// supercell, the same three the hover readout gives a site's coordinate in.
// The prim is the crystal's own and never moves; the other two are the cell
// as it is drawn, and turn as operations are applied.
//
// The mouse turns the view, but not finely: the rotate buttons step it about
// its own axes, as that view's do, which is how a zone axis found by orbiting
// is brought upright without being lost.

import {useEffect, useMemo, useRef, useState} from "react";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import * as THREE from "three";

import {
  CameraOrientationLink,
  subscribeToCameraOrientation,
  viewAxesFromCamera,
} from "./PrimStructureView";
import {PrimGeometryData} from "./primGeometry";
import type {ProjectionAxesSettings} from "./primViewState";
import {
  MAX_INDEX_DEFAULT,
  MAX_INDEX_LIMIT,
  MAX_INDEX_MIN,
  ROTATION_ANGLE_DEFAULT,
  VIEW_AXES_MODE_CELL,
  VIEW_AXES_MODE_LABELS,
  VIEW_AXES_ORDERS,
  Matrix3,
  ViewAxes,
  ViewAxesCell,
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

// What the cell a fractional mode names is, in the words the hover readout
// gives a site's three coordinates in.
const MODE_HELP =
  "Fractions of the prim cell, the unit cell, or the supercell. The prim's " +
  "are the crystal's own axes and stay where they are; the other two are the " +
  "cell as it is drawn, which turns as operations are applied.";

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
  return {
    frac_prim: rows(3),
    frac_unit: rows(3),
    frac_supercell: rows(3),
    cart: rows(3),
    miller_bravais: rows(4),
  };
}

// A cell's lattice vectors, as rows in Cartesian coordinates, read as the
// column vector matrix and its inverse. Null for a cell that is not known yet,
// or one whose vectors are flat -- a supercell being typed passes through
// matrices that name no cell at all.
interface CellLattice {
  L: Matrix3 | null;
  L_inv: Matrix3 | null;
}

function cellLattice(vectors: number[][] | undefined): CellLattice {
  if (!vectors || vectors.length !== 3) {
    return {L: null, L_inv: null};
  }
  const matrix = latticeMatrix(vectors);
  return {L: matrix, L_inv: invert(matrix)};
}

function formatInput(x: number): string {
  return Number.isInteger(x) ? String(x) : String(Number(x.toFixed(4)));
}

// Widths in pixels, chosen to fit four indices across a rail: an axis is a
// row of cells, and the rows line up under one another within a section.
const LABEL_WIDTH = 26;
const CELL_WIDTH = 62;
// A step down with the rest of the interface; still the largest of the small
// sizes, since these are the numbers being read.
const CELL_FONT_SIZE = 12;
const NEARBY_CELL_WIDTH = 40;
const ANGLE_WIDTH = 44;
// The width of a field of the axes to set: a cell's, so that four of them fit
// across the rail on one line, and an index is typed directly under the one it
// is read from in the sections above.
const INPUT_WIDTH = CELL_WIDTH;
const CELL_GAP = 6;
const MAX_INDEX_WIDTH = 100;

// How much room is kept for a complaint about the axes typed in. Two lines of
// caption, which is what the longest of them takes across the rail; it is kept
// whether or not there is one, so that the rail does not change height for a
// message. See where it is drawn.
const ERROR_HEIGHT = 37;

// What that width costs a field. A negative index with four decimals -- what
// an axis that cannot be reduced to whole indices is written back as -- has to
// fit within it, which at the size a field is given by default it does not:
// the text is at the size of a cell above, the padding is tighter, and the
// stepper arrows, which are worth less here than the room they take, are gone.
// The arrow keys still step the value.
const INPUT_SX = {
  width: INPUT_WIDTH,
  "& .MuiOutlinedInput-input": {
    fontSize: CELL_FONT_SIZE,
    paddingLeft: "4px",
    paddingRight: "4px",
    "&::-webkit-outer-spin-button, &::-webkit-inner-spin-button": {
      WebkitAppearance: "none",
      margin: 0,
    },
    MozAppearance: "textfield",
  },
};

// One titled block of the control, with an optional widget in its heading.
function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 0.5,
        // Room above for the floating label of a field in the heading.
        marginTop: 2.5,
      }}
    >
      <Box sx={{display: "flex", alignItems: "center", gap: 1, marginBottom: 0.5}}>
        <Typography variant="subtitle2">{title}</Typography>
        {action}
      </Box>
      {children}
    </Box>
  );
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
        fontSize: CELL_FONT_SIZE,
        opacity: dim ? 0.6 : 1,
      }}
    />
  );
}

export interface ProjectionAxesControlProps {
  geometry: PrimGeometryData | null;

  // U = P T and S = U m, the unit cell and supercell of the settings, each as
  // rows in Cartesian coordinates -- the same form `geometry.lattice_vectors`
  // takes, and the same vectors the cells are drawn from. What the fractional
  // modes are fractions of, alongside the prim's own P.
  //
  // These are the cells as they stand now: an applied operation replaces the
  // transformation matrix with the image supercell's, so they turn with the
  // crystal where P does not, and a direction typed in them is a direction in
  // the cell on screen. Undefined until the supercell has been fetched, or
  // while a matrix that names no supercell is being typed, and the modes that
  // want them cannot be chosen until they arrive.
  unitCellVectors?: number[][];
  superlatticeVectors?: number[][];

  // Whether the control can be seen. It is kept mounted while it cannot --
  // so that a typed but unapplied set of axes survives a look at something
  // else -- but there is no point following the camera into a hidden readout.
  visible?: boolean;

  // Where the view publishes the axes it is looking along.
  link: CameraOrientationLink;

  // Hand new axes to the view. A new object each time, so that the view aims
  // again even at axes it has been given before.
  onApply: (axes: ViewAxes) => void;

  // How this panel is set: reported whenever it changes, so that the settings
  // text can carry it, and taken back whenever a *different object* arrives --
  // the same rule `viewAxes` follows in the view. Fields it does not name are
  // left as they are.
  settings?: ProjectionAxesSettings;
  onSettingsChange?: (settings: ProjectionAxesSettings) => void;
}

export function ProjectionAxesControl({
  geometry,
  unitCellVectors,
  superlatticeVectors,
  visible = true,
  link,
  onApply,
  settings,
  onSettingsChange,
}: ProjectionAxesControlProps) {
  const [mode, setMode] = useState<ViewAxesMode>("cart");
  const [order, setOrder] = useState<ViewAxesOrder>("b1, b2");
  const [input, setInput] = useState<AxesInput>(emptyInput);
  const [error, setError] = useState<string | null>(null);
  const [maxIndexText, setMaxIndexText] = useState(String(MAX_INDEX_DEFAULT));
  const [angleText, setAngleText] = useState(String(ROTATION_ANGLE_DEFAULT));

  const size = modeSize(mode);
  const priority = VIEW_AXES_ORDERS[order];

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

  // -- The panel's own settings --
  //
  // Reported as the applied values rather than as what is typed: `maxIndexText`
  // passes through "" and "1" on the way to "12", and none of those is what the
  // panel is set to.
  useEffect(() => {
    onSettingsChange?.({mode, order, max_index: maxIndex, angle});
  }, [mode, order, maxIndex, angle, onSettingsChange]);

  // Taken back on a *new* `settings` object, which is how a paste asks for it;
  // rendering again with the same one changes nothing, so what is being typed
  // here is not overwritten by the page reporting the panel back to itself.
  useEffect(() => {
    if (settings === undefined) {
      return;
    }
    if (settings.mode !== undefined) {
      setMode(settings.mode);
    }
    if (settings.order !== undefined) {
      setOrder(settings.order);
    }
    if (settings.max_index !== undefined) {
      setMaxIndexText(String(settings.max_index));
    }
    if (settings.angle !== undefined) {
      setAngleText(String(settings.angle));
    }
  }, [settings]);

  // The cells a direction can be given in, each as the column vector matrix
  // and its inverse: what carries a direction between fractional or
  // Miller-Bravais indices and Cartesian coordinates.
  //
  // One memo each rather than one for the three together, so that a supercell
  // that arrives or is retyped leaves the prim's matrices as the objects they
  // were. They are what the effects below watch, and refilling the fields is
  // what a change to them means: a cell the reading does not use has no
  // business emptying what is half typed into another one.
  const primCell = useMemo(() => cellLattice(geometry?.lattice_vectors), [geometry]);
  const unitCell = useMemo(() => cellLattice(unitCellVectors), [unitCellVectors]);
  const superCell = useMemo(
    () => cellLattice(superlatticeVectors),
    [superlatticeVectors],
  );
  const cells: Record<ViewAxesCell, CellLattice> = {
    prim: primCell,
    unit: unitCell,
    supercell: superCell,
  };

  // The one the mode is read against. Only the fractional modes differ here;
  // Cartesian needs no lattice and Miller-Bravais indices are the prim's.
  const {L, L_inv} = cells[VIEW_AXES_MODE_CELL[mode]];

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
    if (!visible) {
      return;
    }
    if (L_inv === null) {
      // No cell to read the axes against: one still being fetched, or a
      // transformation matrix that names none. Blanked rather than left as
      // they were, which would stand the last cell's numbers under the name
      // of a different one.
      for (const row of [0, 1, 2]) {
        for (const cell of [
          ...currentRefs.current[row],
          ...nearbyRefs.current[row],
          angleRefs.current[row],
        ]) {
          if (cell) {
            cell.textContent = "";
          }
        }
      }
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
  }, [visible, link, mode, size, L_inv, candidates]);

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
    if (!visible) {
      return;
    }
    fill(viewAxesFromCamera(link.quaternion));
    setError(null);
    // `L_inv` rather than `geometry`: the cell the numbers are fractions of is
    // what they are read against, and a supercell that has been retyped or
    // turned by an applied operation makes what stands in the fields a
    // reading in a cell that is no longer there.
  }, [visible, mode, order, L_inv, link]);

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
    <>
      <Box sx={{display: "flex", flexDirection: "column", gap: 2}}>
        <FormControl size="small" fullWidth={true}>
          <InputLabel id="prim-axes-mode-label">Mode</InputLabel>
          <Select
            labelId="prim-axes-mode-label"
            label="Mode"
            value={mode}
            onChange={(event: SelectChangeEvent<string>) =>
              setMode(event.target.value as ViewAxesMode)
            }
          >
            {/* A mode whose cell has not arrived cannot be chosen: with no
                lattice to read against there is nothing to show in it. */}
            {(Object.keys(VIEW_AXES_MODE_LABELS) as ViewAxesMode[]).map((key) => (
              <MenuItem
                key={key}
                value={key}
                disabled={cells[VIEW_AXES_MODE_CELL[key]].L === null}
              >
                {VIEW_AXES_MODE_LABELS[key]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" fullWidth={true}>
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
        {MODE_HELP}
      </Typography>

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{display: "block", marginTop: 1}}
      >
        {ORDER_HELP}
      </Typography>

      {/* Room for a complaint about what was typed, kept whether or not there
          is one: the rail changes height when a panel is opened or closed and
          at no other time, and a warning that came and went would move the
          readouts under it. */}
      <Box sx={{height: ERROR_HEIGHT, overflowY: "auto", marginTop: 1}}>
        <Typography
          variant="caption"
          color="warning.main"
          sx={{display: "block"}}
        >
          {error ?? ""}
        </Typography>
      </Box>

      {/* The three sections stack down the rail rather than sitting side by
          side: one axis per row within each, so b1, b2, b3 still line up
          under one another, but the rail is too narrow to put where an axis
          points, where it could point, and what is typed for it on one line. */}
      <Section title="Current axes">
        {[1, 2, 3].map((axis) => (
          <Box key={axis} sx={{display: "flex", alignItems: "center", gap: `${CELL_GAP}px`}}>
            <Typography variant="body2" sx={{width: LABEL_WIDTH, fontWeight: 600}}>
              {`b${axis}`}
            </Typography>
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
        ))}
      </Section>

      <Section
        title="Nearby axes"
        action={
          <TextField
            label="Max index"
            type="number"
            size="small"
            value={maxIndexText}
            onChange={(event) => setMaxIndexText(event.target.value)}
            inputProps={{min: MAX_INDEX_MIN, max: MAX_INDEX_LIMIT, step: 1}}
            sx={{width: MAX_INDEX_WIDTH}}
          />
        }
      >
        {[1, 2, 3].map((axis) => (
          <Box key={axis} sx={{display: "flex", alignItems: "center", gap: `${CELL_GAP}px`}}>
            <Typography variant="body2" sx={{width: LABEL_WIDTH, fontWeight: 600}}>
              {`b${axis}`}
            </Typography>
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
        ))}
        <Button
          variant="contained"
          onClick={snap}
          disabled={geometry === null || L === null}
          sx={{marginTop: 1, alignSelf: "flex-start"}}
        >
          Snap view
        </Button>
        <Typography variant="caption" color="text.secondary">
          The nearest direction with whole indices to each axis on its own, and
          how far away it is. Snapping sets the two axes named above and
          squares up the third.
        </Typography>
      </Section>

      <Section title="New axes">
        {[priority[0], priority[1]].map((axis) => (
          <Box
            key={axis}
            sx={{display: "flex", gap: `${CELL_GAP}px`, alignItems: "center"}}
          >
            <Typography variant="body2" sx={{width: LABEL_WIDTH, fontWeight: 600}}>
              {`b${axis}`}
            </Typography>
            {/* All of an axis on one line, in the columns it is read in
                above; see INPUT_SX for what the fields give up to fit. */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: `repeat(${size}, ${INPUT_WIDTH}px)`,
                gap: `${CELL_GAP}px`,
              }}
            >
              {Array.from({length: size}, (_unused, i) => (
                <TextField
                  key={i}
                  label={`b${axis}${i + 1}`}
                  type="number"
                  size="small"
                  value={input[mode][axis - 1][i] ?? "0"}
                  onChange={(event) => setComponent(axis, i, event.target.value)}
                  inputProps={{step: mode === "cart" ? 0.1 : 1}}
                  sx={INPUT_SX}
                />
              ))}
            </Box>
          </Box>
        ))}
        <Button
          variant="contained"
          onClick={apply}
          disabled={geometry === null || L_inv === null}
          sx={{marginTop: 1, alignSelf: "flex-start"}}
        >
          Update view
        </Button>
      </Section>

      {/* Turning the view a step at a time, about its own axes. */}
      <Section title="Rotate">
        <TextField
          label="Angle (°)"
          type="number"
          size="small"
          value={angleText}
          onChange={(event) => setAngleText(event.target.value)}
          inputProps={{step: 1}}
          sx={{width: 110, marginBottom: 1}}
        />
        {/* All three on one line below the angle, rather than the first of
            them stranded beside it. */}
        <Box sx={{display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap"}}>
          {[1, 2, 3].map((about) => (
            <Box key={about} sx={{display: "flex", alignItems: "center", gap: 0.5}}>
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
                  sx={{minWidth: 34, paddingX: 0}}
                >
                  {sign < 0 ? "−" : "+"}
                </Button>
              ))}
            </Box>
          ))}
        </Box>
        <Typography variant="caption" color="text.secondary">
          Right-handed about the axis named, which stays where it is: about b3,
          the view turns in the plane of the screen.
        </Typography>
      </Section>
    </>
  );
}

export default ProjectionAxesControl;
