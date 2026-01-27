import { Link } from 'react-router-dom';
import { Github, Twitter, Linkedin, Heart, Mail, MapPin, Globe } from 'lucide-react';
import brandMarkUrl from '../assets/brand-mark.svg';

const Footer = () => {
    return (
        <footer className="relative mt-20 border-t border-white/10 bg-surface/60 backdrop-blur-xl overflow-hidden">
            <div
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent"
                aria-hidden="true"
            />
            <div className="max-w-screen-2xl mx-auto px-4 py-12">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
                    {/* Brand Section */}
                    <div className="col-span-1 md:col-span-2 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-gradient-to-tr from-primary via-secondary to-accent rounded-xl shadow-lg shadow-primary/20">
                                <img src={brandMarkUrl} alt="" className="w-6 h-6" />
                            </div>
                            <span className="text-2xl font-black tracking-tighter gradient-text-animated">
                                CampLink
                            </span>
                        </div>
                        <p className="text-text-muted text-sm leading-relaxed max-w-sm">
                            CampLink is a campus engagement platform built to connect students, organize study groups, and coordinate extracurricular activities with ease.
                        </p>
                        <div className="flex items-center gap-4 pt-4">
                            <a href="#" className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-text-muted hover:bg-primary/20 hover:text-primary transition-all duration-300 hover:scale-110">
                                <Github size={18} />
                            </a>
                            <a href="#" className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-text-muted hover:bg-sky-500/20 hover:text-sky-400 transition-all duration-300 hover:scale-110">
                                <Twitter size={18} />
                            </a>
                            <a href="#" className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-text-muted hover:bg-blue-600/20 hover:text-blue-500 transition-all duration-300 hover:scale-110">
                                <Linkedin size={18} />
                            </a>
                        </div>
                    </div>

                    {/* Quick Links */}
                    <div>
                        <h3 className="text-white font-bold mb-4">Platform</h3>
                        <ul className="space-y-2">
                            <li>
                                <Link to="/" className="text-text-muted text-sm hover:text-primary transition-colors hover:translate-x-1 inline-block">Home Feed</Link>
                            </li>
                            <li>
                                <Link to="/my-activities" className="text-text-muted text-sm hover:text-primary transition-colors hover:translate-x-1 inline-block">My Activities</Link>
                            </li>
                            <li>
                                <Link to="/calendar" className="text-text-muted text-sm hover:text-primary transition-colors hover:translate-x-1 inline-block">Schedule</Link>
                            </li>
                            <li>
                                <Link to="/friends" className="text-text-muted text-sm hover:text-primary transition-colors hover:translate-x-1 inline-block">Community</Link>
                            </li>
                        </ul>
                    </div>

                    {/* Contact/Info */}
                    <div>
                        <h3 className="text-white font-bold mb-4">Contact</h3>
                        <ul className="space-y-3">
                            <li className="flex items-center gap-3 text-sm text-text-muted">
                                <Mail size={16} className="text-primary" />
                                <span>support@camplink.edu</span>
                            </li>
                            <li className="flex items-center gap-3 text-sm text-text-muted">
                                <Globe size={16} className="text-secondary" />
                                <span>www.camplink.com</span>
                            </li>
                            <li className="flex items-center gap-3 text-sm text-text-muted">
                                <MapPin size={16} className="text-accent" />
                                <span>University Campus, Block B</span>
                            </li>
                        </ul>
                    </div>
                </div>

                {/* Bottom Bar */}
                <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-4">
                    <p className="text-xs text-text-muted text-center md:text-left">
                        (c) {new Date().getFullYear()} CampLink. All rights reserved.
                    </p>
                    <div className="flex items-center gap-1 text-xs text-text-muted">
                        <span>Made with</span>
                        <Heart size={12} className="text-red-500 fill-red-500 animate-pulse" />
                        <span>for students</span>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
