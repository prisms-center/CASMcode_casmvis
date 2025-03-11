import React, {ReactNode} from 'react';

interface ColorModeContextProps {
    mode: string;
    requestedMode: string;
    toggleColorMode: () => void;
}

interface ColorModeProviderProps {
    mode: string;
    requestedMode: string;
    toggleColorMode: () => void;
    children: ReactNode;
}

const ColorModeContext = React.createContext<ColorModeContextProps | undefined>(undefined);

export const ColorModeProvider: React.FC<ColorModeProviderProps> = ({
                                                                        children,
                                                                        mode,
                                                                        requestedMode,
                                                                        toggleColorMode
                                                                    }) => {
    return (
        <ColorModeContext.Provider value={{mode, requestedMode, toggleColorMode}}>
            {children}
        </ColorModeContext.Provider>
    );
};

export const useColorMode = () => {
    const context = React.useContext(ColorModeContext);
    if (!context) {
        throw new Error('useColorMode must be used within a ColorModeProvider');
    }
    return context;
};