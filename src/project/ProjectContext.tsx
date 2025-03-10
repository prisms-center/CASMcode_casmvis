import {createContext, useContext, useState, ReactNode} from 'react';

interface ProjectContextProps {
    selectedProjectID: string;
    setSelectedProjectID: (project: string) => void;
    topProjectID: string[];
    setTopProjectID: (projects: string[]) => void;
}

const ProjectContext = createContext<ProjectContextProps | undefined>(undefined);

export const ProjectProvider = ({children}: { children: ReactNode }) => {
    const [selectedProjectID, setSelectedProjectID] = useState<string>('');
    const [topProjectID, setTopProjectID] = useState<string[]>([]);

    return (
        <ProjectContext.Provider
            value={{
                selectedProjectID, setSelectedProjectID,
                topProjectID, setTopProjectID
            }}>
            {children}
        </ProjectContext.Provider>
    );
};

export const useProject = () => {
    const context = useContext(ProjectContext);
    if (!context) {
        throw new Error('useProject must be used within a ProjectProvider');
    }
    return context;
};