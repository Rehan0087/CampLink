import { createContext, useState, useEffect, useContext, useCallback } from 'react';
import axios from 'axios';

const AuthContext = createContext();

const readStoredUser = () => {
    try {
        const storedUser = localStorage.getItem('user');
        if (!storedUser) return null;
        const parsed = JSON.parse(storedUser);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed;
    } catch {
        try {
            localStorage.removeItem('user');
        } catch {
            // ignore storage errors
        }
        return null;
    }
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(() => readStoredUser());
    const loading = false;

    useEffect(() => {
        let token = null;
        try {
            token = localStorage.getItem('token');
        } catch {
            token = null;
        }
        if (token) {
            axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        }
    }, []);

    const login = useCallback((token, userData) => {
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(userData));
        axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        setUser(userData);
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        delete axios.defaults.headers.common['Authorization'];
        setUser(null);
    }, []);

    const updateUser = useCallback((updates) => {
        if (!updates) return;
        setUser((prev) => {
            const next = { ...(prev || {}), ...updates };
            // Optimization: check if stringified values are same to avoid unnecessary rerenders if deep compare needed, 
            // but for now relying on object identity is standard. 
            // However, since we are creating a new object 'next', it will trigger.
            localStorage.setItem('user', JSON.stringify(next));
            return next;
        });
    }, []);

    return (
        <AuthContext.Provider value={{ user, login, logout, updateUser, loading }}>
            {!loading && children}
        </AuthContext.Provider>
    );
};
