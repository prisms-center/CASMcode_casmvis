import {HashRouter as Router, Routes, Route} from 'react-router-dom';
import NotFound from './components/NotFound';
import Home from './home';
import ProjectHomePage from "./project/HomePage.tsx";
import AlloyManagerHomePage from "./alloymanager/home";
import TwinfinderHomePage from "./twinfinder/home";


function App() {

    return (
        <Router>
            <Routes>
                <Route path="/" element={<Home/>}/>
                <Route path="/project" element={<ProjectHomePage/>}/>
                <Route path="/alloymanager" element={<AlloyManagerHomePage/>}/>
                <Route path="/twinfinder" element={<TwinfinderHomePage/>}/>
                <Route path="*" element={<NotFound/>}/>
            </Routes>
        </Router>
    );
}

export default App;
