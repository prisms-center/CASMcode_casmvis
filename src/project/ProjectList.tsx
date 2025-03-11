import {useEffect, useState} from "react";

import useSWR from "swr";
import axios from "axios";
import {useNavigate} from "react-router-dom";

import {DataGrid, GridColDef} from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import {DoFImageBox} from "../functions.tsx";
import Tooltip from "@mui/material/Tooltip";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import Snackbar from "@mui/material/Snackbar";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import StarBorderOutlinedIcon from "@mui/icons-material/StarBorderOutlined";
import StarIcon from "@mui/icons-material/Star";
import Alert from "@mui/material/Alert";

import {useProject} from "./ProjectContext.tsx";
import {ProjectData} from "../lib/model.ts";
import GridCellButton from "../components/GridCellButton";
import Typography from "@mui/material/Typography";

const fetcher = (url: string) => axios.get(url, {
  headers: {
    'Content-Type': 'application/json',
    // Add any other headers required by the server
  }
}).then(res => res.data);


// import Select, {SelectChangeEvent} from "@mui/material/Select";
// import MenuItem from "@mui/material/MenuItem";
// import SelectForm from "../components/SelectForm";
import BasicMenu from "../components/BasicMenu";

function AddProjectMenu() {
  return (<BasicMenu
    id={"add-project"}
    label={"+Add"}
    choices={[
      "From Directory",
      "From File",
    ]}
    handleChoice={(choice: string) => {
      console.log("Choice:", choice);
    }}
  />);
}

