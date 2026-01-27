import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { Users, User, Mail, Lock, Building2, ArrowRight, Phone, GraduationCap } from 'lucide-react';
import API_BASE_URL from '../api/config';
import brandMarkUrl from '../assets/brand-mark.svg';

const Register = () => {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        department: 'CSE',
        university_id: '',
        role: 'student',
        phone: ''
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            await axios.post(`${API_BASE_URL}/auth/register`, formData);
            navigate('/login');
        } catch (err) {
            setError(err.response?.data?.error || 'Registration failed');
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

                {/* Right Side: Register Form */}
                <div className="w-full max-w-md mx-auto">
                    <div className="glass p-8 md:p-10 rounded-[2rem] shadow-2xl shadow-black/30 animate-fade-slide-up delay-100 relative overflow-hidden">
                        {/* Mobile Header (only visible on small screens) */}
                        <div className="lg:hidden text-center mb-8">
                            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary via-secondary to-accent shadow-lg shadow-primary/30 mb-4 glow-primary">
                                <Users size={28} className="text-white" />
                            </div>
                            <h2 className="text-3xl font-black gradient-text-animated">Join CampLink</h2>
                        </div>

                        <div className="lg:block hidden mb-8">
                            <h2 className="text-3xl font-bold text-text-main">Join CampLink</h2>
                            <p className="text-text-muted mt-2">Join the ultimate campus hub</p>
                        </div>

                        {error && (
                            <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-xl mb-6 text-sm font-medium animate-fade-in flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-red-500 inline-block animate-pulse" />
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">Full Name</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                            <User size={18} />
                                        </div>
                                        <input name="name" type="text" placeholder="John Doe" className="input-field pl-12" onChange={handleChange} required />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">Email Address</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                            <Mail size={18} />
                                        </div>
                                        <input name="email" type="email" placeholder="your@email.com" className="input-field pl-12" onChange={handleChange} required />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">Password</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                            <Lock size={18} />
                                        </div>
                                        <input name="password" type="password" placeholder="Create a password" className="input-field pl-12" onChange={handleChange} required />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">Department</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                            <Building2 size={18} />
                                        </div>
                                        <select
                                            name="department"
                                            className="input-field pl-12 appearance-none bg-surface"
                                            onChange={handleChange}
                                            value={formData.department}
                                        >
                                            <option value="CSE" className="bg-surface text-text-main">CSE</option>
                                            <option value="EEE" className="bg-surface text-text-main">EEE</option>
                                            <option value="BBA" className="bg-surface text-text-main">BBA</option>
                                            <option value="ARCH" className="bg-surface text-text-main">ARCH</option>
                                            <option value="CE" className="bg-surface text-text-main">CE</option>
                                            <option value="ME" className="bg-surface text-text-main">ME</option>
                                            <option value="ENGLISH" className="bg-surface text-text-main">ENGLISH</option>
                                            <option value="LAW" className="bg-surface text-text-main">LAW</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">University ID</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                            <GraduationCap size={18} />
                                        </div>
                                        <input name="university_id" type="text" placeholder="2023-1-60..." className="input-field pl-12" onChange={handleChange} />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-text-muted uppercase tracking-wider ml-1">Phone Number</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within/input:text-primary transition-colors duration-300">
                                            <Phone size={18} />
                                        </div>
                                        <input name="phone" type="text" placeholder="017..." className="input-field pl-12" onChange={handleChange} />
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full py-4 btn-secondary font-bold text-lg rounded-xl flex items-center justify-center gap-2 group/btn mt-2"
                            >
                                {loading ? (
                                    <div className="w-6 h-6 border-3 border-white/30 border-t-white rounded-full animate-spin" />
                                ) : (
                                    <>
                                        <span>Create Account</span>
                                        <ArrowRight size={20} className="group-hover/btn:translate-x-1 transition-transform" />
                                    </>
                                )}
                            </button>
                        </form>

                        <div className="mt-8 pt-8 border-t border-glass-border text-center">
                            <p className="text-text-muted font-medium">
                                Already have an account?{' '}
                                <Link to="/login" className="text-primary hover:text-secondary font-bold transition-colors">
                                    Sign In
                                </Link>
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Register;
