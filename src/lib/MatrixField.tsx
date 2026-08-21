// One of the Supercell settings' three-by-threes: a label, nine entries, and a
// Copy beside the label.
//
// **An entry is either typed into or read, never both.** Which it is is the
// caller's to say, and it is said three ways at once: the matrix that the SET
// toggle is not on is read whole, the entries a mode does not offer are read,
// and every entry of a matrix the page decides -- the prim's own cell, the
// conventional cell -- is read. A read entry is drawn as the Summary block
// draws one, plain and quiet, rather than as a greyed-out box: a box says
// something could be typed there and this one cannot.
//
// That is also what lets a matrix that is no whole number of unit cells be
// shown at all. `U->S` is `P->U` inverted against `P->S`, and a supercell typed
// straight into `P->S` need be no whole number of the cells it is read in; a
// number input cannot hold `1/2` and a reading can. See `supercellMatrices.ts`.
//
// What the matrix comes to is written beside the label -- `4 prim / unit` --
// in the same words the Summary block uses on the rows these fields set. The
// two do say it twice, and deliberately: the block is a reading of the whole
// drawing and this is the answer to the entry just typed, at the place it was
// typed, where a reader watching the volume change should not have to look up
// the rail for it.

import {ReactNode, useEffect, useRef, useState} from "react";

import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";

import {usePrimChrome} from "./primViewChrome";
import {formatEntry} from "./primSummary";
import {matrixJson} from "./supercellMatrices";

// How wide one entry is, live or read. Three of them have to fit the rail with
// their spinner arrows, which is most of what the width is for; a read entry
// takes the same width so that two matrices drawn one above the other line up
// column by column.
const ENTRY_WIDTH = 72;

// How tall one entry is: the height of a small MUI field, so that a matrix of
// readings and a matrix of boxes are the same size and swapping the SET toggle
// moves nothing.
const ENTRY_HEIGHT = 40;

// Where a reading starts, so that it sits over the text of the box above or
// below it rather than over that box's edge. The padding a small outlined
// input gives its own text.
const ENTRY_INSET = "14px";

// The small capitals over the matrix.
//
// Not the rail's own `SETTINGS` eyebrow, which is 10px and as quiet as the
// tone allows: that names the rail once and is not meant to be read again,
// while this names which of three matrices is under the pointer and is read
// every time one is typed. So it takes the size of a Summary value and the
// tracking that goes with it -- a tenth of an em, where 1.8px at 10px was set
// for a word half this one's length.
const LABEL_FONT_SIZE = 12;
const LABEL_LETTER_SPACING = "1.2px";

// The volume beside the label, at the size of a Summary value: it is a reading
// and not a name, and the two sit on one line.
const ASIDE_FONT_SIZE = 12;

// The Copy beside the label. Sized against the label rather than against the
// icons in the bar above the drawing: it is the one thing in the section that
// is pressed rather than typed or read, and a 14px glyph in a 2px button was
// a target to aim at.
const COPY_ICON_SIZE = 17;

// How long the Copy shows that it copied.
const COPIED_MS = 1400;

export interface MatrixFieldProps {
  // What the matrix is, in small capitals: `PRIM → UNIT`.
  label: string;

  // The same, said in words, for the label on each entry: "prim to unit" gives
  // "prim to unit 1 1". An arrow read aloud is not a word.
  said: string;

  matrix: number[][];

  // Which entries are typed into. Absent for a matrix that is read whole.
  live?: (row: number, column: number) => boolean;

  onEntry?: (row: number, column: number, value: number) => void;

  // What the matrix comes to, on the right of the label: how many cells of one
  // cell the other holds, as `volumeRatio` writes it.
  aside?: ReactNode;
}

export default function MatrixField({
  label,
  said,
  matrix,
  live,
  onEntry,
  aside,
}: MatrixFieldProps) {
  const chrome = usePrimChrome();
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current !== null) {
        clearTimeout(copiedTimer.current);
      }
    },
    [],
  );

  const copy = () => {
    navigator.clipboard?.writeText(matrixJson(matrix)).then(
      () => {
        setCopied(true);
        if (copiedTimer.current !== null) {
          clearTimeout(copiedTimer.current);
        }
        copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
      },
      // A clipboard the browser will not give up is nothing to report here:
      // the matrix is on screen, and every entry of it can be read off.
      () => undefined,
    );
  };

  return (
    <Box>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          marginBottom: "5px",
        }}
      >
        <Box
          component="span"
          sx={{
            fontSize: LABEL_FONT_SIZE,
            letterSpacing: LABEL_LETTER_SPACING,
            color: chrome.summaryAside,
          }}
        >
          {label}
        </Box>
        <Tooltip title={copied ? "Copied" : "Copy as JSON"}>
          <IconButton
            size="small"
            onClick={copy}
            aria-label={`copy ${said} as JSON`}
            sx={{color: chrome.value, padding: "4px"}}
          >
            {copied ? (
              <CheckIcon sx={{fontSize: COPY_ICON_SIZE}} />
            ) : (
              <ContentCopyIcon sx={{fontSize: COPY_ICON_SIZE}} />
            )}
          </IconButton>
        </Tooltip>
        {aside !== undefined && (
          <Box
            component="span"
            sx={{
              flexGrow: 1,
              textAlign: "right",
              fontSize: ASIDE_FONT_SIZE,
              color: chrome.summaryAside,
              whiteSpace: "nowrap",
            }}
          >
            {aside}
          </Box>
        )}
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(3, ${ENTRY_WIDTH}px)`,
          gap: 0.75,
        }}
      >
        {matrix.map((row, i) =>
          row.map((entry, j) =>
            live?.(i, j) ? (
              <TextField
                key={`${i}${j}`}
                type="number"
                size="small"
                value={Math.round(entry)}
                onChange={(event) => onEntry?.(i, j, Number(event.target.value))}
                inputProps={{
                  step: 1,
                  "aria-label": `${said} ${i + 1} ${j + 1}`,
                }}
              />
            ) : (
              <Box
                key={`${i}${j}`}
                component="span"
                aria-label={`${said} ${i + 1} ${j + 1}`}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  height: ENTRY_HEIGHT,
                  paddingLeft: ENTRY_INSET,
                  color: chrome.value,
                  whiteSpace: "nowrap",
                }}
              >
                {formatEntry(entry)}
              </Box>
            ),
          ),
        )}
      </Box>
    </Box>
  );
}
