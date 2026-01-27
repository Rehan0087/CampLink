import { useEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { Star, TrendingUp, ArrowRight, Filter, Users, RefreshCw } from 'lucide-react';
import InterestChips from '../components/InterestChips';
import Card from '../components/Card';
import SearchBar from '../components/SearchBar';
import SkeletonCard from '../components/SkeletonCard';
import EmptyState from '../components/EmptyState';
import ResultsHeader from '../components/ResultsHeader';
import API_BASE_URL from '../api/config';
import { normalizeTags } from '../utils/activityUtils';

const Home = () => {
    // State
    const [activities, setActivities] = useState([]);
    const [postedActivities, setPostedActivities] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategories, setSelectedCategories] = useState([]);
    const [showFilters, setShowFilters] = useState(false);
    const [showAllRecommended, setShowAllRecommended] = useState(false);
    const [showAllUpcoming, setShowAllUpcoming] = useState(false);

    // Refs & Hooks
    const navigate = useNavigate();
    const filterButtonRef = useRef(null);
    const filterPopoverRef = useRef(null);
    const [filterAnchorRect, setFilterAnchorRect] = useState(null);

    const allInterests = ['Sports', 'Study Groups', 'Music', 'Art', 'Technology', 'Gaming', 'Social Events'];

    // Data Fetching
    useEffect(() => {
        const fetchAllData = async () => {
            setIsLoading(true);
            setError(null);
            try {
                // Parallel fetch for efficiency
                const [activitiesRes, postedRes] = await Promise.allSettled([
                    axios.get(`${API_BASE_URL}/activities`),
                    localStorage.getItem('token')
                        ? axios.get(`${API_BASE_URL}/me/posted-activities`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
                        : Promise.resolve({ data: [] })
                ]);

                if (activitiesRes.status === 'fulfilled') {
                    setActivities(activitiesRes.value.data);
                } else {
                    throw new Error('Failed to load activities');
                }

                if (postedRes.status === 'fulfilled') {
                    setPostedActivities(postedRes.value.data);
                }
            } catch (err) {
                console.error(err);
                setError('Could not load activities. Please check your connection.');
            } finally {
                setIsLoading(false);
            }
        };

        fetchAllData();
    }, []);

    // Popover Logic
    useEffect(() => {
        const handleClickOutside = (event) => {
            const inButton = filterButtonRef.current?.contains?.(event.target);
            const inPopover = filterPopoverRef.current?.contains?.(event.target);
            if (!inButton && !inPopover) {
                setShowFilters(false);
            }
        };
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') setShowFilters(false);
        };
        const handleViewportChange = () => {
            if (!showFilters) return;
            // Update rect if window resizes/scrolls
            const rect = filterButtonRef.current?.getBoundingClientRect?.();
            if (rect) setFilterAnchorRect(rect);
        };

        if (showFilters) {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('keydown', handleKeyDown);
            window.addEventListener('resize', handleViewportChange);
            window.addEventListener('scroll', handleViewportChange, true);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('resize', handleViewportChange);
            window.removeEventListener('scroll', handleViewportChange, true);
        };
    }, [showFilters]);

    // Helpers
    const handleJoinGroup = (groupId) => navigate(`/activities/${groupId}`);

    // Filtering Logic (Memoized)
    const filteredResults = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        const hasQuery = query.length > 0;
        const hasCategories = selectedCategories.length > 0;

        if (!hasQuery && !hasCategories) return activities;

        return activities.filter((activity) => {
            // Text Match
            let matchesQuery = true;
            if (hasQuery) {
                const title = String(activity.title || '');
                const description = String(activity.description || '');
                const tags = normalizeTags(activity.tags);
                matchesQuery = `${title} ${description} ${tags.join(' ')}`.toLowerCase().includes(query);
            }

            // Category Match
            let matchesCategory = true;
            if (hasCategories) {
                const tags = normalizeTags(activity.tags);
                const tagText = tags.join(' ').toLowerCase();
                const contentText = `${activity.title} ${activity.description}`.toLowerCase();

                matchesCategory = selectedCategories.some((cat) => {
                    // Simple inclusion check for robustness
                    const catLower = cat.toLowerCase();
                    // Check common aliases
                    const aliases = {
                        'sports': ['sport', 'soccer', 'basketball', 'gym'],
                        'technology': ['tech', 'code', 'programming'],
                        'study groups': ['study', 'academic', 'class'],
                    };
                    const searchTerms = [catLower, ...(aliases[catLower] || [])];
                    return searchTerms.some(term => tagText.includes(term) || contentText.includes(term));
                });
            }

            return matchesQuery && matchesCategory;
        });
    }, [activities, searchQuery, selectedCategories]);

    const isGroupActivity = (activity) => {
        const tags = normalizeTags(activity.tags);
        return tags.some(t => t.toLowerCase().includes('group')) || activity.capacity > 20;
    };

    const recommendedGroups = useMemo(() => filteredResults.filter(isGroupActivity), [filteredResults]);
    const upcomingEvents = useMemo(() => filteredResults.filter(a => !isGroupActivity(a)), [filteredResults]);

    const hasActiveFilters = searchQuery.length > 0 || selectedCategories.length > 0;
    const clearFilters = () => {
        setSearchQuery('');
        setSelectedCategories([]);
        setShowAllRecommended(false);
        setShowAllUpcoming(false);
    };

    // Animation Variants
    const containerVariants = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: { staggerChildren: 0.05, duration: 0.4 }
        }
    };

    return (
        <div className="min-h-screen pb-20" style={{ background: 'var(--bg-primary)' }}>

            {/* --- HERO SECTION --- */}
            <div className="relative overflow-hidden mb-8">
                <div className="absolute inset-0 bg-gradient-hero" />
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-[var(--c-primary)] opacity-[0.03] rounded-full blur-3xl pointer-events-none" />

                <div className="relative max-w-6xl mx-auto px-6 pt-12 pb-6 md:pt-16 md:pb-8 text-center">
                    <motion.div
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mb-6"
                    >
                        <h1 className="text-3xl md:text-5xl font-extrabold mb-3 text-[var(--txt-primary)] tracking-tight">
                            Find Your <span className="text-gradient-primary">Community</span>
                        </h1>
                        <p className="text-lg text-[var(--txt-secondary)] max-w-xl mx-auto">
                            Join events and connect with students who share your interests
                        </p>
                    </motion.div>
                </div>
            </div>

            {/* --- STICKY CONTROL CENTER --- */}
            <div className="sticky top-[72px] z-40 px-6 pb-6 transition-all duration-200">
                <div className="max-w-3xl mx-auto flex items-center gap-3">
                    <SearchBar
                        value={searchQuery}
                        onChange={setSearchQuery}
                        className="flex-1"
                    />

                    <button
                        ref={filterButtonRef}
                        onClick={() => {
                            const rect = filterButtonRef.current?.getBoundingClientRect?.();
                            setFilterAnchorRect(rect);
                            setShowFilters(!showFilters);
                        }}
                        className={`
                            h-12 w-12 flex items-center justify-center rounded-xl border transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--c-primary)]
                            ${selectedCategories.length > 0
                                ? 'bg-[var(--c-primary)] border-[var(--c-primary)] text-[var(--bg-primary)] shadow-lg shadow-[rgba(45,212,191,0.25)]'
                                : 'bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--txt-muted)] hover:text-[var(--txt-primary)] hover:border-[var(--border-hover)] shadow-sm'
                            }
                        `}
                        aria-label="Filter categories"
                        aria-expanded={showFilters}
                    >
                        <div className="relative">
                            <Filter size={20} />
                            {selectedCategories.length > 0 && (
                                <span className="absolute -top-2 -right-2 w-4 h-4 bg-[var(--bg-primary)] text-[var(--c-primary)] text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-[var(--c-primary)]">
                                    {selectedCategories.length}
                                </span>
                            )}
                        </div>
                    </button>
                </div>
            </div>

            {/* --- FILTER POPOVER --- */}
            {showFilters && filterAnchorRect && createPortal(
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: -10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    ref={filterPopoverRef}
                    className="glass border border-[var(--border-default)] rounded-2xl shadow-xl overflow-hidden z-[100] flex flex-col"
                    style={{
                        position: 'fixed',
                        top: Math.round(filterAnchorRect.bottom + 12),
                        right: Math.max(16, window.innerWidth - filterAnchorRect.right),
                        width: 'min(400px, calc(100vw - 2rem))',
                    }}
                >
                    <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
                        <span className="text-sm font-semibold text-[var(--txt-primary)]">Categories</span>
                        {selectedCategories.length > 0 && (
                            <button
                                onClick={() => setSelectedCategories([])}
                                className="text-xs font-semibold text-[var(--txt-muted)] hover:text-[var(--c-primary)] transition-colors"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                    <div className="p-5 max-h-[300px] overflow-y-auto custom-scrollbar">
                        <InterestChips
                            interests={allInterests}
                            selectedInterests={selectedCategories}
                            onToggle={(interest) =>
                                setSelectedCategories(prev => prev.includes(interest) ? prev.filter(i => i !== interest) : [...prev, interest])
                            }
                        />
                    </div>
                </motion.div>,
                document.body
            )}

            {/* --- MAIN CONTENT --- */}
            <div className="max-w-6xl mx-auto px-6 space-y-16">

                {/* 1. Posted Activities (Authenticated User) */}
                {postedActivities.length > 0 && !hasActiveFilters && (
                    <section>
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-[rgba(56,189,248,0.1)] border border-[rgba(56,189,248,0.2)] flex items-center justify-center text-[var(--c-accent)]">
                                    <Star size={20} />
                                </div>
                                <h2 className="text-xl font-bold text-[var(--txt-primary)]">My Posted Activities</h2>
                            </div>
                            <button onClick={() => navigate('/create-activity')} className="flex items-center gap-2 text-sm font-medium text-[var(--c-accent)] hover:underline">
                                Create New <ArrowRight size={16} />
                            </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {postedActivities.slice(0, 3).map((activity) => (
                                <Card key={activity.id} activity={activity} onClick={() => navigate(`/activities/${activity.id}`)} />
                            ))}
                        </div>
                    </section>
                )}

                {/* 2. Loading State */}
                {isLoading && (
                    <div className="space-y-12">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {[...Array(6)].map((_, i) => <SkeletonCard key={i} />)}
                        </div>
                    </div>
                )}

                {/* 3. Error State */}
                {error && !isLoading && (
                    <div className="text-center py-12 rounded-2xl bg-[rgba(239,68,68,0.05)] border border-[rgba(239,68,68,0.1)]">
                        <h3 className="text-lg font-bold text-[var(--c-danger)] mb-2">Something went wrong</h3>
                        <p className="text-[var(--txt-muted)] mb-4">{error}</p>
                        <button onClick={() => window.location.reload()} className="btn-secondary flex items-center gap-2 mx-auto">
                            <RefreshCw size={16} /> Retry
                        </button>
                    </div>
                )}

                {/* 4. Filtered Results */}
                {!isLoading && !error && (
                    <>
                        {/* Empty State */}
                        {filteredResults.length === 0 ? (
                            <EmptyState onClear={clearFilters} />
                        ) : (
                            // Results Lists
                            <div className="space-y-16">
                                {/* Showing Count if filtering */}
                                {hasActiveFilters && (
                                    <ResultsHeader
                                        count={filteredResults.length}
                                        type="Activities"
                                        hasFilters={hasActiveFilters}
                                        onClear={clearFilters}
                                    />
                                )}

                                {/* Recommended Groups */}
                                {(recommendedGroups.length > 0 || !hasActiveFilters) && (
                                    <section>
                                        <div className="flex items-center justify-between mb-6">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-[rgba(45,212,191,0.1)] border border-[rgba(45,212,191,0.2)] flex items-center justify-center text-[var(--c-primary)]">
                                                    <Users size={20} />
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-bold text-[var(--txt-primary)]">
                                                        {hasActiveFilters ? 'Groups Found' : 'Recommended Groups'}
                                                    </h2>
                                                </div>
                                            </div>
                                            {!hasActiveFilters && (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowAllRecommended((v) => !v)}
                                                    className="text-sm font-medium text-[var(--c-primary)] hover:underline"
                                                >
                                                    {showAllRecommended ? 'Show Less' : 'View All'}
                                                </button>
                                            )}
                                        </div>

                                        <AnimatePresence mode="popLayout">
                                            <motion.div
                                                variants={containerVariants}
                                                initial="hidden"
                                                animate="show"
                                                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                                            >
                                                {recommendedGroups.slice(0, hasActiveFilters || showAllRecommended ? undefined : 6).map((group) => (
                                                    <Card key={group.id} activity={group} onClick={() => handleJoinGroup(group.id)} />
                                                ))}
                                            </motion.div>
                                        </AnimatePresence>
                                    </section>
                                )}

                                {/* Upcoming Events */}
                                {(upcomingEvents.length > 0 || !hasActiveFilters) && (
                                    <section>
                                        <div className="flex items-center justify-between mb-6">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-[rgba(167,139,250,0.1)] border border-[rgba(167,139,250,0.2)] flex items-center justify-center text-[var(--c-secondary)]">
                                                    <TrendingUp size={20} />
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-bold text-[var(--txt-primary)]">
                                                        {hasActiveFilters ? 'Events Found' : 'Upcoming Events'}
                                                    </h2>
                                                </div>
                                            </div>
                                            {!hasActiveFilters && (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowAllUpcoming((v) => !v)}
                                                    className="text-sm font-medium text-[var(--c-secondary)] hover:underline"
                                                >
                                                    {showAllUpcoming ? 'Show Less' : 'View All'}
                                                </button>
                                            )}
                                        </div>

                                        <AnimatePresence mode="popLayout">
                                            <motion.div
                                                variants={containerVariants}
                                                initial="hidden"
                                                animate="show"
                                                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                                            >
                                                {upcomingEvents.slice(0, hasActiveFilters || showAllUpcoming ? undefined : 6).map((event) => (
                                                    <Card key={event.id} activity={event} onClick={() => navigate(`/activities/${event.id}`)} />
                                                ))}
                                            </motion.div>
                                        </AnimatePresence>
                                    </section>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default Home;
