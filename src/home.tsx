import {useState} from 'react';
import {Link} from 'react-router-dom';

import Box from "@mui/material/Box";
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';

import {styled} from '@mui/material/styles';
import Typography from "@mui/material/Typography";
import HomeAppBar from "./components/HomeAppBar";
import CasmWordmark, {shouldPlayIntro} from "./lib/CasmWordmark";
import ScrambleText from "./lib/ScrambleText";
import {LIST_REVEAL} from "./lib/glitch";

// The apps the landing page opens onto. More are coming -- an alloy manager,
// the tools -- and each one is another item here.
const APPS: {to: string; primary: string; secondary: string}[] = [
  {to: "/project", primary: "CASM Projects", secondary: ""},
  // {to: "/alloymanager", primary: "CASM Alloy Manager", secondary: "Construct phase diagrams"},
  // {to: "/tools", primary: "CASM Tools", secondary: "Visualize mappings, etc."},
];

interface CustomListItemTextProps {
  primary: string;
  secondary: string;

  // Play the item's label in, once the wordmark has finished converting.
  revealing: boolean;
  delayMs: number;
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
        <ScrambleText text={props.primary} start={props.revealing} delayMs={props.delayMs}/>
      </Typography>
      <Typography variant="body1">
        {props.secondary}
      </Typography>
    </Box>
  );
}

export default function Home() {

  const toolbar_height = 40;

  // Whether the page was loaded rather than returned to from inside the site.
  // Decided once, on mount: the wordmark marks the intro played the moment it
  // starts, so asking again would answer differently.
  const [playIntro] = useState(shouldPlayIntro);

  // The apps wait for the wordmark. Hidden, but holding their space, so that
  // nothing moves when they arrive.
  const [revealed, setRevealed] = useState(!playIntro);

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
        <CasmWordmark width={400} intro={playIntro} onIntroDone={() => setRevealed(true)}/>
        <List>
          {APPS.map((app, i) => (
            <Link key={app.to} to={app.to} className="no-underline-link">
              <CustomListItem
                disablePadding={true}
                sx={{
                  opacity: revealed ? 1 : 0,
                  transform: revealed ? 'none' : 'translateY(8px)',
                  transition: `opacity ${LIST_REVEAL.riseMs}ms ease-out,`
                    + ` transform ${LIST_REVEAL.riseMs}ms ease-out`,
                  transitionDelay: `${i * LIST_REVEAL.staggerMs}ms`,
                }}
              >
                <CustomListItemText
                  primary={app.primary}
                  secondary={app.secondary}
                  revealing={revealed && playIntro}
                  delayMs={i * LIST_REVEAL.staggerMs}
                />
              </CustomListItem>
            </Link>
          ))}
        </List>
      </Box>
    </Box>
  );
}
