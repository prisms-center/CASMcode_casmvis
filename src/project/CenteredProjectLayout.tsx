import Container from "@mui/material/Container";

import {
  ChromeContext,
  CHROME_HEIGHT,
  REVEAL_BAND,
  SIDEBAR_WIDTH,
} from "./chrome";
import {useEdgeReveal} from "./useEdgeReveal";

interface CenteredProjectLayoutProps {
  appbar: React.ReactNode;
  sidebar?: React.ReactNode;
  children: React.ReactNode;
  toolbar_height: number;
  maxWidth?: false | 'lg' | 'md' | 'sm' | 'xl' | 'xs' | undefined;
}

export default function CenteredProjectLayout(props: CenteredProjectLayoutProps) {
  // Which panels are out is the layout's to know, not either panel's: the
  // brand in the corner comes out with whichever the pointer asked for.
  const bar = useEdgeReveal("top", CHROME_HEIGHT);
  const sidebar = useEdgeReveal("left", SIDEBAR_WIDTH, props.sidebar != null);

  return (
    <ChromeContext.Provider value={{bar, sidebar}}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
        }}
      >
        {/* The bar and the sidebar are fixed and take no room: a page has the
            whole window, and they cross it while they are out. */}
        {props.appbar}
        {props.sidebar && props.sidebar}

        <Container
          disableGutters
          maxWidth={props.maxWidth === undefined ? false : props.maxWidth}
          sx={{
            height: '100vh',
            overflow: 'auto',
            flex: 1,
            flexDirection: 'row',
            // The bands the panels are brought out from: empty page, wide
            // enough that the pointer can reach an edge without passing over
            // anything a page has drawn.
            paddingTop: `${REVEAL_BAND}px`,
            paddingLeft: `${REVEAL_BAND}px`,
          }}
        >
          <Container
            disableGutters
            maxWidth={props.maxWidth === undefined ? false : props.maxWidth}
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
    </ChromeContext.Provider>
  );
}
