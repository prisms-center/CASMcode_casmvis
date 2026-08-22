// The Summary block at the head of the settings rail.
//
// Titled like the rail's own `SETTINGS` and drawn on the same raised ground
// its sections are, so the rail reads as two regions of one column rather than
// as a card floating at the top of a list.
//
// It folds, and what folding is for is the rail below it. The settings that
// drive this block sit under it in the column, so a row that appeared as a
// matrix was typed would move the very spinner that was pressed -- and a
// second press then lands on a section header that has slid under the pointer
// and opens it. So the block changes height for nothing but a change of prim:
// the rows the settings move are behind the fold, and the rest are drawn
// whatever they say.
//
// Folded, it still names every cell -- what the reader watches while a matrix
// is typed is the symmetry those rows carry. What folds away is the three
// transformations, which are three lines each and are already in the Supercell
// settings below.
//
// Every symbol on it carries a hover naming the group it is about. The block
// is a column of Hermann-Mauguin symbols, and a symbol names a type: `m-3m`
// stands on three rows here as three different groups of one crystal. What the
// hovers say is `primSummary.ts`, with the readings they belong to.
//
// Every row is the same three columns -- what it is about, what it is, and a
// second reading of the same row -- so that a column of them can be read down.
// A transformation puts a 3x3 of integers where the value would be, and its
// second reading is the ratio of volumes; the row that counts the supercell's
// operations has one reading and leaves the third column to it. What the rows
// say, and which of them there are, is `primSummary.ts`; where they sit is
// here.

import {Fragment, useState} from "react";
import type {ReactNode} from "react";

import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";

import {usePrimChrome} from "./primViewChrome";
import {formatEntry} from "./primSummary";
import type {PrimSummary, SummaryHover} from "./primSummary";

// How wide the column of row names is. Fixed, as the rail's own title column
// is, so that every value in the block starts at the same place. 86px is
// `CONV. LATTICE` -- thirteen characters at 9px in a mono face, tracking
// included -- which is the longest of them, and is drawn only for a centred
// lattice; the column is held at it either way so that the values do not
// shift when a prim with one is opened.
const LEVEL_WIDTH = 86;

// The row name. Small capitals, a step below the rail's other eyebrows: it is
// read as a label on the thing beside it rather than as a title over a region.
const LEVEL_FONT_SIZE = 9;
const LEVEL_LETTER_SPACING = "0.8px";

// What a cell row says, and what it is. One step below the 13px a section
// title carries and one above the 11px a section's value does: this block is
// what the rail is read for first.
const VALUE_FONT_SIZE = 12;

// A transformation's entries, and the ratio beside them. Down at the size of
// a section's value, because nine numbers in a grid are found by their
// position and not by their size.
const MATRIX_FONT_SIZE = 11;
const MATRIX_LINE_HEIGHT = "15px";

// How wide one entry of a matrix is. Wide enough for a signed two-digit entry,
// which is what a conventional cell of a centred lattice doubled along one
// vector already asks for.
const ENTRY_WIDTH = 26;

// A row's value, wrapped between its readings and never inside one.
//
// The lattice rows are the only values long enough to wrap -- a triclinic cell
// has six readings -- and a break inside one of them puts `γ =` at the end of
// a line and `120.00°` at the start of the next, which reads as two things
// rather than one. The readings are what a comma separates, which is the same
// rule the rail's own headers follow.
function Readings({text}: {text: string}) {
  const readings = text.split(", ");
  return (
    <>
      {readings.map((reading, index) => (
        <Fragment key={reading}>
          {index > 0 && " "}
          <Box component="span" sx={{whiteSpace: "nowrap"}}>
            {reading}
            {index < readings.length - 1 && ","}
          </Box>
        </Fragment>
      ))}
    </>
  );
}

// A symbol, with the name of the group it is about behind a hover.
//
// The target is the symbol and not the column it sits in: the two columns of a
// row are two different groups, and a hover that answered from anywhere on the
// row would answer for whichever of them the pointer was not on. `cursor:
// help` is the only mark a symbol carries -- an underline or a tint would be
// read as saying something about the symmetry rather than about the page.
//
// Placed to the left because the rail is the right-hand column of the page:
// there is nothing to the right of a row but the window's edge.
function Named({hover, children}: {hover: SummaryHover | null; children: ReactNode}) {
  if (hover === null) {
    return <>{children}</>;
  }
  return (
    <Tooltip
      placement="left"
      title={
        <>
          <Box component="span" sx={{display: "block", fontWeight: 700}}>
            {hover.name}
          </Box>
          <Box
            component="span"
            sx={{display: "block", marginTop: "5px", opacity: 0.85}}
          >
            {hover.says}
          </Box>
        </>
      }
    >
      <Box component="span" sx={{cursor: "help"}}>
        {children}
      </Box>
    </Tooltip>
  );
}

export interface SummaryBlockProps {
  summary: PrimSummary;
}

