import {useColorScheme} from '@mui/material/styles';

import FileList from './FileList';
import ProjectAppBar from "./ProjectAppBar";
import CenteredProjectLayout from "./CenteredProjectLayout";

function AddProjectPage() {
  useColorScheme();
  const toolbar_height = 45;

  return (
    <CenteredProjectLayout
      appbar={<ProjectAppBar toolbar_height={toolbar_height}/>}
      toolbar_height={toolbar_height}
    >
      <FileList/>
    </CenteredProjectLayout>
  );
}

export default AddProjectPage;
