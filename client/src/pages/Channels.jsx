import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Hash, Plus, Users, X, MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Chat from '../components/Chat';
import API_BASE_URL from '../api/config';

const Channels = () => {
    const { user } = useAuth();
    const [channels, setChannels] = useState([]);
    const [friends, setFriends] = useState([]);
    const [selectedChannel, setSelectedChannel] = useState(null);
    const [creating, setCreating] = useState(false);
    const [createName, setCreateName] = useState('');
    const [selectedMemberIds, setSelectedMemberIds] = useState(new Set());
    const [error, setError] = useState('');
    const token = useMemo(() => localStorage.getItem('token'), []);

    const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

    const fetchChannels = useCallback(async () => {
        if (!user) return;
        try {
            const res = await axios.get(`${API_BASE_URL}/channels`, { headers });
            setChannels(res.data || []);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load channels');
        }
    }, [user, headers]);

    const fetchFriends = useCallback(async () => {
        if (!user) return;
        try {
            const res = await axios.get(`${API_BASE_URL}/friends`, { headers });
            const accepted = (res.data || []).filter((f) => f.status === 'accepted');
            setFriends(accepted);
        } catch {
            setFriends([]);
        }
    }, [user, headers]);

    useEffect(() => {
        fetchChannels();
        fetchFriends();
    }, [fetchChannels, fetchFriends]);

    const toggleInvite = (friendId) => {
        setSelectedMemberIds((prev) => {
            const next = new Set(prev);
            if (next.has(friendId)) next.delete(friendId);
            else next.add(friendId);
            return next;
        });
    };

    const createChannel = async (e) => {
        e.preventDefault();
        const name = createName.trim();
        if (!name) return;

        setCreating(true);
        setError('');
        try {
            const memberIds = Array.from(selectedMemberIds);
            const res = await axios.post(`${API_BASE_URL}/channels`, {
                name,
                member_ids: memberIds
            }, { headers });

            setCreateName('');
            setSelectedMemberIds(new Set());
            await fetchChannels();
            setSelectedChannel(res.data);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create channel');
        } finally {
            setCreating(false);
        }
    };

    const leaveChannel = async (channel) => {
        if (!channel?.id) return;
        try {
            await axios.delete(`${API_BASE_URL}/channels/${channel.id}/members/${user.id}`, { headers });
            if (selectedChannel?.id === channel.id) setSelectedChannel(null);
            fetchChannels();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to leave channel');
        }
    };

    return (
        <div className="page-container py-8">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 mb-8">
                <div className="page-header mb-0">
                    <div className="flex items-center gap-3">
                        <div className="section-icon">
                            <Hash size={20} />
                        </div>
                        <div>
                            <h1 className="page-title">Channels</h1>
                            <p className="page-subtitle">Create channels and chat with your group</p>
                        </div>
                    </div>
                </div>
                {selectedChannel && (
                    <button
                        onClick={() => setSelectedChannel(null)}
                        className="btn-icon"
                        title="Close chat"
                    >
                        <X size={18} />
                    </button>
                )}
            </div>

            {error && (
                <div className="mb-6 p-4 rounded-xl" style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', color: 'var(--c-danger)' }}>
                    {error}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* My Channels */}
                <section className="card">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Hash size={18} style={{ color: 'var(--c-primary)' }} />
                            <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>My Channels</h2>
                        </div>
                        <button
                            onClick={fetchChannels}
                            className="text-xs font-medium transition-colors"
                            style={{ color: 'var(--txt-muted)' }}
                        >
                            Refresh
                        </button>
                    </div>

                    {channels.length === 0 ? (
                        <div className="empty-state py-8">
                            <div className="empty-state-icon">
                                <MessageCircle size={24} />
                            </div>
                            <p className="empty-state-title">No channels yet</p>
                            <p className="empty-state-text">Create a channel to start group conversations</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {channels.map((c) => (
                                <div key={c.id} className="p-4 rounded-xl flex items-start justify-between gap-4" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-bold truncate" style={{ color: 'var(--txt-primary)' }}>#{c.name}</div>
                                        <div className="text-xs mt-1 flex items-center gap-2" style={{ color: 'var(--txt-muted)' }}>
                                            <Users size={12} />
                                            <span>{c.member_count || 0} members</span>
                                            <span style={{ opacity: 0.4 }}>•</span>
                                            <span className="truncate">{c.last_message ? `Last: ${c.last_message}` : 'No messages yet'}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => setSelectedChannel(c)}
                                            className="btn-primary"
                                            style={{ height: '36px', padding: '0 16px', fontSize: '0.8125rem' }}
                                        >
                                            Open
                                        </button>
                                        <button
                                            onClick={() => leaveChannel(c)}
                                            className="btn-ghost"
                                            style={{ height: '36px', padding: '0 12px', fontSize: '0.8125rem', color: 'var(--txt-muted)' }}
                                            title="Leave channel"
                                        >
                                            Leave
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Create Channel */}
                <section className="card">
                    <div className="flex items-center gap-2 mb-4">
                        <Plus size={18} style={{ color: 'var(--c-accent)' }} />
                        <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Create Channel</h2>
                    </div>

                    <form onSubmit={createChannel} className="space-y-4">
                        <div>
                            <label className="block text-xs font-medium uppercase tracking-wider mb-2" style={{ color: 'var(--txt-muted)' }}>
                                Channel Name
                            </label>
                            <input
                                className="input-field"
                                placeholder="e.g. study-group"
                                value={createName}
                                onChange={(e) => setCreateName(e.target.value)}
                                maxLength={60}
                            />
                        </div>

                        <div className="rounded-xl p-4" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                            <label className="block text-xs font-medium uppercase tracking-wider mb-3" style={{ color: 'var(--txt-muted)' }}>
                                Invite Friends (optional)
                            </label>
                            {friends.length === 0 ? (
                                <p className="text-sm" style={{ color: 'var(--txt-muted)' }}>No friends to invite yet.</p>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-auto pr-1 custom-scrollbar">
                                    {friends.map((f) => (
                                        <label key={f.friend_id} className="flex items-center justify-between gap-3 p-3 rounded-lg cursor-pointer transition-colors" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                                            <span className="text-sm font-medium truncate" style={{ color: 'var(--txt-primary)' }}>{f.name}</span>
                                            <input
                                                type="checkbox"
                                                className="w-4 h-4 rounded accent-[var(--c-primary)]"
                                                checked={selectedMemberIds.has(f.friend_id)}
                                                onChange={() => toggleInvite(f.friend_id)}
                                            />
                                        </label>
                                    ))}
                                </div>
                            )}
                        </div>

                        <button
                            disabled={creating || !createName.trim()}
                            type="submit"
                            className="btn-primary w-full"
                        >
                            {creating ? 'Creating...' : 'Create Channel'}
                        </button>
                    </form>
                </section>
            </div>

            {/* Chat Modal */}
            {selectedChannel && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(11, 15, 20, 0.9)', backdropFilter: 'blur(8px)' }}>
                    <div className="w-full max-w-md">
                        <Chat
                            channelId={selectedChannel.id}
                            title={`#${selectedChannel.name}`}
                            onClose={() => setSelectedChannel(null)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default Channels;
