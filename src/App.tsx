import {HashRouter as Router, Routes, Route} from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import NotFound from './components/NotFound';
import Home from './home';
import ProjectHomePage from "./project/HomePage";
import ProjectPrimVisPage from "./project/ProjectPrimVisPage";
import ProjectPrimVisReactPage from "./project/ProjectPrimVisReactPage";
import ProjectEnumVisPage from "./project/ProjectEnumVisPage";
import ProjectEnumVisReactPage from "./project/ProjectEnumVisReactPage";
import ProjectTwinfinderVisPage from "./project/ProjectTwinfinderVisPage";
import ProjectPlaceholderPage from "./project/ProjectPlaceholderPage";
import FindProjectPage from "./project/FindProjectPage.tsx";
// import AlloyManagerHomePage from "./alloymanager/HomePage.tsx";
// import TwinfinderHomePage from "./twinfinder/HomePage.tsx";
import ToolsHomePage from "./tools/HomePage.tsx";
import KPointVisDevPage from "./kpointdev/KPointVisDevPage.tsx";


function App() {

  return (
    <Router>
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Home/>}/>
          <Route path="/project" element={<ProjectHomePage/>}/>
          <Route path="/project/:proj_id/prim/vis" element={<ProjectPrimVisPage/>}/>
          <Route path="/project/:proj_id/prim/react/vis" element={<ProjectPrimVisReactPage/>}/>
          <Route path="/project/:proj_id/ref/vis" element={<ProjectPlaceholderPage current_page={"References"}/>}/>
          <Route path="/project/:proj_id/order/vis"
                 element={<ProjectPlaceholderPage current_page={"Order Parameters"}/>}/>
          <Route path="/project/:proj_id/enum/vis" element={<ProjectEnumVisPage/>}/>
          <Route path="/project/:proj_id/enum/react/vis" element={<ProjectEnumVisReactPage/>}/>
          <Route path="/project/:proj_id/twinfinder/vis" element={<ProjectTwinfinderVisPage/>}/>
          <Route path="/project/:proj_id/calc/vis" element={<ProjectPlaceholderPage current_page={"Calculations"}/>}/>
          <Route path="/project/:proj_id/import/vis"
                 element={<ProjectPlaceholderPage current_page={"Imports"}/>}/>
          <Route path="/project/:proj_id/bset/vis" element={<ProjectPlaceholderPage current_page={"Basis sets"}/>}/>
          <Route path="/project/:proj_id/fit/vis" element={<ProjectPlaceholderPage current_page={"Fits"}/>}/>
          <Route path="/project/:proj_id/monte/vis" element={<ProjectPlaceholderPage current_page={"Monte Carlo"}/>}/>
          <Route path="/project/find" element={<FindProjectPage/>}/>
          {/*<Route path="/alloymanager" element={<AlloyManagerHomePage/>}/>*/}
          {/*<Route path="/twinfinder" element={<TwinfinderHomePage/>}/>*/}
          <Route path="/tools" element={<ToolsHomePage/>}/>
          {/* Development page for the 3-D k-point view. */}
          <Route path="/dev/kpoint" element={<KPointVisDevPage/>}/>
          <Route path="*" element={<NotFound/>}/>
        </Routes>
      </ErrorBoundary>
    </Router>
  );
}

export default App;
