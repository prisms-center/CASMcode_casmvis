import {ReactNode} from "react";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Toolbar from "@mui/material/Toolbar";
import ColorModeSwitch from "../components/ColorModeSwitch.tsx";
import BrandBlock from "./BrandBlock";
import {CHROME_HEIGHT, PEEK_PX, REVEAL_ELEVATION, useChrome} from "./chrome";

interface ProjectAppBarProps {
  // Kept for the pages that pass it. The bar stands as tall as the brand it
  // carries, which the sidebar carries too, so the two agree.
  toolbar_height?: number;

  selectFormOne?: ReactNode | undefined;
  selectFormTwo?: ReactNode | undefined;
  selectFormThree?: ReactNode | undefined;
}

// The bar of selectors along the top of a page.
//
// Away until the pointer is brought to the top of the window, so that a page
// has the height a permanent bar would take. It stands over the sidebar when
// both are out, and carries its own copy of the brand.
export default function ProjectAppBar(props: ProjectAppBarProps) {
  const {bar} = useChrome();

  return (
    <>
      {/* The bar tucked just off the top, so there is something to see and to
          aim at. Under the bar itself, which covers it on the way down. */}
      <Box
        sx={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: PEEK_PX,
          backgroundColor: "background.navbar",
          zIndex: (theme) => theme.zIndex.appBar - 1,
        }}
      />

      <AppBar
        component="nav"
        ref={bar.panelRef}
        elevation={REVEAL_ELEVATION}
        sx={{
          transform: bar.shown ? "none" : "translateY(-100%)",
          transition: (theme) =>
            theme.transitions.create("transform", {
              duration: theme.transitions.duration.shorter,
            }),
          // Held out by the pointer resting on it, and by focus reaching
          // anything inside it, so the selectors can still be tabbed to.
          "&:hover, &:focus-within": {
            transform: "none",
          },
        }}
      >
        <Toolbar
          variant="dense"
          disableGutters={true}
          sx={{
            backgroundColor: 'background.navbar',
            height: CHROME_HEIGHT,
            minHeight: CHROME_HEIGHT,
            gap: 2,
          }}
        >
          <BrandBlock/>
          {props.selectFormOne}
          {props.selectFormTwo}
          {props.selectFormThree}
          <ColorModeSwitch sx={{marginLeft: 'auto', marginRight: '20px'}}/>
        </Toolbar>
      </AppBar>
    </>
  );
}
