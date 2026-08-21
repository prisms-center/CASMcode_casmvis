// A titled, collapsible panel of settings.
//
// These stack down a rail beside the view rather than sitting above it: there
// are more settings than fit across a page, most are left alone once set, and
// what the view wants is height.
//
// Panels open and close independently, and start closed unless asked
// otherwise.
//
// A closed panel carries its own value on the right of its header, so the rail
// can be read without opening anything. What the value says is the caller's --
// see the wording rules in `Prim_viewer_design.md` -- but where it sits is
// here, so that eight of them line up. A panel whose setting is at a default
// that means *nothing chosen* passes no value at all: text on a header is
// itself the signal that a choice has been made, which is why no panel carries
// a mark for differing from its default.
//
// The header is a row of a list and is drawn as one: full width, a fixed 44px,
// square, and divided from the next by a hairline. The chevron turns from
// pointing along the rail to pointing up, and takes the accent, so the open
// panel is found without reading any of them.

import {ReactNode, useState} from "react";

import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";

import {usePrimChrome} from "./primViewChrome";

// How wide the title column is. Fixed rather than shrink-to-fit so that every
// value on the rail starts at the same place and the column of them can be
// read down; 118px is "Background grid", the longest of the titles.
const TITLE_WIDTH = 118;

// How tall a header is. Tall enough for a lattice vector label carrying a
// combining overline, whose bar sits above the cap height and is the first
// thing a tight line box clips.
const HEADER_HEIGHT = 44;

// How heavy a section's title is. Bold rather than the medium the drawings
// carry: a title has to be found while the eye is running down a column of
// eight of them, and in a monospaced face -- which has no narrow letters to
// darken a word -- medium is barely a step off the value beside it.
const TITLE_WEIGHT = 700;

export interface SettingsPanelProps {
  title: string;

  // What this section is currently set to, shown on the header while it is
  // closed and kept while it is open. Nothing, for a section whose default is
  // that nothing is chosen.
  value?: ReactNode;

  defaultExpanded?: boolean;

  // Told whenever the panel is opened or closed, for a panel whose contents
  // are worth keeping up to date only while they can be seen.
  onExpandedChange?: (expanded: boolean) => void;

  children: ReactNode;
}

export function SettingsPanel({
  title,
  value,
  defaultExpanded = false,
  onExpandedChange,
  children,
}: SettingsPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const chrome = usePrimChrome();

  return (
    <Accordion
      expanded={expanded}
      onChange={(_event, isExpanded) => {
        setExpanded(isExpanded);
        onExpandedChange?.(isExpanded);
      }}
      disableGutters={true}
      square={true}
      elevation={0}
      sx={{
        backgroundColor: chrome.row,
        borderBottom: `1px solid ${chrome.hairline}`,
        // MUI draws its own divider above every panel but the first, as a
        // pseudo-element that also collapses the gap between two of them. The
        // hairline below each panel is this rail's divider, and two of them
        // between neighbours reads as a double rule.
        "&::before": {display: "none"},
      }}
    >
      <AccordionSummary
        expandIcon={null}
        sx={{
          // The summary is a ButtonBase, so it is a real `<button>`, and the
          // user agent sets a font on those that does not inherit: without
          // this the title and its value are drawn in Arial while everything
          // around them is the site's mono. `Typography` used to carry the
          // title and hid this, since it sets the family from the theme.
          fontFamily: "inherit",
          paddingX: 2,
          minHeight: HEADER_HEIGHT,
          height: HEADER_HEIGHT,
          "&.Mui-expanded": {
            minHeight: HEADER_HEIGHT,
            height: HEADER_HEIGHT,
            backgroundColor: chrome.openTint,
          },
          "& .MuiAccordionSummary-content": {
            display: "flex",
            alignItems: "center",
            gap: 1.25,
            margin: 0,
            "&.Mui-expanded": {margin: 0},
          },
        }}
      >
        <Box
          component="span"
          sx={{fontSize: 13, fontWeight: TITLE_WEIGHT, width: TITLE_WIDTH, flexShrink: 0}}
        >
          {title}
        </Box>
        <Box
          component="span"
          sx={{
            flexGrow: 1,
            minWidth: 0,
            fontSize: 11,
            color: chrome.value,
            textAlign: "right",
          }}
        >
          {value}
        </Box>
        {expanded ? (
          <ExpandLessIcon sx={{fontSize: 18, color: "primary.main"}}/>
        ) : (
          <ChevronRightIcon sx={{fontSize: 18, color: chrome.chevron}}/>
        )}
      </AccordionSummary>
      <AccordionDetails sx={{padding: "14px 16px 18px"}}>{children}</AccordionDetails>
    </Accordion>
  );
}

export default SettingsPanel;
