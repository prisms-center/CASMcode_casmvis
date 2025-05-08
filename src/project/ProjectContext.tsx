import {createContext, useContext, useState, ReactElement, ReactNode, Dispatch, SetStateAction} from 'react';
import axios from "axios";
import {AlertColor} from "@mui/material/Alert";
import {getApiServerUrl} from "../functions";
import {ProjectData} from "../lib/model.ts";
import SelectForm from "../components/SelectForm";
import {SelectChangeEvent} from "@mui/material/Select";

interface ProjectContextProps {

  // -- Projects data --
  fetchProjects: (force?: boolean) => Promise<{
    projects: ProjectData[];
    starredProjects: Record<string, boolean>;
  } | null>;

  // -- Project objects data --
  fetchProjectObjects: (proj_id: string, obj_type: string, force?: boolean) => Promise<{ id: string }[] | null>;

  // -- Make object select form --
  makeProjectSelectForm: (
    selectedProject: string,
    setSelectedProject: Dispatch<SetStateAction<string>>,
    handleChange: (event: SelectChangeEvent<string>) => void,
  ) => Promise<ReactElement>;

  makeObjectSelectForm: (
    proj_id: string,
    obj_type: string,
    label: string,
    selectedObject: string,
    setSelectedObject: Dispatch<SetStateAction<string>>,
    handleChange: (event: SelectChangeEvent<string>) => void,
  ) => Promise<ReactElement>;

  // -- Snackbar state --
  snackbarOpen: boolean;
  setSnackbarOpen: (open: boolean) => void;
  snackbarMessage: string;
  setSnackbarMessage: (message: string) => void;
  snackbarSeverity: AlertColor;
  setSnackbarSeverity: (severity: AlertColor) => void;
}

const ProjectContext = createContext<ProjectContextProps | undefined>(undefined);

