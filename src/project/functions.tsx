import * as React from 'react';

// import {useRouter} from 'next/navigation';
import {useNavigate} from 'react-router-dom';

import Box from '@mui/material/Box';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Select from "@mui/material/Select";
import {SelectChangeEvent} from "@mui/material/Select";
import {MenuItem} from "@mui/material";

import Link from "@mui/material/Link";
import axios from "axios";
import {getApiServerUrl} from "../functions";
import {FileItem} from "../lib/model.ts";
import ConfirmationDialog from "../components/ConfirmationDialog.tsx";
import {createRoot, Root} from "react-dom/client";

interface SelectProjectProps {
  label: string;
  initial_value: string;
  items: { value: string }[];
}

export function SelectForm(props: SelectProjectProps) {
  const {label, initial_value, items} = props;
  const [value, setValue] = React.useState(initial_value);
  // const router = useRouter();
  const navigate = useNavigate();

  // Handle Select Change:
  const handleChange = (event: SelectChangeEvent<string>) => {
    const new_value = event.target.value as string;

    if (new_value === "view_all") {
      navigate(`/project`);
    } else {
      setValue(new_value);
      // router.push(`/project/${selectedProject}`);
    }
  };

  return (<FormControl
    sx={{
      m: 1,
      minWidth: 120,
      // backgroundColor: 'white',
    }}
  >
    <InputLabel
      id="demo-simple-select-label"
    >{label}</InputLabel>
    <Select
      labelId="demo-simple-select-label"
      id="demo-simple-select"
      value={value}
      label={label}
      onChange={handleChange}
    >
      {items.map((item) => (
        <MenuItem key={item.value} value={item.value}>
          {item.value}
        </MenuItem>
      ))}
      <MenuItem key={"view_all"} value={"view_all"}>
        View all projects
      </MenuItem>
    </Select>
  </FormControl>);
}

interface ProjectSidebarProps {
  toolbar_height: number;
  current_page: string
}

const sidebar_items = [
  {text: 'Prim', url: '/project/prim/vis'},
  {text: 'References', url: '/project/ref/vis'},
  {text: 'Order Parameters', url: '/project/orderparameters/vis'},
  {text: 'Enumerations', url: '/project/enum/vis'},
  {text: 'Calculations', url: '/project/calc/vis'},
  {text: 'Imports', url: '/project/import/vis'},
  {text: 'Basis sets', url: '/project/bset/vis'},
  {text: 'Fits', url: '/project/fit/vis'},
  {text: 'Monte Carlo', url: '/project/monte/vis'}
]

export function ProjectSidebar(props: ProjectSidebarProps) {

  const {toolbar_height, current_page} = props;
  return (
    <Box
      height='100vh'
      flexShrink={0}
    >

      <Box
        sx={{
          minHeight: toolbar_height + 20
        }}/>
      <List>
        {sidebar_items.map(({text, url}) => (
          <Link
            key={text}
            href={text === current_page ? undefined : url}
            underline="none"
            color={'inherit'}
            sx={{
              pointerEvents: text === current_page ? 'none' : 'auto',
              cursor: text === current_page ? 'default' : 'pointer',
            }}
          >
            <ListItem
              disablePadding key={text}
            >
              <ListItemButton
                sx={{
                  '& .MuiTouchRipple-ripple': {
                    color: 'secondary.dark', // Change ripple color here
                  },
                  backgroundColor: text === current_page ? 'secondary.main' : 'inherit', // Highlight current page
                  '&:hover': {
                    backgroundColor: text === current_page ? 'secondary.main' : 'secondary.light', // Change background color on hover for current page
                  }
                }}
              >
                <ListItemText
                  primary={text}
                  sx={{
                    margin: '0px 20px',
                  }}
                />
              </ListItemButton>
            </ListItem>
          </Link>
        ))}
      </List>
    </Box>
  );
};

export function confirm_removal_text(proj_id: string) {
  return `Remove project ${proj_id}? ` +
    `This only removes the project from the list of projects and from ` +
    `other uses in this web app. It does not delete any files. ` +
    `It does delete app data such as stars.`;
}

// "Confirm Removal", confirm_removal_text(proj_id), 'dialog-remove-project'


let dialogRoot: Root | null = null;
const handleDialogClose = () => {
  if (dialogRoot) {
    dialogRoot.unmount();
    dialogRoot = null;
  }
};

