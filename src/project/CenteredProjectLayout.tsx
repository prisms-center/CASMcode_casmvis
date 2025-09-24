import Container from "@mui/material/Container";
import Box from "@mui/material/Box";

interface CenteredProjectLayoutProps {
  appbar: React.ReactNode;
  sidebar?: React.ReactNode;
  children: React.ReactNode;
  toolbar_height: number;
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
        maxWidth={false}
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
          maxWidth={false}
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