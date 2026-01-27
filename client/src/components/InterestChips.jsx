import { Check } from 'lucide-react';
import { motion } from 'framer-motion';

// Category dot colors mapped to interest names
const getCategoryDotClass = (interest) => {
    const lower = interest.toLowerCase();
    if (lower.includes('sport')) return 'dot-sports';
    if (lower.includes('study') || lower.includes('academic')) return 'dot-study';
    if (lower.includes('music')) return 'dot-music';
    if (lower.includes('art')) return 'dot-art';
    if (lower.includes('tech') || lower.includes('coding') || lower.includes('programming')) return 'dot-tech';
    if (lower.includes('gaming') || lower.includes('game')) return 'dot-gaming';
    if (lower.includes('social') || lower.includes('event')) return 'dot-social';
    return 'dot-default';
};

const InterestChips = ({ interests, selectedInterests, onToggle, className = '' }) => {
    return (
        <div className={`flex flex-wrap gap-2 ${className}`}>
            {interests.map((interest) => {
                const isSelected = selectedInterests.includes(interest);
                const dotClass = getCategoryDotClass(interest);

                return (
                    <motion.button
                        key={interest}
                        onClick={() => onToggle(interest)}
                        layout
                        whileTap={{ scale: 0.95 }}
                        aria-pressed={isSelected}
                        className={`
                            chip relative overflow-hidden transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]
                            ${isSelected ? 'chip-selected' : 'hover:bg-[var(--bg-elevated)]'}
                        `}
                    >
                        {/* Animated Background for selection could go here but chip-selected class handles basic color. 
                             We'll use motion for layout and checkmark entry. */}
                        {!isSelected && (
                            <span className={`tag-dot ${dotClass}`} />
                        )}
                        <span className="relative z-10 font-medium">{interest}</span>
                        {isSelected && (
                            <motion.span
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                className="relative z-10 flex items-center"
                            >
                                <Check size={14} className="ml-1" />
                            </motion.span>
                        )}
                    </motion.button>
                );
            })}
        </div>
    );
};

export default InterestChips;
