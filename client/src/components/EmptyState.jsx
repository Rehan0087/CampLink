import { Search } from 'lucide-react';

const EmptyState = ({ onClear }) => {
    return (
        <div className="glass rounded-2xl p-12 text-center border border-[var(--border-subtle)] flex flex-col items-center animate-fade-in">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[var(--bg-elevated)] text-[var(--txt-muted)] mb-4 shadow-inner">
                <Search size={32} />
            </div>
            <h3 className="text-xl font-bold text-[var(--txt-primary)] mb-2 font-heading">No results found</h3>
            <p className="text-[var(--txt-secondary)] max-w-sm mx-auto mb-6">
                We couldn't find any activities matching your current filters. Try adjusting your search or category selection.
            </p>
            {onClear && (
                <button
                    onClick={onClear}
                    className="btn-secondary px-6 hover:border-[var(--c-primary)] hover:text-[var(--c-primary)] transition-colors"
                >
                    Clear all filters
                </button>
            )}
        </div>
    );
};

export default EmptyState;
