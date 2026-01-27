import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import API_BASE_URL from '../api/config';
import { CalendarDays, Plus, Trash2, Users, Sparkles, Clock } from 'lucide-react';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const Availability = () => {
    const { user } = useAuth();
    const [blocks, setBlocks] = useState([]);
    const [friends, setFriends] = useState([]);
    const [selectedFriendIds, setSelectedFriendIds] = useState(new Set());
    const [suggestions, setSuggestions] = useState([]);
    const [missingAvailability, setMissingAvailability] = useState([]);
    const [loading, setLoading] = useState(true);
    const [suggestLoading, setSuggestLoading] = useState(false);

    const [formData, setFormData] = useState({
        day_of_week: 'Monday',
        start_time: '',
        end_time: ''
    });

    const token = useMemo(() => localStorage.getItem('token'), []);
    const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

    const fetchAll = async () => {
        setLoading(true);
        try {
            const [aRes, fRes] = await Promise.all([
                axios.get(`${API_BASE_URL}/availability`, { headers }),
                axios.get(`${API_BASE_URL}/friends`, { headers })
            ]);
            setBlocks(aRes.data || []);
            setFriends((fRes.data || []).filter((f) => f.status === 'accepted'));
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to load availability');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!user) return;
        fetchAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const addBlock = async (e) => {
        e.preventDefault();
        try {
            await axios.post(`${API_BASE_URL}/availability`, formData, { headers });
            setFormData((prev) => ({ ...prev, start_time: '', end_time: '' }));
            await fetchAll();
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to add availability');
        }
    };

    const deleteBlock = async (id) => {
        try {
            await axios.delete(`${API_BASE_URL}/availability/${id}`, { headers });
            setBlocks((prev) => prev.filter((b) => b.id !== id));
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to delete availability');
        }
    };

    const toggleFriend = (id) => {
        setSelectedFriendIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const requestSuggestions = async () => {
        setSuggestLoading(true);
        setSuggestions([]);
        setMissingAvailability([]);
        try {
            const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
            const payload = {
                user_ids: Array.from(selectedFriendIds),
                duration_minutes: 60,
                days_ahead: 7,
                step_minutes: 30,
                time_zone: timeZone
            };
            const res = await axios.post(`${API_BASE_URL}/availability/suggestions`, payload, { headers });
            setSuggestions(res.data?.suggestions || []);
            setMissingAvailability(res.data?.users_missing_availability || []);
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to get suggestions');
        } finally {
            setSuggestLoading(false);
        }
    };

    const blocksByDay = useMemo(() => {
        const map = new Map(DAYS.map((d) => [d, []]));
        for (const b of blocks) {
            if (!map.has(b.day_of_week)) map.set(b.day_of_week, []);
            map.get(b.day_of_week).push(b);
        }
        for (const [day, dayBlocks] of map) {
            map.set(day, dayBlocks.sort((a, b) => String(a.start_time).localeCompare(String(b.start_time))));
        }
        return map;
    }, [blocks]);

    if (!user) return null;

    return (
        <div className="page-container py-8">
            {/* Header */}
            <div className="page-header mb-8">
                <div className="flex items-center gap-3">
                    <div className="section-icon">
                        <CalendarDays size={20} />
                    </div>
                    <div>
                        <h1 className="page-title">Availability</h1>
                        <p className="page-subtitle">Set weekly availability and find the best meetup time</p>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="flex items-center gap-3" style={{ color: 'var(--txt-muted)' }}>
                    <div className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: 'rgba(45, 212, 191, 0.2)', borderTopColor: 'var(--c-primary)' }} />
                    Loading...
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column - Form & Suggestions */}
                    <section className="lg:col-span-1 space-y-6">
                        {/* Add Availability Form */}
                        <div className="card">
                            <div className="flex items-center gap-2 mb-4">
                                <Plus size={18} style={{ color: 'var(--c-primary)' }} />
                                <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Add Availability</h2>
                            </div>

                            <form onSubmit={addBlock} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-medium uppercase tracking-wider mb-2" style={{ color: 'var(--txt-muted)' }}>
                                        Day
                                    </label>
                                    <select
                                        className="input-field"
                                        value={formData.day_of_week}
                                        onChange={(e) => setFormData((p) => ({ ...p, day_of_week: e.target.value }))}
                                    >
                                        {DAYS.map((d) => (
                                            <option key={d} value={d} style={{ background: 'var(--bg-surface)', color: 'var(--txt-primary)' }}>{d}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-medium uppercase tracking-wider mb-2" style={{ color: 'var(--txt-muted)' }}>
                                            Start
                                        </label>
                                        <input
                                            type="time"
                                            required
                                            className="input-field"
                                            value={formData.start_time}
                                            onChange={(e) => setFormData((p) => ({ ...p, start_time: e.target.value }))}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium uppercase tracking-wider mb-2" style={{ color: 'var(--txt-muted)' }}>
                                            End
                                        </label>
                                        <input
                                            type="time"
                                            required
                                            className="input-field"
                                            value={formData.end_time}
                                            onChange={(e) => setFormData((p) => ({ ...p, end_time: e.target.value }))}
                                        />
                                    </div>
                                </div>

                                <button type="submit" className="btn-primary w-full">
                                    Save
                                </button>
                            </form>
                        </div>

                        {/* Meetup Suggestions */}
                        <div className="card">
                            <div className="flex items-center gap-2 mb-4">
                                <Users size={18} style={{ color: 'var(--c-secondary)' }} />
                                <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Find Meetup Time</h2>
                            </div>

                            <div className="space-y-2 max-h-48 overflow-auto pr-1 custom-scrollbar mb-4">
                                {friends.length === 0 ? (
                                    <p className="text-sm" style={{ color: 'var(--txt-muted)' }}>Add friends to suggest a meetup time.</p>
                                ) : (
                                    friends.map((f) => (
                                        <label key={f.friend_id} className="flex items-center justify-between gap-3 p-3 rounded-lg cursor-pointer transition-colors" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                                            <div className="flex items-center gap-3">
                                                <input
                                                    type="checkbox"
                                                    className="w-4 h-4 rounded accent-[var(--c-primary)]"
                                                    checked={selectedFriendIds.has(f.friend_id)}
                                                    onChange={() => toggleFriend(f.friend_id)}
                                                />
                                                <span className="text-sm font-medium" style={{ color: 'var(--txt-primary)' }}>{f.name}</span>
                                            </div>
                                            <span className="text-xs" style={{ color: 'var(--txt-muted)' }}>{f.availability || '—'}</span>
                                        </label>
                                    ))
                                )}
                            </div>

                            <button
                                disabled={friends.length === 0 || selectedFriendIds.size === 0 || suggestLoading}
                                onClick={requestSuggestions}
                                className="btn-primary w-full"
                            >
                                {suggestLoading ? 'Finding...' : 'Suggest Times'}
                            </button>

                            {missingAvailability.length > 0 && (
                                <p className="text-xs mt-3" style={{ color: 'var(--c-warning)' }}>
                                    {missingAvailability.length} user(s) have no availability set.
                                </p>
                            )}
                        </div>
                    </section>

                    {/* Right Column - Weekly View & Suggestions */}
                    <section className="lg:col-span-2 space-y-6">
                        {/* Weekly Availability */}
                        <div className="card">
                            <h2 className="font-bold mb-4" style={{ color: 'var(--txt-primary)' }}>Weekly Availability</h2>

                            <div className="space-y-3">
                                {DAYS.map((day) => {
                                    const dayBlocks = blocksByDay.get(day) || [];
                                    return (
                                        <div key={day} className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                                            <div className="px-4 py-2 font-semibold text-sm" style={{ background: 'rgba(45, 212, 191, 0.05)', color: 'var(--c-primary)' }}>
                                                {day}
                                            </div>
                                            {dayBlocks.length === 0 ? (
                                                <div className="px-4 py-3 text-sm" style={{ color: 'var(--txt-muted)' }}>
                                                    No availability set
                                                </div>
                                            ) : (
                                                <div>
                                                    {dayBlocks.map((b, index) => (
                                                        <div
                                                            key={b.id}
                                                            className="px-4 py-3 flex items-center justify-between"
                                                            style={{ borderTop: index > 0 ? '1px solid var(--border-subtle)' : 'none' }}
                                                        >
                                                            <div className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--txt-primary)' }}>
                                                                <Clock size={14} style={{ color: 'var(--txt-muted)' }} />
                                                                {b.start_time} - {b.end_time}
                                                            </div>
                                                            <button
                                                                onClick={() => deleteBlock(b.id)}
                                                                className="btn-icon"
                                                                style={{ width: '32px', height: '32px', color: 'var(--c-danger)' }}
                                                                title="Remove"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Suggested Times */}
                        <div className="card">
                            <div className="flex items-center gap-2 mb-4">
                                <Sparkles size={18} style={{ color: 'var(--c-primary)' }} />
                                <h2 className="font-bold" style={{ color: 'var(--txt-primary)' }}>Suggested Meetup Times</h2>
                            </div>

                            {suggestions.length === 0 ? (
                                <p className="text-sm" style={{ color: 'var(--txt-muted)' }}>
                                    Select friends and request suggestions to find common free times.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {suggestions.map((s) => (
                                        <div key={s.start_time_utc} className="p-4 rounded-xl" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                                            <div className="font-bold" style={{ color: 'var(--txt-primary)' }}>
                                                {s.start_time_local} → {s.end_time_local}
                                            </div>
                                            <div className="text-xs mt-1 flex items-center gap-2" style={{ color: 'var(--txt-muted)' }}>
                                                <span className="badge badge-success">{s.available_count} available</span>
                                                <span>{s.time_zone}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
};

export default Availability;
