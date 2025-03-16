import {useNavigate} from 'react-router-dom';
import {Link as RouterLink} from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

import {LogoImage} from "../functions.tsx";
// import CenteredProjectLayout from "../project/CenteredProjectLayout.tsx";
import HomeAppBar from "./HomeAppBar.tsx";

export default function NotFound() {
  const toolbar_height = 45;
  const navigate = useNavigate();

  return (
    <Box // page
      sx={{
        display: 'grid',
        alignItems: 'center',
        justifyItems: 'center',
        minHeight: '100svh',
      }}
    >
      <HomeAppBar toolbar_height={toolbar_height}/>
      <Box // main
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: '32px',
          fontSize: '36px',
          justifyContent: 'center',
        }}
      >
        <RouterLink
          to={"/"}
        >
          <LogoImage/>
        </RouterLink>
        <Typography variant="h4" component="h1" align="center">
          404 Not Found
        </Typography>
        <Button
          onClick={() => navigate(-1)}
          startIcon={<ArrowBackIcon/>}
          sx={{
            cursor: 'pointer',
            padding: '8px 16px',
          }}
        >
          Return to previous page
        </Button>
      </Box>
    </Box>
  );
}