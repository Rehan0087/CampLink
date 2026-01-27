import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import API_BASE_URL from '../api/config';
import { Sparkles, Users, Calendar, UserPlus, CheckCircle, AlertTriangle, Lightbulb, Target } from 'lucide-react';

const ForYou = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [activityRecs, setActivityRecs] = useState([]);
    const [playerRecs, setPlayerRecs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [actionBusy, setActionBusy] = useState(new Set());

    const token = useMemo(() => localStorage.getItem('token'), []);

    const toTagArray = (value) => {
        if (!value) return [];
        if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
        return String(value).split(',').map((s) => s.trim()).filter(Boolean);
    };

    useEffect(() => {
        if (!user) return;
        const fetchRecs = async () => {
            setLoading(true);
            setError('');
            try {
                const headers = { Authorization: `Bearer ${token}` };
                const [aRes, pRes] = await Promise.all([
                    axios.get(`${API_BASE_URL}/recommendations/activities`, { headers }),
                    axios.get(`${API_BASE_URL}/recommendations/players`, { headers })
                ]);
                setActivityRecs(aRes.data?.recommendations || []);
                setPlayerRecs(pRes.data?.recommendations || []);
            } catch (err) {
                setError(err.response?.data?.error || err.message || 'Failed to load recommendations');
            } finally {
                setLoading(false);
            }
        };
        fetchRecs();
    }, [user, token]);

    const joinActivity = async (activity) => {
        const key = `join-${activity.id}`;
        setActionBusy((prev) => new Set(prev).add(key));
        try {
            const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };
            const isSports = toTagArray(activity.tags).some((t) => t.toLowerCase() === 'sports');
            const skill = user?.skill_level || 'intermediate';
            await axios.post(`${API_BASE_URL}/activities/${activity.id}/rsvp`, {
                skill_level: isSports ? skill : null
            }, { headers });

            setActivityRecs((prev) => prev.map((a) => (a.id === activity.id ? { ...a, joined: true } : a)));
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to RSVP');
        } finally {
            setActionBusy((prev) => {
                const next = new Set(prev);
                next.delete(key);
                return next;
            });
        }
    };

    const addFriend = async (player) => {
        const key = `friend-${player.id}`;
        setActionBusy((prev) => new Set(prev).add(key));
        try {
            const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };
            await axios.post(`${API_BASE_URL}/friends/request`, { friend_id: player.id }, { headers });
            setPlayerRecs((prev) => prev.filter((p) => p.id !== player.id));
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to send friend request');
        } finally {
            setActionBusy((prev) => {
                const next = new Set(prev);
                next.delete(key);
                return next;
            });
        }
    };

    return (
        <div className="page-container py-8">
            {/* Page Header */}
            <div className="page-header">
                <div className="flex items-center gap-3">
                    <div className="section-icon">
                        <Sparkles size={20} />
                    </div>
                    <div>
                        <h1 className="page-title">For You</h1>
                        <p className="page-subtitle">Personalized activity + player matches based on your interests</p>
                    </div>
                </div>
            </div>

            {error && (
                <div className="mb-6 p-4 rounded-xl border" style={{ background: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.2)', color: 'var(--c-danger)' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="flex items-center gap-3" style={{ color: 'var(--txt-muted)' }}>
                    <div className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: 'rgba(45, 212, 191, 0.2)', borderTopColor: 'var(--c-primary)' }} />
                    Loading recommendations...
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column - Tips & Quick Actions */}
                    <div className="lg:col-span-1 space-y-6">
                        {/* Improve Matches Card */}
                        <div className="card">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="section-icon" style={{ width: '36px', height: '36px' }}>
                                    <Target size={16} />
                                </div>
                                <h3 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Improve Matches</h3>
                            </div>
                            <p className="text-sm mb-4" style={{ color: 'var(--txt-muted)' }}>
                                Complete your profile to get better activity and friend recommendations.
                            </p>
                            <button className="btn-secondary w-full" style={{ height: '40px' }} onClick={() => navigate('/profile')}>
                                Update Profile
                            </button>
                        </div>

                        {/* Quick Tips */}
                        <div className="card">
                            <div className="flex items-center gap-3 mb-4">
                                <Lightbulb size={18} style={{ color: 'var(--c-warning)' }} />
                                <h3 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Quick Tips</h3>
                            </div>
                            <ul className="space-y-3 text-sm" style={{ color: 'var(--txt-secondary)' }}>
                                <li className="flex items-start gap-2">
                                    <span style={{ color: 'var(--c-primary)' }}>•</span>
                                    Add more interests to discover relevant activities
                                </li>
                                <li className="flex items-start gap-2">
                                    <span style={{ color: 'var(--c-primary)' }}>•</span>
                                    Set your availability to find compatible schedules
                                </li>
                                <li className="flex items-start gap-2">
                                    <span style={{ color: 'var(--c-primary)' }}>•</span>
                                    Connect with friends to unlock group activities
                                </li>
                            </ul>
                        </div>

                        {/* Recommended Players - Mobile/Tablet View */}
                        <div className="card lg:hidden">
                            <div className="flex items-center gap-3 mb-4">
                                <Users size={18} style={{ color: 'var(--c-secondary)' }} />
                                <h3 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Recommended Players</h3>
                            </div>
                            {playerRecs.length === 0 ? (
                                <p style={{ color: 'var(--txt-muted)' }}>No player matches yet.</p>
                            ) : (
                                <div className="space-y-3">
                                    {playerRecs.slice(0, 4).map((p) => {
                                        const busy = actionBusy.has(`friend-${p.id}`);
                                        return (
                                            <div key={p.id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                                                <div className="flex items-center gap-3">
                                                    <Avatar size="md" src={p.avatar_url} name={p.name} style={{ background: 'var(--bg-card)' }} />
                                                    <div>
                                                        <div className="font-semibold text-sm" style={{ color: 'var(--txt-primary)' }}>{p.name}</div>
                                                        <div className="text-xs" style={{ color: 'var(--txt-muted)' }}>{p.department || '—'}</div>
                                                    </div>
                                                </div>
                                                <button
                                                    disabled={busy}
                                                    onClick={() => addFriend(p)}
                                                    className="btn-icon"
                                                    style={{ width: '36px', height: '36px' }}
                                                >
                                                    <UserPlus size={16} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Column - Activity Recommendations */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="card">
                            <div className="flex items-center gap-3 mb-4">
                                <Calendar size={18} style={{ color: 'var(--c-primary)' }} />
                                <h3 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Recommended Activities</h3>
                            </div>

                            {activityRecs.length === 0 ? (
                                <div className="empty-state">
                                    <div className="empty-state-icon">
                                        <Calendar size={24} />
                                    </div>
                                    <p className="empty-state-title">No matches yet</p>
                                    <p className="empty-state-text">Add interests and availability to improve recommendations.</p>
                                    <button className="btn-primary" onClick={() => navigate('/profile')}>Update Profile</button>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {activityRecs.map((a) => {
                                        const busy = actionBusy.has(`join-${a.id}`);
                                        return (
                                            <div
                                                key={a.id}
                                                onClick={() => navigate(`/activities/${a.id}`)}
                                                className="p-4 rounded-xl cursor-pointer transition-all"
                                                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
                                                onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--border-active)'}
                                                onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border-subtle)'}
                                            >
                                                <div className="flex items-start justify-between gap-4">
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <span className="font-bold" style={{ color: 'var(--txt-primary)' }}>{a.title}</span>
                                                            <span className="badge badge-neutral">Score: {a.score}</span>
                                                        </div>
                                                        <div className="text-xs mb-2" style={{ color: 'var(--txt-muted)' }}>
                                                            {toTagArray(a.tags).length > 0 ? toTagArray(a.tags).join(', ') : 'No tags'} • {a.location || 'TBA'}
                                                        </div>
                                                        {Array.isArray(a.reasons) && a.reasons.length > 0 && (
                                                            <div className="text-xs" style={{ color: 'var(--txt-muted)' }}>
                                                                {a.reasons.join(' • ')}
                                                            </div>
                                                        )}
                                                        {a.schedule_clash && (
                                                            <div className="mt-2 text-xs flex items-center gap-2" style={{ color: 'var(--c-warning)' }}>
                                                                <AlertTriangle size={14} />
                                                                Possible schedule clash
                                                            </div>
                                                        )}
                                                        <div className="mt-2 text-xs" style={{ color: 'var(--txt-muted)' }}>
                                                            {(a.participant_count || 0)}/{a.capacity} going
                                                        </div>
                                                    </div>
                                                    <button
                                                        disabled={busy || a.joined}
                                                        onClick={(e) => { e.stopPropagation(); joinActivity(a); }}
                                                        className={a.joined ? 'btn-secondary' : 'btn-primary'}
                                                        style={{ height: '40px', padding: '0 16px' }}
                                                    >
                                                        {a.joined ? (
                                                            <span className="flex items-center gap-2"><CheckCircle size={16} /> Joined</span>
                                                        ) : (
                                                            'RSVP'
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Recommended Players - Desktop View */}
                        <div className="card hidden lg:block">
                            <div className="flex items-center gap-3 mb-4">
                                <Users size={18} style={{ color: 'var(--c-secondary)' }} />
                                <h3 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Recommended Players</h3>
                            </div>

                            {playerRecs.length === 0 ? (
                                <p style={{ color: 'var(--txt-muted)' }}>No player matches yet.</p>
                            ) : (
                                <div className="grid grid-cols-2 gap-3">
                                    {playerRecs.map((p) => {
                                        const busy = actionBusy.has(`friend-${p.id}`);
                                        return (
                                            <div key={p.id} className="flex items-center justify-between p-4 rounded-xl" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                                                <div className="flex items-center gap-3">
                                                    <Avatar size="md" src={p.avatar_url} name={p.name} style={{ background: 'linear-gradient(135deg, var(--c-secondary), var(--c-primary))', border: 'none', color: 'white' }} />
                                                    <div>
                                                        <div className="font-semibold" style={{ color: 'var(--txt-primary)' }}>{p.name}</div>
                                                        <div className="text-xs" style={{ color: 'var(--txt-muted)' }}>{p.department || '—'}</div>
                                                        {p.score && (
                                                            <span className="badge badge-neutral mt-1">Match: {p.score}</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <button
                                                    disabled={busy}
                                                    onClick={() => addFriend(p)}
                                                    className="btn-secondary"
                                                    style={{ height: '36px', padding: '0 12px' }}
                                                >
                                                    <UserPlus size={16} />
                                                    <span className="ml-2">Add</span>
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ForYou;
