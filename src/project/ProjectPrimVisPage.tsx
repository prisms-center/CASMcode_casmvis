import {useParams} from "react-router-dom";
import {useColorScheme} from "@mui/material/styles";
import CenteredProjectLayout from "./CenteredProjectLayout";
import ProjectAppBar from "./ProjectAppBar";
import ProjectSidebar from "./ProjectSideBar";
import UnderConstruction from "../components/UnderConstruction.tsx";
import NotFound from "../components/NotFound.tsx";

export default function ProjectPrimVisPage() {
  useColorScheme();
  const {proj_id} = useParams<{ proj_id: string }>();
  const toolbar_height = 45;
  
  if (!proj_id) {
    return <NotFound/>;
  }

  return (
    <CenteredProjectLayout
      appbar={<ProjectAppBar toolbar_height={toolbar_height}/>}
      sidebar={
        <ProjectSidebar
          toolbarHeight={toolbar_height}
          current_page={"Prim"}
          project_id={proj_id}/>
      }
      toolbar_height={toolbar_height}
    >
      <UnderConstruction/>
    </CenteredProjectLayout>
  );
}