import {useNavigate, useParams} from "react-router-dom";
import {ReactElement, useEffect, useRef, useState} from "react";

import {useColorScheme} from "@mui/material/styles";
import {SelectChangeEvent} from '@mui/material/Select';
import Snackbar from "@mui/material/Snackbar";
import Alert, {AlertColor} from "@mui/material/Alert";

import CenteredProjectLayout from "./CenteredProjectLayout";
import ProjectAppBar from "./ProjectAppBar";
import {ProjectProvider, useProject} from "./ProjectContext";
import ProjectSidebar from "./ProjectSideBar";
import NotFound from "../components/NotFound.tsx";
import {getBokehServerUrl} from "../functions.tsx";
import BokehScriptFactory from "../lib/BokehScriptFactory.tsx";
import {ProjectData} from "../lib/model.ts";

import SelectForm from "../components/SelectForm.tsx";

function ProjectPrimVisPageImpl() {
  useColorScheme();
  const navigate = useNavigate();
  const {proj_id} = useParams<{ proj_id: string }>();
  const toolbar_height = 80;

  console.log("ProjectPrimVisPageImpl, proj_id:", proj_id);

  if (!proj_id) {
    return <NotFound/>;
  }

  // -- Context from ProjectProvider --
  const {fetchProjects, fetchProjectObjects} = useProject();

  // -- Project selection state --
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>(proj_id);
  const [projectSelectForm, setProjectSelectForm] = useState<React.ReactElement | null>(null);

  // -- Main content --
  const [main, setMain] = useState<ReactElement>(<div>Loading...</div>);

  // Snackbar state:
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState<AlertColor>('success');
  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
  };

  const handleProjectChange = (event: SelectChangeEvent<string>) => {
    setSelectedProject(event.target.value);
    setMain(<div>Loading...</div>);
    navigate(`/project/${event.target.value}/prim/vis`);
  };

  // Fetch projects data
  useEffect(() => {
    const fetchData = async () => {
      const data = await fetchProjects();
      if (data) {
        setProjects(data.projects);
      }
    };
    fetchData();
  }, []);

  // Create project SelectForm
  useEffect(() => {
    const items = projects.map((item: ProjectData) => ({value: item.id}));
    setProjectSelectForm(
      <SelectForm
        id={'projects'}
        labelID={'projects-label'}
        label={'Projects'}
        value={selectedProject}
        setValue={setSelectedProject}
        items={items}
        handleChange={handleProjectChange}
      />
    );
  }, [projects, selectedProject]);

  const requestIdRef = useRef(0);

  // Make main content
  useEffect(() => {
    let isActive = true;
    const currentRequestId = ++requestIdRef.current;

    const makeMainContent = async () => {
      const posId: string = `bk-prim-vis-position`;
      const posElement = document.getElementById(posId);
      if (posElement) {
        while (posElement.firstChild) {
          posElement.removeChild(posElement.firstChild);
        }
      }
      console.log("Making main content for project prim vis page, proj_id:", proj_id);
      if (!proj_id) {
        setMain(<div>Error: proj_id is null.</div>);
        return;
      }
      console.log("setMain");
      // setMain(<div>Prim visualization placeholder for project {proj_id}.</div>);
      // return;

      const bokehServerUrl: string = await getBokehServerUrl();
      const f = new BokehScriptFactory(
        bokehServerUrl,
        `/casm/prim/vis/`,
        {"proj_id": proj_id},
        posId,
      );
      if (posElement) {
        while (posElement.firstChild) {
          posElement.removeChild(posElement.firstChild);
        }
      }
      if (isActive && currentRequestId === requestIdRef.current) {
        setMain(<>
          <div id={posId}></div>
          {f.make(`bk-prim-vis`)}
        </>);
      }
    };
    makeMainContent();
  }, [proj_id]);

  return (
    <div id={"project-prim-vis-page"}>
      <CenteredProjectLayout
        appbar={<ProjectAppBar toolbar_height={toolbar_height} selectFormOne={projectSelectForm}/>}
        sidebar={
          <ProjectSidebar
            toolbarHeight={toolbar_height}
            current_page={"Prim"}
            project_id={proj_id}/>
        }
        toolbar_height={toolbar_height}
      >
        {main}
      </CenteredProjectLayout>
      <Snackbar open={snackbarOpen} autoHideDuration={6000} onClose={handleSnackbarClose}>
        <Alert onClose={handleSnackbarClose} severity={snackbarSeverity} sx={{width: '100%'}}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </div>
  );
}

export default function ProjectPrimVisPage() {
  return (
    <ProjectProvider>
      <ProjectPrimVisPageImpl/>
    </ProjectProvider>
  );
}