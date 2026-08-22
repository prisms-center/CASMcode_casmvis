// The Markers section of the settings rail: how big a site is drawn, how big
// the ones outside the highlight are, and how thick the highlight's outline is.
//
// One component rather than a copy per page. The three settings are the same
// question on every viewer built on `PrimStructureView` -- they are about the
// markers, not about what the markers stand for -- and the two pages that had
// their own copies had already drifted apart in their slider props. A third
// viewer should render this and hold the three values, and nothing else.
//
// The layout is a row per setting: name, slider, reading. The rail is 372 px
// wide and everything in it competes with the view for height, so a caption on
// its own line above each slider -- which is what these were -- spends a third
// of the section on words that fit beside the control. Reading the three down
// the left edge is also how the rail's own section titles are read, one column
// of names with their values to the right.
//
// The reading at the end of each row is what makes that work: with the number
// always on screen the hover bubble is redundant, and so is a labelled mark
// under the track. The mark stays as an unlabelled tick, because "where is the
// default" is worth seeing while dragging.

import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";

import SettingsPanel from "./SettingsPanel";
import {usePrimChrome} from "./primViewChrome";
import {markerSizeText, markersValue, outlineWidthText} from "./sectionValues";
import {
  MARKER_SCALE_DEFAULT,
  MARKER_SCALE_MAX,
  MARKER_SCALE_MIN,
  OUTLINE_WIDTH_DEFAULT,
  OUTLINE_WIDTH_MAX,
  OUTLINE_WIDTH_MIN,
  UNHIGHLIGHTED_SCALE_DEFAULT,
  UNHIGHLIGHTED_SCALE_MAX,
  UNHIGHLIGHTED_SCALE_MIN,
} from "./primViewOptions";

// How wide the name column is.
//
// "Highlight width" is the longest of the three and sets it. The names are
// held to one line -- see `noWrap` below -- because a name that wraps makes
// its row taller than the others and the column stops reading as a column; a
// fourth setting long enough to need more than this should be renamed rather
// than allowed to wrap.
const NAME_WIDTH = 108;

// How wide the reading is. Four characters and a multiplication sign, sized so
// that the number does not move as it changes -- a reading that shifts under
// the pointer while a slider is dragged is harder to read than a still one,
// and the three of them line up in a column.
const READING_WIDTH = 44;

// What the two size sliders step by, and what the finer outline slider does.
//
// Not one number for all three: a step has to divide the setting's own default
// or the first drag jumps off it, and the outline's 0.12 is not a multiple of
// 0.05. Both
// are fine enough that a drag reads as continuous and coarse enough that two
// decimals say the whole of the value.
const SIZE_STEP = 0.05;
const OUTLINE_STEP = 0.01;

// One setting: its name, its slider, and what it is now set to.
function MarkerRow({
  name,
  value,
  onChange,
  min,
  max,
  step,
  mark,
  format,
  disabled = false,
}: {
  name: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;

  // The value worth a tick on the track -- the setting's own default, which is
  // the one place a reader wants to get back to.
  mark: number;

  // How the reading is written, unit and all. Not one format for the section:
  // two of these rows are multiples and one is a length, and writing a length
  // with a `×` would claim it scaled with the marker, which is the one thing
  // it deliberately does not do.
  format: (value: number) => string;

  disabled?: boolean;
}) {
  const chrome = usePrimChrome();

  return (
    <Box sx={{display: "flex", alignItems: "center", gap: 1.5}}>
      <Box
        component="span"
        sx={{
          width: NAME_WIDTH,
          flexShrink: 0,
          fontSize: 11,
          whiteSpace: "nowrap",
          color: disabled ? chrome.chevron : chrome.value,
        }}
      >
        {name}
      </Box>
      <Slider
        size="small"
        value={value}
        onChange={(_event, next) => onChange(next as number)}
        min={min}
        max={max}
        step={step}
        marks={[{value: mark}]}
        // No bubble: the reading beside it is always on screen, and two
        // readings of one number is one to reconcile rather than to take in.
        valueLabelDisplay="off"
        disabled={disabled}
        sx={{flexGrow: 1, minWidth: 0}}
      />
      <Box
        component="span"
        sx={{
          width: READING_WIDTH,
          flexShrink: 0,
          fontSize: 11,
          textAlign: "right",
          color: disabled ? chrome.chevron : chrome.value,
        }}
      >
        {format(value)}
      </Box>
    </Box>
  );
}

export interface MarkersSettingsProps {
  markerScale: number;
  setMarkerScale: (value: number) => void;

  unhighlightedScale: number;
  setUnhighlightedScale: (value: number) => void;

  outlineWidth: number;
  setOutlineWidth: (value: number) => void;

  // Whether anything is highlighted at all. Both of the last two settings are
  // about the highlight and do nothing without one, so they are disabled
  // rather than left live and inert -- a slider that moves and changes nothing
  // reads as a broken control.
  highlighting: boolean;
}

export function MarkersSettings({
  markerScale,
  setMarkerScale,
  unhighlightedScale,
  setUnhighlightedScale,
  outlineWidth,
  setOutlineWidth,
  highlighting,
}: MarkersSettingsProps) {
  return (
    <SettingsPanel
      title="Markers"
      // The size always, and the rest only when it has been moved off full
      // size -- which is the setting that can empty the drawing, and so the
      // one a reader wants explained without opening anything. The outline
      // thickness is not on the header: a thicker ring explains itself on
      // screen, where missing atoms do not.
      value={markersValue(
        markerScale,
        highlighting ? unhighlightedScale : undefined,
      )}
    >
      <Box sx={{display: "flex", flexDirection: "column", gap: 1}}>
        <MarkerRow
          name="Site size"
          value={markerScale}
          onChange={setMarkerScale}
          min={MARKER_SCALE_MIN}
          max={MARKER_SCALE_MAX}
          step={SIZE_STEP}
          mark={MARKER_SCALE_DEFAULT}
          format={markerSizeText}
        />
        <MarkerRow
          name="Unhighlighted"
          value={unhighlightedScale}
          onChange={setUnhighlightedScale}
          min={UNHIGHLIGHTED_SCALE_MIN}
          max={UNHIGHLIGHTED_SCALE_MAX}
          step={SIZE_STEP}
          mark={UNHIGHLIGHTED_SCALE_DEFAULT}
          format={markerSizeText}
          disabled={!highlighting}
        />
        <MarkerRow
          name="Highlight width"
          value={outlineWidth}
          onChange={setOutlineWidth}
          min={OUTLINE_WIDTH_MIN}
          max={OUTLINE_WIDTH_MAX}
          step={OUTLINE_STEP}
          mark={OUTLINE_WIDTH_DEFAULT}
          format={outlineWidthText}
          disabled={!highlighting}
        />
      </Box>
    </SettingsPanel>
  );
}

export default MarkersSettings;
