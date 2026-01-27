const SkeletonCard = () => {
    return (
        <div className="flex flex-col bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden h-full">
            {/* Top Stripe */}
            <div className="h-2 w-full bg-[var(--bg-elevated)] animate-pulse" />

            <div className="p-5 flex-1 flex flex-col">
                {/* Header */}
                <div className="flex items-start gap-4 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-[var(--bg-elevated)] animate-pulse flex-shrink-0" />
                    <div className="flex-1 space-y-2 pt-1">
                        <div className="h-3 w-20 bg-[var(--bg-elevated)] rounded animate-pulse" />
                        <div className="h-5 w-3/4 bg-[var(--bg-elevated)] rounded animate-pulse" />
                    </div>
                </div>

                {/* Description */}
                <div className="space-y-2 mb-5">
                    <div className="h-3 w-full bg-[var(--bg-elevated)] rounded animate-pulse" />
                    <div className="h-3 w-5/6 bg-[var(--bg-elevated)] rounded animate-pulse" />
                </div>

                {/* Footer */}
                <div className="mt-auto pt-3 border-t border-[var(--border-subtle)]">
                    <div className="flex gap-2 mb-3">
                        <div className="h-6 w-16 bg-[var(--bg-elevated)] rounded-full animate-pulse" />
                        <div className="h-6 w-16 bg-[var(--bg-elevated)] rounded-full animate-pulse" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="h-3 w-24 bg-[var(--bg-elevated)] rounded animate-pulse" />
                        <div className="h-3 w-24 bg-[var(--bg-elevated)] rounded animate-pulse" />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SkeletonCard;
