import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { UserPlus, UserCheck, Search, X, Check, Users, MessageSquare, Circle, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Chat from '../components/Chat';
import Avatar from '../components/Avatar';
import API_BASE_URL from '../api/config';

const Friends = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('friends');
    const [friends, setFriends] = useState([]);
    const [requests, setRequests] = useState([]);
    const [searchResults, setSearchResults] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeChat, setActiveChat] = useState(null);

    const fetchFriends = useCallback(async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API_BASE_URL}/friends`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const all = res.data;
            setFriends(all.filter(f => f.status === 'accepted'));
            setRequests(all.filter(f => f.status === 'pending'));
        } catch (err) {
            console.error(err);
        }
    }, []);

    const switchTab = (tab) => {
        setActiveTab(tab);
        setSearchTerm('');
        setSearchResults([]);
        if (tab === 'friends') fetchFriends();
    };

    useEffect(() => {
        if (!user) return;
        const kickoff = setTimeout(() => {
            if (activeTab === 'friends') fetchFriends();
        }, 0);
        return () => clearTimeout(kickoff);
    }, [user, activeTab, fetchFriends]);

    const respondRequest = async (friendshipId, action) => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API_BASE_URL}/friends/respond`, {
                friendship_id: friendshipId,
                action
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            fetchFriends();
        } catch {
            alert('Failed to respond');
        }
    };

    useEffect(() => {
        const interval = setInterval(() => {
            if (activeTab === 'friends') fetchFriends();
        }, 10000);
        return () => clearInterval(interval);
    }, [activeTab, fetchFriends]);

    const handleSearch = async (e) => {
        e.preventDefault();
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API_BASE_URL}/users/search?q=${searchTerm}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSearchResults(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const sendRequest = async (friendId) => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API_BASE_URL}/friends/request`, { friend_id: friendId }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            alert('Friend request sent!');
            setSearchResults(prev => prev.filter(u => u.id !== friendId));
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to send');
        }
    };

    const filteredFriends = friends.filter(f =>
        f.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (f.university_id && f.university_id.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    return (
        <div className="page-container py-8">
            {/* Header with Tabs */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div className="page-header mb-0">
                    <h1 className="page-title">Friends</h1>
                    <p className="page-subtitle">Manage friends and find new people</p>
                </div>

                {/* Tab Group */}
                <div className="tab-group">
                    <button
                        onClick={() => switchTab('friends')}
                        className={`tab-item ${activeTab === 'friends' ? 'tab-item-active' : ''}`}
                    >
                        My Friends
                    </button>
                    <button
                        onClick={() => switchTab('find')}
                        className={`tab-item ${activeTab === 'find' ? 'tab-item-active' : ''}`}
                    >
                        Find
                    </button>
                </div>
            </div>

            {activeTab === 'friends' && (
                <div className="space-y-8">
                    {/* Incoming Requests */}
                    {requests.filter(r => r.initiator_id !== user.id).length > 0 && (
                        <section>
                            <div className="flex items-center gap-2 mb-4">
                                <UserPlus size={18} style={{ color: 'var(--c-secondary)' }} />
                                <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Friend Requests</h2>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {requests.filter(r => r.initiator_id !== user.id).map(request => (
                                    <div key={request.friendship_id} className="card flex items-center justify-between p-4" style={{ borderLeft: '3px solid var(--c-secondary)' }}>
                                        <div className="flex items-center gap-3">
                                            <Avatar
                                                size="md"
                                                src={request.avatar_url}
                                                name={request.name}
                                                fallback="icon"
                                                style={{ background: 'rgba(167, 139, 250, 0.15)', color: 'var(--c-secondary)' }}
                                            />
                                            <div>
                                                <h3 className="font-semibold" style={{ color: 'var(--txt-primary)' }}>{request.name}</h3>
                                                <p className="text-xs" style={{ color: 'var(--txt-muted)' }}>{request.department}</p>
                                            </div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => respondRequest(request.friendship_id, 'accepted')}
                                                className="btn-icon"
                                                style={{ background: 'rgba(34, 197, 94, 0.1)', borderColor: 'rgba(34, 197, 94, 0.2)', color: 'var(--c-success)' }}
                                                title="Accept"
                                            >
                                                <Check size={16} />
                                            </button>
                                            <button
                                                onClick={() => respondRequest(request.friendship_id, 'rejected')}
                                                className="btn-icon"
                                                style={{ background: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.2)', color: 'var(--c-danger)' }}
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

                    {/* Sent Requests */}
                    {requests.filter(r => r.initiator_id === user.id).length > 0 && (
                        <section>
                            <div className="flex items-center gap-2 mb-4">
                                <Clock size={18} style={{ color: 'var(--txt-muted)' }} />
                                <h2 className="font-bold" style={{ color: 'var(--txt-muted)' }}>Sent Requests</h2>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 opacity-70">
                                {requests.filter(r => r.initiator_id === user.id).map(request => (
                                    <div key={request.friendship_id} className="card flex items-center justify-between p-4">
                                        <div className="flex items-center gap-3">
                                            <Avatar size="md" src={request.avatar_url} name={request.name} fallback="icon" />
                                            <div>
                                                <h3 className="font-semibold" style={{ color: 'var(--txt-primary)' }}>{request.name}</h3>
                                                <p className="text-xs" style={{ color: 'var(--txt-muted)' }}>{request.department}</p>
                                            </div>
                                        </div>
                                        <span className="badge badge-neutral">Pending</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Friends List */}
                    <section>
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                            <div className="flex items-center gap-2">
                                <Users size={18} style={{ color: 'var(--c-primary)' }} />
                                <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>My Friends ({friends.length})</h2>
                            </div>
                            <div className="relative flex-1 max-w-sm">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2" size={16} style={{ color: 'var(--txt-muted)' }} />
                                <input
                                    type="text"
                                    placeholder="Search friends..."
                                    className="input-field"
                                    style={{ paddingLeft: '40px' }}
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                                {searchTerm && (
                                    <button
                                        onClick={() => setSearchTerm('')}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded transition-colors"
                                        style={{ color: 'var(--txt-muted)' }}
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                        </div>

                        {friends.length === 0 ? (
                            <div className="card empty-state">
                                <div className="empty-state-icon">
                                    <Users size={24} />
                                </div>
                                <p className="empty-state-title">No friends yet</p>
                                <p className="empty-state-text">Find and connect with people on campus</p>
                                <button className="btn-primary" onClick={() => switchTab('find')}>Find Friends</button>
                            </div>
                        ) : filteredFriends.length === 0 ? (
                            <div className="card text-center py-8" style={{ color: 'var(--txt-muted)' }}>
                                No friends match your search.
                            </div>
                        ) : (
                            <div className="card p-0 overflow-hidden">
                                {filteredFriends.map((friend, index) => (
                                    <div
                                        key={friend.friendship_id}
                                        className="list-item"
                                        style={{ borderBottom: index < filteredFriends.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}
                                    >
                                        <div className="flex items-center gap-3">
                                            <Avatar size="md" src={friend.avatar_url} name={friend.name} style={{ background: 'var(--bg-elevated)' }} />
                                            <div>
                                                <h3 className="font-semibold" style={{ color: 'var(--txt-primary)' }}>{friend.name}</h3>
                                                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--txt-muted)' }}>
                                                    <span className="font-mono">{friend.university_id || 'No ID'}</span>
                                                    <span>•</span>
                                                    <span>{friend.department}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="flex flex-col items-end gap-1">
                                                <div className="flex items-center gap-1.5">
                                                    <Circle
                                                        size={8}
                                                        className={friend.availability === 'free' ? 'fill-[var(--c-success)]' : 'fill-[var(--c-warning)]'}
                                                        style={{ color: friend.availability === 'free' ? 'var(--c-success)' : 'var(--c-warning)' }}
                                                    />
                                                    <span className="text-xs font-medium uppercase" style={{ color: friend.availability === 'free' ? 'var(--c-success)' : 'var(--c-warning)' }}>
                                                        {friend.availability || 'free'}
                                                    </span>
                                                </div>
                                                <div className="text-xs flex items-center gap-1" style={{ color: 'var(--c-success)', opacity: 0.7 }}>
                                                    <UserCheck size={10} />
                                                    Friend
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => setActiveChat({ id: friend.friend_id, title: friend.name })}
                                                className="btn-icon"
                                                style={{ color: 'var(--c-primary)' }}
                                                title="Chat"
                                            >
                                                <MessageSquare size={18} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            )}

            {activeTab === 'find' && (
                <div>
                    <form onSubmit={handleSearch} className="flex gap-3 mb-8">
                        <input
                            type="text"
                            className="input-field flex-1"
                            placeholder="Search by name or University ID..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        <button type="submit" className="btn-primary" style={{ height: '44px', padding: '0 20px' }}>
                            <Search size={18} />
                        </button>
                    </form>

                    {searchResults.length === 0 ? (
                        <div className="card empty-state">
                            <div className="empty-state-icon">
                                <Search size={24} />
                            </div>
                            <p className="empty-state-title">Search for people</p>
                            <p className="empty-state-text">Enter a name or university ID to find students</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {searchResults.map(u => (
                                <div key={u.id} className="card flex items-center justify-between p-4">
                                    <div className="flex items-center gap-3">
                                        <Avatar size="md" src={u.avatar_url} name={u.name} style={{ background: 'var(--bg-elevated)' }} fallback="icon" />
                                        <div>
                                            <h3 className="font-semibold" style={{ color: 'var(--txt-primary)' }}>{u.name}</h3>
                                            <p className="text-xs" style={{ color: 'var(--txt-muted)' }}>{u.department} • {u.university_id}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => sendRequest(u.id)}
                                        className="btn-icon"
                                        style={{ color: 'var(--c-primary)' }}
                                        title="Add Friend"
                                    >
                                        <UserPlus size={18} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Chat Window */}
            {activeChat && (
                <div className="fixed bottom-6 right-6 z-[60] w-[90vw] max-w-md">
                    <Chat
                        friendId={activeChat.id}
                        title={activeChat.title}
                        onClose={() => setActiveChat(null)}
                    />
                </div>
            )}
        </div>
    );
};

export default Friends;
