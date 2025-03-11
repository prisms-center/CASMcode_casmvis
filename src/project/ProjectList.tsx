import {useState} from "react";
import useSWR from "swr";
import axios from "axios";
import {useNavigate} from "react-router-dom";

import {DataGrid, GridColDef} from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import {DoFImageBox} from "../functions.tsx";
import Tooltip from "@mui/material/Tooltip";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import Snackbar from "@mui/material/Snackbar";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";

import {useProject} from "./ProjectContext.tsx";
import {ProjectData} from "../lib/model.ts";
import GridCellButton from "../components/GridCellButton";

const fetcher = (url: string) => axios.get(url, {
    headers: {
        'Content-Type': 'application/json',
        // Add any other headers required by the server
    }
}).then(res => res.data);

export default function ProjectList() {
    const navigate = useNavigate();
    const {setSelectedProjectID, setTopProjectID} = useProject();
    const [primSnackbarOpen, setPrimSnackbarOpen] = useState(false);
    const [pathSnackbarOpen, setPathSnackbarOpen] = useState(false);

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
            renderCell: (params) => {

                const proj_id = params.value as string;

                return (
                    <GridCellButton onClick={() => handleProjectClick(proj_id)}>
                        {params.value}
                    </GridCellButton>
                );
            }
        },
        {
            field: 'generic_dof',
            headerName: 'Degrees of Freedom',
            width: dof_width,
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
            renderCell: (params) => {

                const prim_str = params.value as string;
                const msg = "Copied Prim JSON to clipboard!";

                // Make a ContentCopyOutlinedIcon with tooltip showing the project_path:
                return (
                    <Tooltip title={"Copy Prim JSON"} enterDelay={700} placement="top-start">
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
                    </Tooltip>
                );
            }
        },
    ];

    return (
        <div style={{display: 'flex', flexDirection: 'column'}}>
            <DataGrid
                sx={{
                    '& .MuiDataGrid-columnHeaderTitle': {fontWeight: 700},
                    '& .MuiDataGrid-cell': {padding: '0px'},
                }}
                rows={projects}
                columns={columns}
                disableRowSelectionOnClick
            />
        </div>
    );
}