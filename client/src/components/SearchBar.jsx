import { Search, X } from 'lucide-react';
import { useRef } from 'react';

const SearchBar = ({ value, onChange, placeholder = "Search groups and events...", className = "" }) => {
    const inputRef = useRef(null);

    const handleClear = () => {
        onChange('');
        inputRef.current?.focus();
    };

    return (
        <div className={`relative group ${className}`}>
            <div className="absolute inset-0 bg-[var(--bg-elevated)] opacity-90 backdrop-blur-xl rounded-xl shadow-lg border border-[var(--border-subtle)] transition-colors group-focus-within:border-[var(--c-primary)] group-focus-within:ring-2 group-focus-within:ring-[var(--c-primary-glow)]" />
            <div className="relative flex items-center p-1">
                <Search
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--txt-muted)] group-focus-within:text-[var(--c-primary)] transition-colors pointer-events-none"
                    size={20}
                />
                <input
                    ref={inputRef}
                    type="text"
                    placeholder={placeholder}
                    className="w-full bg-transparent border-none text-[var(--txt-primary)] placeholder-[var(--txt-muted)] text-base h-12 pl-12 pr-14 focus:ring-0 focus:outline-none"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label="Search"
                />

                {/* Clear Button */}
                {value && (
                    <button
                        onClick={handleClear}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--txt-muted)] hover:text-[var(--txt-primary)] rounded-full hover:bg-[var(--bg-surface)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]"
                        aria-label="Clear search"
                        type="button"
                    >
                        <X size={16} />
                    </button>
                )}
            </div>
        </div>
    );
};

export default SearchBar;
