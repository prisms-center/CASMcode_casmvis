import {useColorScheme} from '@mui/material/styles';

import ProjectList from './ProjectList';
import ProjectAppBar from './ProjectAppBar';
import CenteredProjectLayout from "./CenteredProjectLayout";

function ProjectHomePage() {
  useColorScheme();
  const toolbar_height = 45;

  return (
    <CenteredProjectLayout
      appbar={<ProjectAppBar toolbar_height={toolbar_height}/>}
      toolbar_height={toolbar_height}
      maxWidth="lg"
    >
      <ProjectList/>
    </CenteredProjectLayout>
  );
}

export default ProjectHomePage;
