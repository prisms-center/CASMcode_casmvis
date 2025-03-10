import Box from '@mui/material/Box';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import ExampleLayout from './ExampleLayout';
import {useColorMode} from '../ColorModeContext';

function About() {
    const {mode, toggleColorMode} = useColorMode();


    return (
        <ExampleLayout>
            <Box>
                <Typography variant="h4">About Page</Typography>
                <Box sx={{display: 'flex', alignItems: 'center'}}>
                    <Typography>Light</Typography>
                    <Switch
                        checked={mode === 'dark'}
                        onChange={toggleColorMode}
                        color="secondary"
                    />
                    <Typography>Dark</Typography>
                </Box>
            </Box>
        </ExampleLayout>
    );
}

export default About;
