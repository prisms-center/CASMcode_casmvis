import {HashRouter as Router, Routes, Route} from 'react-router-dom';
import NotFound from './components/NotFound';
import Home from './home';
import ProjectHomePage from "./project/HomePage";
import ProjectPrimVisPage from "./project/ProjectPrimVisPage";
import AddProjectPage from "./project/AddProjectPage";
import AlloyManagerHomePage from "./alloymanager/home";
import TwinfinderHomePage from "./twinfinder/home";


function App() {

  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home/>}/>
        <Route path="/project" element={<ProjectHomePage/>}/>
        <Route path="/project/:project_id/prim/vis" element={<ProjectPrimVisPage/>}/>
        <Route path="/project/add" element={<AddProjectPage/>}/>
        <Route path="/alloymanager" element={<AlloyManagerHomePage/>}/>
        <Route path="/twinfinder" element={<TwinfinderHomePage/>}/>
        <Route path="*" element={<NotFound/>}/>
      </Routes>
    </Router>
  );
}

export default App;
