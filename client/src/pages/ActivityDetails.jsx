import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import API_BASE_URL from '../api/config';
import { Clock, MapPin, Users, Calendar, ArrowLeft, Share2, Sparkles, CheckCircle, User, MessageCircle, Crown, Trophy, DollarSign, Download, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getCategoryKeyFromText } from '../utils/activityUtils';
import Avatar from '../components/Avatar';

const ActivityDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [activity, setActivity] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isJoining, setIsJoining] = useState(false);
    const [rsvpStatus, setRsvpStatus] = useState(null);
    const [showChatModal, setShowChatModal] = useState(false);
    const [showSkillPrompt, setShowSkillPrompt] = useState(false);
    const [joinSkillLevel, setJoinSkillLevel] = useState('intermediate');

    const [hostCapacity, setHostCapacity] = useState('');
    const [hostCancelReason, setHostCancelReason] = useState('');
    const [teamMode, setTeamMode] = useState('size'); // size | count
    const [teamSize, setTeamSize] = useState(3);
    const [teamCount, setTeamCount] = useState(2);
    const [hostActionLoading, setHostActionLoading] = useState(false);
    const [hostActionError, setHostActionError] = useState('');
    const [members, setMembers] = useState([]);
    const [showMembersModal, setShowMembersModal] = useState(false);
    const [membersLoading, setMembersLoading] = useState(false);
    const [membersError, setMembersError] = useState('');

    const loadMembers = useCallback(
        async (tokenValue, organizerId) => {
            if (!user) return;
            const canView = user.role === 'admin' || user.id === organizerId;
            if (!canView) {
                setMembers([]);
                return;
            }

            setMembersLoading(true);
            setMembersError('');
            try {
                const membersRes = await axios.get(`${API_BASE_URL}/activities/${id}/participants`, {
                    headers: { Authorization: `Bearer ${tokenValue}` }
                });
                setMembers(Array.isArray(membersRes.data) ? membersRes.data : []);
            } catch (err) {
                setMembers([]);
                setMembersError(err.response?.data?.error || 'Failed to load members');
            } finally {
                setMembersLoading(false);
            }
        },
        [id, user]
    );

    useEffect(() => {
        const fetchActivity = async () => {
            try {
                const res = await axios.get(`${API_BASE_URL}/activities/${id}`);
                const activityData = res.data;
                setActivity(activityData);

                if (user) {
                    const token = localStorage.getItem('token');
                    const statusRes = await axios.get(`${API_BASE_URL}/activities/${id}/participation-status`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    const myStatus = statusRes.data[user.id];
                    setRsvpStatus(myStatus);

                    await loadMembers(token, activityData.organizer_id);
                } else {
                    setMembers([]);
                }
            } catch (err) {
                setError('Failed to load activity details.');
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchActivity();
    }, [id, user, loadMembers]);

    useEffect(() => {
        if (!activity) return;
        setHostCapacity(String(activity.capacity || ''));
    }, [activity]);

    const handleJoin = async (skillLevel) => {
        if (!user) {
            alert('Please login to join!');
            return;
        }
        setIsJoining(true);
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${API_BASE_URL}/activities/${id}/rsvp`, { status: 'accepted', skill_level: skillLevel }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setRsvpStatus('joined');
            const res = await axios.get(`${API_BASE_URL}/activities/${id}`);
            setActivity(res.data);
        } catch (err) {
            alert('Failed to join: ' + (err.response?.data?.error || err.message));
        } finally {
            setIsJoining(false);
        }
    };

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center">
            <div className="text-center">
                <div className="w-16 h-16 border-4 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-text-secondary">Loading...</p>
            </div>
        </div>
    );

    if (error) return <div className="min-h-screen flex items-center justify-center text-red-400">{error}</div>;
    if (!activity) return null;

    const getTags = (val) => {
        if (!val) return [];
        if (Array.isArray(val)) return val;
        return String(val).split(',').map(s => s.trim()).filter(Boolean);
    };

    const tags = getTags(activity.tags);
    const prizes = Array.isArray(activity.prizes) ? activity.prizes : [];
    const isOwner = Boolean(user && (user.role === 'admin' || user.id === activity.organizer_id));
    const canViewMembers = isOwner;
    const isSportsActivity = getCategoryKeyFromText(`${tags.join(' ')} ${activity.title} ${activity.description}`) === 'sports';

    const openMembersModal = async () => {
        if (!canViewMembers) return;
        const tok = localStorage.getItem('token');
        if (tok) await loadMembers(tok, activity.organizer_id);
        setShowMembersModal(true);
    };

    const handleJoinClick = () => {
        if (rsvpStatus === 'joined' || isJoining) return;
        if (!user) {
            alert('Please login to join!');
            return;
        }
        if (isSportsActivity) {
            setJoinSkillLevel('intermediate');
            setShowSkillPrompt(true);
            return;
        }
        handleJoin(undefined);
    };

    const confirmJoinWithSkill = () => {
        setShowSkillPrompt(false);
        handleJoin(joinSkillLevel);
    };

    const token = localStorage.getItem('token');
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

    const hostGenerateTeams = async () => {
        if (!isOwner) return;
        setHostActionLoading(true);
        setHostActionError('');
        try {
            const payload = teamMode === 'count'
                ? { num_teams: Number(teamCount) || 2 }
                : { team_size: Number(teamSize) || 3 };
            await axios.post(`${API_BASE_URL}/activities/${id}/teams/generate`, payload, { headers: authHeaders });
            navigate(`/activities/${id}/teams`);
        } catch (err) {
            setHostActionError(err.response?.data?.error || 'Failed to generate teams');
        } finally {
            setHostActionLoading(false);
        }
    };

    const hostUpdateCapacity = async () => {
        if (!isOwner) return;
        setHostActionLoading(true);
        setHostActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/activities/${id}/capacity`,
                { capacity: Number(hostCapacity) },
                { headers: authHeaders }
            );
            const res = await axios.get(`${API_BASE_URL}/activities/${id}`);
            setActivity(res.data);
        } catch (err) {
            setHostActionError(err.response?.data?.error || 'Failed to update capacity');
        } finally {
            setHostActionLoading(false);
        }
    };

    const hostCancelActivity = async () => {
        if (!isOwner) return;
        if (!window.confirm('Cancel this activity? This will remove all participants.')) return;
        setHostActionLoading(true);
        setHostActionError('');
        try {
            await axios.post(
                `${API_BASE_URL}/activities/${id}/cancel`,
                { reason: hostCancelReason || null },
                { headers: authHeaders }
            );
            const res = await axios.get(`${API_BASE_URL}/activities/${id}`);
            setActivity(res.data);
        } catch (err) {
            setHostActionError(err.response?.data?.error || 'Failed to cancel activity');
        } finally {
            setHostActionLoading(false);
        }
    };

    const hostExportParticipants = async () => {
        if (!isOwner) return;
        setHostActionLoading(true);
        setHostActionError('');
        try {
            const res = await axios.get(`${API_BASE_URL}/activities/${id}/participants/export`, {
                headers: authHeaders,
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `participants_activity_${id}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            setHostActionError(err.response?.data?.error || 'Failed to export participants');
        } finally {
            setHostActionLoading(false);
        }
    };

    return (
        <div className="min-h-screen pb-20 bg-background">
            {/* Header with gradient bg */}
            <div className="relative bg-gradient-to-br from-bg-surface via-bg-primary to-bg-surface overflow-hidden">
                <div className="absolute inset-0 opacity-10">
                    <div className="absolute top-0 right-0 w-96 h-96 bg-purple-500 rounded-full blur-3xl"></div>
                    <div className="absolute bottom-0 left-0 w-96 h-96 bg-emerald-500 rounded-full blur-3xl"></div>
                </div>

                <div className="relative max-w-6xl mx-auto px-6 pt-8 pb-12">
                    <button onClick={() => navigate(-1)} className="mb-8 flex items-center gap-2 text-text-secondary hover:text-text-main transition-colors">
                        <ArrowLeft size={20} /> Back
                    </button>

                    {/* Group/Event Header */}
                    <div className="flex items-start gap-6 mb-8">
                        <div className="avatar-xl bg-gradient-primary flex items-center justify-center text-white text-4xl font-black flex-shrink-0">
                            {activity.title?.charAt(0) || 'G'}
                        </div>
                        <div className="flex-1">
                            <div className="flex flex-wrap gap-2 mb-4">
                                {tags.map((tag, i) => (
                                    <span key={i} className="px-3 py-1 bg-emerald-500/20 text-emerald-400 text-xs rounded-full font-bold">
                                        {tag}
                                    </span>
                                ))}
                            </div>
                            <h1 className="text-4xl md:text-5xl font-black text-text-main mb-4">{activity.title}</h1>
                            <div className="flex flex-wrap items-center gap-6 text-text-secondary">
                                <div className="flex items-center gap-2">
                                    <Users size={18} />
                                    <span className="font-semibold">{activity.participant_count || 0} members</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <MapPin size={18} />
                                    <span>{activity.location}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="flex flex-wrap gap-4">
                        <button
                            onClick={handleJoinClick}
                            disabled={isJoining || rsvpStatus === 'joined'}
                            className={`px-8 py-3 rounded-xl font-bold flex items-center gap-2 transition-all ${rsvpStatus === 'joined'
                                    ? 'bg-emerald-500/20 text-emerald-400 cursor-default'
                                    : 'btn-gradient-primary'
                                }`}
                        >
                            {rsvpStatus === 'joined' ? (
                                <><CheckCircle size={20} /> Joined</>
                            ) : isJoining ? 'Joining...' : 'Join Group'}
                        </button>

                        <button
                            onClick={() => setShowChatModal(true)}
                            className="px-8 py-3 rounded-xl font-bold bg-purple-500/20 text-purple-400 hover:bg-purple-500/30 flex items-center gap-2 transition-all"
                        >
                            <MessageCircle size={20} /> Contact Admin
                        </button>

                        <button className="px-8 py-3 rounded-xl font-bold bg-cyan-500/20 text-cyan-400 hover:bg-cyan-500/30 flex items-center gap-2 transition-all">
                            <Share2 size={20} /> Share
                        </button>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="max-w-6xl mx-auto px-6 py-12">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Left Content */}
                    <div className="lg:col-span-2 space-y-8">
                        {/* About Section */}
                        <div className="card-social">
                            <h2 className="text-2xl font-black text-text-main mb-4 flex items-center gap-2">
                                <Sparkles size={24} className="text-emerald-500" />
                                About
                            </h2>
                            <div className="prose prose-invert prose-headings:text-text-main prose-p:text-text-secondary max-w-none">
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {activity.description || 'No description provided'}
                                </ReactMarkdown>
                            </div>
                        </div>

                        {/* Event Details (if date/time exists) */}
                        <div className="card-social">
                            <h2 className="text-2xl font-black text-text-main mb-6">Event Details</h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-emerald-500/20 rounded-xl">
                                        <Calendar size={24} className="text-emerald-500" />
                                    </div>
                                    <div>
                                        <p className="text-text-muted text-sm mb-1">Start Date</p>
                                        <p className="text-text-main font-bold">{new Date(activity.start_time).toLocaleDateString()}</p>
                                        <p className="text-text-secondary text-sm">{new Date(activity.start_time).toLocaleTimeString()}</p>
                                    </div>
                                </div>

                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-purple-500/20 rounded-xl">
                                        <Clock size={24} className="text-purple-500" />
                                    </div>
                                    <div>
                                        <p className="text-text-muted text-sm mb-1">End Date</p>
                                        <p className="text-text-main font-bold">{new Date(activity.end_time).toLocaleDateString()}</p>
                                        <p className="text-text-secondary text-sm">{new Date(activity.end_time).toLocaleTimeString()}</p>
                                    </div>
                                </div>

                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-cyan-500/20 rounded-xl">
                                        <MapPin size={24} className="text-cyan-500" />
                                    </div>
                                    <div>
                                        <p className="text-text-muted text-sm mb-1">Location</p>
                                        <p className="text-text-main font-bold">{activity.location}</p>
                                    </div>
                                </div>

                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-pink-500/20 rounded-xl">
                                        <Users size={24} className="text-pink-500" />
                                    </div>
                                    <div>
                                        <p className="text-text-muted text-sm mb-1">Capacity</p>
                                        <p className="text-text-main font-bold">{activity.participant_count || 0} / {activity.capacity}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Sidebar */}
                    <div className="space-y-6">
                        {/* Organizer */}
                        <div className="card-social">
                            <h3 className="text-lg font-black text-text-main mb-4 flex items-center gap-2">
                                <Crown size={20} className="text-yellow-500" />
                                Organizer
                            </h3>
                            <div className="flex items-center gap-3 mb-4">
                                <div className="avatar-lg bg-gradient-secondary flex items-center justify-center text-white text-xl font-black">
                                    O
                                </div>
                                <div>
                                    <p className="font-bold text-text-main">Activity Host</p>
                                    <p className="text-text-muted text-sm">Campus Leader</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowChatModal(true)}
                                className="w-full btn-gradient-secondary"
                            >
                                <MessageCircle size={18} className="inline mr-2" />
                                Message
                            </button>
                        </div>

                        {prizes.length > 0 && (
                            <div className="card-social">
                                <h3 className="text-lg font-black text-text-main mb-4 flex items-center gap-2">
                                    <Trophy size={20} className="text-yellow-400" />
                                    Prizes
                                </h3>
                                <div className="space-y-3">
                                    {prizes.map((p, idx) => (
                                        <div key={`${p.rank || idx}-${p.title}`} className="flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-surface/60 border border-white/10 flex items-center justify-center text-text-muted font-black">
                                                {p.rank || idx + 1}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-text-main truncate">
                                                    {p.title}
                                                </p>
                                                {p.description && (
                                                    <p className="text-xs text-text-muted mt-1">{p.description}</p>
                                                )}
                                                {(p.value !== null && p.value !== undefined && p.value !== '') && (
                                                    <p className="text-xs text-text-secondary mt-1 flex items-center gap-1">
                                                        <DollarSign size={12} />
                                                        {p.value} {p.currency || ''}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {isOwner && (
                            <div className="card-social">
                                <h3 className="text-lg font-black text-text-main mb-4 flex items-center gap-2">
                                    <Crown size={20} className="text-yellow-500" />
                                    Host tools
                                </h3>

                                {hostActionError && (
                                    <div className="mb-3 text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                                        {hostActionError}
                                    </div>
                                )}

                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <select
                                            className="input-field w-auto flex-1 min-w-[180px] appearance-none bg-surface"
                                            value={teamMode}
                                            onChange={(e) => setTeamMode(e.target.value)}
                                            disabled={hostActionLoading}
                                        >
                                            <option value="size" className="bg-surface text-text-main">By team size</option>
                                            <option value="count" className="bg-surface text-text-main">By number of teams</option>
                                        </select>

                                        {teamMode === 'count' ? (
                                            <input
                                                className="input-field w-auto flex-1 min-w-[140px]"
                                                type="number"
                                                value={teamCount}
                                                onChange={(e) => setTeamCount(e.target.value)}
                                                disabled={hostActionLoading}
                                                placeholder="Teams"
                                            />
                                        ) : (
                                            <input
                                                className="input-field w-auto flex-1 min-w-[140px]"
                                                type="number"
                                                value={teamSize}
                                                onChange={(e) => setTeamSize(e.target.value)}
                                                disabled={hostActionLoading}
                                                placeholder="Team size"
                                            />
                                        )}

                                        <button
                                            type="button"
                                            onClick={hostGenerateTeams}
                                            disabled={hostActionLoading}
                                            className="h-[44px] px-4 rounded-xl btn-primary font-black text-xs uppercase tracking-widest disabled:opacity-60 whitespace-nowrap shrink-0"
                                        >
                                            Generate
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => navigate(`/activities/${id}/teams`)}
                                            disabled={hostActionLoading}
                                            className="h-[44px] px-4 rounded-xl bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all font-black text-xs uppercase tracking-widest disabled:opacity-60 whitespace-nowrap shrink-0"
                                        >
                                            View
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <input
                                            className="input-field"
                                            type="number"
                                            value={hostCapacity}
                                            onChange={(e) => setHostCapacity(e.target.value)}
                                            disabled={hostActionLoading}
                                            placeholder="Capacity"
                                        />
                                        <button
                                            type="button"
                                            onClick={hostUpdateCapacity}
                                            disabled={hostActionLoading}
                                            className="px-4 py-2.5 rounded-xl bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                        >
                                            Update
                                        </button>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={hostExportParticipants}
                                        disabled={hostActionLoading}
                                        className="w-full px-4 py-2.5 rounded-xl bg-surface/50 border border-white/10 text-text-main hover:border-primary/30 transition-all font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Download size={16} /> Export participants
                                        </span>
                                    </button>

                                    <div className="space-y-2">
                                        <input
                                            className="input-field"
                                            value={hostCancelReason}
                                            onChange={(e) => setHostCancelReason(e.target.value)}
                                            disabled={hostActionLoading}
                                            placeholder="Cancel reason (optional)"
                                        />
                                        <button
                                            type="button"
                                            onClick={hostCancelActivity}
                                            disabled={hostActionLoading}
                                            className="w-full px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-500/25 text-red-300 hover:bg-red-500/20 transition-all font-black text-xs uppercase tracking-widest disabled:opacity-60"
                                        >
                                            <span className="inline-flex items-center gap-2">
                                                <XCircle size={16} /> Cancel activity
                                            </span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                    {/* Members */}
                    <div className="card-social">
                        <h3 className="text-lg font-black text-text-main mb-4">Members ({activity.participant_count || 0})</h3>
                        {canViewMembers ? (
                            <>
                                <div className="flex -space-x-3 mb-4">
                                    {members.slice(0, 6).map((m) => (
                                        <div key={m.user_id} className="border-2 border-bg-card rounded-full overflow-hidden">
                                            <Avatar size="md" src={m.avatar_url} name={m.name} />
                                        </div>
                                    ))}
                                    {members.length > 6 && (
                                        <div className="w-10 h-10 rounded-full bg-surface/60 border-2 border-bg-card flex items-center justify-center text-text-main font-bold text-xs">
                                            +{members.length - 6}
                                        </div>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={openMembersModal}
                                    className="text-emerald-400 hover:text-emerald-300 text-sm font-semibold transition-colors"
                                >
                                    View all members
                                </button>
                            </>
                        ) : (
                            <p className="text-text-muted text-sm">
                                Only the activity creator or an admin can view the full member list.
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>

            {/* Members Modal (Organizer/Admin only) */}
            {showMembersModal && canViewMembers && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
                    onClick={() => setShowMembersModal(false)}
                >
                    <div
                        className="glass w-full max-w-2xl rounded-2xl p-6 animate-scale-in"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Members"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-3 mb-4">
                            <h3 className="text-2xl font-black text-text-main">
                                Members ({activity.participant_count || members.length || 0})
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowMembersModal(false)}
                                className="btn-icon"
                                title="Close"
                            >
                                <XCircle size={18} />
                            </button>
                        </div>

                        {membersLoading ? (
                            <div className="text-text-secondary">Loading…</div>
                        ) : membersError ? (
                            <div className="text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-sm font-medium">
                                {membersError}
                            </div>
                        ) : members.length === 0 ? (
                            <div className="text-text-secondary">No members yet.</div>
                        ) : (
                            <div className="max-h-[60vh] overflow-auto pr-1 space-y-2">
                                {members.map((m) => (
                                    <div
                                        key={m.user_id}
                                        className="flex items-center justify-between gap-3 rounded-xl px-3 py-2"
                                        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <Avatar size="md" src={m.avatar_url} name={m.name} />
                                            <div className="min-w-0">
                                                <div className="font-semibold text-text-main truncate">{m.name}</div>
                                                <div className="text-xs text-text-muted truncate">{m.email}</div>
                                            </div>
                                        </div>
                                        <span className="badge badge-neutral">{m.skill_level || 'intermediate'}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Skill Prompt (Sports only) */}
            {showSkillPrompt && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
                    onClick={() => setShowSkillPrompt(false)}
                >
                    <div
                        className="glass w-full max-w-md rounded-2xl p-6 animate-scale-in"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Select skill level"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="text-2xl font-black text-text-main mb-2">What’s your skill level?</h3>
                        <p className="text-text-secondary mb-6">
                            This helps match you with the right sports group and create balanced teams.
                        </p>

                        <div className="space-y-3 mb-6">
                            {[
                                { value: 'beginner', label: 'Beginner', hint: 'New to this sport or getting started' },
                                { value: 'intermediate', label: 'Intermediate', hint: 'Comfortable and play occasionally' },
                                { value: 'advanced', label: 'Advanced', hint: 'Experienced and play regularly' },
                            ].map((opt) => (
                                <label
                                    key={opt.value}
                                    className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-all ${joinSkillLevel === opt.value
                                            ? 'border-emerald-500/40 bg-emerald-500/10'
                                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                                        }`}
                                >
                                    <input
                                        type="radio"
                                        name="join-skill-level"
                                        value={opt.value}
                                        checked={joinSkillLevel === opt.value}
                                        onChange={() => setJoinSkillLevel(opt.value)}
                                        className="mt-1"
                                    />
                                    <div>
                                        <div className="text-text-main font-black">{opt.label}</div>
                                        <div className="text-sm text-text-secondary">{opt.hint}</div>
                                    </div>
                                </label>
                            ))}
                        </div>

                        <div className="flex gap-3">
                            <button
                                onClick={confirmJoinWithSkill}
                                disabled={isJoining}
                                className="flex-1 btn-gradient-primary"
                            >
                                Join
                            </button>
                            <button
                                onClick={() => setShowSkillPrompt(false)}
                                className="px-6 py-3 rounded-xl font-bold bg-white/5 hover:bg-white/10 text-text-main transition-all"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Chat Modal */ }
    {
        showChatModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowChatModal(false)}>
                <div className="glass w-full max-w-md rounded-2xl p-6 animate-scale-in" onClick={e => e.stopPropagation()}>
                    <h3 className="text-2xl font-black text-text-main mb-4">Contact Admin</h3>
                    <p className="text-text-secondary mb-6">Send a message to the group organizer</p>
                    <textarea
                        className="input-field mb-4 min-h-32"
                        placeholder="Type your message..."
                    ></textarea>
                    <div className="flex gap-3">
                        <button className="flex-1 btn-gradient-primary">Send Message</button>
                        <button
                            onClick={() => setShowChatModal(false)}
                            className="px-6 py-3 rounded-xl font-bold bg-white/5 hover:bg-white/10 text-text-main transition-all"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </div>
        )
    }
        </div >
    );
};

export default ActivityDetails;
