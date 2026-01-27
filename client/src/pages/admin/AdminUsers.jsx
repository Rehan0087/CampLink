import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Ban, RefreshCw, Search, MessageSquareOff, MessageSquare } from 'lucide-react';
import API_BASE_URL from '../../api/config';

const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
};

const AdminUsers = () => {
    const [draftQuery, setDraftQuery] = useState('');
    const [query, setQuery] = useState('');
    const [users, setUsers] = useState([]);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const [usersError, setUsersError] = useState('');

    const [channels, setChannels] = useState([]);
    const [loadingChannels, setLoadingChannels] = useState(false);

    const [selectedUserId, setSelectedUserId] = useState(null);
    const [selectedUser, setSelectedUser] = useState(null);
    const [userActivities, setUserActivities] = useState([]);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [detailError, setDetailError] = useState('');

    const [suspendUntil, setSuspendUntil] = useState('');
    const [suspendReason, setSuspendReason] = useState('');
    const [banChannelId, setBanChannelId] = useState('');
    const [banUntil, setBanUntil] = useState('');
    const [banReason, setBanReason] = useState('');

    const [actionLoading, setActionLoading] = useState(false);
    const [actionError, setActionError] = useState('');

    const isSuspended = useMemo(() => Number(selectedUser?.is_suspended) === 1, [selectedUser]);
    const isMessagingBlocked = useMemo(() => Number(selectedUser?.is_messaging_blocked) === 1, [selectedUser]);

    const fetchUsers = async (q) => {
        setLoadingUsers(true);
        setUsersError('');
        try {
            const res = await axios.get(`${API_BASE_URL}/admin/users`, {
                params: { q, limit: 100 },
                headers: getAuthHeaders()
            });
            setUsers(res.data?.users || []);
        } catch (err) {
            setUsersError(err.response?.data?.error || 'Failed to load users');
        } finally {
            setLoadingUsers(false);
        }
    };

    const fetchChannels = async () => {
        setLoadingChannels(true);
        try {
            const res = await axios.get(`${API_BASE_URL}/admin/channels`, {
                params: { limit: 500 },
                headers: getAuthHeaders()
            });
            setChannels(res.data?.channels || []);
        } catch {
            setChannels([]);
        } finally {
            setLoadingChannels(false);
        }
    };

    const loadUser = async (userId) => {
        setLoadingDetail(true);
        setDetailError('');
        setActionError('');
        setSelectedUser(null);
        setUserActivities([]);
        setSuspendUntil('');
        setSuspendReason('');
        try {
            const [userRes, activitiesRes] = await Promise.all([
                axios.get(`${API_BASE_URL}/admin/users/${userId}`, { headers: getAuthHeaders() }),
                axios.get(`${API_BASE_URL}/admin/users/${userId}/activities`, { headers: getAuthHeaders() })
            ]);
            setSelectedUser(userRes.data);
            setUserActivities(Array.isArray(activitiesRes.data) ? activitiesRes.data : []);
        } catch (err) {
            setDetailError(err.response?.data?.error || 'Failed to load user');
        } finally {
            setLoadingDetail(false);
        }
    };

    useEffect(() => {
        fetchUsers('');
        fetchChannels();
    }, []);

    const refreshSelected = async () => {
        if (!selectedUserId) return;
        await loadUser(selectedUserId);
    };

    const setSuspension = async (suspended) => {
        if (!selectedUserId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/admin/users/${selectedUserId}/suspend`,
                suspended ? { suspended: true, until: suspendUntil || null, reason: suspendReason || null } : { suspended: false },
                { headers: getAuthHeaders() }
            );
            await refreshSelected();
            await fetchUsers(query);
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to update suspension');
        } finally {
            setActionLoading(false);
        }
    };

    const toggleMessaging = async () => {
        if (!selectedUserId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/admin/users/${selectedUserId}/messaging`,
                { blocked: !isMessagingBlocked },
                { headers: getAuthHeaders() }
            );
            await refreshSelected();
            await fetchUsers(query);
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to update messaging');
        } finally {
            setActionLoading(false);
        }
    };

    const banFromChannel = async () => {
        if (!selectedUserId || !banChannelId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/admin/channels/${banChannelId}/ban`,
                { user_id: selectedUserId, reason: banReason || null, until: banUntil || null },
                { headers: getAuthHeaders() }
            );
            setBanReason('');
            setBanUntil('');
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to ban from channel');
        } finally {
            setActionLoading(false);
        }
    };

    const unbanFromChannel = async () => {
        if (!selectedUserId || !banChannelId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.delete(`${API_BASE_URL}/admin/channels/${banChannelId}/ban/${selectedUserId}`, { headers: getAuthHeaders() });
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to unban from channel');
        } finally {
            setActionLoading(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="glass rounded-2xl border border-white/10 p-4 lg:col-span-1">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        setQuery(draftQuery);
                        fetchUsers(draftQuery);
                    }}
                    className="flex items-center gap-2"
                >
                    <div className="flex-1 relative">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input
                            className="input-field pl-9"
                            value={draftQuery}
                            onChange={(e) => setDraftQuery(e.target.value)}
                            placeholder="Search email/university_id/department…"
                        />
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl btn-primary font-black text-xs uppercase tracking-widest">
                        Search
                    </button>
                </form>

                <div className="mt-4 flex items-center justify-between">
                    <p className="text-xs text-text-muted font-bold uppercase tracking-widest">{loadingUsers ? 'Loading…' : `${users.length} users`}</p>
                    <button
                        type="button"
                        onClick={() => fetchUsers(query)}
                        className="w-9 h-9 rounded-xl bg-surface/50 border border-white/10 flex items-center justify-center text-text-muted hover:text-primary hover:border-primary/30 transition-all"
                        title="Refresh"
                    >
                        <RefreshCw size={16} />
                    </button>
                </div>

                {usersError && (
                    <div className="mt-3 text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                        {usersError}
                    </div>
                )}

                <div className="mt-4 space-y-2 max-h-[70vh] overflow-auto pr-1">
                    {users.map((u) => (
                        <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                                setSelectedUserId(u.id);
                                loadUser(u.id);
                            }}
                            className={`w-full text-left p-3 rounded-2xl border transition-all ${selectedUserId === u.id
                                ? 'border-primary/30 bg-primary/10'
                                : 'border-white/10 bg-surface/40 hover:bg-surface/60 hover:border-primary/20'
                                }`}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-black text-text-main leading-tight truncate">{u.name}</p>
                                    <p className="text-xs text-text-muted font-medium truncate">{u.email}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">{u.role}</p>
                                    <p className="text-[10px] font-bold text-text-muted">{u.university_id || '—'}</p>
                                </div>
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                                {Number(u.is_suspended) === 1 && (
                                    <span className="text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400">
                                        Suspended
                                    </span>
                                )}
                                {Number(u.is_messaging_blocked) === 1 && (
                                    <span className="text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300">
                                        Messaging Off
                                    </span>
                                )}
                            </div>
                        </button>
                    ))}
                </div>
            </div>

            <div className="glass rounded-2xl border border-white/10 p-5 lg:col-span-2">
                {!selectedUserId && (
                    <div className="text-center py-16">
                        <p className="text-text-muted font-bold">Select a user to manage them</p>
                    </div>
                )}

                {loadingDetail && (
                    <div className="text-center py-16">
                        <p className="text-text-muted font-bold">Loading user…</p>
                    </div>
                )}

                {detailError && (
                    <div className="text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                        {detailError}
                    </div>
                )}

                {selectedUser && (
                    <div className="space-y-6">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="text-xl font-black text-text-main">{selectedUser.name}</h2>
                                <p className="text-sm text-text-muted font-medium break-all">{selectedUser.email}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <span className="text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg bg-surface/50 border border-white/10 text-text-muted">
                                        Role: {selectedUser.role}
                                    </span>
                                    <span className="text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg bg-surface/50 border border-white/10 text-text-muted">
                                        Score: {selectedUser.participation_score}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={refreshSelected}
                                className="w-10 h-10 rounded-xl bg-surface/50 border border-white/10 flex items-center justify-center text-text-muted hover:text-primary hover:border-primary/30 transition-all"
                                title="Refresh"
                            >
                                <RefreshCw size={18} />
                            </button>
                        </div>

                        {actionError && (
                            <div className="text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                                {actionError}
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="p-4 rounded-2xl bg-surface/40 border border-white/10 space-y-3">
                                <p className="text-xs font-black uppercase tracking-widest text-text-muted">Suspend</p>
                                <input
                                    type="datetime-local"
                                    className="input-field"
                                    value={suspendUntil}
                                    onChange={(e) => setSuspendUntil(e.target.value)}
                                    disabled={actionLoading || isSuspended}
                                    placeholder="Until (optional)"
                                />
                                <input
                                    className="input-field"
                                    value={suspendReason}
                                    onChange={(e) => setSuspendReason(e.target.value)}
                                    disabled={actionLoading || isSuspended}
                                    placeholder="Reason (optional)"
                                />

                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSuspension(true)}
                                        disabled={actionLoading || isSuspended}
                                        className="px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/15 transition-all disabled:opacity-60"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Ban size={16} /> Suspend
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSuspension(false)}
                                        disabled={actionLoading || !isSuspended}
                                        className="px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all disabled:opacity-60"
                                    >
                                        Unsuspend
                                    </button>
                                </div>
                            </div>

                            <div className="p-4 rounded-2xl bg-surface/40 border border-white/10 space-y-3">
                                <p className="text-xs font-black uppercase tracking-widest text-text-muted">Messaging</p>
                                <button
                                    type="button"
                                    onClick={toggleMessaging}
                                    disabled={actionLoading}
                                    className="w-full px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all"
                                >
                                    <span className="inline-flex items-center gap-2">
                                        {isMessagingBlocked ? <MessageSquare size={16} /> : <MessageSquareOff size={16} />}
                                        {isMessagingBlocked ? 'Enable messaging' : 'Disable messaging'}
                                    </span>
                                </button>

                                <p className="text-xs text-text-muted font-medium">
                                    Current: {isMessagingBlocked ? 'blocked' : 'allowed'}
                                </p>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-surface/40 border border-white/10 space-y-3">
                            <p className="text-xs font-black uppercase tracking-widest text-text-muted">Channel bans</p>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                <select
                                    className="input-field appearance-none bg-surface"
                                    value={banChannelId}
                                    onChange={(e) => setBanChannelId(e.target.value)}
                                    disabled={loadingChannels || actionLoading}
                                >
                                    <option value="">{loadingChannels ? 'Loading channels…' : 'Select channel…'}</option>
                                    {channels.map((c) => (
                                        <option key={c.id} value={c.id} className="bg-surface text-text-main">
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="datetime-local"
                                    className="input-field"
                                    value={banUntil}
                                    onChange={(e) => setBanUntil(e.target.value)}
                                    disabled={!banChannelId || actionLoading}
                                    placeholder="Ban until (optional)"
                                />
                                <input
                                    className="input-field"
                                    value={banReason}
                                    onChange={(e) => setBanReason(e.target.value)}
                                    disabled={!banChannelId || actionLoading}
                                    placeholder="Reason (optional)"
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={banFromChannel}
                                    disabled={!banChannelId || actionLoading}
                                    className="px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/15 transition-all disabled:opacity-60"
                                >
                                    Ban
                                </button>
                                <button
                                    type="button"
                                    onClick={unbanFromChannel}
                                    disabled={!banChannelId || actionLoading}
                                    className="px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all disabled:opacity-60"
                                >
                                    Unban
                                </button>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-surface/40 border border-white/10">
                            <p className="text-xs font-black uppercase tracking-widest text-text-muted mb-3">Joined activities</p>
                            {userActivities.length === 0 ? (
                                <p className="text-sm text-text-muted font-medium">No activity history.</p>
                            ) : (
                                <div className="space-y-2 max-h-[360px] overflow-auto pr-1">
                                    {userActivities.map((a) => (
                                        <div key={`${a.id}:${a.rsvp_timestamp}`} className="p-3 rounded-2xl bg-surface/50 border border-white/10">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="font-black text-text-main leading-tight truncate">{a.title}</p>
                                                    <p className="text-xs text-text-muted font-medium truncate">{a.start_time}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">{a.rsvp_status}</p>
                                                    <p className="text-[10px] font-bold text-text-muted">{a.attendance_status || 'unknown'}</p>
                                                </div>
                                            </div>
                                            {a.cancelled_at && (
                                                <p className="mt-2 text-xs text-red-400 font-bold">Cancelled</p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminUsers;
