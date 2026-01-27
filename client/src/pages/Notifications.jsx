import { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Bell, CheckCircle2, Clock, Inbox, Loader2, Mail, Check, X } from 'lucide-react';
import API_BASE_URL from '../api/config';

const Notifications = () => {
    const { user } = useAuth();
    const [items, setItems] = useState([]);
    const [invitations, setInvitations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const token = localStorage.getItem('token');

    const fetchNotifications = async () => {
        if (!user) return;
        setLoading(true);
        setError('');
        try {
            const [notifs, invs] = await Promise.all([
                axios.get(`${API_BASE_URL}/notifications`, { headers: { Authorization: `Bearer ${token}` } }),
                axios.get(`${API_BASE_URL}/invitations`, { headers: { Authorization: `Bearer ${token}` } })
            ]);

            setItems(notifs.data || []);
            setInvitations(invs.data || []);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load notifications');
        } finally {
            setLoading(false);
        }
    };

    const handleInviteResponse = async (id, action) => {
        try {
            await axios.post(`${API_BASE_URL}/invitations/${id}/respond`, { action }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            alert(`Invitation ${action}`);
            setInvitations(prev => prev.filter(i => i.id !== id));
        } catch {
            alert('Failed to respond');
        }
    };

    const markRead = async () => {
        try {
            await axios.post(`${API_BASE_URL}/notifications/read`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setItems(prev => prev.map(n => ({ ...n, is_read: 1 })));
            window.dispatchEvent(new Event('notifications-cleared'));
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to mark notifications as read');
        }
    };

    useEffect(() => {
        fetchNotifications();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    if (!user) {
        return (
            <div className="page-container py-16 text-center" style={{ color: 'var(--txt-muted)' }}>
                Please login to view notifications.
            </div>
        );
    }

    const unreadCount = items.filter(n => !n.is_read).length;

    return (
        <div className="page-container py-8 max-w-3xl">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="page-header mb-0">
                    <div className="flex items-center gap-3">
                        <div className="section-icon">
                            <Bell size={20} />
                        </div>
                        <div>
                            <h1 className="page-title">Inbox</h1>
                            <p className="page-subtitle">{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</p>
                        </div>
                    </div>
                </div>
                <button
                    onClick={markRead}
                    disabled={items.every(n => n.is_read)}
                    className="btn-secondary"
                    style={{ height: '40px' }}
                >
                    <CheckCircle2 size={16} />
                    <span className="ml-2">Mark all read</span>
                </button>
            </div>

            {error && (
                <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', color: 'var(--c-danger)' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="flex items-center justify-center py-10" style={{ color: 'var(--txt-muted)' }}>
                    <Loader2 className="animate-spin mr-2" size={20} />
                    Loading...
                </div>
            ) : (
                <div className="space-y-8">
                    {/* Invitations Section */}
                    {invitations.length > 0 && (
                        <section>
                            <div className="flex items-center gap-2 mb-4">
                                <Mail size={18} style={{ color: 'var(--c-accent)' }} />
                                <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Pending Invitations</h2>
                            </div>
                            <div className="card p-0 overflow-hidden">
                                {invitations.map((inv, index) => (
                                    <div
                                        key={inv.id}
                                        className="p-4 flex items-center justify-between gap-4"
                                        style={{
                                            borderLeft: '3px solid var(--c-accent)',
                                            borderBottom: index < invitations.length - 1 ? '1px solid var(--border-subtle)' : 'none'
                                        }}
                                    >
                                        <div>
                                            <p className="font-medium" style={{ color: 'var(--txt-primary)' }}>
                                                {inv.sender_name} invited you to <span style={{ color: 'var(--c-accent)' }}>"{inv.activity_title}"</span>
                                            </p>
                                            <p className="text-xs mt-1" style={{ color: 'var(--txt-muted)' }}>
                                                {new Date(inv.start_time).toLocaleString()}
                                            </p>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => handleInviteResponse(inv.id, 'accepted')}
                                                className="btn-icon"
                                                style={{ width: '36px', height: '36px', background: 'rgba(34, 197, 94, 0.1)', borderColor: 'rgba(34, 197, 94, 0.2)', color: 'var(--c-success)' }}
                                                title="Accept"
                                            >
                                                <Check size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleInviteResponse(inv.id, 'declined')}
                                                className="btn-icon"
                                                style={{ width: '36px', height: '36px', background: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.2)', color: 'var(--c-danger)' }}
                                                title="Decline"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Notifications Section */}
                    <section>
                        <div className="flex items-center gap-2 mb-4">
                            <Bell size={18} style={{ color: 'var(--c-primary)' }} />
                            <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Notifications</h2>
                        </div>

                        {items.length === 0 ? (
                            <div className="card empty-state">
                                <div className="empty-state-icon">
                                    <Inbox size={24} />
                                </div>
                                <p className="empty-state-title">No notifications</p>
                                <p className="empty-state-text">You're all caught up! Check back later.</p>
                            </div>
                        ) : (
                            <div className="card p-0 overflow-hidden">
                                {items.map((n, index) => (
                                    <div
                                        key={n.id}
                                        className={`flex items-start gap-4 p-4 transition-colors ${!n.is_read ? 'list-item-unread' : ''}`}
                                        style={{
                                            borderBottom: index < items.length - 1 ? '1px solid var(--border-subtle)' : 'none'
                                        }}
                                    >
                                        <div className="p-2 rounded-lg" style={{ background: n.is_read ? 'var(--bg-elevated)' : 'rgba(45, 212, 191, 0.1)' }}>
                                            <Bell size={16} style={{ color: n.is_read ? 'var(--txt-muted)' : 'var(--c-primary)' }} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="text-sm" style={{ color: 'var(--txt-primary)' }}>{n.message}</div>
                                            <div className="text-xs mt-1 flex items-center gap-1" style={{ color: 'var(--txt-muted)' }}>
                                                <Clock size={12} />
                                                {new Date(n.created_at).toLocaleString()}
                                            </div>
                                        </div>
                                        {!n.is_read && (
                                            <div className="w-2 h-2 rounded-full flex-shrink-0 mt-2" style={{ background: 'var(--c-primary)' }} />
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
};

export default Notifications;
