// What the Projection axes section says on its header: the directions the view
// is looking along now, as whole indices.
//
// This is the live camera direction, not the axes last typed in, so it is
// written into the DOM as the view turns rather than rendered -- the same
// trick, and for the same reason, as `Cell` in `ProjectionAxesControl.tsx`. A
// drag draws a frame for every step, and a header value passed down as a react
// prop would re-render the page, and with it the view, on each of them.
//
// It works here because a section's value is a node and not a string: this
// component mounts one span, subscribes to the camera itself, and never asks
// the page to render again.

import {useEffect, useMemo, useRef} from "react";

import {
  CameraOrientationLink,
  subscribeToCameraOrientation,
  viewAxesFromCamera,
} from "./PrimStructureView";
import {
  VIEW_AXES_MODE_CELL,
  ViewAxesCell,
  ViewAxesMode,
  integerDirections,
  latticeMatrix,
  nearestIntegerDirection,
} from "./viewAxes";

// Below this the camera is looking straight down the direction, and the
// heading is exact rather than near. The section reads its angles to one
// decimal, so this is the same "0.0°" it shows.
const EXACT_DEGREES = 0.05;

export interface ProjectionAxesValueProps {
  link: CameraOrientationLink;

  // Which coordinates the indices are given in, as the section last reported.
  mode: ViewAxesMode;
  maxIndex: number;

  // The lattice those coordinates are fractions of, by its rows, or null while
  // there is none to read them against.
  latticeVectors: number[][] | null;
}

export function ProjectionAxesValue({
  link,
  mode,
  maxIndex,
  latticeVectors,
}: ProjectionAxesValueProps) {
  const span = useRef<HTMLSpanElement | null>(null);

  // Keyed off the numbers rather than the array, which the page builds afresh
  // on renders that have not touched the lattice at all -- and rebuilding the
  // candidate set resubscribes the camera.
  const latticeKey = latticeVectors === null ? "" : JSON.stringify(latticeVectors);

  const candidates = useMemo(() => {
    if (latticeVectors === null) {
      return null;
    }
    const L = latticeMatrix(latticeVectors);
    return L === null ? null : integerDirections(mode, L, maxIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latticeKey, mode, maxIndex]);

  useEffect(() => {
    const node = span.current;
    if (node === null) {
      return;
    }
    if (candidates === null) {
      // No cell to read the axes against. Blanked rather than left as it was,
      // which would stand the last cell's numbers under the name of another.
      node.textContent = "";
      return;
    }
    const draw = (quaternion: Parameters<Parameters<typeof subscribeToCameraOrientation>[1]>[0]) => {
      const current = span.current;
      if (current === null) {
        return;
      }
      const axes = viewAxesFromCamera(quaternion);
      const read = [axes.b1, axes.b2, axes.b3].map((axis) => {
        const nearest = nearestIntegerDirection(axis, candidates);
        if (nearest === null) {
          return "?";
        }
        const indices = nearest.indices.map(formatIndex).join("");
        return nearest.angle < EXACT_DEGREES ? indices : `~${indices}`;
      });
      current.textContent = `${read.join(", ")} ${cellPhrase(mode)}`;
    };
    return subscribeToCameraOrientation(link, draw);
  }, [link, mode, candidates]);

  return <span ref={span}/>;
}

// A negative index carries an overbar rather than a minus sign. The header is
// one run of text, so `1-10` could be read as three indices or as two; the
// overbar is what keeps `11̅0` unambiguous, and it is how the index is written
// in the crystallography anyway. The mark adds no advance width, so the run
// stays as wide as the digits alone.
function formatIndex(index: number): string {
  return index < 0 ? `${-index}̅` : String(index);
}

// What each cell is called on a header. The short forms the legend uses for
// the same three lattices -- `a, b, c - prim`, `a', b', c' - unit`,
// `A, B, C - super` -- so the header and the legend name a cell alike.
const CELL_WORDING: Record<ViewAxesCell, string> = {
  prim: "prim",
  unit: "unit",
  supercell: "super",
};

// Which coordinates the numbers are in. Cartesian is named without an "of":
// it is the one mode that reads against no lattice, so there is no cell for
// the indices to belong to.
function cellPhrase(mode: ViewAxesMode): string {
  return mode === "cart"
    ? "cart"
    : `of ${CELL_WORDING[VIEW_AXES_MODE_CELL[mode]]}`;
}

export default ProjectionAxesValue;
