import axios from "axios";
import {useEffect, useState} from "react";
import {useNavigate} from "react-router-dom";
import {DataGrid, GridColDef, GridRowSelectionModel} from "@mui/x-data-grid";
import FolderIcon from "@mui/icons-material/Folder";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import RefreshIcon from '@mui/icons-material/Refresh';
import Alert from "@mui/material/Alert";
import {AlertColor} from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import {getApiServerUrl} from "../functions";
import LoadingMessage from "../components/LoadingMessage";
import GridCellButton from "../components/GridCellButton";
import {ProjectData, FileItem} from "../lib/model.ts";
import {
  addCasmProject,
  handleProjectRemoval
} from "./functions";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";

export default function FileList() {
  const navigate = useNavigate();

  // Data state:
  const [isLoading, setIsLoading] = useState(true);
  const [isValid, setIsValid] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [parentPath, setParentPath] = useState<string | undefined>(undefined);
  const [files, setFiles] = useState<FileItem[]>([]);

  // Snackbar state:
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState<AlertColor>('success');

  // Search query and row selection state:
  const [searchQuery, setSearchQuery] = useState('');
  const [rowSelectionModel, setRowSelectionModel] = useState<GridRowSelectionModel>([]);


  const fetchProjects = async () => {
    try {
      const apiServerUrl = await getApiServerUrl();
      const response = await axios.get(
        `${apiServerUrl}/casm/project/list/`,
        {
          headers: {
            'Content-Type': 'application/json',
          }
        });
      setProjects(response.data.map((project: ProjectData) => project));
    } catch (error: any) {
      console.error('Failed to get updated projects:', error);
      setIsValid(false);
      setErrorMessage('Failed to update projects: ' + error.message);
      setSnackbarOpen(true);
    }
  };

  const fetchFiles = async () => {
    setIsLoading(true);
    await fetchProjects();
    const request_data = parentPath ? {path: parentPath} : {};

    try {
      const apiServerUrl = await getApiServerUrl();
      const response = await axios.post(`${apiServerUrl}/files/`, request_data, {
        headers: {
          'Content-Type': 'application/json',
        }
      });
      let files_data: FileItem[] = response.data.map((file: { path: string, is_dir: boolean }) => {
        return new FileItem({path: file.path, is_dir: file.is_dir});
      });
      files_data.sort((a: FileItem, b: FileItem) => {
        if (a.is_dir === b.is_dir) {
          return a.path.localeCompare(b.path);
        }
        return a.is_dir ? -1 : 1;
      });

      setFiles(files_data);
      setIsLoading(false);
    } catch (error: any) {
      console.error('Failed to get files:', error);
      setIsValid(false);
      setErrorMessage('Failed to update files: ' + error.message);
      setSnackbarOpen(true);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, [parentPath]);

  if (isLoading) {
    return <LoadingMessage/>;
  }

  if (!isValid) {
    return <div>Error: {errorMessage}</div>;
  }

  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
  };

  const handleFolderClick = (parent_path: string) => {
    setParentPath(parent_path);
  };

  const handlePathCopy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setSnackbarMessage("Copied path to clipboard!");
      setSnackbarSeverity('success');
      setSnackbarOpen(true);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };

  const removeProjects = async () => {
    if (rowSelectionModel.length === 0) {
      return;
    }

    // Remove each selected project:
    for (const row of rowSelectionModel) {
      const selectedFile = files.find((file) => file.id === row);
      if (!selectedFile) {
        console.error('Failed to find file matching id:', row);
        continue;
      }

      const selectedProject = projects.find((project) => project.project_path === selectedFile.path);
      if (!selectedProject) {
        console.error('Failed to find project matching path: ', selectedFile.path);
        setSnackbarMessage('Failed: ' + selectedFile.path + ' is not a currently added project');
        setSnackbarSeverity('error');
        setSnackbarOpen(true);
        await new Promise(resolve => setTimeout(resolve, 2000));
        setSnackbarOpen(false);
        continue;
      }
      const proj_id = selectedProject.id;

      await handleProjectRemoval(
        proj_id,
        setSnackbarSeverity,
        setSnackbarMessage,
        setSnackbarOpen,
      );
    }

    // Clear the selected rows:
    setRowSelectionModel([]);

    // Refresh the projects list:
    await fetchProjects();
  };

  const addProjects = async () => {
    const messages: string[] = [];
    const severity: string[] = [];

    // Try to add each selected directory as a CASM project:
    for (const row of rowSelectionModel) {
      const selectedFile = files.find((file) => file.id === row);
      if (!selectedFile) {
        console.error('Failed to find selected file:', row);
        messages.push('Failed: ' + row + ' ' + '(could not get file path due to unknown error)');
        severity.push('error');
        continue;
      }
      if (!selectedFile.is_dir) {
        console.error('Selected file is not a directory:', selectedFile.path);
        messages.push('Failed: ' + selectedFile.path + ' ' + 'is not a directory');
        severity.push('error');
        continue;
      }

      try {
        const {data, errorMessage} = await addCasmProject(selectedFile);
        if (data) {
          messages.push('Added project: ' + selectedFile.path + ' with ID: ' + data.id);
          severity.push('success');
        } else {
          messages.push('Failed: ' + errorMessage);
          severity.push('error');
        }
      } catch (error: any) {
        const errorMessage = error.response?.data?.error ? error.response.data.error : error.message;
        messages.push('Failed to add project: ' + selectedFile.path + ' ' + errorMessage);
        severity.push('error');
      }
    }

    for (const [index, message] of messages.entries()) {
      let timeout = 400;
      let gap = 100;
      if (severity[index] === 'error') {
        timeout = 2000;
        gap = 500;
      }

      setSnackbarMessage(message);
      setSnackbarSeverity(severity[index] as AlertColor);
      setSnackbarOpen(true);
      await new Promise(resolve => setTimeout(resolve, timeout));
      setSnackbarOpen(false);
      await new Promise(resolve => setTimeout(resolve, gap));
    }

    // Clear the selected rows:
    setRowSelectionModel([]);

    // Refresh the projects list:
    await fetchProjects();
  };

  // Filter files based on search query:
  const filteredFiles = files.filter((file) => {
    return file.id.toLowerCase().includes(searchQuery.toLowerCase());
  });

  // MUI DataGrid with columns: icon (file or directory), file.name
  const columns: GridColDef[] = [
    {
      field: 'id',
      headerName: 'Name',
      flex: 1,
      minWidth: 400,
      renderCell: (params) => {
        // if file is a directory, show a folder icon and make it clickable:
        if (params.row.is_dir) {
          return (
            <Button
              variant="text"
              startIcon={<FolderIcon/>}
              onClick={() => handleFolderClick(params.row.path)}
              style={{
                height: '100%',
                width: '100%',
                justifyContent: 'flex-start',
                textTransform: 'none',
              }}
              sx={{
                color: 'text.primary',
              }}
            >
              {params.value}
            </Button>
          );
        }
        // if file is not a directory, do not make it clickable:
        else {
          return (
            <Button
              variant="text"
              startIcon={<InsertDriveFileIcon/>}
              style={{
                height: '100%', width: '100%', justifyContent: 'flex-start', textTransform: 'none'
              }}
              disabled
            >
              {params.value}
            </Button>
          );
        }
      }
    },
    {
      field: 'is_added',
      headerName: 'Added',
      width: 60,
      sortable: false,
      renderCell: (params) => {


        // const isAdded = params.row.is_dir && addedProjects.includes(params.row.path);
        const project_id = projects.find((project) => project.project_path === params.row.path)?.id;
        const isAdded = project_id !== undefined;

        if (!isAdded) {
          return null;
        }

        return (
          <Tooltip title={project_id} enterDelay={700} placement="top-start">
            <div style={{height: '100%', width: '100%'}}>
              <CheckCircleOutlineIcon
                // style={{color: 'primary.main'}}
                sx={{color: 'success.main'}}
              />
            </div>
          </Tooltip>
        );
      }
    },
    {
      field: 'path',
      headerName: 'Path',
      width: 60,
      sortable: false, // Disable sorting for this column
      renderCell: (params) => {

        const path = params.value as string;

        // Make a FolderOutlinedIcon with tooltip showing the path:
        return (
          <Tooltip title={path} enterDelay={700} placement="top-start">
            <div style={{height: '100%', width: '100%'}}>
              <GridCellButton onClick={() => handlePathCopy(path)}>
                <ContentCopyOutlinedIcon/>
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
        overflow: 'hidden',
        height: '100vh',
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
          Files:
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
            label="Search Files"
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
            <Button
              variant="contained"
              onClick={removeProjects}
              disabled={rowSelectionModel.length === 0}
            >
              Remove
            </Button>
          </Tooltip>
          <Tooltip title={"Add existing projects to the app"} enterDelay={700}
                   placement="top-start">
            <Button
              variant="contained"
              onClick={addProjects}
              disabled={rowSelectionModel.length === 0}
            >
              Add
            </Button>
          </Tooltip>
          <Tooltip title={"Return to projects list"} enterDelay={700} placement="top-start">
            <Button variant="contained" onClick={() => navigate("/project")}>
              <ArrowBackIcon/>
            </Button>
          </Tooltip>
          <Tooltip title={"Refresh file list"} enterDelay={700} placement="top-start">
            <Button variant="contained" onClick={fetchFiles}>
              <RefreshIcon/>
            </Button>
          </Tooltip>
        </Box>
      </Box>
      <DataGrid
        sx={{
          '& .MuiDataGrid-columnHeaderTitle': {fontWeight: 700},
          '& .MuiDataGrid-cell': {padding: '0px'},
        }}
        rows={filteredFiles}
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