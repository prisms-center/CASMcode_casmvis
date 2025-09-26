import {useColorScheme} from '@mui/material/styles';

import FileList from './FileList';
import ProjectAppBar from "./ProjectAppBar";
import CenteredProjectLayout from "./CenteredProjectLayout";

function FindProjectPage() {
  useColorScheme();
  const toolbar_height = 45;

  return (
    <CenteredProjectLayout
      appbar={<ProjectAppBar toolbar_height={toolbar_height}/>}
      toolbar_height={toolbar_height}
      maxWidth="lg"
    >
      <FileList/>
    </CenteredProjectLayout>
  );
}

export default FindProjectPage;
