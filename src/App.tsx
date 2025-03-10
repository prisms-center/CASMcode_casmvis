import {HashRouter as Router, Routes, Route, Link} from 'react-router-dom';
// import {useState, useEffect} from 'react';

import Home from './components/Home';
import About from './components/About';
import User from './components/User';
import NotFound from './components/NotFound';

import {Container, AppBar, Toolbar, Typography, Button} from '@mui/material';

function App() {

    return (
        <Router>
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
                <Routes>
                    <Route path="/" element={<Home/>}/>
                    <Route path="/about" element={<About/>}/>
                    <Route path="/user/:id" element={<User/>}/>
                    <Route path="*" element={<NotFound/>}/>
                </Routes>
            </Container>
        </Router>
    );
}

export default App;