export function SummaryBlock({summary}: SummaryBlockProps) {
  const chrome = usePrimChrome();

  // Folded to start with. What it hides is the middle of the chain and the
  // matrices, which are the reader's to ask for; what it shows is what the
  // prim is and what is drawn.
  const [open, setOpen] = useState(false);

  const cells = summary.cells.filter((row) => open || row.always);

  // Between one row and the next, and never above the first: the block's own
  // top edge is the rail's divider under the title. The first row is always
  // `PRIM LATTICE`, which is why nothing here counts rows -- there is no state
  // of this block in which the cells are absent.
  const rule = {borderTop: `1px solid ${chrome.hairline}`};

  const level = {
    width: LEVEL_WIDTH,
    flexShrink: 0,
    fontSize: LEVEL_FONT_SIZE,
    letterSpacing: LEVEL_LETTER_SPACING,
    color: chrome.summaryLevel,
  };

  return (
    <>
      {/* The head, and the only thing that opens the block. A button rather
          than a heading with a control beside it: the whole row is the target,
          which is what the section headers below it are, and a bare `<button>`
          needs `fontFamily: inherit` or the user agent draws it in its own
          face. */}
      <Box
        component="button"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((shown) => !shown)}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.25,
          width: "100%",
          fontFamily: "inherit",
          backgroundColor: "transparent",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          padding: "16px 16px 10px",
        }}
      >
        <Box
          component="span"
          sx={{fontSize: 10, letterSpacing: "1.8px", color: chrome.value}}
        >
          SUMMARY
        </Box>
        <Box sx={{flexGrow: 1}}/>
        {/* The chevron is the whole of what the head says besides its title.
            A reading here would be a third place to say the size of what is
            drawn -- the `P->S` row has it as a ratio, and the settings below
            have the matrix itself -- and it would be the one reading on the
            rail that named nothing under it. */}
        {open ? (
          <ExpandLessIcon sx={{fontSize: 18, color: "primary.main"}}/>
        ) : (
          <ChevronRightIcon sx={{fontSize: 18, color: chrome.chevron}}/>
        )}
      </Box>
      <Box sx={{borderTop: `1px solid ${chrome.railBorder}`}}/>

      <Box
        sx={{
          backgroundColor: chrome.row,
          borderBottom: `1px solid ${chrome.railBorder}`,
          padding: "2px 16px 8px",
        }}
      >
        {cells.map((row, index) => (
          <Box
            key={row.level}
            sx={{
              display: "flex",
              alignItems: "baseline",
              gap: 1.25,
              padding: "6px 0",
              ...(index === 0 ? {} : rule),
            }}
          >
            <Box component="span" sx={level}>
              {row.level}
            </Box>
            {/* The lattice parameters are the one value that can outrun its
                column -- a triclinic lattice has six of them -- so the value
                wraps within its own column rather than pushing the reading
                beside it off the rail. */}
            <Box
              component="span"
              sx={{flexGrow: 1, minWidth: 0, fontSize: VALUE_FONT_SIZE}}
            >
              <Named hover={row.valueHover}>
                <Readings text={row.value}/>
              </Named>
            </Box>
            <Box
              component="span"
              sx={{
                fontSize: VALUE_FONT_SIZE,
                color: chrome.summaryAside,
                whiteSpace: "nowrap",
              }}
            >
              <Named hover={row.asideHover}>{row.aside}</Named>
            </Box>
          </Box>
        ))}

        {open &&
          summary.transforms.map((transform) => (
            <Box
              key={transform.level}
              sx={{
                display: "flex",
                alignItems: "flex-start",
                gap: 1.25,
                padding: "8px 0",
                ...rule,
              }}
            >
              {/* The name and the ratio are set against the *first* row of the
                  matrix rather than its middle: a label centred on three lines
                  of numbers reads as belonging to the middle line of them. */}
              <Box component="span" sx={{...level, paddingTop: "3px"}}>
                {transform.level}
              </Box>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: `repeat(3, ${ENTRY_WIDTH}px)`,
                  columnGap: 0.75,
                  fontSize: MATRIX_FONT_SIZE,
                  lineHeight: MATRIX_LINE_HEIGHT,
                  textAlign: "right",
                }}
              >
                {transform.matrix.map((row, i) =>
                  row.map((entry, j) => (
                    <span key={`${i}${j}`}>{formatEntry(entry)}</span>
                  )),
                )}
              </Box>
              <Box
                component="span"
                sx={{
                  flexGrow: 1,
                  fontSize: MATRIX_FONT_SIZE,
                  color: chrome.summaryAside,
                  textAlign: "right",
                  paddingTop: "3px",
                  whiteSpace: "nowrap",
                }}
              >
                {transform.ratio}
              </Box>
            </Box>
          ))}

        {summary.ops !== null && (
          <Box
            sx={{
              display: "flex",
              alignItems: "baseline",
              gap: 1.25,
              padding: "8px 0 2px",
              ...rule,
            }}
          >
            <Box component="span" sx={level}>
              OPS
            </Box>
            <Box
              component="span"
              sx={{fontSize: MATRIX_FONT_SIZE, color: chrome.value}}
            >
              {summary.ops}
            </Box>
          </Box>
        )}
      </Box>
    </>
  );
}

export default SummaryBlock;
