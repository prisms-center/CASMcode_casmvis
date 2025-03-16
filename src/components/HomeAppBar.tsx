import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import ColorModeSwitch from "./ColorModeSwitch.tsx";

interface HomeAppBarProps {
  toolbar_height: number;
}

export default function HomeAppBar(props: HomeAppBarProps) {
  const {toolbar_height} = props;

  return (
    <AppBar
      component="nav"
      sx={{
        boxShadow: 'none',
      }}
    >
      <Toolbar
        variant="dense"
        disableGutters={true}
        sx={{
          backgroundColor: 'background.navbar',
          minHeight: toolbar_height,
        }}
      >
        <ColorModeSwitch sx={{marginLeft: 'auto', marginRight: '20px'}}/>
      </Toolbar>
    </AppBar>
  );
}