const waitForConfirmation = (title: string, message: string, elementId: string): Promise<boolean> => {
  return new Promise((resolve) => {
    const handleDialogConfirm = () => {
      resolve(true);
      handleDialogClose();
    };

    const handleDialogCancel = () => {
      resolve(false);
      handleDialogClose();
    };

    const dialog = (
      <ConfirmationDialog
        open={true}
        onConfirm={handleDialogConfirm}
        onCancel={handleDialogCancel}
        title={title}
        message={message}
      />
    );

    const dialogContainer = document.getElementById(elementId);
    if (dialogContainer) {
      if (!dialogRoot) {
        dialogRoot = createRoot(dialogContainer);
      }
      dialogRoot.render(dialog);
    }
  });
};
export {waitForConfirmation};


export class ConfirmationDialogManager {
  private dialogRoot: Root | null = null;

  private handleDialogClose = () => {
    if (this.dialogRoot) {
      this.dialogRoot.unmount();
      this.dialogRoot = null;
    }
  };

  public waitForConfirmation(title: string, message: string, elementId: string): Promise<boolean> {
    return new Promise((resolve) => {
      const handleDialogConfirm = () => {
        resolve(true);
        this.handleDialogClose();
      };

      const handleDialogCancel = () => {
        resolve(false);
        this.handleDialogClose();
      };

      const dialog = (
        <ConfirmationDialog
          open={true}
          onConfirm={handleDialogConfirm}
          onCancel={handleDialogCancel}
          title={title}
          message={message}
        />
      );

      const dialogContainer = document.getElementById(elementId);
      if (dialogContainer) {
        if (!this.dialogRoot) {
          this.dialogRoot = createRoot(dialogContainer);
        }
        this.dialogRoot.render(dialog);
      }
    });
  }
}


export const removeCasmProject = async (project_id: string) => {
  let data: { message: string } | undefined = undefined;
  let errorMessage: string | undefined = undefined;

  try {
    const apiServerUrl = await getApiServerUrl();
    const response = await axios.put(`${apiServerUrl}/casm/project/${project_id}/remove/`, {
      headers: {
        'Content-Type': 'application/json',
      }
    });
    console.log('Response:', response.data);
    data = {message: response.data.message};
    return {data, errorMessage};
  } catch (error: any) {
    // Get the error message from the response data or the error message itself:
    errorMessage = error.response?.data?.error ? error.response.data.error : error.message;
    console.log('Error', errorMessage);
    return {data, errorMessage};
  }
};

export async function handleProjectRemoval(
  project_id: string,
  setSnackbarSeverity: (severity: 'success' | 'info' | 'warning' | 'error') => void,
  setSnackbarMessage: (message: string) => void,
  setSnackbarOpen: (open: boolean) => void,
  elementID: string = 'dialog-remove-project',
) {
  const confirmationManager = new ConfirmationDialogManager();
  const confirmed: boolean = await confirmationManager.waitForConfirmation(
    'Confirm Removal',
    confirm_removal_text(project_id),
    elementID,
  );
  if (confirmed) {
    const {data, errorMessage} = await removeCasmProject(project_id);
    if (data) {
      console.log('Project removed:', data);
    } else {
      console.error('Failed to remove project:', errorMessage);
      setSnackbarSeverity('error');
      setSnackbarMessage('Failed to remove project: ' + errorMessage);
      setSnackbarOpen(true);
    }
  } else {
    console.log('Removal cancelled for project:', project_id);
  }
}

export const addCasmProject = async (selectedFile: FileItem) => {

  let data: { id: string } | undefined = undefined;
  let errorMessage: string | undefined = undefined;

  const project_path = selectedFile.path;
  console.log('Adding project:', project_path);
  try {
    const apiServerUrl = await getApiServerUrl();
    const response = await axios.put(`${apiServerUrl}/casm/project/add/`, {"project_path": project_path}, {
      headers: {
        'Content-Type': 'application/json',
      }
    });
    console.log('Response:', response.data);
    data = {id: response.data.id};
    return {data, errorMessage};
  } catch (error: any) {
    // Get the error message from the response data or the error message itself:
    errorMessage = error.response?.data?.error ? error.response.data.error : error.message;
    console.log('Error', errorMessage);
    return {data, errorMessage};
  }
};