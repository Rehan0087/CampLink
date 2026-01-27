import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import InterestChips from '../components/InterestChips';
import { Sparkles, ArrowRight } from 'lucide-react';

const Onboarding = () => {
    const navigate = useNavigate();
    const [selectedInterests, setSelectedInterests] = useState([]);

    const availableInterests = [
        'Sports', 'Study Groups', 'Music', 'Art', 'Technology',
        'Gaming', 'Photography', 'Fitness', 'Cooking', 'Travel',
        'Film & TV', 'Reading', 'Social Events', 'Volunteering',
        'Dance', 'Entrepreneurship', 'Environment', 'Culture'
    ];

    const handleToggleInterest = (interest) => {
        setSelectedInterests(prev =>
            prev.includes(interest)
                ? prev.filter(i => i !== interest)
                : [...prev, interest]
        );
    };

    const handleContinue = () => {
        // Save interests to localStorage or API
        localStorage.setItem('userInterests', JSON.stringify(selectedInterests));
        navigate('/');
    };

    return (
        <div className="min-h-screen bg-background flex items-center justify-center p-6">
            <div className="max-w-3xl w-full">
                {/* Header */}
                <div className="text-center mb-12 animate-fade-slide-up">
                    <div className="inline-flex items-center gap-2 mb-4 px-4 py-2 bg-gradient-primary rounded-full text-white font-semibold text-sm shadow-glow-emerald">
                        <Sparkles size={16} />
                        <span>Welcome to Campus Group Finder</span>
                    </div>

                    <h1 className="text-5xl md:text-6xl font-black text-text-main mb-4">
                        What are you
                        <span className="text-gradient-primary"> interested in?</span>
                    </h1>

                    <p className="text-xl text-text-secondary max-w-2xl mx-auto">
                        Select your interests to discover groups and events tailored just for you
                    </p>
                </div>

                {/* Interest Selection */}
                <div className="card-social mb-8 animate-scale-in" style={{ animationDelay: '200ms' }}>
                    <InterestChips
                        interests={availableInterests}
                        selectedInterests={selectedInterests}
                        onToggle={handleToggleInterest}
                    />

                    {selectedInterests.length > 0 && (
                        <div className="mt-6 pt-6 border-t border-white/10">
                            <p className="text-text-secondary text-sm mb-3">
                                Selected {selectedInterests.length} interest{selectedInterests.length !== 1 ? 's' : ''}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {selectedInterests.map(interest => (
                                    <span
                                        key={interest}
                                        className="px-3 py-1 bg-gradient-primary text-white text-sm rounded-full font-medium"
                                    >
                                        {interest}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Continue Button */}
                <button
                    onClick={handleContinue}
                    disabled={selectedInterests.length === 0}
                    className={`
            w-full btn-gradient-primary flex items-center justify-center gap-2
            text-lg font-bold py-4
            disabled:opacity-50 disabled:cursor-not-allowed
            animate-fade-slide-up
          `}
                    style={{ animationDelay: '400ms' }}
                >
                    <span>Continue to Explore</span>
                    <ArrowRight size={20} />
                </button>

                {selectedInterests.length === 0 && (
                    <p className="text-center text-text-muted text-sm mt-4">
                        Select at least one interest to continue
                    </p>
                )}
            </div>
        </div>
    );
};

export default Onboarding;
