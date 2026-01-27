import { motion } from 'framer-motion';
import { ArrowRight, Calendar as CalendarIcon, MapPin, Users } from 'lucide-react';
import { getCategoryDot, getCategoryVisual, normalizeTags } from '../utils/activityUtils';

const Card = ({ activity, onClick, layoutId }) => {
    const { Icon, color, gradient, label } = getCategoryVisual(activity);
    const tags = normalizeTags(activity.tags);

    return (
        <motion.div
            layout
            layoutId={layoutId} // Optional usage if provided
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            whileHover={{ y: -4, boxShadow: "var(--shadow-lg)" }}
            whileTap={{ scale: 0.98 }}
            onClick={onClick}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onClick();
                }
            }}
            role="button"
            tabIndex={0}
            className="group relative flex flex-col bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden cursor-pointer transition-colors hover:border-[var(--border-active)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]"
            style={{ boxShadow: "var(--shadow-card)" }}
            aria-label={`View details for ${activity.title}`}
        >
            {/* Top Gradient Stripe/Header */}
            <div className="h-2 w-full" style={{ background: color }} />

            <div className="p-5 flex-1 flex flex-col">
                {/* Header: Icon + Title */}
                <div className="flex items-start gap-4 mb-4">
                    <div
                        className="flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110 group-hover:-rotate-3"
                        style={{ background: gradient }}
                    >
                        <Icon size={22} style={{ color }} />
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-bold uppercase tracking-wider opacity-70" style={{ color: color }}>
                                {label}
                            </span>
                            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                        </div>
                        <h3 className="text-lg font-bold leading-tight line-clamp-2 text-[var(--txt-primary)] group-hover:text-[var(--c-primary)] transition-colors">
                            {activity.title}
                        </h3>
                    </div>
                </div>

                {/* Description */}
                <p className="text-sm line-clamp-2 mb-5 text-[var(--txt-secondary)]">
                    {activity.description || 'No description provided'}
                </p>

                {/* Meta Info Row */}
                <div className="mt-auto space-y-3">
                    {/* Tags */}
                    {tags.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {tags.slice(0, 2).map((tag, i) => (
                                <span key={i} className="px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--txt-muted)] flex items-center gap-1.5">
                                    <span className={`w-1.5 h-1.5 rounded-full ${getCategoryDot([tag])}`} />
                                    {tag}
                                </span>
                            ))}
                            {tags.length > 2 && (
                                <span className="px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--txt-muted)]">
                                    +{tags.length - 2}
                                </span>
                            )}
                        </div>
                    )}

                    <div className="h-px w-full bg-[var(--border-subtle)] my-3" />

                    <div className="grid grid-cols-2 gap-2 text-xs text-[var(--txt-muted)]">
                        <div className="flex items-center gap-1.5">
                            <CalendarIcon size={14} className="opacity-70" />
                            <span>{new Date(activity.start_time).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Users size={14} className="opacity-70" />
                            <span>{activity.participant_count || 0}/{activity.capacity}</span>
                        </div>
                        <div className="flex items-center gap-1.5 col-span-2">
                            <MapPin size={14} className="opacity-70" />
                            <span className="truncate">{activity.location || 'TBD'}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Hover Action Strip (Visible on Hover via CSS or layout) or nice bottom bar */}
            <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity transform translate-x-2 group-hover:translate-x-0 z-10">
                <div className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] flex items-center justify-center text-[var(--c-primary)] shadow-lg">
                    <ArrowRight size={16} />
                </div>
            </div>
        </motion.div>
    );
};

export default Card;
