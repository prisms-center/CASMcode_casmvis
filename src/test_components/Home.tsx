import Typography from '@mui/material/Typography';
import {DoFImageBox, LogoImage, SmallLogoBox} from "../functions.tsx";
import ExampleLayout from "./ExampleLayout.tsx";

function Home() {
    return (
        <ExampleLayout>
            <Typography
                variant="h4"
                color={'secondary.main'}
            >
                Home Page
            </Typography>
            <LogoImage/>
            <SmallLogoBox content={"CASM Project"}/>
            <DoFImageBox occ={true} strain={true} disp={true} magspin={true}/>
        </ExampleLayout>
    );
}

export default Home;
