import {Link as RouterLink} from 'react-router-dom';

import Box from '@mui/material/Box';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';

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
  // {text: 'Twinfinder', url: (project_id: string) => `/project/${project_id}/twinfinder/vis`},
  // {text: 'Calculations', url: (project_id: string) => `/project/${project_id}/calc/vis`},
  // {text: 'Imports', url: (project_id: string) => `/project/${project_id}/import/vis`},
  // {text: 'Basis sets', url: (project_id: string) => `/project/${project_id}/bset/vis`},
  // {text: 'Fits', url: (project_id: string) => `/project/${project_id}/fit/vis`},
  // {text: 'Monte Carlo', url: (project_id: string) => `/project/${project_id}/monte/vis`}
]

export default function ProjectSidebar(props: ProjectSidebarProps) {

  const {toolbarHeight, current_page} = props;
  return (
    <Box
      height='100vh'
      flexShrink={0}
    >

      <Box
        sx={{
          minHeight: toolbarHeight + 20
        }}/>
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
  );
};
