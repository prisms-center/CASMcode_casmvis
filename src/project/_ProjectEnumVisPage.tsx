import {useEffect, useState} from 'react';
import axios from "axios";

import {useParams} from "react-router-dom";
import {useColorScheme} from "@mui/material/styles";

import CenteredProjectLayout from "./CenteredProjectLayout";
import ProjectAppBar from "./ProjectAppBar";
import ProjectSidebar from "./ProjectSideBar";
import LoadingMessage from "../components/LoadingMessage.tsx";


function getBokehScript({bokehUrl}: { bokehUrl: string }) {
  const [isLoading, setIsLoading] = useState(true);
  const [bokehScript, setBokehScript] = useState<string | null>(null);

  const fetchBokehApp = async () => {
    try {
      const response = await axios.get(bokehUrl, {
        headers: {
          'Accept': 'application/json', // Crucial for Bokeh to return JSON
        },
      });

      if (response.data && response.data.bokeh_script) {
        console.log(response.data.bokeh_script);
        setBokehScript(response.data);
        setIsLoading(false);
      } else {
        console.error('Bokeh script not found in response.');
      }
    } catch (error) {
      console.error('Error fetching Bokeh app:', error);
    }
  };

  useEffect(() => {
    fetchBokehApp();
  }, []);

  if (isLoading) {
    return <LoadingMessage/>;
  }

  return bokehScript;

  // Cleanup function (optional, but good practice).
  // return (<div dangerouslySetInnerHTML={{__html: bokehScript as string}}/>);
};

// {/*<BokehEmbed bokehUrl={`http://localhost:5000/casm/project/${proj_id}/enum/Y/vis/configurations/`}/>*/}

export default function ProjectEnumVisPage() {
  useColorScheme();
  const {project_id} = useParams<{ project_id: string }>();
  const [isLoading, setIsLoading] = useState(true);
  const [bokehScript, setBokehScript] = useState<string | null>(null);

  const proj_id: string = project_id as string;
  const toolbar_height = 45;

  const bokehUrl: string = `http://localhost:5000/casm/project/${proj_id}/enum/Y/vis/configurations/`;
  // console.log(getBokehScript({bokehUrl: `http://localhost:5000/casm/project/${proj_id}/enum/Y/vis/configurations/`}));

  const fetchBokehApp = async () => {
    try {
      const response = await axios.get(bokehUrl, {
        headers: {
          'Accept': 'application/json', // Crucial for Bokeh to return JSON
        },
      });

      if (response.data && response.data.bokeh_script) {
        console.log(response.data.bokeh_script);
        setBokehScript(response.data.bokeh_script);
        setIsLoading(false);
      } else {
        console.error('Bokeh script not found in response.');
      }
    } catch (error) {
      console.error('Error fetching Bokeh app:', error);
    }
  };

  useEffect(() => {
    fetchBokehApp();
  }, []);

  useEffect(() => {
    // fetchBokehApp();

    // const scriptId = 'eab801f8-1f27-41c8-a1f9-6a2505582108';
    const scriptId = 'bkscript';
    const bokehAppDiv = document.getElementById('bokeh-app'); // Get the div

    if (bokehAppDiv && bokehScript && !document.getElementById(scriptId)) {
      const script = document.createElement('script');
      // script.id = 'eab801f8-1f27-41c8-a1f9-6a2505582108';
      script.id = 'bkscript';
      script.type = 'text/javascript';
      script.innerHTML = `
        (function() {
          const xhr = new XMLHttpRequest();
          xhr.responseType = 'blob';
          xhr.open('GET', "http://localhost:5006/casm/enum/configurations/autoload.js?bokeh-autoload-element=${scriptId}&bokeh-app-path=/casm/enum/configurations&bokeh-absolute-url=http://localhost:5006/casm/enum/configurations&proj_id=MgCd_o&enum_id=Y", true);
          xhr.withCredentials = false;
          xhr.onload = function (event) {
            const script = document.createElement('script');
            const src = URL.createObjectURL(event.target.response);
            script.src = src;
            document.body.appendChild(script);
          };
          xhr.send();
        })();
      `;

      // // // Log the bokehScript content
      console.log('bokehScript content:', bokehScript);
      // // script.innerHTML = bokehScript;
      //
      // // Remove first and last lines from bokehScript:
      const scriptContent = bokehScript.split('\n').slice(1, -1).join('\n');
      //
      // // Log the cleaned bokehScript content
      console.log('Cleaned bokehScript content:', scriptContent);
      //
      // script.innerHTML = scriptContent; // Set the cleaned script content


      bokehAppDiv.appendChild(script);
    }

    // return () => {
    //   const existingScript = document.getElementById(scriptId);
    //   if (existingScript && existingScript.parentNode) {
    //     existingScript.parentNode.removeChild(existingScript);
    //   }
    // };

    return () => {
      const existingScript = document.getElementById(scriptId);
      const bokehAppDiv = document.getElementById('bokeh-app');
      const loadingMessage = bokehAppDiv?.querySelector('#loading-message');

      if (loadingMessage && bokehAppDiv) {
        bokehAppDiv.removeChild(loadingMessage);
      }

      if (existingScript && existingScript.parentNode) {
        existingScript.parentNode.removeChild(existingScript);
      }
    };
  }, [bokehScript]);

  // if (isLoading) {
  //   return <LoadingMessage/>;
  // }

  return (
    <CenteredProjectLayout
      appbar={<ProjectAppBar toolbar_height={toolbar_height}/>}
      sidebar={
        <ProjectSidebar
          toolbarHeight={toolbar_height}
          current_page={"Enumerations"}
          project_id={proj_id}/>
      }
      toolbar_height={toolbar_height}
    >
      <div id="bokeh-app">
        <div id="loading-message">
          <LoadingMessage/>
        </div>
      </div>
    </CenteredProjectLayout>
  );
}