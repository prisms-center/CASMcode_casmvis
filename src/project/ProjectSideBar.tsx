import {Link as RouterLink} from 'react-router-dom';

import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';

import BrandBlock from './BrandBlock';
import {PEEK_PX, REVEAL_ELEVATION, SIDEBAR_WIDTH, useChrome} from './chrome';

// import Link from '@mui/material/Link';

interface ProjectSidebarProps {
  toolbarHeight: number;
  current_page: string;
  project_id: string;
}

const sidebar_items = [
  {text: 'Prim', url: (project_id: string) => `/project/${project_id}/prim/vis`},
  {text: 'Prim (react)', url: (project_id: string) => `/project/${project_id}/prim/react/vis`},
  // {text: 'References', url: (project_id: string) => `/project/${project_id}/ref/vis`},
  // {text: 'Order Parameters', url: (project_id: string) => `/project/${project_id}/order/vis`},
  {text: 'Enumerations', url: (project_id: string) => `/project/${project_id}/enum/vis`},
  {text: 'Enumerations (react)', url: (project_id: string) => `/project/${project_id}/enum/react/vis`},
  // {text: 'Twinfinder', url: (project_id: string) => `/project/${project_id}/twinfinder/vis`},
  // {text: 'Calculations', url: (project_id: string) => `/project/${project_id}/calc/vis`},
  // {text: 'Imports', url: (project_id: string) => `/project/${project_id}/import/vis`},
  // {text: 'Basis sets', url: (project_id: string) => `/project/${project_id}/bset/vis`},
  // {text: 'Fits', url: (project_id: string) => `/project/${project_id}/fit/vis`},
  // {text: 'Monte Carlo', url: (project_id: string) => `/project/${project_id}/monte/vis`}
]

// The list of a project's pages, down the left of the window.
//
// Away until the pointer is brought to the left edge, so that a page has the
// width it would otherwise take. The corner logo stays behind: the wordmark
// and the links slide out from under it, and slide back beneath it.
export default function ProjectSidebar(props: ProjectSidebarProps) {

  const {current_page} = props;
  const {sidebar} = useChrome();

  return (
    <>
      {/* The sidebar tucked just off the left, below the logo. */}
      <Box
        sx={{
          position: 'fixed',
          top: 0,
          bottom: 0,
          left: 0,
          width: PEEK_PX,
          backgroundColor: 'background.navbar',
          zIndex: (theme) => theme.zIndex.appBar - 2,
        }}
      />

      <Box
        ref={sidebar.panelRef}
        sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          bottom: 0,
          width: SIDEBAR_WIDTH,
          backgroundColor: 'background.default',
          // The same lift the bar has: what hides and reveals itself casts a
          // shadow, so it reads as having come from the edge.
          boxShadow: (theme) => theme.shadows[REVEAL_ELEVATION],
          overflowY: 'auto',
          transform: sidebar.shown ? 'none' : 'translateX(-100%)',
          transition: (theme) =>
            theme.transitions.create('transform', {
              duration: theme.transitions.duration.shorter,
            }),
          '&:hover, &:focus-within': {
            transform: 'none',
          },
          // Under the bar, which stands over it when both are out.
          zIndex: (theme) => theme.zIndex.appBar - 1,
        }}
      >
        <BrandBlock/>
        <Divider/>

      <List>
        {sidebar_items.map(({text, url}) => (
          <RouterLink
            key={text}
            // href={text === current_page ? undefined : url(props.project_id)}
            // underline="none"
            to={url(props.project_id)}
            color={'inherit'}
            // sx={{
            //   pointerEvents: text === current_page ? 'none' : 'auto',
            //   cursor: text === current_page ? 'default' : 'pointer',
            // }}
            className={'project-sidebar-link'}
          >
            <ListItem
              disablePadding key={text}
            >
              <ListItemButton
                sx={{
                  '& .MuiTouchRipple-ripple': {
                    color: 'secondary.dark', // Change ripple color here
                  },
                  backgroundColor: text === current_page ? 'sidebar.main' : 'inherit', // Highlight current page
                  '&:hover': {
                    backgroundColor: text === current_page ? 'sidebar.main' : 'sidebar.hover', // Change background color on hover for current page
                  }
                }}
              >
                <ListItemText
                  primary={text}
                  sx={{
                    margin: '0px 20px',
                    '&:hover': {
                      textDecorationLine: 'none',
                    }
                  }}
                />
              </ListItemButton>
            </ListItem>
          </RouterLink>
        ))}
      </List>
      </Box>
    </>
  );
};
