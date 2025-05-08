import {useState, useEffect, ReactElement} from 'react';
import {useNavigate, useParams} from "react-router-dom";
import {useColorScheme} from "@mui/material/styles";
import {SelectChangeEvent} from '@mui/material/Select';

import CenteredProjectLayout from "./CenteredProjectLayout";
import ProjectAppBar from "./ProjectAppBar";
import ProjectSidebar from "./ProjectSideBar";
import {ProjectProvider, useProject} from "./ProjectContext";
import {getBokehServerUrl} from "../functions";
import NotFound from "../components/NotFound.tsx";
import SelectForm from "../components/SelectForm.tsx";
import {ProjectData} from "../lib/model.ts";
import Typography from "@mui/material/Typography";

class BokehScriptFactory {

  // Example: "http://localhost:5006" (bokeh server)
  bokehHost: string;

  // Example: "/casm/enum/configurations/"
  bokehAppPath: string;

  // Example: "http://localhost:5006/casm/enum/configurations/"
  bokehAppUrl: string;

  // Example: {"proj_id": "MgCd", "enum_id": "occ_by_supercell.1"}
  bokehAppParams: Record<string, string>;

  // Example: "bokeh-script-position"
  bokehScriptPositionId: string;

  // Example: "http://localhost:5006/casm/enum/configurations/?proj_id=MgCd&enum_id=occ_by_supercell.1"
  bokehAbsoluteUrl: string;

  // Example: "http://localhost:5006/autoload.js?" +
  // "bokeh-autoload-element=bokeh-script-position" +
  // "&bokeh-app-path=/casm/enum/configurations/" +
  // "&bokeh-absolute-url=http://localhost:5006/casm/enum/configurations/?proj_id=MgCd&enum_id=occ_by_supercell.1"
  bokehScriptUrl: string;

  constructor(bokehHost: string, bokehAppPath: string, bokehAppParams: any, bokehScriptPositionId: string) {
    this.bokehHost = bokehHost;
    this.bokehAppPath = bokehAppPath;
    this.bokehAppParams = bokehAppParams;
    this.bokehScriptPositionId = bokehScriptPositionId;

    // get path without the trailing slash:
    let bokehAppPathNoTrailingSlash = this.bokehAppPath;
    if (bokehAppPathNoTrailingSlash.endsWith("/")) {
      bokehAppPathNoTrailingSlash = bokehAppPathNoTrailingSlash.slice(0, -1);
    }

    this.bokehAppUrl = bokehHost + bokehAppPathNoTrailingSlash + "/";
    console.log("bokehAppUrl: ", this.bokehAppUrl);

    this.bokehAbsoluteUrl = bokehHost + bokehAppPathNoTrailingSlash;
    // Object.keys(absoluteUrlParams).forEach(
    //   key => _bokehAbsoluteUrl.searchParams.append(key, absoluteUrlParams[key]));
    // this.bokehAbsoluteUrl = _bokehAbsoluteUrl.toString();
    console.log("bokehAbsoluteUrl: ", this.bokehAbsoluteUrl);

    const _autoloadUrl = new URL("autoload.js", this.bokehAppUrl);
    console.log("autoloadUrl: ", _autoloadUrl.toString());

    const scriptUrlParams: any = {
      "bokeh-autoload-element": this.bokehScriptPositionId,
      "bokeh-app-path": bokehAppPathNoTrailingSlash,
      "bokeh-absolute-url": this.bokehAbsoluteUrl,
    }
    console.log("scriptUrlParams: ", scriptUrlParams);

    // const _bokehScriptUrl: URL = _autoloadUrl;
    // Object.keys(scriptUrlParams).forEach(
    //   key => _bokehScriptUrl.searchParams.append(key, scriptUrlParams[key]));
    // this.bokehScriptUrl = _bokehScriptUrl.toString();

    // this.bokehScriptUrl = _autoloadUrl.toString() +
    //   '?' + "bokeh-autoload-element" + "=" + scriptUrlParams["bokeh-autoload-element"] +
    //   '&' + "bokeh-app-path" + "=" + scriptUrlParams["bokeh-app-path"] +
    //   '&' + "bokeh-absolute-url" + "=" + scriptUrlParams["bokeh-absolute-url"];

    this.bokehScriptUrl = _autoloadUrl.toString();
    let index: number = 0;
    for (const key in scriptUrlParams) {
      if (index === 0) {
        this.bokehScriptUrl += '?' + key + '=' + scriptUrlParams[key];
      } else {
        this.bokehScriptUrl += '&' + key + '=' + scriptUrlParams[key];
      }
      index++;
    }
    for (const key in this.bokehAppParams) {
      if (index === 0) {
        this.bokehScriptUrl += '&' + key + '=' + this.bokehAppParams[key];
      } else {
        this.bokehScriptUrl += '&' + key + '=' + this.bokehAppParams[key];
      }
      index++;
    }
    console.log("bokehScriptUrl: ", this.bokehScriptUrl);
  }

