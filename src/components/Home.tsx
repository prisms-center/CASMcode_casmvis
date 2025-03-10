import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import {DoFImageBox, LogoImage, SmallLogoBox} from "../functions.tsx";

function Home() {
    return (
        <Box>
            <Typography
                variant="h4"
                color={'secondary.main'}
            >
                Home Page
            </Typography>
            <LogoImage/>
            <SmallLogoBox content={"CASM Project"}/>
            <DoFImageBox occ={true} strain={true} disp={true} magspin={true}/>
        </Box>
    );
}

export default Home;