export const ProjectProvider = ({children}: { children: ReactNode }) => {

  // -- Projects data --
  const [projectsIsLoading, setProjectsIsLoading] = useState(true);
  const [projectsIsValid, setProjectsIsValid] = useState(false);
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [starredProjects, setStarredProjects] = useState<Record<string, boolean>>({});

  // -- Project objects data --
  const [projectObjects, setProjectObjects] = useState<Record<string, { id: string }[]>>({});

  // Snackbar state:
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState<AlertColor>('success');

  const fetchProjects = async (force: boolean = false) => {

    const apiServerUrl: string = await getApiServerUrl();
    const baseUrl: string = `${apiServerUrl}/casm/project/`;

    if (!force) {
      if (!projectsIsLoading && projectsIsValid) {
        return {projects, starredProjects};
      }
    }

    try {
      const response = await axios.get(
        `${baseUrl}list/`, {
          headers: {
            'Content-Type': 'application/json',
          }
        });
      const project_data: ProjectData[] = response.data;

      const starred_response = await axios.get(
        `${baseUrl}starred/`, {
          headers: {
            'Content-Type': 'application/json',
          }
        });
      console.log(starred_response.data);
      const inStarredProjects: Record<string, boolean> = starred_response.data.reduce(
        (acc: Record<string, boolean>, item: string) => {
          acc[item] = true;
          return acc;
        }, {});

      // Crate projects from project_data, sorting by star status and ID:
      project_data.sort((a: ProjectData, b: ProjectData) => {
        if (a.id in inStarredProjects && !(b.id in inStarredProjects)) {
          return -1;
        }
        if (!(a.id in inStarredProjects) && b.id in inStarredProjects) {
          return 1;
        }
        return a.id.localeCompare(b.id);
      });

      setProjects(project_data);
      setStarredProjects(inStarredProjects);
      setProjectsIsLoading(false);
      setProjectsIsValid(true);
      return {projects: project_data, starredProjects: inStarredProjects};
    } catch (error: any) {
      console.error('Failed to get updated projects:', error);
      setProjectsIsLoading(false);
      setProjectsIsValid(false);
      setSnackbarMessage('Failed to update projects: ' + error.message);
      setSnackbarOpen(true);
      return null;
    }
  };

  // A function that returns a list of a type of object (enum, bset, etc.) for a given
  // project ID, using GET ${baseUrl}:proj_id/:obj_type/list/. Each response is a list
  // of objects:
  const fetchProjectObjects = async (proj_id: string, obj_type: string, force: boolean = false) => {
    const apiServerUrl: string = await getApiServerUrl();
    const baseUrl: string = `${apiServerUrl}/casm/project/`;

    const cacheKey = `${proj_id}-${obj_type}`;
    if (!force && projectObjects[cacheKey]) {
      return projectObjects[cacheKey];
    }

    try {
      const response = await axios.get(
        `${baseUrl}${proj_id}/${obj_type}/list/`, {
          headers: {
            'Content-Type': 'application/json',
          }
        });
      const data = response.data;
      console.log(`Fetched ${obj_type} objects for project ${proj_id}:`, data);
      setProjectObjects(prevCache => ({...prevCache, [cacheKey]: data}));
      return data;
    } catch (error: any) {
      console.error(`Failed to refresh ${obj_type} objects:`, error);
      setSnackbarMessage(`Failed to refresh ${obj_type} objects:` + error.message);
      setSnackbarOpen(true);
      return null;
    }
  };

  // A function that makes a SelectForm component for selecting projects by proj_id,
  // using fetchProjects, where items in the SelectForm use the id of the project:
  const makeProjectSelectForm = async (
    selectedProject: string,
    setSelectedProject: Dispatch<SetStateAction<string>>,
    handleChange: (event: SelectChangeEvent<string>) => void,
  ) => {
    let data = await fetchProjects();
    let defaultInitialProject = "(None)";
    if (data === null) {
      data = {projects: [], starredProjects: {}};
      defaultInitialProject = "(Error)";
    }
    const items = (data?.projects ?? []).map((item: ProjectData) => ({value: item.id}));
    if (items.length === 0) {
      items.push({value: defaultInitialProject});
      setSelectedProject(defaultInitialProject);
      handleChange = () => {
      };
    }
    if (items.length > 0 && !items.some(item => item.value === selectedProject)) {
      setSelectedProject(items[0].value);
    }


    return (
      <SelectForm
        id={'projects'}
        labelID={'projects-label'}
        label={'Projects'}
        value={selectedProject}
        setValue={setSelectedProject}
        items={items}
        handleChange={handleChange}
      />
    );
  }


  const makeObjectSelectForm = async (
    proj_id: string,
    obj_type: string,
    label: string,
    selectedObject: string,
    setSelectedObject: Dispatch<SetStateAction<string>>,
    handleChange: (event: SelectChangeEvent<string>) => void,
  ) => {
    let data = await fetchProjectObjects(proj_id, obj_type);
    console.log(`Form: Fetched ${obj_type} objects for project ${proj_id}`);
    let defaultInitialObject = "(None)";
    if (data === null) {
      data = [];
      defaultInitialObject = "(Error)";
    }

    const items = data.map((item: { id: string }) => ({value: item.id}));
    if (items.length === 0) {
      items.push({value: defaultInitialObject});
      setSelectedObject(defaultInitialObject);
      handleChange = () => {
      };
    }
    if (!selectedObject) {
      setSelectedObject(items[0].value);
    }

    return (
      <SelectForm
        id={`${proj_id}-${obj_type}`}
        labelID={`${proj_id}-${obj_type}-label`}
        label={label}
        value={selectedObject}
        setValue={setSelectedObject}
        items={items}
        handleChange={handleChange}
      />
    );
  }


  return (
    <ProjectContext.Provider
      value={{
        fetchProjects,
        fetchProjectObjects,
        snackbarOpen, setSnackbarOpen,
        snackbarMessage, setSnackbarMessage,
        snackbarSeverity, setSnackbarSeverity,
        makeProjectSelectForm, makeObjectSelectForm,
      }}>
      {children}
    </ProjectContext.Provider>
  );
};

export const useProject = () => {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
};