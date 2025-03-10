import {HashRouter as Router, Routes, Route} from 'react-router-dom';
// import {useState, useEffect} from 'react';

import Home from './components/Home';
import About from './components/About';
import User from './components/User';
import NotFound from './components/NotFound';
import ProjectHomePage2 from "./project/home";

function App() {

    return (
        <Router>
            <Routes>
                <Route path="/" element={<Home/>}/>
                <Route path="/about" element={<About/>}/>
                <Route path="/user/:id" element={<User/>}/>
                <Route path="/project" element={<ProjectHomePage2/>}/>
                <Route path="*" element={<NotFound/>}/>
            </Routes>
        </Router>
    );
}

export default App;
