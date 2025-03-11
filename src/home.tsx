import {Link} from 'react-router-dom';

import Box from "@mui/material/Box";
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
// import ListItemText from '@mui/material/ListItemText';
import {LogoImage} from "./functions";

import {styled} from '@mui/material/styles';
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import ColorModeSwitch from "./components/ColorModeSwitch.tsx";
import Typography from "@mui/material/Typography";


interface HomeAppBarProps {
    toolbarHeight: number;
}

function HomeAppBar(props: HomeAppBarProps) {
    const {toolbarHeight} = props;

    return (
        <AppBar
            component="nav"
            sx={{
                boxShadow: 'none',
            }}
        >
            <Toolbar
                variant="dense"
                disableGutters={true}
                sx={{
                    backgroundColor: 'background.navbar',
                    minHeight: toolbarHeight,
                }}
            >
                <ColorModeSwitch sx={{marginLeft: 'auto', marginRight: '20px'}}/>
            </Toolbar>
        </AppBar>
    );
}

class CustomListItemTextProps {
    primary: string;
    secondary: string;

    constructor(primary: string, secondary: string) {
        this.primary = primary;
        this.secondary = secondary;
    }
}

function CustomListItemText(props: CustomListItemTextProps) {
    return (
        <Box>
            <Typography
                variant="h6"
                sx={{
                    textDecoration: 'none'
                }}
            >
                {props.primary}
            </Typography>
            <Typography variant="body1">
                {props.secondary}
            </Typography>
        </Box>
    );
}

export default function Home() {

    const toolbarHeight = 40;

    const CustomListItem = styled(ListItem)(({theme}) => ({
        marginBottom: theme.spacing(2), // Adjust the spacing as needed
    }));

    return (
        <Box // page
            sx={{
                display: 'grid',
                alignItems: 'center',
                justifyItems: 'center',
                minHeight: '100svh',
            }}
        >
            <HomeAppBar toolbarHeight={toolbarHeight}/>
            <Box // main
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '32px',
                    gridRowStart: '1',
                    fontSize: '36px',
                }}
            >
                <Box sx={{minHeight: toolbarHeight}}/>
                <LogoImage/>
                <List>
                    <Link to="/project" className="no-underline-link">
                        <CustomListItem disablePadding={true}>
                            <CustomListItemText primary="CASM Project"
                                                secondary="Construct and use cluster expansions"/>
                        </CustomListItem>
                    </Link>
                    <Link to="/alloymanager" className="no-underline-link">
                        <CustomListItem disablePadding={true}>
                            <CustomListItemText primary="CASM Alloy Manager" secondary="Construct phase diagrams"/>
                        </CustomListItem>
                    </Link>
                    <Link to="/twinfinder" className="no-underline-link">
                        <CustomListItem disablePadding={true}>
                            <CustomListItemText primary="CASM Twinfinder" secondary="Construct twin boundaries"/>
                        </CustomListItem>
                    </Link>
                </List>
            </Box>
        </Box>
    );
}
