import {useParams} from "react-router-dom";
import {useColorScheme} from "@mui/material/styles";
import CenteredProjectLayout from "./CenteredProjectLayout";
import ProjectAppBar from "./ProjectAppBar";
import ProjectSidebar from "./ProjectSideBar";

export default function ProjectPrimVisPage() {
  useColorScheme();
  const {project_id} = useParams<{ project_id: string }>();
  const _project_id: string = project_id as string;
  const toolbar_height = 45;

  return (
    <CenteredProjectLayout
      appbar={<ProjectAppBar toolbar_height={toolbar_height}/>}
      sidebar={
        <ProjectSidebar
          toolbarHeight={toolbar_height}
          current_page={"Prim"}
          project_id={_project_id}/>
      }
      toolbar_height={toolbar_height}
    >
      Project {project_id} Prim Vis
    </CenteredProjectLayout>
  );
}