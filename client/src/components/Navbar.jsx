import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { Calendar, Clock, PlusCircle, LogOut, User, Home, Zap, Bell, Users, CheckCircle, Settings, Hash, Shield } from 'lucide-react';
import API_BASE_URL from '../api/config';
import brandMarkUrl from '../assets/brand-mark.svg';
import { resolveServerUrl } from '../utils/resolveServerUrl';

const NavItem = ({ to, icon: Icon, label, end, badge }) => (
    <NavLink
        to={to}
        end={end}
        className="relative group flex items-center justify-center w-10 h-10 rounded-xl transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]"
        aria-label={label}
    >
        {({ isActive }) => (
            <>
                {isActive && (
                    <motion.div
                        layoutId="nav-pill"
                        className="absolute inset-0 bg-[rgba(45,212,191,0.1)] rounded-xl border border-[rgba(45,212,191,0.2)]"
                        transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }}
                    />
                )}

                <span className={`relative z-10 transition-colors duration-200 ${isActive ? 'text-[var(--c-primary)]' : 'text-[var(--txt-muted)] group-hover:text-[var(--txt-primary)]'}`}>
                    <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                </span>

                {/* Tooltip */}
                <span
                    className="pointer-events-none absolute top-full mt-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold opacity-0 translate-y-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0 z-50 shadow-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--txt-primary)]"
                >
                    {label}
                </span>

                {/* Notification Badge */}
                {badge ? (
                    <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center text-[10px] font-bold bg-[var(--c-primary)] text-[var(--bg-primary)] rounded-full px-1 z-20 shadow-sm border border-[var(--bg-primary)]"
                    >
                        {badge > 9 ? '9+' : badge}
                        <span className="absolute inset-0 rounded-full bg-[var(--c-primary)] animate-ping opacity-75" />
                    </motion.span>
                ) : null}
            </>
        )}
    </NavLink>
);

const Navbar = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [unread, setUnread] = useState(0);
    const [showSettings, setShowSettings] = useState(false);
    const settingsRef = useRef(null);
    const avatarSrc = resolveServerUrl(user?.avatar_url);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (settingsRef.current && !settingsRef.current.contains(event.target)) {
                setShowSettings(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        let interval;
        const fetchUnread = async () => {
            if (!user) {
                setUnread(0);
                return;
            }
            try {
                const token = localStorage.getItem('token');
                const res = await axios.get(`${API_BASE_URL}/notifications/unread-count`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setUnread(res.data?.unread || 0);
            } catch {
                setUnread(0);
            }
        };

        fetchUnread();
        interval = setInterval(fetchUnread, 45000);

        const clearHandler = () => setUnread(0);
        window.addEventListener('notifications-cleared', clearHandler);

        return () => {
            clearInterval(interval);
            window.removeEventListener('notifications-cleared', clearHandler);
        };
    }, [user]);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <nav className="sticky top-0 z-50 px-4 pt-4 mb-2">
            <div className="max-w-screen-2xl mx-auto">
                <div className="glass rounded-2xl border border-[var(--border-default)] shadow-lg backdrop-blur-xl bg-[var(--bg-primary)]/80">
                    <div className="px-4 md:px-6 py-3 flex justify-between items-center">
                        {/* Logo */}
                        <Link to="/" className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] rounded-lg p-1">
                            <div className="p-2 bg-[var(--gradient-primary)] rounded-xl shadow-lg shadow-[rgba(45,212,191,0.2)] transition-transform duration-300 group-hover:scale-105 group-active:scale-95">
                                <img src={brandMarkUrl} alt="" className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <span className="text-xl font-bold tracking-tight text-[var(--txt-primary)] font-heading">
                                CampLink
                            </span>
                        </Link>

                        {/* Navigation Items */}
                        <div className="flex items-center gap-1 md:gap-2">
                            <NavItem to="/" icon={Home} label="Feed" end />

                            {user && (
                                <>
                                    <NavItem to="/for-you" icon={Zap} label="For You" />
                                    <NavItem to="/friends" icon={Users} label="Friends" />
                                    <NavItem to="/channels" icon={Hash} label="Channels" />
                                    <NavItem to="/notifications" icon={Bell} label="Alerts" badge={unread > 0 ? unread : null} />
                                    <NavItem to="/calendar" icon={Calendar} label="Schedule" />
                                    <NavItem to="/availability" icon={Clock} label="Availability" />
                                    <NavItem to="/my-activities" icon={CheckCircle} label="My Events" />
                                </>
                            )}
                        </div>

                        {/* Right Side Actions */}
                        {user ? (
                            <div className="flex items-center gap-3 pl-4 border-l border-[var(--border-subtle)]">
                                {(user.role === 'student' || user.role === 'admin') && (
                                    <Link
                                        to="/create"
                                        className="hidden md:flex items-center gap-2 btn-accent h-10 px-4 text-xs font-bold uppercase tracking-wide rounded-xl shadow-lg shadow-[rgba(45,212,191,0.15)] hover:shadow-xl hover:shadow-[rgba(45,212,191,0.25)] transition-all"
                                    >
                                        <PlusCircle size={16} />
                                        <span>Create</span>
                                    </Link>
                                )}

                                <div className="flex items-center gap-2">
                                    <Link
                                        to="/profile"
                                        className="btn-icon rounded-xl overflow-hidden"
                                        style={{ width: '40px', height: '40px' }}
                                        title="Profile"
                                    >
                                        {avatarSrc ? (
                                            <img src={avatarSrc} alt="Profile" className="w-full h-full object-cover" />
                                        ) : (
                                            <User size={18} />
                                        )}
                                    </Link>

                                    {/* Settings Dropdown */}
                                    <div className="relative" ref={settingsRef}>
                                        <motion.button
                                            whileTap={{ scale: 0.95 }}
                                            onClick={() => setShowSettings(!showSettings)}
                                            className="btn-icon rounded-xl"
                                            style={{ width: '40px', height: '40px' }}
                                            title="Settings"
                                        >
                                            <Settings size={18} />
                                        </motion.button>

                                        <AnimatePresence>
                                            {showSettings && (
                                                <motion.div
                                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    transition={{ duration: 0.2 }}
                                                    className="absolute right-0 mt-2 w-52 glass border border-[var(--border-default)] rounded-2xl shadow-xl overflow-hidden z-50 bg-[var(--bg-elevated)]"
                                                >
                                                    {user.role === 'admin' && (
                                                        <Link
                                                            to="/admin"
                                                            onClick={() => setShowSettings(false)}
                                                            className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-[var(--txt-primary)] hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                                                        >
                                                            <Shield size={16} />
                                                            Admin Panel
                                                        </Link>
                                                    )}
                                                    <button
                                                        onClick={handleLogout}
                                                        className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-[var(--c-danger)] hover:bg-[rgba(239,68,68,0.1)] transition-colors"
                                                    >
                                                        <LogOut size={16} />
                                                        Sign Out
                                                    </button>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center gap-3">
                                <Link
                                    to="/login"
                                    className="px-4 py-2 text-sm font-medium text-[var(--txt-muted)] hover:text-[var(--txt-primary)] transition-colors"
                                >
                                    Sign In
                                </Link>
                                <Link
                                    to="/register"
                                    className="btn-primary h-10 px-5 text-xs font-bold uppercase tracking-wide rounded-xl shadow-lg shadow-[rgba(45,212,191,0.2)] hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Get Started
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
