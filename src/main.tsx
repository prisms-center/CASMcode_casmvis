import React from 'react';
import ReactDOM from 'react-dom/client';
import {ThemeOptions, ThemeProvider} from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import {createTheme} from '@mui/material/styles';
import {ColorModeProvider} from './ColorModeContext';
import App from './App';
import './index.css'; // Import the CSS file

function getDesignTokens(mode: string) {
  return {
    palette: {
      mode,
      ...(mode === 'light'
        ? {
          background: {
            default: '#ffffff',
            paper: '#ffffff',
            navbar: '#ffffff',
          },
          text: {
            primary: '#171717',
            hover: '#0072b5',
            // primary: '#ffffff',
          },
          outline: {
            button: '#e0e0e0',
          },
          primary: {
            main: '#0072b5',
            // main: '#062d45',
            // main: '#ffffff',
          },
          secondary: {
            // main: '#0072b5',
            main: '#febc15',
          },
          sidebar: {
            main: '#febc15',
            hover: '#fadb8b',
          },
          success: {
            // main: '#4D8B31',
            main: '#00843f',
          },
          error: {
            main: '#d32f2f',
          },
          warning: {
            main: '#ed6c02', // Add warning color
          },
          info: {
            main: '#0288d1',
          }
        }
        : {
          background: {
            default: '#14181e',
            paper: '#14181e',
            navbar: '#222832',
          },
          text: {
            primary: '#ced6dd',
            hover: '#CBDB2A',
          },
          outline: {
            button: '#515151',
          },
          primary: {
            main: '#6DC8BF',
            // main: '#0a0a0a',
          },
          secondary: {
            // main: '#6DC8BF',
            main: '#CBDB2A',
          },
          sidebar: {
            main: '#12554f',
            hover: '#0c3e3a',
          },
          success: {
            main: '#5fb488',
          },
          error: {
            main: '#e78894',
          },
          warning: {
            main: '#ff9245',
          },
          info: {
            main: '#79a3f2',
          },
        }),
    },
    typography: {
      fontFamily: [
        'roboto-mono',
        'monspace',
        '-apple-system',
        'BlinkMacSystemFont',
        '"Segoe UI"',
        'Roboto',
        '"Helvetica Neue"',
        'Arial',
        'sans-serif',
        '"Apple Color Emoji"',
        '"Segoe UI Emoji"',
        '"Segoe UI Symbol"',
      ].join(','),
      // One step down from the Material default of 14, which scales every
      // variant by 13/14: labels and buttons land at 13px and captions at
      // 11px. Further than that and the captions -- of which this interface
      // has many -- fall below what is comfortable to read.
      fontSize: 13,
    },
    components: {
      // The settings of a view are many and are read at a glance, so the
      // controls are drawn tight: most of what a default MUI control spends
      // is padding rather than type, and tightening it costs no legibility.
      MuiButton: {
        defaultProps: {size: 'small'},
      },
      MuiTextField: {
        defaultProps: {size: 'small'},
      },
      MuiFormControl: {
        defaultProps: {size: 'small'},
      },
      MuiOutlinedInput: {
        styleOverrides: {
          inputSizeSmall: {
            paddingTop: '5.5px',
            paddingBottom: '5.5px',
          },
        },
      },
      MuiAccordionSummary: {
        styleOverrides: {
          root: {
            minHeight: 40,
            '&.Mui-expanded': {minHeight: 40},
          },
          content: {
            margin: '8px 0',
            '&.Mui-expanded': {margin: '8px 0'},
          },
        },
      },
      MuiAccordionDetails: {
        styleOverrides: {
          root: {padding: '4px 12px 12px'},
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {paddingTop: 6, paddingBottom: 6},
        },
      },
    },
  };
}

function Main() {
  const [requestedMode, setRequestedMode] = React.useState(() => {
    const storedTheme = localStorage.getItem('requestedTheme');
    if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system') {
      return storedTheme;
    }
    localStorage.setItem('requestedTheme', 'system');
    return 'system';
  });

  const [mode, setMode] = React.useState(() => {
    console.log(`requestedMode: ${requestedMode}`);
    const prefersDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
    return requestedMode === 'system' ? (prefersDarkMode ? 'dark' : 'light') : requestedMode;
  });

  React.useEffect(() => {
    localStorage.setItem('requestedTheme', requestedMode);
    const prefersDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
    setMode(requestedMode === 'system' ? (prefersDarkMode ? 'dark' : 'light') : requestedMode);
    document.documentElement.setAttribute('data-theme', mode);
  }, [requestedMode, mode]);

  React.useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      if (requestedMode === 'system') {
        setMode(event.matches ? 'dark' : 'light');
      }
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [requestedMode]);

  const colorMode = React.useMemo(
    () => ({
      toggleColorMode: () => {
        setRequestedMode((prevMode) => {
          if (prevMode === 'light') return 'system';
          if (prevMode === 'dark') return 'light';
          return 'dark';
        })
        setMode(() => {
          const prefersDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
          return requestedMode === 'system' ? (prefersDarkMode ? 'dark' : 'light') : requestedMode;
        });
      },
    }),
    [],
  );

  const theme = React.useMemo(() => createTheme(getDesignTokens(mode) as ThemeOptions), [mode]);

  return (
    <ColorModeProvider mode={mode} requestedMode={requestedMode} toggleColorMode={colorMode.toggleColorMode}>
      <ThemeProvider theme={theme}>
        <CssBaseline/>
        <App/>
      </ThemeProvider>
    </ColorModeProvider>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Failed to find the root element');
}
ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <Main/>
  </React.StrictMode>,
);