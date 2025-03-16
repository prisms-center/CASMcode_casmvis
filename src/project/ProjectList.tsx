import {useEffect, useState} from "react";

import axios from "axios";
import {useNavigate} from "react-router-dom";

import Alert, {AlertColor} from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import StarBorderOutlinedIcon from "@mui/icons-material/StarBorderOutlined";
import StarIcon from "@mui/icons-material/Star";
import {DataGrid, GridColDef, GridRowSelectionModel} from "@mui/x-data-grid";

import {ProjectData} from "../lib/model";
import GridCellButton from "../components/GridCellButton";
import LoadingMessage from "../components/LoadingMessage";
import {DoFImageBox} from "../functions";
import {handleProjectRemoval} from "./functions";

export default function ProjectList() {
  const navigate = useNavigate();

  // Data state:
  const [isLoading, setIsLoading] = useState(true);
  const [isValid, setIsValid] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [starredProjects, setStarredProjects] = useState<Record<string, boolean>>({});

  // Snackbar state:
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState<AlertColor>('success');

  // Search query and row selection state:
  const [rowSelectionModel, setRowSelectionModel] = useState<GridRowSelectionModel>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchProjects = async () => {
    try {
      const response = await axios.get(
        'http://localhost:5000/casm/project/list/', {
          headers: {
            'Content-Type': 'application/json',
          }
        });
      const project_data: ProjectData[] = response.data;

      const starred_response = await axios.get(
        'http://localhost:5000/casm/project/starred/', {
          headers: {
            'Content-Type': 'application/json',
          }
        });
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
      setIsLoading(false);
      setIsValid(true);
    } catch (error: any) {
      console.error('Failed to get updated projects:', error);
      setIsLoading(false);
      setIsValid(false);
      setErrorMessage('Failed to update projects: ' + error.message);
      setSnackbarOpen(true);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  if (isLoading) {
    return <LoadingMessage/>;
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

  const removeProjects = async () => {
    if (rowSelectionModel.length === 0) {
      return;
    }

    // Remove each selected project:
    for (const row of rowSelectionModel) {
      const proj_id = row as string;
      await handleProjectRemoval(
        proj_id,
        setSnackbarSeverity,
        setSnackbarMessage,
        setSnackbarOpen,
      );
    }

    // Clear the selected rows:
    setRowSelectionModel([]);

    await fetchProjects();
  };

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

      // Send the updated starredProjects to the server
      axios.put('http://localhost:5000/casm/project/starred/', starred_only, {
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
        setSnackbarSeverity('error');
        setSnackbarMessage('Failed to update starred projects: ' + error.message);
        setSnackbarOpen(true);
      });

      return new_starred;
    });
  };

  const handleProjectClick = (proj_id: string) => {
    navigate(`/project/${proj_id}/prim/vis`);
  };

  const handlePrimCopy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setSnackbarSeverity('success');
      setSnackbarMessage('Copied Prim JSON to clipboard!');
      setSnackbarOpen(true);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };

  const handlePathCopy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setSnackbarSeverity('success');
      setSnackbarMessage('Copied project path to clipboard!');
      setSnackbarOpen(true);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };

  const filteredProjects = projects.filter((project) =>
    project.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const columns: GridColDef[] = [
    {
      field: 'star',
      headerName: '',
      width: 60,
      sortable: false,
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
      sortable: false,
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
      sortable: false,
      renderCell: (params) => {

        const prim_str = params.value as string;

        // Make a ContentCopyOutlinedIcon with tooltip showing the project_path:
        return (
          <Tooltip title={"Copy Prim JSON"} enterDelay={700} placement="top-start">
            <div style={{height: '100%', width: '100%'}}>
              <GridCellButton onClick={() => handlePrimCopy(prim_str)}>
                <ContentCopyOutlinedIcon/>
              </GridCellButton>
            </div>
          </Tooltip>
        );
      }
    },
    {
      field: 'project_path', headerName: 'Path',
      width: 60,
      sortable: false,
      renderCell: (params) => {

        const project_path = params.value as string;

        // Make a FolderOutlinedIcon with tooltip showing the project_path:
        return (
          <Tooltip title={"Copy project path"} enterDelay={700} placement="top-start">
            <div style={{height: '100%', width: '100%'}}>
              <GridCellButton onClick={() => handlePathCopy(project_path)}>
                <FolderOutlinedIcon/>
              </GridCellButton>
            </div>
          </Tooltip>
        );
      }
    },
  ];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        margin: '20px 0px 60px 0px',
      }}>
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
              width: '300px',
            }}
          />
          <Tooltip title={"Remove projects from the app (does not delete any files)"} enterDelay={700}
                   placement="top-start">
            <span>
              <Button
                variant="contained"
                onClick={removeProjects}
                disabled={rowSelectionModel.length === 0}
              >
                Remove
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={"Find existing projects to add to the app"} enterDelay={700}
                   placement="top-start">
            <Button
              variant="contained"
              onClick={() => {
                navigate('/project/find');
              }}
            >
              Find
            </Button>
          </Tooltip>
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
        checkboxSelection
        onRowSelectionModelChange={(newRowSelectionModel) => {
          setRowSelectionModel(newRowSelectionModel);
        }}
        rowSelectionModel={rowSelectionModel}
      />
      <Snackbar open={snackbarOpen} autoHideDuration={6000} onClose={handleSnackbarClose}>
        <Alert onClose={handleSnackbarClose} severity={snackbarSeverity} sx={{width: '100%'}}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
      <div id="dialog-remove-project"></div>
    </div>
  );
}