import {useState, useEffect, ReactElement, useRef} from 'react';
import {useNavigate, useParams, useSearchParams} from "react-router-dom";
import {useColorScheme} from "@mui/material/styles";
import {SelectChangeEvent} from '@mui/material/Select';

import CenteredProjectLayout from "./CenteredProjectLayout";
import ProjectAppBar from "./ProjectAppBar";
import ProjectSidebar from "./ProjectSideBar";
import {useProject} from "./ProjectContext";
import {getBokehServerUrl} from "../functions";
import NotFound from "../components/NotFound.tsx";
import SelectForm from "../components/SelectForm.tsx";
import BokehScriptFactory from "../lib/BokehScriptFactory.tsx";
import {ProjectData} from "../lib/model.ts";
import Typography from "@mui/material/Typography";
import Alert, {AlertColor} from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";


interface ProjectObjectVisPageImplProps {
  obj_type: string;
  obj_label: string;
  obj_views: { id: string }[];
  objId?: string;
  viewId?: string;
}

export function ProjectObjectVisPageImpl(props: ProjectObjectVisPageImplProps) {
  const {proj_id} = useParams<{ proj_id: string }>();
  if (!proj_id) {
    return <NotFound/>;
  }

  // -- Setup --
  useColorScheme();
  const navigate = useNavigate();
  const toolbar_height = 80;

  // -- Context from ProjectProvider --
  const {fetchProjects, fetchProjectObjects} = useProject();

  // -- Project selection state --
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>(proj_id);
  const [projectSelectForm, setProjectSelectForm] = useState<React.ReactElement | null>(null);

  // -- URL parameters --
  const [searchParams] = useSearchParams();
  const [objId, setObjId] = useState(null);
  const [viewId, setViewId] = useState(null);

  // -- Object selection state --
  // const [objId, setObjId] = useState<string>('null');
  const [objs, setObjs] = useState<{ id: string }[]>([]);
  const [objSelectForm, setObjSelectForm] = useState<React.ReactElement | null>(null);

  // -- View selection state --
  // const [viewId, setViewId] = useState<string>('null');
  const [views, setViews] = useState<{ id: string }[]>([]);
  const [viewSelectForm, setViewSelectForm] = useState<React.ReactElement | null>(null);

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
    setObjs([]);
    setObjId(null);
    setViews([]);
    setViewId(null);
    setSelectedProject(event.target.value);
    navigate(`/project/${event.target.value}/${props.obj_type}/vis`);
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

  // Fetch objs data
  useEffect(() => {
    const fetchData = async () => {
      const data = await fetchProjectObjects(proj_id, props.obj_type);
      if (data.length) {

        setObjs(data);
        setViews(props.obj_views);

        // Get search params
        const obj_id_param = searchParams.get("obj_id");
        const view_id_param = searchParams.get("view_id");

        // Validate and set from URL params if valid
        let combinedMessage = "";
        if (obj_id_param) {
          if (data.some(obj => obj.id === obj_id_param)) {
            setObjId(obj_id_param);
          } else {
            const newObjId = data[0]?.id ?? "(None)";
            setObjId(newObjId);
            combinedMessage += `Invalid obj_id: ${obj_id_param}, using: ${newObjId}.`;
          }
        } else {
          const newObjId = data[0]?.id ?? "(None)";
          setObjId(newObjId);
        }
        if (view_id_param) {
          if (props.obj_views.some(view => view.id === view_id_param)) {
            setViewId(view_id_param);
          } else {
            const newViewId = props.obj_views[0]?.id ?? "(None)";
            setViewId(newViewId);
            if (combinedMessage) {
              combinedMessage += " ";
            }
            combinedMessage += `Invalid view_id: ${view_id_param}, using: ${newViewId}.`;
          }
        } else {
          const newViewId = props.obj_views[0]?.id ?? "(None)";
          setViewId(newViewId);
        }
        if (combinedMessage) {
          setSnackbarMessage(combinedMessage);
          setSnackbarSeverity("warning");
          setSnackbarOpen(true);
        }
      } else {
        setObjs([]);
        setViews([]);
        setObjId(null);
        setViewId(null);
      }
    };
    fetchData();
  }, [proj_id]);

  // Make enum SelectForm
  useEffect(() => {
    if (objs.length === 0) {
      setObjSelectForm(null);
      return; // Wait for objects to load
    }
    const items = objs.map((item: { id: string }) => ({value: item.id}));
    let initial_value: string = objId;
    if (items.length > 0 && !items.some((item: { value: string }) => item.value === initial_value)) {
      initial_value = items[0].value;
    }
    setObjSelectForm(
      <SelectForm
        id={'objs'}
        labelID={'objs-label'}
        label={props.obj_label}
        value={initial_value}
        setValue={setObjId}
        items={items}
        handleChange={() => {
        }}
      />
    );
    setObjId(initial_value);

  }, [objs, objId]);


  // Make view SelectForm
  useEffect(() => {
    if (views.length === 0) {
      setViewSelectForm(null);
      return; // Wait for views to load
    }
    const items = views.map((item: { id: string }) => ({value: item.id}));
    let initial_value: string = viewId;
    if (items.length > 0 && !items.some((item: { value: string }) => item.value === initial_value)) {
      initial_value = items[0].value;
    }
    setViewSelectForm(
      <SelectForm
        id={'views'}
        labelID={'views-label'}
        label={"Views"}
        value={initial_value}
        setValue={setViewId}
        items={items}
        handleChange={() => {
        }}
      />
    );
    setViewId(initial_value);

  }, [views, viewId]);

  const requestIdRef = useRef(0);

  // Make main content
  useEffect(() => {
    let isActive = true;
    const currentRequestId = ++requestIdRef.current;
    const makeMainContent = async () => {
      const posId: string = `bk-${props.obj_type}-vis-position`;
      const posElement = document.getElementById(posId);
      if (posElement) {
        while (posElement.firstChild) {
          posElement.removeChild(posElement.firstChild);
        }
      }
      if (objs.length === 0) {
        setMain(<div>No {props.obj_label} for project {proj_id}.</div>);
        return;
      }
      if (objId === '(None)') {
        setMain(<div>Currently selected object is (None)</div>);
        return;
      }
      // if objId not in objs:
      if (!objs.some((item: { id: string }) => item.id === objId)) {
        setMain(<div>Invalid selection</div>);
        return;
      }
      const bokehServerUrl: string = await getBokehServerUrl();
      const f = new BokehScriptFactory(
        bokehServerUrl,
        `/casm/${props.obj_type}/vis/`,
        {"proj_id": proj_id, "obj_id": objId, "view_id": viewId},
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
          {f.make(`bk-${props.obj_type}-vis`)}
        </>);
      }
    };
    makeMainContent();
  }, [proj_id, objId, viewId]);

  return (
    <div>
      <CenteredProjectLayout
        appbar={<ProjectAppBar
          toolbar_height={toolbar_height}
          selectFormOne={projectSelectForm}
          selectFormTwo={objSelectForm}
          selectFormThree={viewSelectForm}
        />}
        sidebar={
          <ProjectSidebar
            toolbarHeight={toolbar_height}
            current_page={props.obj_label}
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