export default function ProjectList() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [isValid, setIsValid] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const {setSelectedProjectID, setTopProjectID} = useProject();
  const [primSnackbarOpen, setPrimSnackbarOpen] = useState(false);
  const [pathSnackbarOpen, setPathSnackbarOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [starredProjects, setStarredProjects] = useState<Record<string, boolean>>({});
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Get the list of projects and starred projects:
  const {data: project_data, error: project_error} = useSWR('http://localhost:5000/casm/project/list', fetcher);
  const {data: starred_data, error: starred_error} = useSWR('http://localhost:5000/casm/project/starred', fetcher);

  console.log("ProjectList: project_data:", project_data);
  console.log("ProjectList: starred_data:", starred_data);

  useEffect(() => {

    // Process projects list:
    if (project_error) {
      setIsValid(false);
      setErrorMessage(project_error);
      return;
    }
    if (!project_data) {
      setIsLoading(true);
      return;
    }

    // Process starred projects:
    if (starred_error) {
      setIsValid(false);
      setErrorMessage(starred_error);
      return;
    }
    if (!starred_data) {
      setIsLoading(true);
      return;
    }

    const inStarredProjects: Record<string, boolean> = starred_data.reduce((acc: Record<string, boolean>, item: string) => {
      acc[item] = true;
      return acc;
    }, {});

    console.log("ProjectList: inStarredProjects:", inStarredProjects);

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

    //project_data.map((item: ProjectData) => new ProjectData(item))

    setProjects(project_data);
    setStarredProjects(inStarredProjects);
    setIsLoading(false);
  }, [project_data, project_error, starred_data, starred_error]);

  if (isLoading) {
    return <div>Loading...</div>;
  }
  if (!isValid) {
    return <div>Error: {errorMessage}</div>;
  }

  let dof_width = 200;
  for (const project of projects) {
    const width = 70 * project.generic_dof.length;
    if (width > dof_width) {
      dof_width = width;
    }
  }

  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
  };

  const handleStarClick = (proj_id: string) => {
    setStarredProjects((prev) => {
      const new_starred = {...prev};
      const was_starred = proj_id in prev;

      if (was_starred) {
        delete new_starred[proj_id];
      } else {
        new_starred[proj_id] = true;
      }

      // Create a list of starred projects - only those with value true:
      const starred_only: string[] = Object.keys(new_starred).filter((key) => new_starred[key]);
      console.log('Starred projects:', starred_only);

      // Send the updated starredProjects to the server
      axios.put('http://localhost:5000/casm/project/starred', starred_only, {
        headers: {
          'Content-Type': 'application/json',
        }
      }).then(response => {
        console.log('Starred projects updated:', response.data);
      }).catch(error => {
        console.error('Failed to update starred projects:', error);
        // Revert to the previous state if the request fails
        setStarredProjects(prev);
        // Show the error message in a Snackbar
        setSnackbarMessage('Failed to update starred projects: ' + error.message);
        setSnackbarOpen(true);
      });

      return new_starred;
    });
  };

  const handleProjectClick = (proj_id: string) => {
    setSelectedProjectID(proj_id);
    setTopProjectID(projects.map((project: ProjectData) => project.id));
    navigate('/project/enum/vis');
  };

  const handlePrimCopy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setPrimSnackbarOpen(true);
      console.log('Copied to clipboard:', text);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };
  const handlePrimSnackbarClose = () => {
    setPrimSnackbarOpen(false);
  };

  const handlePathCopy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setPathSnackbarOpen(true);
      console.log('Copied to clipboard:', text);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };
  const handlePathSnackbarClose = () => {
    setPathSnackbarOpen(false);
  };

  const filteredProjects = projects.filter((project) =>
    project.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // const projects: ProjectData[] = data.projects;
  const columns: GridColDef[] = [
    {
      field: 'star',
      headerName: '',
      width: 60,
      sortable: false, // Disable sorting for this column
      renderCell: (params) => {

        const proj_id = params.row.id;
        const is_starred = starredProjects[proj_id] || false;

        return (
          <Tooltip title={"Star projects to make them appear in Project selection menus"} enterDelay={700}
                   placement="top-start">
            <div style={{height: '100%', width: '100%'}}>

              <GridCellButton onClick={() => handleStarClick(proj_id)}>
                {is_starred ? <StarIcon/> : <StarBorderOutlinedIcon/>}
              </GridCellButton>
            </div>
          </Tooltip>
        );
      }
    },
    {
      field: 'id',
      headerName: 'ID',
      flex: 1,
      minWidth: 100,
      renderCell: (params) => {

        const proj_id = params.value as string;

        return (
          <Tooltip title={"Goto project"} enterDelay={700}
                   placement="top-start">
            <div style={{height: '100%', width: '100%'}}>
              <GridCellButton onClick={() => handleProjectClick(proj_id)}>
                {params.value}
              </GridCellButton>
            </div>
          </Tooltip>
        );
      }
    },
    {
      field: 'generic_dof',
      headerName: 'Degrees of Freedom',
      width: dof_width,
      sortable: false, // Disable sorting for this column
      renderCell: (params) => {

        const dof = params.value as string[];
        const has_occ = dof.includes("occ");
        const has_strain = dof.includes("strain");
        const has_disp = dof.includes("disp");
        const has_magspin = dof.includes("magspin");

        return (
          <Box sx={{padding: '0px 10px'}}>
            <DoFImageBox occ={has_occ} strain={has_strain} disp={has_disp} magspin={has_magspin}/>
          </Box>
        );
      }
    },
    {
      field: 'prim_str', headerName: 'Prim',
      width: 60,
      sortable: false, // Disable sorting for this column
      renderCell: (params) => {

        const prim_str = params.value as string;
        const msg = "Copied Prim JSON to clipboard!";

        // Make a ContentCopyOutlinedIcon with tooltip showing the project_path:
        return (
          <Tooltip title={"Copy Prim JSON"} enterDelay={700} placement="top-start">
            <div style={{height: '100%', width: '100%'}}>
              <GridCellButton onClick={() => handlePrimCopy(prim_str)}>
                <ContentCopyOutlinedIcon/>
                <Snackbar
                  open={primSnackbarOpen}
                  autoHideDuration={1000}
                  onClose={handlePrimSnackbarClose}
                  message={msg}
                  anchorOrigin={{vertical: 'bottom', horizontal: 'center'}}
                />
              </GridCellButton>
            </div>
          </Tooltip>
        );
      }
    },
    {
      field: 'project_path', headerName: 'Path',
      width: 60,
      sortable: false, // Disable sorting for this column
      renderCell: (params) => {

        const project_path = params.value as string;
        const msg = "Copied project path to clipboard!";

        // Make a FolderOutlinedIcon with tooltip showing the project_path:
        return (
          <Tooltip title={"Copy project path"} enterDelay={700} placement="top-start">
            <div style={{height: '100%', width: '100%'}}>
              <GridCellButton onClick={() => handlePathCopy(project_path)}>
                <FolderOutlinedIcon/>
                <Snackbar
                  open={pathSnackbarOpen}
                  autoHideDuration={1000}
                  onClose={handlePathSnackbarClose}
                  message={msg}
                  anchorOrigin={{vertical: 'bottom', horizontal: 'center'}}
                />
              </GridCellButton>
            </div>
          </Tooltip>
        );
      }
    },
  ];

  return (
    <div style={{display: 'flex', flexDirection: 'column'}}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Typography
          variant="h4"
          sx={{
            margin: '0px 0px',
            padding: '20px 20px',
            textAlign: 'left',
          }}
        >
          Projects:
        </Typography>
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'right',
            gap: '10px',
          }}
        >
          <TextField
            label="Search Projects"
            variant="outlined"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            size={'small'}
            sx={{
              // marginBottom: '16px',
              width: '300px',
            }}
            // slotProps={{
            //   input: {sx: {height: '40px'}},
            // }}
          />
          {AddProjectMenu()}
        </Box>
      </Box>
      <DataGrid
        sx={{
          '& .MuiDataGrid-columnHeaderTitle': {fontWeight: 700},
          '& .MuiDataGrid-cell': {padding: '0px'},
        }}
        rows={filteredProjects}
        columns={columns}
        disableRowSelectionOnClick
      />
      <Snackbar open={snackbarOpen} autoHideDuration={6000} onClose={handleSnackbarClose}>
        <Alert onClose={handleSnackbarClose} severity="error" sx={{width: '100%'}}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </div>
  );
}