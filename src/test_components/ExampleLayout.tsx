import {AppBar, Button, Container, Toolbar} from "@mui/material";
import Typography from "@mui/material/Typography";
import {Link} from "react-router-dom";
import Box from "@mui/material/Box";

export default function ExampleLayout({children}: { children: React.ReactNode }) {
    return (
        <Box>
            <AppBar
                position="static"

                sx={{
                    backgroundColor: 'background.navbar',
                    color: 'text.primary',
                    backgroundImage: 'none',
                    boxShadowColor: 'text.default',
                }}
            >
                <Toolbar>
                    <Typography variant="h6" component="div" sx={{flexGrow: 1}}>
                        CASMVis
                    </Typography>
                    <Button color="inherit" component={Link} to="/">Home</Button>
                    <Button color="inherit" component={Link} to="/about">About</Button>
                    <Button color="inherit" component={Link} to="/user/123">User 123</Button>
                </Toolbar>
            </AppBar>
            <Container maxWidth="md" sx={{marginTop: '2rem'}}>
                {children}
            </Container>
        </Box>
    );
}