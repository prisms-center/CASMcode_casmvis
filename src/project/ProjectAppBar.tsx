import {ReactNode} from "react";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import {SmallLogoBox} from "../functions.tsx";
import ColorModeSwitch from "../components/ColorModeSwitch.tsx";

interface ProjectAppBarProps {
  toolbar_height: number;
  selectFormOne?: ReactNode | undefined;
  selectFormTwo?: ReactNode | undefined;
  selectFormThree?: ReactNode | undefined;
}

export default function ProjectAppBar(props: ProjectAppBarProps) {
  const {toolbar_height} = props;

  return (
    <AppBar
      component="nav"
    >
      <Toolbar
        variant="dense"
        disableGutters={true}
        sx={{
          backgroundColor: 'background.navbar',
          minHeight: toolbar_height,
        }}
      >
        <SmallLogoBox content={"CASM Project"} toolbar_height={toolbar_height}/>
        {props.selectFormOne}
        {props.selectFormTwo}
        {props.selectFormThree}
        <ColorModeSwitch sx={{marginLeft: 'auto', marginRight: '20px'}}/>
      </Toolbar>
    </AppBar>
  );
}