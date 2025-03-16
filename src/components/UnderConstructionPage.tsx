import {useNavigate} from "react-router-dom";
import {useColorScheme} from "@mui/material/styles";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import UnderConstruction from "../components/UnderConstruction.tsx";
import HomeAppBar from "../components/HomeAppBar.tsx";

export default function UnderConstructionPage() {
  useColorScheme();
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
      <UnderConstruction/>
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
  );
}