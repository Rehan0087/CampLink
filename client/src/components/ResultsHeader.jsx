import { X } from 'lucide-react';

const ResultsHeader = ({ count, type = "Results", hasFilters, onClear }) => {
    if (count === 0 && !hasFilters) return null; // Or handle as special case

    return (
        <div className="flex items-center justify-between mb-6 animate-fade-in">
            <h2 className="text-sm font-semibold text-[var(--txt-muted)] tracking-wide uppercase">
                {count} {count === 1 ? type.slice(0, -1) : type} Found
            </h2>

            {hasFilters && onClear && (
                <button
                    onClick={onClear}
                    className="flex items-center gap-1.5 text-sm font-medium text-[var(--c-primary)] hover:text-[var(--c-primary-light)] transition-colors group"
                >
                    <span>Clear filters</span>
                    <span className="bg-[rgba(45,212,191,0.1)] rounded-full p-0.5 group-hover:bg-[rgba(45,212,191,0.2)] transition-colors">
                        <X size={12} />
                    </span>
                </button>
            )}
        </div>
    );
};

export default ResultsHeader;
