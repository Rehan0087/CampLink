import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Download, RefreshCw, Save, Search, Trash2, Users, XCircle } from 'lucide-react';
import API_BASE_URL from '../../api/config';

const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
};

const toDateTimeLocalValue = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const AdminActivities = () => {
    const [draftQuery, setDraftQuery] = useState('');
    const [query, setQuery] = useState('');
    const [activities, setActivities] = useState([]);
    const [loadingActivities, setLoadingActivities] = useState(false);
    const [activitiesError, setActivitiesError] = useState('');

    const [selectedActivityId, setSelectedActivityId] = useState(null);
    const [selectedActivity, setSelectedActivity] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [detailError, setDetailError] = useState('');

    const [form, setForm] = useState({
        title: '',
        description: '',
        location: '',
        start_time: '',
        end_time: '',
        capacity: 10,
        tags: ''
    });

    const [cancelReason, setCancelReason] = useState('');
    const [capacityValue, setCapacityValue] = useState('');
    const [teamMode, setTeamMode] = useState('size'); // size | count
    const [teamSize, setTeamSize] = useState(3);
    const [teamCount, setTeamCount] = useState(2);

    const [userIdInput, setUserIdInput] = useState('');
    const [participantStatus, setParticipantStatus] = useState('accepted');

    const [actionLoading, setActionLoading] = useState(false);
    const [actionError, setActionError] = useState('');

    const isCancelled = useMemo(() => Boolean(selectedActivity?.cancelled_at), [selectedActivity]);

    const grouped = useMemo(() => {
        const out = { accepted: [], cancelled: [] };
        for (const p of participants) {
            if (p.status === 'accepted') out.accepted.push(p);
            else out.cancelled.push(p);
        }
        return out;
    }, [participants]);

    const fetchActivities = async (q) => {
        setLoadingActivities(true);
        setActivitiesError('');
        try {
            const res = await axios.get(`${API_BASE_URL}/admin/activities`, {
                params: { q, limit: 100 },
                headers: getAuthHeaders()
            });
            setActivities(res.data?.activities || []);
        } catch (err) {
            setActivitiesError(err.response?.data?.error || 'Failed to load activities');
        } finally {
            setLoadingActivities(false);
        }
    };

    const loadActivity = async (activityId) => {
        const id = Number(activityId);
        if (!Number.isInteger(id)) return;
        setSelectedActivityId(id);
        setLoadingDetail(true);
        setDetailError('');
        setActionError('');
        try {
            const [activityRes, participantsRes] = await Promise.all([
                axios.get(`${API_BASE_URL}/activities/${id}`),
                axios.get(`${API_BASE_URL}/admin/activities/${id}/participants`, { headers: getAuthHeaders() })
            ]);
            setSelectedActivity(activityRes.data);
            setParticipants(participantsRes.data?.participants || []);

            const a = activityRes.data;
            setForm({
                title: a.title || '',
                description: a.description || '',
                location: a.location || '',
                start_time: toDateTimeLocalValue(a.start_time),
                end_time: toDateTimeLocalValue(a.end_time),
                capacity: a.capacity || 10,
                tags: Array.isArray(a.tags) ? a.tags.join(', ') : (a.tags || '')
            });
            setCapacityValue(String(a.capacity || ''));
            setCancelReason('');
            setUserIdInput('');
        } catch (err) {
            setDetailError(err.response?.data?.error || 'Failed to load activity');
        } finally {
            setLoadingDetail(false);
        }
    };

    useEffect(() => {
        fetchActivities('');
    }, []);

    const saveActivity = async () => {
        if (!selectedActivityId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.put(
                `${API_BASE_URL}/admin/activities/${selectedActivityId}`,
                {
                    title: form.title,
                    description: form.description,
                    location: form.location,
                    start_time: form.start_time,
                    end_time: form.end_time,
                    capacity: Number(form.capacity),
                    tags: form.tags
                },
                { headers: getAuthHeaders() }
            );
            await loadActivity(selectedActivityId);
            await fetchActivities(query);
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to save activity');
        } finally {
            setActionLoading(false);
        }
    };

    const deleteActivity = async () => {
        if (!selectedActivityId) return;
        if (!window.confirm('Delete this activity permanently?')) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.delete(`${API_BASE_URL}/admin/activities/${selectedActivityId}`, { headers: getAuthHeaders() });
            setSelectedActivityId(null);
            setSelectedActivity(null);
            setParticipants([]);
            await fetchActivities(query);
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to delete activity');
        } finally {
            setActionLoading(false);
        }
    };

    const refreshParticipants = async () => {
        if (!selectedActivityId) return;
        try {
            const res = await axios.get(`${API_BASE_URL}/admin/activities/${selectedActivityId}/participants`, { headers: getAuthHeaders() });
            setParticipants(res.data?.participants || []);
        } catch {
            // ignore
        }
    };

    const cancelActivity = async () => {
        if (!selectedActivityId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/admin/activities/${selectedActivityId}/cancel`,
                { reason: cancelReason || null },
                { headers: getAuthHeaders() }
            );
            await loadActivity(selectedActivityId);
            await fetchActivities(query);
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to cancel activity');
        } finally {
            setActionLoading(false);
        }
    };

    const updateCapacity = async () => {
        if (!selectedActivityId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/admin/activities/${selectedActivityId}/capacity`,
                { capacity: Number(capacityValue) },
                { headers: getAuthHeaders() }
            );
            await loadActivity(selectedActivityId);
            await refreshParticipants();
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to update capacity');
        } finally {
            setActionLoading(false);
        }
    };

    const exportParticipants = async () => {
        if (!selectedActivityId) return;
        setActionLoading(true);
        setActionError('');
        try {
            const res = await axios.get(`${API_BASE_URL}/admin/activities/${selectedActivityId}/participants/export`, {
                headers: getAuthHeaders(),
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `participants_activity_${selectedActivityId}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to export');
        } finally {
            setActionLoading(false);
        }
    };

    const generateTeams = async () => {
        if (!selectedActivityId) return;
        setActionLoading(true);
        setActionError('');
        try {
            const payload = teamMode === 'count'
                ? { num_teams: Number(teamCount) || 2 }
                : { team_size: Number(teamSize) || 3 };
            await axios.post(
                `${API_BASE_URL}/activities/${selectedActivityId}/teams/generate`,
                payload,
                { headers: getAuthHeaders() }
            );
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to generate teams');
        } finally {
            setActionLoading(false);
        }
    };

    const setParticipant = async (userId, status) => {
        if (!selectedActivityId) return;
        setActionLoading(true);
        setActionError('');
        try {
            const res = await axios.post(
                `${API_BASE_URL}/admin/activities/${selectedActivityId}/participants`,
                { user_id: userId, status },
                { headers: getAuthHeaders() }
            );
            setParticipants(res.data?.participants || []);
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to update participant');
        } finally {
            setActionLoading(false);
        }
    };

    const setAttendance = async (userId, attendanceStatus) => {
        if (!selectedActivityId) return;
        setActionLoading(true);
        setActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/admin/activities/${selectedActivityId}/participants/${userId}/attendance`,
                { attendance_status: attendanceStatus },
                { headers: getAuthHeaders() }
            );
            await refreshParticipants();
        } catch (err) {
            setActionError(err.response?.data?.error || 'Failed to update attendance');
        } finally {
            setActionLoading(false);
        }
    };

    const forceApplyUserId = async () => {
        const userId = Number(userIdInput);
        if (!Number.isInteger(userId) || userId <= 0) {
            setActionError('Enter a valid user_id');
            return;
        }
        await setParticipant(userId, participantStatus);
        setUserIdInput('');
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="glass rounded-2xl border border-white/10 p-4 lg:col-span-1">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        setQuery(draftQuery);
                        fetchActivities(draftQuery);
                    }}
                    className="flex items-center gap-2"
                >
                    <div className="flex-1 relative">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input className="input-field pl-9" value={draftQuery} onChange={(e) => setDraftQuery(e.target.value)} placeholder="Search activities..." />
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl btn-primary font-black text-xs uppercase tracking-widest">
                        Search
                    </button>
                </form>

                <div className="mt-4 flex items-center justify-between">
                    <p className="text-xs text-text-muted font-bold uppercase tracking-widest">
                        {loadingActivities ? 'Loading...' : `${activities.length} activities`}
                    </p>
                    <div className="flex items-center gap-2">
                        <Link
                            to="/create"
                            className="px-3 py-2 rounded-xl bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all font-black text-xs uppercase tracking-widest"
                        >
                            Create
                        </Link>
                        <button
                            type="button"
                            onClick={() => fetchActivities(query)}
                            className="w-9 h-9 rounded-xl bg-surface/50 border border-white/10 flex items-center justify-center text-text-muted hover:text-primary hover:border-primary/30 transition-all"
                            title="Refresh"
                        >
                            <RefreshCw size={16} />
                        </button>
                    </div>
                </div>

                {activitiesError && (
                    <div className="mt-3 text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                        {activitiesError}
                    </div>
                )}

                <div className="mt-4 space-y-2 max-h-[70vh] overflow-auto pr-1">
                    {activities.map((a) => (
                        <button
                            key={a.id}
                            type="button"
                            onClick={() => loadActivity(a.id)}
                            className={`w-full text-left p-3 rounded-2xl border transition-all ${selectedActivityId === a.id
                                ? 'border-primary/30 bg-primary/10'
                                : 'border-white/10 bg-surface/40 hover:bg-surface/60 hover:border-primary/20'
                                }`}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-black text-text-main leading-tight truncate">{a.title}</p>
                                    <p className="text-xs text-text-muted font-medium truncate">{a.start_time}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">
                                        {a.participant_count}/{a.capacity}
                                    </p>
                                    {a.cancelled_at && (
                                        <p className="text-[10px] font-black uppercase tracking-widest text-red-400">Cancelled</p>
                                    )}
                                </div>
                            </div>
                        </button>
                    ))}
                </div>
            </div>

            <div className="glass rounded-2xl border border-white/10 p-5 lg:col-span-2">
                {!selectedActivityId && (
                    <div className="text-center py-16">
                        <p className="text-text-muted font-bold">Select an activity to manage it</p>
                    </div>
                )}

                {loadingDetail && (
                    <div className="text-center py-16">
                        <p className="text-text-muted font-bold">Loading activity...</p>
                    </div>
                )}

                {detailError && (
                    <div className="text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                        {detailError}
                    </div>
                )}

                {actionError && (
                    <div className="mt-3 text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                        {actionError}
                    </div>
                )}

                {selectedActivity && !loadingDetail && (
                    <div className="space-y-4">
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                                <h2 className="text-xl font-black text-text-main truncate">{selectedActivity.title}</h2>
                                <p className="text-sm text-text-muted font-medium truncate">{selectedActivity.location || '-'}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <span className="text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-lg bg-surface/50 border border-white/10 text-text-muted">
                                        Accepted: {grouped.accepted.length}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => loadActivity(selectedActivityId)}
                                className="w-10 h-10 rounded-xl bg-surface/50 border border-white/10 flex items-center justify-center text-text-muted hover:text-primary hover:border-primary/30 transition-all"
                                title="Refresh"
                            >
                                <RefreshCw size={18} />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                            <div className="p-4 rounded-2xl bg-surface/40 border border-white/10 space-y-3">
                                <p className="text-xs font-black uppercase tracking-widest text-text-muted">Edit activity</p>
                                <input
                                    className="input-field"
                                    value={form.title}
                                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                                    disabled={actionLoading || isCancelled}
                                />
                                <textarea
                                    className="input-field min-h-[96px]"
                                    value={form.description}
                                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                                    disabled={actionLoading || isCancelled}
                                />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    <input
                                        type="datetime-local"
                                        className="input-field"
                                        value={form.start_time}
                                        onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))}
                                        disabled={actionLoading || isCancelled}
                                    />
                                    <input
                                        type="datetime-local"
                                        className="input-field"
                                        value={form.end_time}
                                        onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))}
                                        disabled={actionLoading || isCancelled}
                                    />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    <input
                                        className="input-field"
                                        value={form.location}
                                        onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                                        disabled={actionLoading || isCancelled}
                                    />
                                    <input
                                        type="number"
                                        className="input-field"
                                        value={form.capacity}
                                        onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))}
                                        disabled={actionLoading || isCancelled}
                                    />
                                </div>
                                <input
                                    className="input-field"
                                    value={form.tags}
                                    onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
                                    disabled={actionLoading || isCancelled}
                                    placeholder="Tags (comma-separated)"
                                />

                                <button
                                    type="button"
                                    onClick={saveActivity}
                                    disabled={actionLoading || isCancelled}
                                    className="w-full px-4 py-2.5 rounded-xl btn-primary font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                >
                                    <span className="inline-flex items-center gap-2">
                                        <Save size={16} /> Save
                                    </span>
                                </button>
                            </div>

                            <div className="p-4 rounded-2xl bg-surface/40 border border-white/10 space-y-3">
                                <p className="text-xs font-black uppercase tracking-widest text-text-muted">Controls</p>

                                <button
                                    type="button"
                                    onClick={deleteActivity}
                                    disabled={actionLoading}
                                    className="w-full px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/15 transition-all disabled:opacity-60"
                                >
                                    <span className="inline-flex items-center gap-2">
                                        <Trash2 size={16} /> Delete activity
                                    </span>
                                </button>

                                <div className="pt-2 border-t border-white/10 space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">Cancel reason (optional)</label>
                                    <input
                                        className="input-field"
                                        value={cancelReason}
                                        onChange={(e) => setCancelReason(e.target.value)}
                                        disabled={actionLoading || isCancelled}
                                    />
                                    <button
                                        type="button"
                                        onClick={cancelActivity}
                                        disabled={actionLoading || isCancelled}
                                        className="w-full px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/15 transition-all disabled:opacity-60"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <XCircle size={16} /> Cancel activity (notify)
                                        </span>
                                    </button>
                                </div>

                                <div className="pt-2 border-t border-white/10 space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">Adjust capacity (auto-promote)</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            className="input-field"
                                            value={capacityValue}
                                            onChange={(e) => setCapacityValue(e.target.value)}
                                            disabled={actionLoading || isCancelled}
                                        />
                                        <button
                                            type="button"
                                            onClick={updateCapacity}
                                            disabled={actionLoading || isCancelled}
                                            className="px-4 py-2.5 rounded-xl btn-primary font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                        >
                                            Update
                                        </button>
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-white/10 space-y-2">
                                    <button
                                        type="button"
                                        onClick={exportParticipants}
                                        disabled={actionLoading}
                                        className="w-full px-4 py-2.5 rounded-xl bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Download size={16} /> Export participants
                                        </span>
                                    </button>
                                </div>

                                <div className="pt-2 border-t border-white/10 space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">Teams generation</label>
                                    <div className="flex items-center gap-2">
                                        <select
                                            className="input-field appearance-none bg-surface"
                                            value={teamMode}
                                            onChange={(e) => setTeamMode(e.target.value)}
                                            disabled={actionLoading || isCancelled}
                                        >
                                            <option value="size" className="bg-surface text-text-main">By team size</option>
                                            <option value="count" className="bg-surface text-text-main">By number of teams</option>
                                        </select>

                                        {teamMode === 'count' ? (
                                            <input
                                                type="number"
                                                className="input-field"
                                                value={teamCount}
                                                onChange={(e) => setTeamCount(e.target.value)}
                                                disabled={actionLoading || isCancelled}
                                                placeholder="e.g. 4"
                                            />
                                        ) : (
                                            <input
                                                type="number"
                                                className="input-field"
                                                value={teamSize}
                                                onChange={(e) => setTeamSize(e.target.value)}
                                                disabled={actionLoading || isCancelled}
                                                placeholder="e.g. 3"
                                            />
                                        )}

                                        <button
                                            type="button"
                                            onClick={generateTeams}
                                            disabled={actionLoading || isCancelled}
                                            className="px-4 py-2.5 rounded-xl btn-primary font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                        >
                                            Generate
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-surface/40 border border-white/10 space-y-4">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-xs font-black uppercase tracking-widest text-text-muted">
                                    Participants <span className="text-text-muted/70">({participants.length})</span>
                                </p>
                                <button
                                    type="button"
                                    onClick={refreshParticipants}
                                    disabled={actionLoading}
                                    className="w-9 h-9 rounded-xl bg-surface/50 border border-white/10 flex items-center justify-center text-text-muted hover:text-primary hover:border-primary/30 transition-all disabled:opacity-60"
                                    title="Refresh"
                                >
                                    <RefreshCw size={16} />
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">Force by user_id</label>
                                    <input
                                        className="input-field"
                                        value={userIdInput}
                                        onChange={(e) => setUserIdInput(e.target.value)}
                                        disabled={actionLoading || isCancelled}
                                        placeholder="e.g. 12"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">Status</label>
                                    <select
                                        className="input-field appearance-none bg-surface"
                                        value={participantStatus}
                                        onChange={(e) => setParticipantStatus(e.target.value)}
                                        disabled={actionLoading || isCancelled}
                                    >
                                        <option value="accepted" className="bg-surface text-text-main">accepted</option>
                                        <option value="cancelled" className="bg-surface text-text-main">cancelled</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">Apply</label>
                                    <button
                                        type="button"
                                        onClick={forceApplyUserId}
                                        disabled={actionLoading || isCancelled}
                                        className="w-full px-4 py-2.5 rounded-xl btn-primary font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Users size={16} /> Apply
                                        </span>
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                                <ParticipantsSection
                                    title="Accepted"
                                    rows={grouped.accepted}
                                    disabled={actionLoading || isCancelled}
                                    onSetStatus={setParticipant}
                                    onSetAttendance={setAttendance}
                                />
                                <ParticipantsSection
                                    title="Cancelled"
                                    rows={grouped.cancelled}
                                    disabled={actionLoading || isCancelled}
                                    onSetStatus={setParticipant}
                                    onSetAttendance={setAttendance}
                                />
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const ParticipantsSection = ({ title, rows, disabled, onSetStatus, onSetAttendance }) => {
    return (
        <div className="p-3 rounded-2xl bg-surface/50 border border-white/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mb-2">
                {title} <span className="text-text-muted/70">({rows.length})</span>
            </p>
            {rows.length === 0 ? (
                <p className="text-sm text-text-muted font-medium">None</p>
            ) : (
                <div className="space-y-2 max-h-[320px] overflow-auto pr-1">
                    {rows.map((p) => (
                        <div key={p.user_id} className="p-3 rounded-2xl bg-surface/60 border border-white/10">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-black text-text-main leading-tight truncate">{p.name}</p>
                                    <p className="text-xs text-text-muted font-medium truncate">{p.email}</p>
                                </div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">{p.status}</p>
                            </div>

                            <div className="mt-2 flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => onSetStatus(p.user_id, 'accepted')}
                                    className="px-2 py-1 rounded-lg bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all text-[10px] font-black uppercase tracking-widest disabled:opacity-60"
                                >
                                    Accept
                                </button>
                                <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => onSetStatus(p.user_id, 'cancelled')}
                                    className="ml-auto px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/15 transition-all text-[10px] font-black uppercase tracking-widest disabled:opacity-60"
                                >
                                    Remove
                                </button>
                            </div>

                            <div className="mt-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">Attendance</label>
                                <select
                                    className="mt-1 input-field appearance-none bg-surface text-xs"
                                    value={p.attendance_status || 'unknown'}
                                    onChange={(e) => onSetAttendance(p.user_id, e.target.value)}
                                    disabled={disabled}
                                >
                                    <option value="unknown" className="bg-surface text-text-main">unknown</option>
                                    <option value="present" className="bg-surface text-text-main">present</option>
                                    <option value="absent" className="bg-surface text-text-main">absent</option>
                                    <option value="excused" className="bg-surface text-text-main">excused</option>
                                </select>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default AdminActivities;