  make(scriptId: string) {
    const xhr = new XMLHttpRequest();
    xhr.responseType = 'blob';
    xhr.open('GET', this.bokehScriptUrl, true);
    xhr.withCredentials = false;
    const bokehScriptPositionId = this.bokehScriptPositionId;
    xhr.onload = function (event) {
      console.log("factory onload - begin");
      const target = event.target as XMLHttpRequest;
      if (target) {
        console.log("factory target");
        const script = document.createElement('script');
        const src = URL.createObjectURL(target.response);
        script.src = src;
        script.id = scriptId;

        const posElement = document.getElementById(bokehScriptPositionId);
        if (posElement) {
          console.log("Trigger: factory append script - existing pos element");
          const scriptElement = document.getElementById(scriptId);
          if (!scriptElement) {
            console.log("Trigger: factory append script - no existing script element");
            console.log(script);
            posElement.appendChild(script);
          }
        } else {
          console.log("Trigger: factory append script - no existing pos element");
        }
      }
    };
    console.log("factory send");
    xhr.send();
    console.log("factory return");
    return <div id={"bokeh-app-factory-div"}/>;
  };
}

interface ProjectObjectVisPageImpl {
  obj_type: string;
  obj_label: string;
}

export function ProjectObjectVisPageImpl(props: ProjectObjectVisPageImpl) {
  console.log("Trigger: begin ProjectEnumVisPageImpl");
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

  // -- Object selection state --
  const [objId, setObjId] = useState<string>('null');
  const [objs, setObjs] = useState<{ id: string }[]>([]);
  const [objSelectForm, setObjSelectForm] = useState<React.ReactElement | null>(null);

  // -- View selection state --
  const [viewId, setViewId] = useState<string>('null');
  const [views, setViews] = useState<{ id: string }[]>([]);
  const [viewSelectForm, setViewSelectForm] = useState<React.ReactElement | null>(null);

  // -- Main content --
  const [main, setMain] = useState<ReactElement>(<div>Loading...</div>);


  const handleProjectChange = (event: SelectChangeEvent<string>) => {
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
      if (data) {
        setObjs(data);
        setViews([{"id": "configuration_set"}, {"id": "configuration_list"}])
      }
    };
    fetchData();
  }, [proj_id]);

  // Make enum SelectForm
  useEffect(() => {
    const items = objs.map((item: { id: string }) => ({value: item.id}));
    if (items.length === 0) {
      items.push({value: '(None)'});
    }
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

  }, [proj_id, objs, objId]);


  // Make view SelectForm
  useEffect(() => {
    const items = views.map((item: { id: string }) => ({value: item.id}));
    if (items.length === 0) {
      items.push({value: '(None)'});
    }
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

  }, [proj_id, views, viewId]);

  // Make main content
  useEffect(() => {
    const makeMainContent = async () => {
      if (objs.length === 0) {
        setMain(<div>No {props.obj_label}.</div>);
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
      const posId: string = `bk-${props.obj_type}-vis-configurations-position`;
      const bokehServerUrl: string = await getBokehServerUrl();
      const f = new BokehScriptFactory(
        bokehServerUrl,
        `/casm/${props.obj_type}/vis/`,
        {"proj_id": proj_id, "obj_id": objId, "view_id": viewId},
        posId,
      );
      const posElement = document.getElementById(posId);
      if (posElement) {
        while (posElement.firstChild) {
          posElement.removeChild(posElement.firstChild);
        }
      }
      setMain(<>
        <div id={posId}></div>
        {f.make(`bk-${props.obj_type}-vis-configurations`)}
      </>);
    };
    makeMainContent();
  }, [objId, viewId]);

  return (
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
      <Typography>
        Project: {selectedProject}
      </Typography>
      <Typography>
        Object: {objId}
      </Typography>
      {main}
    </CenteredProjectLayout>
  );
}

export default function ProjectEnumVisPage() {
  console.log("Trigger: ProjectEnumVisPage");
  return (
    <ProjectProvider>
      <ProjectObjectVisPageImpl
        obj_type={"enum"}
        obj_label={"Enumerations"}
      />
    </ProjectProvider>);
}
