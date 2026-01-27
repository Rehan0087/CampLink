import { useState, useEffect } from 'react';
import axios from 'axios';
import { Calendar, MapPin, Clock, CheckCircle, XCircle, MessageSquare, ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import Chat from '../components/Chat';
import API_BASE_URL from '../api/config';

const MyActivities = () => {
    const [activities, setActivities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeChat, setActiveChat] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        const fetchActivities = async () => {
            const token = localStorage.getItem('token');
            try {
                const res = await axios.get(`${API_BASE_URL}/me/activities`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setActivities(res.data);
            } catch (err) {
                console.error("Failed to fetch activities", err);
            } finally {
                setLoading(false);
            }
        };
        fetchActivities();
    }, []);

    const getStatusBadge = (status) => {
        switch (status) {
            case 'accepted':
                return (
                    <span className="badge badge-success">
                        <CheckCircle size={10} className="mr-1" />
                        Accepted
                    </span>
                );
            case 'cancelled':
                return (
                    <span className="badge badge-danger">
                        <XCircle size={10} className="mr-1" />
                        Cancelled
                    </span>
                );
            default:
                return (
                    <span className="badge badge-neutral">
                        {status}
                    </span>
                );
        }
    };

    if (loading) return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
            <div className="w-10 h-10 border-3 rounded-full animate-spin" style={{ borderColor: 'rgba(45, 212, 191, 0.2)', borderTopColor: 'var(--c-primary)' }} />
            <p style={{ color: 'var(--txt-muted)' }}>Loading your activities...</p>
        </div>
    );

    return (
        <div className="page-container py-8">
            {/* Header */}
            <div className="page-header mb-8">
                <div className="flex items-center gap-3">
                    <div className="section-icon">
                        <Calendar size={20} />
                    </div>
                    <div>
                        <h1 className="page-title">My Activities</h1>
                        <p className="page-subtitle">Manage and track your campus involvement</p>
                    </div>
                </div>
            </div>

            {activities.length === 0 ? (
                <div className="card empty-state">
                    <div className="empty-state-icon">
                        <Calendar size={28} />
                    </div>
                    <p className="empty-state-title">No activities yet</p>
                    <p className="empty-state-text">You haven't joined any activities. Explore what's happening on campus!</p>
                    <Link to="/" className="btn-primary">
                        <span>Browse Activities</span>
                        <ArrowRight size={16} className="ml-2" />
                    </Link>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {activities.map((activity, index) => (
                        <div
                            key={activity.id}
                            onClick={() => navigate(`/activities/${activity.id}`)}
                            className="card-interactive animate-fade-slide-up"
                            style={{ animationDelay: `${index * 50}ms` }}
                        >
                            {/* Header with Status */}
                            <div className="flex justify-between items-start mb-4">
                                {getStatusBadge(activity.rsvp_status)}
                                <span className="text-xs" style={{ color: 'var(--txt-muted)' }}>
                                    {new Date(activity.rsvp_timestamp).toLocaleDateString()}
                                </span>
                            </div>

                            {/* Title & Description */}
                            <h3 className="text-lg font-bold mb-2" style={{ color: 'var(--txt-primary)' }}>
                                {activity.title}
                            </h3>
                            <p className="text-sm mb-4 line-clamp-2" style={{ color: 'var(--txt-secondary)' }}>
                                {activity.description}
                            </p>

                            {/* Metadata */}
                            <div className="space-y-2 pt-4 mb-4" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(167, 139, 250, 0.1)' }}>
                                        <Calendar size={14} style={{ color: 'var(--c-secondary)' }} />
                                    </div>
                                    <span className="text-sm font-medium" style={{ color: 'var(--txt-primary)' }}>
                                        {new Date(activity.start_time).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(45, 212, 191, 0.1)' }}>
                                        <Clock size={14} style={{ color: 'var(--c-primary)' }} />
                                    </div>
                                    <span className="text-sm font-medium" style={{ color: 'var(--txt-primary)' }}>
                                        {new Date(activity.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(56, 189, 248, 0.1)' }}>
                                        <MapPin size={14} style={{ color: 'var(--c-accent)' }} />
                                    </div>
                                    <span className="text-sm font-medium truncate" style={{ color: 'var(--txt-primary)' }}>
                                        {activity.location}
                                    </span>
                                </div>
                            </div>

                            {/* Chat Button */}
                            {activity.rsvp_status === 'accepted' && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); setActiveChat({ id: activity.id, title: activity.title }); }}
                                    className="btn-secondary w-full"
                                    style={{ height: '44px' }}
                                >
                                    <MessageSquare size={16} />
                                    <span className="ml-2">Enter Group Chat</span>
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Chat Modal */}
            {activeChat && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(11, 15, 20, 0.9)', backdropFilter: 'blur(8px)' }}>
                    <div className="w-full max-w-2xl card">
                        <Chat
                            activityId={activeChat.id}
                            title={activeChat.title}
                            onClose={() => setActiveChat(null)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default MyActivities;
