import {Link} from 'react-router-dom';

import Box from "@mui/material/Box";
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
// import ListItemText from '@mui/material/ListItemText';
import {LogoImage} from "./functions";

import {styled} from '@mui/material/styles';
import Typography from "@mui/material/Typography";
import HomeAppBar from "./components/HomeAppBar";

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

  const toolbar_height = 40;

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
      <HomeAppBar toolbar_height={toolbar_height}/>
      <Box // main
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: '32px',
          fontSize: '36px',
        }}
      >
        <Box sx={{minHeight: toolbar_height}}/>
        <LogoImage/>
        <List>
          <Link to="/project" className="no-underline-link">
            <CustomListItem disablePadding={true}>
              <CustomListItemText primary="CASM Projects"
                // secondary="Construct and use cluster expansions"
                // secondary="Visualize the prim, configurations, etc."
              />
            </CustomListItem>
          </Link>
          {/*<Link to="/alloymanager" className="no-underline-link">*/}
          {/*  <CustomListItem disablePadding={true}>*/}
          {/*    <CustomListItemText primary="CASM Alloy Manager" secondary="Construct phase diagrams"/>*/}
          {/*  </CustomListItem>*/}
          {/*</Link>*/}
          <Link to="/tools" className="no-underline-link">
            <CustomListItem disablePadding={true}>
              <CustomListItemText primary="CASM Tools"
                // secondary="Mappings, etc."
                // secondary="Visualize mappings, etc."
              />
            </CustomListItem>
          </Link>
        </List>
      </Box>
    </Box>
  );
}
