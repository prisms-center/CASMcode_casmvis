import {useState} from 'react';
import {useNavigate} from 'react-router-dom';

import useSWR from 'swr';
import axios from 'axios';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Typography from "@mui/material/Typography";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import {useColorScheme} from '@mui/material/styles';
import {DataGrid, GridColDef} from '@mui/x-data-grid';
import Tooltip from '@mui/material/Tooltip';
import Snackbar from "@mui/material/Snackbar";
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';

import {ProjectData} from "../lib/model";
import {DoFImageBox, SmallLogoBox} from "../functions";
import {ProjectProvider, useProject} from './ProjectContext';

const fetcher = (url: string) => axios.get(url, {
    headers: {
        'Content-Type': 'application/json',
        // Add any other headers required by the server
    }
}).then(res => res.data);

interface ProjectHomeAppBarProps {
    toolbarHeight: number;
}

function ProjectHomeAppBar(props: ProjectHomeAppBarProps) {
    const {toolbarHeight} = props;

    return (
        <AppBar
            component="nav"
        >
            <Toolbar
                variant="dense"
                disableGutters={true}
                sx={{
                    backgroundColor: 'background.navbar',
                    minHeight: toolbarHeight,
                }}
            >
                <SmallLogoBox content={"CASM Project"}/>
            </Toolbar>
        </AppBar>
    );
}

function ProjectList() {
    // Use SWR to get project list from server:
    // http://localhost:5000/casm/project/list
    console.log("ProjectList 0");

    // const router = useRouter();
    const navigate = useNavigate();
    const {setSelectedProjectID, setTopProjectID} = useProject();
    const [primSnackbarOpen, setPrimSnackbarOpen] = useState(false);
    const [pathSnackbarOpen, setPathSnackbarOpen] = useState(false);
    console.log("ProjectList 1");
    const {data, error} = useSWR('http://localhost:5000/casm/project/list', fetcher);
    if (error) return <div>Failed to load</div>;
    if (!data) return <div>Loading...</div>;

    const projects: ProjectData[] = data.map((item: ProjectData) => new ProjectData(item));

    let dof_width = 200;
    for (const project of projects) {
        const width = 70 * project.generic_dof.length;
        if (width > dof_width) {
            dof_width = width;
        }
    }

    const handleProjectClick = (proj_id: string) => {
        setSelectedProjectID(proj_id);
        setTopProjectID(projects.map((project: ProjectData) => project.id));
        // router.push('/project/enum/vis');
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

    // const projects: ProjectData[] = data.projects;
    const columns: GridColDef[] = [
        {
            field: 'id',
            headerName: 'ID',
            flex: 1,
            minWidth: 100,
            // width: 800,
            renderCell: (params) => {

                const proj_id = params.value as string;

                return (
                    <Button
                        variant="text"
                        component="a"
                        onClick={() => handleProjectClick(proj_id)}
                        sx={{
                            justifyContent: 'left',
                            width: '100%',
                            height: '100%',
                            padding: '0px 10px',
                            margin: '0px 0px',
                            borderRadius: '0',
                            '& .MuiTouchRipple-ripple': {
                                color: 'primary.main', // Change ripple color here
                            },
                            textTransform: 'none',
                            color: 'text.primary',
                        }}
                    >
                        {params.value}
                    </Button>
                );
            }
        },
        {
            field: 'generic_dof',
            headerName: 'Degrees of Freedom',
            width: dof_width,
            renderCell: (params) => {

                const dof = params.value as string[];
                console.log("dof:")
                console.log(dof);

                const has_occ = dof.includes("occ");
                const has_strain = dof.includes("strain");
                const has_disp = dof.includes("disp");
                const has_magspin = dof.includes("magspin");

                return (
                    <Box
                        sx={{
                            padding: '0px 10px',
                        }}
                    >
                        <DoFImageBox occ={has_occ} strain={has_strain} disp={has_disp} magspin={has_magspin}/>
                    </Box>
                );
            }
        },
        {
            field: 'prim_str', headerName: 'Prim',
            width: 60,
            renderCell: (params) => {

                const prim_str = params.value as string;
                const msg = "Copied Prim JSON to clipboard!";

                // Make a ContentCopyOutlinedIcon with tooltip showing the project_path:
                return (
                    <Tooltip title={"Copy Prim JSON"} enterDelay={700} placement="top-start">
                        <Box
                            onClick={() => handlePrimCopy(prim_str)}
                            style={{cursor: 'pointer'}}
                            sx={{
                                padding: '0px 10px',
                                textAlign: 'center',
                            }}
                        >
                            <ContentCopyOutlinedIcon/>
                            <Snackbar
                                open={primSnackbarOpen}
                                autoHideDuration={1000}
                                onClose={handlePrimSnackbarClose}
                                message={msg}
                                anchorOrigin={{vertical: 'bottom', horizontal: 'center'}}
                            />
                        </Box>
                    </Tooltip>
                );
            }
        },
        {
            field: 'project_path', headerName: 'Path',
            width: 60,
            renderCell: (params) => {

                const project_path = params.value as string;
                const msg = "Copied project path to clipboard!";

                // Make a FolderOutlinedIcon with tooltip showing the project_path:
                return (
                    <Tooltip title={"Copy project path"} enterDelay={700} placement="top-start">
                        <Box
                            onClick={() => handlePathCopy(project_path)}
                            style={{cursor: 'pointer'}}
                            sx={{
                                padding: '0px 10px',
                                textAlign: 'center',
                            }}
                        >
                            <FolderOutlinedIcon/>
                            <Snackbar
                                open={pathSnackbarOpen}
                                autoHideDuration={1000}
                                onClose={handlePathSnackbarClose}
                                message={msg}
                                anchorOrigin={{vertical: 'bottom', horizontal: 'center'}}
                            />
                        </Box>
                    </Tooltip>
                );
            }
        },
    ];

    return (
        <div style={{display: 'flex', flexDirection: 'column'}}>
            <DataGrid
                sx={{
                    '& .MuiDataGrid-columnHeaderTitle': {
                        fontWeight: 700
                    },
                    '& .MuiDataGrid-cell': {
                        padding: '0px',
                    },
                }}
                rows={projects}
                columns={columns}
                disableRowSelectionOnClick
            />
        </div>
    );
}

function ProjectHomePage() {
    useColorScheme();
    const toolbarHeight = 100;

    return (
        <ProjectProvider>
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'row',
                }}
            >
                <ProjectHomeAppBar toolbarHeight={toolbarHeight}/>
                <Container
                    sx={{
                        height: '100vh',
                        overflow: 'auto',
                        flex: 1,
                        flexDirection: 'row'
                    }}
                >
                    <Box sx={{minHeight: toolbarHeight}}/>
                    <Container
                        sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            flexBasis: '100%',
                        }}
                    >
                        <Typography
                            variant="h4"
                            sx={{
                                margin: '20px 0px',
                                textAlign: 'left',
                            }}
                        >
                            Projects:
                        </Typography>
                        <ProjectList/>
                    </Container>
                </Container>
            </div>
        </ProjectProvider>
    );
}

export default ProjectHomePage;
