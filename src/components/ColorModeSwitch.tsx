import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import {SxProps} from '@mui/system';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import BrightnessAutoIcon from '@mui/icons-material/BrightnessAuto';


import {useColorMode} from '../ColorModeContext';
import Tooltip from "@mui/material/Tooltip";

interface ColorModeSwitchProps {
    sx?: SxProps;
}

export default function ColorModeSwitch({sx}: ColorModeSwitchProps) {
    const {requestedMode, toggleColorMode} = useColorMode();

    const getIcon = () => {
        switch (requestedMode) {
            case 'light':
                // return <BrightnessHighIcon/>;
                return <LightModeIcon/>;
            case 'dark':
                // return <BrightnessLowIcon/>;
                return <DarkModeIcon/>;
            default:
                return <BrightnessAutoIcon/>;
        }
    };

    return (
        <Tooltip title={'light/dark'}>
            <Box sx={{display: 'flex', alignItems: 'center', ...sx}}>
                {/*<Typography>Light</Typography>*/}
                <IconButton onClick={toggleColorMode} color="secondary">
                    {getIcon()}
                </IconButton>
                {/*<Typography>Dark</Typography>*/}
            </Box>
        </Tooltip>
    );

    // return (
    //     <Box sx={{display: 'flex', alignItems: 'center', ...sx}}>
    //         <Typography>Light</Typography>
    //         <Switch
    //             checked={mode === 'dark'}
    //             onChange={toggleColorMode}
    //             color="secondary"
    //         />
    //         <Typography>Dark</Typography>
    //     </Box>
    // );
}

