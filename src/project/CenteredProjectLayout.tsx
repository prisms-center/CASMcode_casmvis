import Container from "@mui/material/Container";
import Box from "@mui/material/Box";

interface CenteredProjectLayoutProps {
  appbar: React.ReactNode;
  sidebar?: React.ReactNode;
  children: React.ReactNode;
  toolbar_height: number;
  maxWidth?: false | 'lg' | 'md' | 'sm' | 'xl' | 'xs' | undefined;
}

export default function CenteredProjectLayout(props: CenteredProjectLayoutProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
      }}
    >
      {props.appbar}
      {props.sidebar && props.sidebar}
      <Container
        disableGutters
        maxWidth={props.maxWidth === undefined ? 'false' : props.maxWidth}
        sx={{
          height: '100vh',
          overflow: 'auto',
          flex: 1,
          flexDirection: 'row',
        }}
      >
        <Box sx={{minHeight: props.toolbar_height}}/>
        <Container
          disableGutters
          maxWidth={props.maxWidth === undefined ? 'false' : props.maxWidth}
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
  );
}