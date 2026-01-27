import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, Users, ArrowRight } from 'lucide-react';
import API_BASE_URL from '../api/config';
import brandMarkUrl from '../assets/brand-mark.svg';

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const res = await axios.post(`${API_BASE_URL}/auth/login`, { email, password });
            login(res.data.token, res.data.user);
            navigate('/');
        } catch (err) {
            setError(err.response?.data?.error || 'Login failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 pt-20 lg:p-8 lg:pt-20 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 z-10 p-4">
                <div className="max-w-6xl mx-auto flex items-center justify-between">
                    <Link to="/" className="flex items-center gap-3 group">
                        <div className="p-2.5 bg-gradient-to-tr from-primary via-secondary to-accent rounded-xl shadow-lg shadow-primary/20 group-hover:scale-105 transition-transform">
                            <img src={brandMarkUrl} alt="" className="w-[18px] h-[18px]" aria-hidden="true" />
                        </div>
                        <span className="text-lg font-black tracking-tight text-text-main">CampLink</span>
                    </Link>
                    <Link to="/" className="text-sm font-bold text-text-muted hover:text-primary transition-colors">
                        Back to home
                    </Link>
                </div>
            </div>

            <div className="w-full max-w-6xl z-10 grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center">

                {/* Left Side: Text & Illustration */}
                <div className="hidden lg:flex flex-col items-start animate-fade-slide-up">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-primary via-secondary to-accent shadow-xl shadow-primary/30 mb-8 glow-primary">
                        <Users size={32} className="text-white" />
                    </div>
                    <h1 className="text-5xl font-black gradient-text-animated mb-6 leading-tight">
                        Connect, Collaborate, Create.
                    </h1>
                    <p className="text-xl text-text-muted mb-8 max-w-lg leading-relaxed">
                        Join your campus community to find study groups, sports teams, and exciting activities happening right now.
                    </p>
                </div>

                {/* Right Side: Login Form */}
                <div className="w-full max-w-md mx-auto">
                    <div className="glass p-8 md:p-10 rounded-[2rem] shadow-2xl shadow-black/30 animate-fade-slide-up delay-100 relative overflow-hidden">

                        {/* Mobile Header (only visible on small screens) */}
                        <div className="lg:hidden text-center mb-8">
                            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary via-secondary to-accent shadow-lg shadow-primary/30 mb-4 glow-primary">
                                <Users size={28} className="text-white" />
                            </div>
                            <h2 className="text-3xl font-black gradient-text-animated">Welcome to CampLink</h2>
                        </div>

                        <div className="lg:block hidden mb-8">
                            <h2 className="text-3xl font-bold text-text-main">Sign In to CampLink</h2>
                            <p className="text-text-muted mt-2">Enter your credentials to access your account</p>
                        </div>

                        {error && (
                            <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-xl mb-6 text-sm font-medium animate-fade-in flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-red-500 inline-block animate-pulse" />
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">Email Address</label>
                                <div className="relative group/input">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                        <Mail size={18} />
                                    </div>
                                    <input
                                        type="email"
                                        placeholder="your@email.com"
                                        className="input-field pl-12"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">Password</label>
                                <div className="relative group/input">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                        <Lock size={18} />
                                    </div>
                                    <input
                                        type="password"
                                        placeholder="Enter your password"
                                        className="input-field pl-12"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full py-4 btn-primary font-bold text-lg rounded-xl flex items-center justify-center gap-2 group/btn mt-2"
                            >
                                {loading ? (
                                    <div className="w-6 h-6 border-3 border-white/30 border-t-white rounded-full animate-spin" />
                                ) : (
                                    <>
                                        <span>Sign In</span>
                                        <ArrowRight size={20} className="group-hover/btn:translate-x-1 transition-transform" />
                                    </>
                                )}
                            </button>
                        </form>

                        <div className="mt-8 pt-8 border-t border-glass-border text-center">
                            <p className="text-text-muted font-medium">
                                Don't have an account?{' '}
                                <Link to="/register" className="text-primary hover:text-secondary font-bold transition-colors">
                                    Create Account
                                </Link>
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;

