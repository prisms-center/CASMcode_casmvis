import {ProjectProvider} from "./ProjectContext";
import {ProjectObjectVisPageImpl} from "./ProjectObjectVisPageImpl";

export default function ProjectEnumVisPage() {
  console.log("Trigger: ProjectEnumVisPage");
  return (
    <ProjectProvider>
      <ProjectObjectVisPageImpl
        obj_type={"enum"}
        obj_label={"Enumerations"}
        obj_views={[{id: "configuration_set"}, {id: "configuration_list"}]}
      />
    </ProjectProvider>);
}
