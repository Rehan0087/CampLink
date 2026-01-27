import { createContext, useContext, useEffect } from 'react';

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
    // Force 'dark' theme and remove toggle capability
    const theme = 'dark';

    useEffect(() => {
        // Enforce dark mode class on the root element
        const root = document.documentElement;
        root.classList.add('dark');
        root.classList.remove('light');
        localStorage.setItem('theme', 'dark');
    }, []);

    // Empty toggle function to prevent errors if called
    const toggleTheme = () => {
        console.warn('Theme toggle is disabled. Dark mode is enforced.');
    };

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme }}>
            {children}
        </ThemeContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeContext);
