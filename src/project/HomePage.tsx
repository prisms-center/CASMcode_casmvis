import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from "@mui/material/Typography";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import {useColorScheme} from '@mui/material/styles';

import {SmallLogoBox} from "../functions";
import ColorModeSwitch from "../components/ColorModeSwitch.tsx";
import {ProjectProvider} from './ProjectContext';
import ProjectList from './ProjectList';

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
                <SmallLogoBox content={"CASM Project"} toolbarHeight={toolbarHeight}/>
                <ColorModeSwitch sx={{marginLeft: 'auto', marginRight: '20px'}}/>
            </Toolbar>
        </AppBar>
    );
}

function ProjectHomePage() {
    useColorScheme();
    const toolbarHeight = 40;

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
