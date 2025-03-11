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
                    primary: {
                        main: '#0072b5',
                        // main: '#062d45',
                        // main: '#ffffff',
                    },
                    secondary: {
                        // main: '#0072b5',
                        main: '#febc15',
                    },
                    success: {
                        main: '#4D8B31',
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
                    primary: {
                        main: '#6DC8BF',
                        // main: '#0a0a0a',
                    },
                    secondary: {
                        // main: '#6DC8BF',
                        main: '#CBDB2A',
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
            fontSize: 14,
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