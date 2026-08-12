// A titled, collapsible panel of settings.
//
// The settings of a view are grouped into these rather than laid out in rows
// above it: there are more of them than fit across a page, and most are left
// alone once set, while the view itself is what wants the room.
//
// Panels open and close independently, and start closed unless asked
// otherwise.

import {ReactNode, useState} from "react";

import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

export interface SettingsPanelProps {
  title: string;

  defaultExpanded?: boolean;

  // Told whenever the panel is opened or closed, for a panel whose contents
  // are worth keeping up to date only while they can be seen.
  onExpandedChange?: (expanded: boolean) => void;

  children: ReactNode;
}

export function SettingsPanel({
  title,
  defaultExpanded = false,
  onExpandedChange,
  children,
}: SettingsPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <Accordion
      expanded={expanded}
      onChange={(_event, isExpanded) => {
        setExpanded(isExpanded);
        onExpandedChange?.(isExpanded);
      }}
      disableGutters={true}
      sx={{marginBottom: 2}}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon/>}>
        <Typography>{title}</Typography>
      </AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}

export default SettingsPanel;
