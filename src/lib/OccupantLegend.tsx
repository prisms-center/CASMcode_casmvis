// The legend in the corner of the view: one marker and one name per occupant
// that is drawn.
//
// One component rather than a copy per page, for the reason `MarkersSettings`
// is one: what a legend row looks like is a property of the drawing and not of
// the viewer above it, and the two copies the markers section replaced had
// already drifted apart. What differs between the viewers is only which rows
// there are, which is `drawnOccupants.ts`, and each page hands over the rows
// it holds.
//
// It is drawn *on* the view and not beside it, which is what makes it a key:
// a marker in the legend and the atom it explains have to be seen at once, and
// a strip under the drawing is a place the eye has to travel to. So it takes
// the same ground the hover card does -- `tipGround`, `tipBorder`, `tipText`,
// which name their own ink because what they are drawn over is the scene and
// not any MUI surface -- and the same near-opacity, since what it covers is
// atoms.
//
// Bottom left. The gizmo and the a, b, c dials stand along the bottom right
// (see `LatticeAxesDial`), so that corner is spoken for; the top of the view
// is where the hover card appears over an atom near the top. It is 16px in
// from both edges, as the design canvas draws it.
//
// `pointerEvents: none` throughout: the view is dragged to rotate and scrolled
// to zoom, and a box that swallowed either would be a dead patch in the middle
// of the control.

import type {LegendEntry} from "./drawnOccupants.ts";
import {usePrimChrome} from "./primViewChrome";

// How far in from the corner of the view, in pixels.
const INSET = 16;

// The marker: a filled disc at the size a legend dot is read at, which is not
// the size the atom is drawn at. A legend that scaled its dots with the marker
// slider would empty itself exactly when the sliders are used to empty the
// drawing, and the one thing still worth reading then is what the missing
// markers were.
const DOT_SIZE = 10;

export interface OccupantLegendProps {
  // The rows, in the order they are to be read. Nothing is drawn for an empty
  // list: a legend explaining nothing is a box in the way of the drawing.
  occupants: LegendEntry[];
}

export function OccupantLegend({occupants}: OccupantLegendProps) {
  const chrome = usePrimChrome();

  if (occupants.length === 0) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        left: INSET,
        bottom: INSET,
        display: "flex",
        flexDirection: "column",
        gap: 7,
        background: chrome.tipGround,
        border: `1px solid ${chrome.tipBorder}`,
        borderRadius: 6,
        padding: "11px 13px",
        pointerEvents: "none",
        userSelect: "none",
      }}
    >
      {/* Small capitals, as every label over a field on the rail is: it says
          what the list is and is not itself read as one of the rows. */}
      <span
        style={{
          fontSize: 10,
          letterSpacing: 1.4,
          color: chrome.value,
        }}
      >
        OCCUPANTS
      </span>
      {occupants.map((entry) => (
        <div
          key={entry.key}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 11,
            color: chrome.tipText,
            whiteSpace: "nowrap",
          }}
        >
          <span
            style={{
              width: DOT_SIZE,
              height: DOT_SIZE,
              flexShrink: 0,
              borderRadius: "50%",
              background: entry.color,
            }}
          />
          {entry.name}
        </div>
      ))}
      {/* The lattice vectors the drawing names -- `a, b, c — prim` and the
          two below it -- belong under the occupants, divided off by a
          hairline. They are not built: what decides that two of a set are
          equivalent, and so repeat a letter, is still open in
          `Prim_viewer_design.md`. The column takes them without moving. */}
    </div>
  );
}

export default OccupantLegend;
