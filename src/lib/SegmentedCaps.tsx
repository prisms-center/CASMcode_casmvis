// A row of caps of which one is in force: `PERSP | ORTHO`.
//
// One outline around the whole set, divided by hairlines, with the half in
// force washed with the accent. A set of caps and not a select, for a choice
// of two or three where the one not in force is worth reaching in a single
// press -- and where naming all of them at once says what the control is for
// better than one word behind a chevron would.
//
// Here rather than in the page because there are now three of them: projection
// over the drawing, and which supercell matrix is being set and how much of it
// is offered in the Supercell settings. They are one control repeated, and one
// definition of it is what keeps them looking like one.

import {ReactNode} from "react";

import Box from "@mui/material/Box";

import {usePrimChrome} from "./primViewChrome";

// The shape every cap takes: flat, outlined, and small capitals.
export const CAP_RADIUS = 6;
export const CAP_FONT_SIZE = 11;
export const CAP_LETTER_SPACING = "0.6px";

// The weight the half in force takes. The face is monospaced and has no narrow
// letters to darken a word, so the wash does most of the work and the weight
// only settles it.
const CHOSEN_WEIGHT = 700;

// The small capitals over the set, for a toggle that needs saying what it is
// choosing between. Sized and toned with the labels over the fields beside it
// -- see `MatrixField` -- so a rail of them reads as one column of names.
const LABEL_FONT_SIZE = 12;
const LABEL_LETTER_SPACING = "1.2px";

export interface SegmentedCapsProps<T extends string> {
  // What the set is choosing, over it in small capitals. Nothing, for a toggle
  // whose caps say it themselves -- `PERSP | ORTHO` needs no "PROJECTION".
  label?: ReactNode;

  caps: {key: T; label: string}[];
  value: T;
  onChoose: (key: T) => void;

  // What each cap is called to a reader who cannot see it. The caps are
  // symbols -- `U→S`, `×n` -- and an arrow read aloud is not a word.
  said?: Record<T, string>;
}

export default function SegmentedCaps<T extends string>({
  label,
  caps,
  value,
  onChoose,
  said,
}: SegmentedCapsProps<T>) {
  const chrome = usePrimChrome();

  return (
    <Box>
      {label !== undefined && (
        <Box
          component="span"
          sx={{
            display: "block",
            fontSize: LABEL_FONT_SIZE,
            letterSpacing: LABEL_LETTER_SPACING,
            color: chrome.summaryAside,
            marginBottom: "5px",
          }}
        >
          {label}
        </Box>
      )}
      <Box
        sx={{
          display: "flex",
          border: `1px solid ${chrome.capBorder}`,
          borderRadius: `${CAP_RADIUS}px`,
          // The halves are square-cornered and this is what rounds the set.
          overflow: "hidden",
          width: "fit-content",
        }}
      >
        {caps.map((cap, index) => (
          <Box
            key={cap.key}
            component="button"
            type="button"
            aria-pressed={value === cap.key}
            aria-label={said?.[cap.key]}
            onClick={() => onChoose(cap.key)}
            sx={{
              fontFamily: "inherit",
              fontSize: CAP_FONT_SIZE,
              letterSpacing: CAP_LETTER_SPACING,
              lineHeight: 1,
              padding: "8px 11px",
              cursor: "pointer",
              whiteSpace: "nowrap",
              border: "none",
              borderRadius: 0,
              borderLeft: index === 0 ? "none" : `1px solid ${chrome.capBorder}`,
              backgroundColor:
                value === cap.key ? chrome.segmentOn : "transparent",
              color: value === cap.key ? "primary.main" : chrome.capInk,
              fontWeight: value === cap.key ? CHOSEN_WEIGHT : 400,
              "&:hover": {
                backgroundColor:
                  value === cap.key ? chrome.segmentOn : chrome.capHover,
              },
            }}
          >
            {cap.label}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
