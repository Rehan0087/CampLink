import { useState } from 'react';
import { Shield, Users, Calendar } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AdminUsers from './admin/AdminUsers';
import AdminActivities from './admin/AdminActivities';

const Admin = () => {
    const { user } = useAuth();
    const [tab, setTab] = useState('users'); // users | activities

    return (
        <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-primary via-secondary to-accent flex items-center justify-center shadow-lg shadow-primary/30">
                        <Shield size={22} className="text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black tracking-tight text-text-main">Admin Panel</h1>
                        <p className="text-sm text-text-muted font-medium">Signed in as {user?.name}</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setTab('users')}
                        className={`px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest transition-all border ${tab === 'users'
                            ? 'btn-primary border-primary/30'
                            : 'bg-surface/50 text-text-muted border-white/10 hover:border-primary/30 hover:text-primary'
                            }`}
                    >
                        <span className="inline-flex items-center gap-2">
                            <Users size={16} /> Users
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('activities')}
                        className={`px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest transition-all border ${tab === 'activities'
                            ? 'btn-primary border-primary/30'
                            : 'bg-surface/50 text-text-muted border-white/10 hover:border-primary/30 hover:text-primary'
                            }`}
                    >
                        <span className="inline-flex items-center gap-2">
                            <Calendar size={16} /> Activities
                        </span>
                    </button>
                </div>
            </div>

            {tab === 'users' ? <AdminUsers /> : <AdminActivities />}
        </div>
    );
};

export default Admin;

