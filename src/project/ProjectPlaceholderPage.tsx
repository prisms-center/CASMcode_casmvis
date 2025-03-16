import {useParams} from "react-router-dom";
import {useColorScheme} from "@mui/material/styles";
import CenteredProjectLayout from "./CenteredProjectLayout";
import NotFound from "../components/NotFound";
import ProjectAppBar from "./ProjectAppBar";
import ProjectSidebar from "./ProjectSideBar";
import UnderConstruction from "../components/UnderConstruction.tsx";

interface ProjectPlaceholderPageProps {
  current_page: string;
}

export default function ProjectPlaceholderPage(props: ProjectPlaceholderPageProps) {
  useColorScheme();
  const {proj_id} = useParams<{ proj_id: string }>();
  if (!proj_id) {
    return <NotFound/>;
  }
  const toolbar_height = 45;

  return (
    <CenteredProjectLayout
      appbar={<ProjectAppBar toolbar_height={toolbar_height}/>}
      sidebar={
        <ProjectSidebar
          toolbarHeight={toolbar_height}
          current_page={props.current_page}
          project_id={proj_id}/>
      }
      toolbar_height={toolbar_height}
    >
      <UnderConstruction/>
    </CenteredProjectLayout>
  );
}