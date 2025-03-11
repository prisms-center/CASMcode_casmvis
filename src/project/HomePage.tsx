import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import {useColorScheme} from '@mui/material/styles';

import {SmallLogoBox} from "../functions";
import ColorModeSwitch from "../components/ColorModeSwitch";
import {ProjectProvider} from './ProjectContext';
import ProjectList from './ProjectList';

interface ProjectHomeAppBarProps {
  toolbar_height: number;
}

function ProjectHomeAppBar(props: ProjectHomeAppBarProps) {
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
        <ColorModeSwitch sx={{marginLeft: 'auto', marginRight: '20px'}}/>
      </Toolbar>
    </AppBar>
  );
}

function ProjectHomePage() {
  useColorScheme();
  const toolbar_height = 45;

  return (
    <ProjectProvider>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
        }}
      >
        <ProjectHomeAppBar toolbar_height={toolbar_height}/>
        <Container
          sx={{
            height: '100vh',
            overflow: 'auto',
            flex: 1,
            flexDirection: 'row'
          }}
        >
          <Box sx={{minHeight: toolbar_height}}/>
          <Container
            sx={{
              display: 'flex',
              flexDirection: 'column',
              flexBasis: '100%',
            }}
          >
            <ProjectList/>
          </Container>
        </Container>
      </div>
    </ProjectProvider>
  );
}

export default ProjectHomePage;
