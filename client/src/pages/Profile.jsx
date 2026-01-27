import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
    User,
    Mail,
    Phone,
    Briefcase,
    Star,
    Save,
    Edit2,
    Sparkles,
    X,
    Plus,
    Globe,
    Award,
    Hash,
    Shield
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API_BASE_URL from '../api/config';

const CATEGORIES = ['Education', 'Sports', 'Academic', 'Social', 'Arts', 'Technology', 'Wellness', 'Music', 'Gaming', 'Outdoors'];

const SKILL_PROGRESS = { beginner: 33, intermediate: 66, advanced: 100 };

const normalizeTags = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
    return String(value)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
};

const isGroupActivity = (activity) => {
    const tags = normalizeTags(activity?.tags);
    const hasGroupTag = tags.some((tag) => tag.toLowerCase().includes('group'));
    const capacity = Number(activity?.capacity || 0);
    return hasGroupTag || capacity > 20;
};

const computeActivityStats = (activities = []) => {
    let groups = 0;
    let events = 0;
    activities.forEach((activity) => {
        if (activity?.rsvp_status && activity.rsvp_status !== 'accepted') return;
        if (isGroupActivity(activity)) groups += 1;
        else events += 1;
    });
    return { groups, events };
};

const Profile = () => {
    const { updateUser } = useAuth();
    const navigate = useNavigate();
    const [profile, setProfile] = useState(null);
    const [isEditing, setIsEditing] = useState(false);
    const [activeTab, setActiveTab] = useState('overview');
    const [loading, setLoading] = useState(true);
    const [activityStats, setActivityStats] = useState({ groups: 0, events: 0 });

    // Form State
    const [formData, setFormData] = useState({
        name: '',
        department: '',
        university_id: '',
        phone: '',
        phones: [],
        interests: [],
        timezone: '',
        language: '',
        platform: '',
        skill_level: 'intermediate'
    });
    const [newInterest, setNewInterest] = useState('');
    const [newPhone, setNewPhone] = useState('');
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [avatarError, setAvatarError] = useState('');

    const serverOrigin = useMemo(() => API_BASE_URL.replace(/\/api\/?$/, ''), []);
    const resolveAvatarSrc = useCallback((value) => {
        if (!value || typeof value !== 'string') return null;
        const s = value.trim();
        if (!s) return null;
        if (s.startsWith('http://') || s.startsWith('https://')) return s;
        if (s.startsWith('/')) return `${serverOrigin}${s}`;
        return `${serverOrigin}/${s}`;
    }, [serverOrigin]);

    const fetchProfile = useCallback(async () => {
        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };
            const res = await axios.get(`${API_BASE_URL}/me`, { headers });
            setProfile(res.data);

            let activities = [];
            try {
                const activitiesRes = await axios.get(`${API_BASE_URL}/me/activities`, { headers });
                activities = Array.isArray(activitiesRes.data) ? activitiesRes.data : [];
            } catch (err) {
                console.warn('Failed to fetch activity stats', err);
            }

            // Normalize interests for local state
            const interestList = Array.isArray(res.data.interests)
                ? res.data.interests
                : [];

            const serverPhones = Array.isArray(res.data.phones) ? res.data.phones : [];
            const serverPrimary = res.data.phone || '';
            let phoneList = serverPhones.length > 0 ? serverPhones : serverPrimary ? [serverPrimary] : [];
            if (serverPrimary) {
                const key = serverPrimary.toLowerCase();
                if (!phoneList.some((p) => String(p).toLowerCase() === key)) phoneList = [serverPrimary, ...phoneList];
                const idx = phoneList.findIndex((p) => String(p).toLowerCase() === key);
                if (idx > 0) phoneList = [phoneList[idx], ...phoneList.slice(0, idx), ...phoneList.slice(idx + 1)];
            }
            const primaryPhone = serverPrimary || phoneList[0] || '';

            setFormData({
                name: res.data.name || '',
                department: res.data.department || '',
                university_id: res.data.university_id || '',
                phone: primaryPhone,
                phones: phoneList.map(String),
                interests: interestList,
                timezone: res.data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
                language: res.data.language || 'en',
                platform: res.data.platform || '',
                skill_level: res.data.skill_level || 'intermediate'
            });

            setActivityStats(computeActivityStats(activities));

            // Update Auth Context just in case
            updateUser(res.data);
            setLoading(false);
        } catch (err) {
            console.error('Failed to fetch profile', err);
            setLoading(false);
        }
    }, [updateUser]);

    useEffect(() => {
        fetchProfile();
    }, [fetchProfile]);

    const handleSave = async () => {
        try {
            const token = localStorage.getItem('token');
            // Clean up interests array before sending
            const cleanInterests = [...new Set(
                formData.interests
                    .map(i => i.trim())
                    .filter(i => i.length > 0)
            )];

            const cleanedPhonesRaw = [...new Set(
                (Array.isArray(formData.phones) ? formData.phones : [])
                    .map((p) => String(p).trim())
                    .filter((p) => p.length > 0)
            )];
            const primary = String(formData.phone || '').trim();
            let cleanedPhones = cleanedPhonesRaw;
            if (primary) {
                cleanedPhones = [primary, ...cleanedPhonesRaw.filter((p) => p.toLowerCase() !== primary.toLowerCase())];
            } else if (cleanedPhonesRaw.length > 0) {
                cleanedPhones = cleanedPhonesRaw;
            }
            cleanedPhones = cleanedPhones.slice(0, 5);

            const payload = {
                ...formData,
                phone: cleanedPhones[0] || '',
                phones: cleanedPhones,
                interests: cleanInterests
            };

            await axios.put(`${API_BASE_URL}/me`, payload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            await fetchProfile();
            setIsEditing(false);
        } catch (err) {
            console.error(err);
            alert(err.response?.data?.error || 'Failed to update profile');
        }
    };

    const uploadAvatar = async (file) => {
        if (!file) return;
        setAvatarError('');
        setAvatarUploading(true);

        try {
            const allowed = ['image/png', 'image/jpeg', 'image/webp'];
            if (!allowed.includes(file.type)) {
                throw new Error('Please upload a PNG, JPG, or WebP image.');
            }

            const maxBytes = 2 * 1024 * 1024;
            if (file.size > maxBytes) {
                throw new Error('Image too large (max 2MB).');
            }

            const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(new Error('Failed to read file.'));
                reader.readAsDataURL(file);
            });

            const token = localStorage.getItem('token');
            const res = await axios.put(
                `${API_BASE_URL}/me/avatar`,
                { dataUrl },
                { headers: { Authorization: `Bearer ${token}` } }
            );

            const nextUrl = res.data?.avatar_url || null;
            setProfile((prev) => (prev ? { ...prev, avatar_url: nextUrl } : prev));
            updateUser({ avatar_url: nextUrl });
        } catch (err) {
            setAvatarError(err.response?.data?.error || err.message || 'Failed to upload avatar');
        } finally {
            setAvatarUploading(false);
        }
    };

    const removeAvatar = async () => {
        setAvatarError('');
        setAvatarUploading(true);
        try {
            const token = localStorage.getItem('token');
            const res = await axios.put(
                `${API_BASE_URL}/me/avatar`,
                { clear: true },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const nextUrl = res.data?.avatar_url || null;
            setProfile((prev) => (prev ? { ...prev, avatar_url: nextUrl } : prev));
            updateUser({ avatar_url: nextUrl });
        } catch (err) {
            setAvatarError(err.response?.data?.error || err.message || 'Failed to remove avatar');
        } finally {
            setAvatarUploading(false);
        }
    };

    const addPhone = () => {
        const candidate = String(newPhone || '').trim();
        if (!candidate) return;

        setFormData((prev) => {
            const existing = (Array.isArray(prev.phones) ? prev.phones : []).some(
                (p) => String(p).toLowerCase() === candidate.toLowerCase()
            );
            if (existing) return prev;

            const nextPhones = [...(Array.isArray(prev.phones) ? prev.phones : []), candidate].slice(0, 5);
            const nextPrimary = prev.phone ? prev.phone : candidate;
            return { ...prev, phone: nextPrimary, phones: nextPhones };
        });

        setNewPhone('');
    };

    const removePhone = (phoneToRemove) => {
        setFormData((prev) => {
            const currentPhones = Array.isArray(prev.phones) ? prev.phones : [];
            const nextPhones = currentPhones.filter((p) => String(p).toLowerCase() !== String(phoneToRemove).toLowerCase());
            const removedWasPrimary = String(prev.phone || '').toLowerCase() === String(phoneToRemove).toLowerCase();
            const nextPrimary = removedWasPrimary ? (nextPhones[0] || '') : prev.phone;
            return { ...prev, phone: nextPrimary, phones: nextPhones };
        });
    };

    const makePrimaryPhone = (phoneToMakePrimary) => {
        setFormData((prev) => {
            const currentPhones = Array.isArray(prev.phones) ? prev.phones : [];
            const target = String(phoneToMakePrimary || '').trim();
            if (!target) return prev;

            const nextPhones = [
                target,
                ...currentPhones.filter((p) => String(p).toLowerCase() !== target.toLowerCase())
            ].slice(0, 5);

            return { ...prev, phone: target, phones: nextPhones };
        });
    };

    const toggleInterest = (interest) => {
        const lowerInterest = interest.toLowerCase();
        setFormData(prev => {
            const exists = prev.interests.some(i => i.toLowerCase() === lowerInterest);
            if (exists) {
                return {
                    ...prev,
                    interests: prev.interests.filter(i => i.toLowerCase() !== lowerInterest)
                };
            } else {
                return {
                    ...prev,
                    interests: [...prev.interests, interest]
                };
            }
        });
    };

    const addCustomInterest = () => {
        if (!newInterest.trim()) return;
        toggleInterest(newInterest.trim());
        setNewInterest('');
    };

    const handleEditProfile = () => {
        setActiveTab('overview');
        setIsEditing(true);
    };

    const handleEditInterests = () => {
        setActiveTab('interests');
        setIsEditing(true);
    };

    const profileCompletion = useMemo(() => {
        if (!profile) return 0;
        const fields = [
            profile.name,
            profile.department,
            profile.university_id,
            profile.phone,
            profile.timezone,
            profile.platform,
            (profile.interests || []).length > 0 ? 'interests' : ''
        ];
        const filled = fields.filter(Boolean).length;
        return Math.round((filled / fields.length) * 100);
    }, [profile]);

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-[#0B0F14]">
            <div className="w-8 h-8 border-4 border-[#2DD4BF]/30 border-t-[#2DD4BF] rounded-full animate-spin" />
        </div>
    );

    if (!profile) return (
        <div className="min-h-screen flex items-center justify-center bg-[#0B0F14] text-[#A8B3C7]">
            Unable to load profile.
        </div>
    );

    const skillPercent = SKILL_PROGRESS[profile.skill_level] || 66;
    const firstName = profile.name?.split(' ')[0] || 'there';

    const cardBase = 'rounded-2xl bg-[#111B2A] border border-[rgba(255,255,255,0.08)] shadow-[0_8px_24px_rgba(0,0,0,0.25)]';
    const cardHover = 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(0,0,0,0.35)]';
    const inputClass = 'w-full h-11 bg-[#0F1623] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 text-[14px] text-[#EAF0FF] placeholder:text-[#6B7280] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF] focus-visible:ring-offset-0 transition';
    const primaryButtonClass = 'h-11 px-5 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-sm font-semibold tracking-tight shadow-[0_8px_20px_rgba(45,212,191,0.25)] hover:bg-[#27c7b4] hover:-translate-y-0.5 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#2DD4BF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1623]';
    const secondaryButtonClass = 'h-11 px-5 rounded-xl bg-[#111B2A] border border-[rgba(255,255,255,0.08)] text-[#EAF0FF] text-sm font-semibold hover:bg-[#152235] hover:-translate-y-0.5 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#2DD4BF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1623]';
    const statPillClass = 'flex items-center gap-2 rounded-full border border-[rgba(255,255,255,0.08)] bg-[#111B2A] px-3 py-1.5 text-[12px] text-[#A8B3C7]';
    const coverGradient = 'bg-[radial-gradient(120%_140%_at_0%_0%,rgba(45,212,191,0.18)_0%,rgba(15,22,35,0)_55%),radial-gradient(120%_140%_at_100%_0%,rgba(167,139,250,0.12)_0%,rgba(15,22,35,0)_55%)]';
    const coverNoise = 'bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.05)_0,transparent_35%),radial-gradient(circle_at_80%_30%,rgba(255,255,255,0.04)_0,transparent_40%)] opacity-40';
    const avatarSrc = resolveAvatarSrc(profile.avatar_url);

    return (
        <div className="min-h-screen bg-[#0B0F14] text-[#EAF0FF] font-sans selection:bg-[#2DD4BF]/20 selection:text-[#EAF0FF]">
            <div className="max-w-[1280px] mx-auto px-6 lg:px-8 py-10 space-y-8">
                {/* Profile Header Block */}
                <div className="relative overflow-hidden rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#0F1623] shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
                    <div className="relative h-32 md:h-36">
                        <div className={`absolute inset-0 ${coverGradient}`} />
                        <div className={`absolute inset-0 ${coverNoise}`} />
                        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/10 to-[#0F1623]" />
                    </div>

                    <div className="relative px-6 md:px-8 pb-6">
                        <div className="flex flex-col gap-6 md:flex-row md:items-end -mt-10">
                            <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl bg-[#111B2A] border border-[rgba(255,255,255,0.08)] shadow-[0_10px_24px_rgba(0,0,0,0.4)] overflow-hidden flex items-center justify-center text-[#2DD4BF] relative">
                                {avatarSrc ? (
                                    <img src={avatarSrc} alt="Profile" className="w-full h-full object-cover" />
                                ) : (
                                    <User size={48} />
                                )}
                                {avatarUploading && (
                                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                                        <div className="w-6 h-6 border-3 border-white/30 border-t-white rounded-full animate-spin" />
                                    </div>
                                )}
                            </div>

                            <div className="flex-1">
                                <div className="flex flex-wrap items-center gap-3">
                                    <h1 className="text-[30px] md:text-[32px] font-semibold tracking-tight text-[#EAF0FF]">
                                        {profile.name}
                                    </h1>
                                    {profile.role === 'admin' && (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111B2A] border border-[rgba(255,255,255,0.12)] text-[12px] font-semibold text-[#A78BFA]">
                                            <Shield size={12} />
                                            Verified Admin
                                        </span>
                                    )}
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px] text-[#A8B3C7]">
                                    <span className="inline-flex items-center gap-2">
                                        <Briefcase size={14} className="text-[#2DD4BF]" />
                                        {profile.role || 'Student'}
                                    </span>
                                    <span className="h-1 w-1 rounded-full bg-[#334155]" />
                                    <span>{profile.department || 'General Department'}</span>
                                </div>
                                <div className="mt-4 flex flex-wrap gap-2">
                                    <div className={statPillClass}>
                                        <span className="text-[#2DD4BF] font-semibold">{activityStats.groups}</span>
                                        Groups Joined
                                    </div>
                                    <div className={statPillClass}>
                                        <span className="text-[#2DD4BF] font-semibold">{activityStats.events}</span>
                                        Events Attended
                                    </div>
                                    <div className={statPillClass}>
                                        <span className="text-[#2DD4BF] font-semibold">{profile.participation_score || 0}</span>
                                        Points
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-3">
                                {isEditing ? (
                                    <>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp"
                                                id="avatar-upload"
                                                className="hidden"
                                                onChange={(e) => uploadAvatar(e.target.files?.[0])}
                                            />
                                            <label
                                                htmlFor="avatar-upload"
                                                className={`${secondaryButtonClass} inline-flex items-center justify-center whitespace-nowrap ${avatarUploading ? 'opacity-60 pointer-events-none' : ''}`}
                                            >
                                                Change photo
                                            </label>
                                            <button
                                                type="button"
                                                onClick={removeAvatar}
                                                disabled={avatarUploading}
                                                className={`${secondaryButtonClass} inline-flex items-center justify-center whitespace-nowrap disabled:opacity-60`}
                                            >
                                                Remove photo
                                            </button>
                                        </div>
                                        <button
                                            onClick={() => setIsEditing(false)}
                                            disabled={avatarUploading}
                                            className={`${secondaryButtonClass} whitespace-nowrap disabled:opacity-60`}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleSave}
                                            disabled={avatarUploading}
                                            className={`${primaryButtonClass} flex items-center gap-2 whitespace-nowrap disabled:opacity-60`}
                                        >
                                            <Save size={16} /> Save Changes
                                        </button>
                                    </>
                                ) : (
                                    <button
                                        onClick={handleEditProfile}
                                        className={`${primaryButtonClass} flex items-center gap-2`}
                                    >
                                        <Edit2 size={16} /> Edit Profile
                                    </button>
                                )}
                            </div>
                        </div>
                        {avatarError && (
                            <div className="mt-4 text-[13px] text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
                                {avatarError}
                            </div>
                        )}
                    </div>
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Sidebar */}
                    <div className="lg:col-span-4 space-y-6">
                        <div className={`${cardBase} ${cardHover} p-6`}>
                            <h3 className="text-[14px] font-semibold uppercase tracking-wide text-[#A8B3C7] mb-4">
                                Performance
                            </h3>
                            <div className="space-y-4">
                                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[#0F1623] p-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 rounded-lg bg-[#111B2A] border border-[rgba(255,255,255,0.08)] flex items-center justify-center text-[#2DD4BF]">
                                            <Award size={18} />
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[14px] font-semibold text-[#EAF0FF] capitalize">
                                                    {profile.skill_level} Level
                                                </span>
                                                <span className="text-[12px] text-[#6B7280]">{skillPercent}%</span>
                                            </div>
                                            <div className="mt-2 h-2 rounded-full bg-[#111B2A] border border-[rgba(255,255,255,0.06)] overflow-hidden">
                                                <div
                                                    className="h-full bg-[#2DD4BF] rounded-full"
                                                    style={{ width: `${skillPercent}%` }}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[#0F1623] p-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 rounded-lg bg-[#111B2A] border border-[rgba(255,255,255,0.08)] flex items-center justify-center text-[#A78BFA]">
                                            <Star size={18} />
                                        </div>
                                        <div>
                                            <div className="text-2xl font-semibold text-[#EAF0FF]">
                                                {profile.participation_score || 0}
                                            </div>
                                            <div className="text-[12px] text-[#6B7280]">Participation Points</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className={`${cardBase} ${cardHover} p-6`}>
                            <h3 className="text-[14px] font-semibold uppercase tracking-wide text-[#A8B3C7]">
                                Contact Info
                            </h3>
                            <div className="mt-4 divide-y divide-[rgba(255,255,255,0.06)]">
                                <div className="flex items-center gap-3 py-3">
                                    <div className="h-8 w-8 rounded-lg bg-[#0F1623] border border-[rgba(255,255,255,0.06)] flex items-center justify-center text-[#A8B3C7]">
                                        <Mail size={14} />
                                    </div>
                                    <div>
                                        <div className="text-[12px] text-[#6B7280]">Email</div>
                                        <div className="text-[14px] text-[#EAF0FF]">{profile.email}</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 py-3">
                                    <div className="h-8 w-8 rounded-lg bg-[#0F1623] border border-[rgba(255,255,255,0.06)] flex items-center justify-center text-[#A8B3C7]">
                                        <Hash size={14} />
                                    </div>
                                    <div>
                                        <div className="text-[12px] text-[#6B7280]">University ID</div>
                                        <div className="text-[14px] text-[#EAF0FF]">{profile.university_id || 'Not set'}</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 py-3">
                                    <div className="h-8 w-8 rounded-lg bg-[#0F1623] border border-[rgba(255,255,255,0.06)] flex items-center justify-center text-[#A8B3C7]">
                                        <Phone size={14} />
                                    </div>
                                    <div>
                                        <div className="text-[12px] text-[#6B7280]">Phone</div>
                                        <div className="text-[14px] text-[#EAF0FF]">
                                            {profile.phone
                                                ? (Array.isArray(profile.phones) && profile.phones.length > 1
                                                    ? `${profile.phone} (+${profile.phones.length - 1})`
                                                    : profile.phone)
                                                : 'Not set'}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 py-3">
                                    <div className="h-8 w-8 rounded-lg bg-[#0F1623] border border-[rgba(255,255,255,0.06)] flex items-center justify-center text-[#A8B3C7]">
                                        <Briefcase size={14} />
                                    </div>
                                    <div>
                                        <div className="text-[12px] text-[#6B7280]">Department</div>
                                        <div className="text-[14px] text-[#EAF0FF]">{profile.department || 'Not set'}</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 py-3">
                                    <div className="h-8 w-8 rounded-lg bg-[#0F1623] border border-[rgba(255,255,255,0.06)] flex items-center justify-center text-[#A8B3C7]">
                                        <Globe size={14} />
                                    </div>
                                    <div>
                                        <div className="text-[12px] text-[#6B7280]">Timezone</div>
                                        <div className="text-[14px] text-[#EAF0FF]">{profile.timezone || 'UTC'}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Content Area */}
                    <div className="lg:col-span-8 space-y-6">
                        <div className="inline-flex items-center gap-2 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0F1623] p-1.5">
                            <button
                                onClick={() => setActiveTab('overview')}
                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'overview'
                                        ? 'bg-[#111B2A] text-[#EAF0FF] shadow-[0_6px_16px_rgba(0,0,0,0.25)]'
                                        : 'text-[#A8B3C7] hover:text-[#EAF0FF]'
                                    }`}
                            >
                                Overview
                            </button>
                            <button
                                onClick={() => setActiveTab('interests')}
                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'interests'
                                        ? 'bg-[#111B2A] text-[#EAF0FF] shadow-[0_6px_16px_rgba(0,0,0,0.25)]'
                                        : 'text-[#A8B3C7] hover:text-[#EAF0FF]'
                                    }`}
                            >
                                Interests
                            </button>
                        </div>

                        <div className={`${cardBase} ${cardHover} p-7 md:p-8 min-h-[420px]`}>
                            {activeTab === 'overview' && (
                                <div className="space-y-6">
                                    {isEditing ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-2">
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide">Full Name</label>
                                                <input
                                                    value={formData.name}
                                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide">Department</label>
                                                <input
                                                    value={formData.department}
                                                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide">University ID</label>
                                                <input
                                                    value={formData.university_id}
                                                    onChange={(e) => setFormData({ ...formData, university_id: e.target.value })}
                                                    className={inputClass}
                                                />
                                            </div>
                                            <div className="space-y-2 md:col-span-2">
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide">Phone Numbers</label>
                                                <div className="flex flex-wrap gap-2">
                                                    {(Array.isArray(formData.phones) ? formData.phones : []).length === 0 && (
                                                        <div className="text-[12px] text-[#6B7280]">No phone numbers added.</div>
                                                    )}
                                                    {(Array.isArray(formData.phones) ? formData.phones : []).map((p, idx) => (
                                                        <div
                                                            key={`${p}-${idx}`}
                                                            className="inline-flex items-center gap-2 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[#0F1623] px-3 py-2 text-[12px] text-[#EAF0FF]"
                                                        >
                                                            <span className="font-medium">{p}</span>
                                                            {idx !== 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => makePrimaryPhone(p)}
                                                                    className="text-[12px] text-[#2DD4BF] hover:underline"
                                                                >
                                                                    Make primary
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => removePhone(p)}
                                                                className="text-[12px] text-[#A8B3C7] hover:text-[#EAF0FF]"
                                                            >
                                                                Remove
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="mt-3 flex flex-col md:flex-row gap-2">
                                                    <input
                                                        value={newPhone}
                                                        onChange={(e) => setNewPhone(e.target.value)}
                                                        placeholder="+15551234567"
                                                        className={inputClass}
                                                    />
                                                    <button type="button" onClick={addPhone} className={secondaryButtonClass}>
                                                        Add phone
                                                    </button>
                                                </div>
                                                <div className="text-[12px] text-[#6B7280] mt-2">SMS uses your primary phone number.</div>
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide">Skill Level</label>
                                                <select
                                                    value={formData.skill_level}
                                                    onChange={(e) => setFormData({ ...formData, skill_level: e.target.value })}
                                                    className={`${inputClass} appearance-none cursor-pointer`}
                                                >
                                                    <option value="beginner">Beginner</option>
                                                    <option value="intermediate">Intermediate</option>
                                                    <option value="advanced">Advanced</option>
                                                </select>
                                            </div>
                                            <div className="space-y-2 md:col-span-2">
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide">Platform Preference</label>
                                                <input
                                                    value={formData.platform}
                                                    onChange={(e) => setFormData({ ...formData, platform: e.target.value })}
                                                    placeholder="e.g. Online, On-Campus, Hybrid"
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-6">
                                            <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0F1623] p-6">
                                                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                                                    <div>
                                                        <p className="text-[12px] uppercase tracking-wide text-[#6B7280]">Overview</p>
                                                        <h3 className="text-[18px] font-semibold text-[#EAF0FF] mt-2">
                                                            Welcome back, {firstName}
                                                        </h3>
                                                        <p className="text-[14px] text-[#A8B3C7] mt-2">
                                                            Keep your profile up to date to unlock better matches and smarter recommendations.
                                                        </p>
                                                    </div>
                                                    <div className="min-w-[220px]">
                                                        <div className="text-[12px] text-[#6B7280]">Profile completeness</div>
                                                        <div className="mt-2 flex items-center gap-2">
                                                            <div className="flex-1 h-2 rounded-full bg-[#111B2A] border border-[rgba(255,255,255,0.06)] overflow-hidden">
                                                                <div
                                                                    className="h-full bg-[#2DD4BF] rounded-full"
                                                                    style={{ width: `${profileCompletion}%` }}
                                                                />
                                                            </div>
                                                            <span className="text-[12px] text-[#A8B3C7]">{profileCompletion}%</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0F1623] p-6">
                                                <h4 className="text-[14px] font-semibold text-[#EAF0FF]">Suggested actions</h4>
                                                <div className="mt-4 grid gap-3 md:grid-cols-3">
                                                    <button
                                                        onClick={handleEditInterests}
                                                        className={secondaryButtonClass}
                                                    >
                                                        Update interests
                                                    </button>
                                                    <button
                                                        onClick={() => navigate('/availability')}
                                                        className={secondaryButtonClass}
                                                    >
                                                        Add availability
                                                    </button>
                                                    <button
                                                        onClick={() => navigate('/')}
                                                        className={secondaryButtonClass}
                                                    >
                                                        Join groups
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'interests' && (
                                <div className="space-y-6">
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <h3 className="text-[18px] font-semibold text-[#EAF0FF]">Interests</h3>
                                            <p className="text-[13px] text-[#6B7280]">{formData.interests.length} selected</p>
                                        </div>
                                        {!isEditing && (
                                            <button onClick={handleEditInterests} className={secondaryButtonClass}>
                                                Edit interests
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap gap-2 min-h-[60px]">
                                        {formData.interests.length > 0 ? (
                                            formData.interests.map(interest => (
                                                <button
                                                    key={interest}
                                                    onClick={() => isEditing && toggleInterest(interest)}
                                                    className={`group flex items-center gap-2 px-3 py-2 rounded-full text-[13px] transition-all border ${isEditing
                                                            ? 'bg-[#0F1623] border-[rgba(45,212,191,0.3)] text-[#EAF0FF] hover:border-[#2DD4BF]'
                                                            : 'bg-[#0F1623] border-[rgba(255,255,255,0.08)] text-[#A8B3C7] cursor-default'
                                                        }`}
                                                >
                                                    <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
                                                    {interest}
                                                    {isEditing && <X size={14} className="opacity-70 group-hover:opacity-100" />}
                                                </button>
                                            ))
                                        ) : (
                                            <div className="w-full text-center py-8 text-[#6B7280] border border-dashed border-[rgba(255,255,255,0.12)] rounded-xl">
                                                <div className="flex flex-col items-center gap-3">
                                                    <div className="h-10 w-10 rounded-xl bg-[#0F1623] border border-[rgba(255,255,255,0.08)] flex items-center justify-center text-[#A8B3C7]">
                                                        <Sparkles size={18} />
                                                    </div>
                                                    <div className="text-sm">No interests selected yet</div>
                                                    {!isEditing && (
                                                        <button onClick={handleEditInterests} className={secondaryButtonClass}>
                                                            Add interests
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    {isEditing && (
                                        <div className="pt-6 border-t border-[rgba(255,255,255,0.08)] space-y-6">
                                            <div>
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide mb-3 block">Suggested Categories</label>
                                                <div className="flex flex-wrap gap-2">
                                                    {CATEGORIES.map(cat => {
                                                        const isSelected = formData.interests.some(i => i.toLowerCase() === cat.toLowerCase());
                                                        return (
                                                            <button
                                                                key={cat}
                                                                onClick={() => toggleInterest(cat)}
                                                                className={`px-4 py-2 rounded-full text-[13px] font-semibold border transition-all ${isSelected
                                                                        ? 'bg-[#0F1623] border-[#2DD4BF] text-[#2DD4BF]'
                                                                        : 'bg-[#0F1623] border-[rgba(255,255,255,0.08)] text-[#A8B3C7] hover:text-[#EAF0FF] hover:border-[rgba(255,255,255,0.2)]'
                                                                    }`}
                                                            >
                                                                {cat}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            <div>
                                                <label className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wide mb-3 block">Add Custom Interest</label>
                                                <div className="flex flex-wrap gap-3 max-w-md">
                                                    <input
                                                        value={newInterest}
                                                        onChange={(e) => setNewInterest(e.target.value)}
                                                        onKeyDown={(e) => e.key === 'Enter' && addCustomInterest()}
                                                        placeholder="e.g. Photography, Hiking"
                                                        className={inputClass}
                                                    />
                                                    <button
                                                        onClick={addCustomInterest}
                                                        disabled={!newInterest.trim()}
                                                        className={`${primaryButtonClass} disabled:opacity-50 disabled:cursor-not-allowed`}
                                                    >
                                                        <Plus size={18} />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Profile;
