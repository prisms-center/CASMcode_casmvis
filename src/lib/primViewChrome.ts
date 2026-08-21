// The surfaces the prim viewer's settings rail is drawn on.
//
// These are tones the shared MUI theme does not carry. The theme names the
// page's ground and its paper, which is one step; the rail wants two -- a
// recessed ground with the sections raised off it -- and a hairline between
// sections that is lighter than `divider`, which is drawn to separate blocks
// of content rather than rows of one list.
//
// Everything else stays the theme's: the type is the face the app already
// sets, the accent on an open section is `primary.main`, and the title of a
// section is `text.primary`. Only the surfaces are new, and they are here so
// that the rail, its head, and anything else drawn on it agree without each
// repeating the same two hexes.

import {useTheme} from "@mui/material/styles";

export interface PrimChrome {
  // The rail's own ground, behind and below the sections.
  rail: string;

  // The rail's edge against the view.
  railBorder: string;

  // A section, raised off the rail.
  row: string;

  // Between one section and the next. Lighter than the rail's own edge: it
  // divides rows of a list, not one region from another.
  hairline: string;

  // The header of the section that is open, washed with the accent so that
  // the open one is found without reading any of them.
  openTint: string;

  // What a closed section says on its header, and the small capitals over a
  // field. Quieter than `text.secondary`, which at 11px on a raised row reads
  // as loud as the title beside it.
  value: string;

  // The chevron at the end of a closed section.
  chevron: string;

  // The ground the drawing sits on, and its edge.
  //
  // Set apart from the page rather than continuous with it: a drawing that
  // shares its ground with the page around it has no edge, and a block of
  // cells then floats in the middle of the window with nothing to be inside
  // of. This ground is the one step *away* from the page in each mode -- a
  // shade off white in light, a shade under the page in dark -- so the view
  // reads as a recess whichever way round the page is.
  viewGround: string;
  viewBorder: string;

  // The card that reads out the site the pointer is over.
  //
  // It is drawn *on* the view rather than beside it, so it takes its ground
  // from neither of the two above: a step off `viewGround` in each mode, and
  // near enough opaque, since what it covers is the very atoms it is naming
  // and a card that lets them through is a card that cannot be read.
  //
  // It names its ink as well as its ground, which nothing else here does. The
  // card is appended into the canvas's own wrapper, outside every MUI surface
  // this file's other tokens are drawn on, and the two have to be chosen
  // together anyway: a ground picked in one mode with the text left to the
  // page's is exactly how this read as light-on-light in dark.
  tipGround: string;
  tipBorder: string;
  tipText: string;

  // The chip that says how much of what is highlighted is drawn.
  //
  // Drawn in the colour the highlight itself is, so that the tally and the
  // ring around the atoms it counts are plainly the same subject. The ring is
  // `HIGHLIGHT_COLOR` -- cyan -- which no text can be set in: it is taken here
  // as a hue rather than a value, deepened until the ink reads and kept bright
  // for the ground and the border.
  //
  // The chip counting sites carries no tint at all. It is the ordinary state
  // of the drawing and has nothing to announce; it takes the same outline the
  // caps beside it do.
  highlightChipGround: string;
  highlightChipBorder: string;
  highlightChipInk: string;

  // A flat outlined cap in that bar: RESET VIEW, COPY STATE, RESTORE, and the
  // two halves of PERSP | ORTHO.
  //
  // Outlined and not filled, because there are five of them in a row directly
  // over the drawing and five filled buttons there would be the loudest thing
  // on the page. A ground arrives only under the pointer.
  capBorder: string;
  capInk: string;
  capHover: string;

  // The Summary block at the head of the rail.
  //
  // Two more tones than a section needs, because a Summary row carries three
  // things where a header carries two: what the row is about, what it is, and
  // a second reading of the same row. `summaryLevel` is the name on the left
  // -- PRIM, P->U, OPS -- which is small capitals and is read as a label
  // rather than as content, so it sits a step quieter than the value beside
  // it. `summaryAside` is the second reading on the right -- a point group, a
  // ratio of volumes -- which is content and so is only a step quieter than
  // the value, not two.
  summaryLevel: string;
  summaryAside: string;

  // The half of a segmented toggle that is in force. The same accent wash
  // `openTint` gives an open section, and for the same reason -- it marks the
  // one of a set that is in effect -- but named apart: a toggle over the
  // drawing and a header on the rail are free to part company later.
  segmentOn: string;
}

const LIGHT: PrimChrome = {
  rail: "#fafafa",
  railBorder: "#ececec",
  row: "#ffffff",
  hairline: "#f0f0f0",
  openTint: "#f2f7fb",
  value: "#6b7280",
  chevron: "#9ca3af",
  viewGround: "#fcfcfd",
  viewBorder: "#e0e0e0",
  tipGround: "rgba(255, 255, 255, 0.94)",
  tipBorder: "#c8ced6",
  tipText: "#171717",
  highlightChipGround: "#ddf7f9",
  highlightChipBorder: "#2f9aa4",
  highlightChipInk: "#0e6b72",
  capBorder: "#e0e0e0",
  capInk: "#4b5563",
  capHover: "#f4f5f7",
  summaryLevel: "#9ca3af",
  summaryAside: "#4b5563",
  segmentOn: "#f2f7fb",
};

// Dark inverts the raise: the rail is the lighter of the two grounds and the
// sections sit at the page's own `background.default`. A section lifted
// *above* a dark rail would have to be lighter still, and a list of eight of
// them then reads as eight glowing bars.
const DARK: PrimChrome = {
  rail: "#171c23",
  railBorder: "#262e39",
  row: "#14181e",
  hairline: "#1f262f",
  openTint: "#17262a",
  value: "#8b96a3",
  chevron: "#5d6875",
  viewGround: "#10141a",
  viewBorder: "#262e39",
  tipGround: "rgba(20, 24, 30, 0.94)",
  tipBorder: "#38424f",
  tipText: "#ced6dd",
  // The same hue as light, turned down until it sits at the distance from
  // `#14181e` that the light chip sits from white, with the ink brightened
  // instead of deepened.
  highlightChipGround: "#0d2a2d",
  highlightChipBorder: "#2b7d85",
  highlightChipInk: "#6fdfe7",
  capBorder: "#38424f",
  capInk: "#9aa5b1",
  capHover: "#1d232b",
  // Not the chevron's `#5d6875`: that tone is a mark to be found, and this is
  // a word to be read.
  summaryLevel: "#6d7a88",
  summaryAside: "#9aa5b1",
  segmentOn: "#17262a",
};

export function primChrome(mode: string | undefined): PrimChrome {
  return mode === "dark" ? DARK : LIGHT;
}

export function usePrimChrome(): PrimChrome {
  return primChrome(useTheme().palette.mode);
}

export default usePrimChrome;
