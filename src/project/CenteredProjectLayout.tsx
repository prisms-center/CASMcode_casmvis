import {ProjectProvider} from "./ProjectContext.tsx";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";

interface CenteredProjectLayoutProps {
  appbar: React.ReactNode;
  sidebar: React.ReactNode | undefined;
  children: React.ReactNode;
  toolbar_height: number;
}

export default function CenteredProjectLayout(props: CenteredProjectLayoutProps) {
  return (
    <ProjectProvider>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
        }}
      >
        {props.appbar}
        {props.sidebar && props.sidebar}
        <Container
          sx={{
            height: '100vh',
            overflow: 'auto',
            flex: 1,
            flexDirection: 'row'
          }}
        >
          <Box sx={{minHeight: props.toolbar_height}}/>
          <Container
            sx={{
              display: 'flex',
              flexDirection: 'column',
              flexBasis: '100%',
            }}
          >
            {props.children}
          </Container>
        </Container>
      </div>
    </ProjectProvider>
  );
}