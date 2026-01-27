import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { PlusCircle, Sparkles, Calendar, MapPin, Users, Tag, FileText, Clock, Building2, Plane, Bus, Hotel, ShieldCheck, DollarSign, ListOrdered, Target, Heart, Trophy } from 'lucide-react';
import API_BASE_URL from '../api/config';

const CreateActivity = () => {
    const [activityType, setActivityType] = useState('standard'); // 'standard' or 'tour'
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        location: '',
        start_time: '',
        end_time: '',
        capacity: 20,
        tags: '',
        platform: '',
        language: '',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        skill_level: '',
        department: '',
        gameName: ''
    });

    const [prizesEnabled, setPrizesEnabled] = useState(false);
    const [prizes, setPrizes] = useState([
        { rank: 1, type: 'trophy', title: '', description: '', value: '', currency: 'BDT' },
        { rank: 2, type: 'prize', title: '', description: '', value: '', currency: 'BDT' },
        { rank: 3, type: 'prize', title: '', description: '', value: '', currency: 'BDT' }
    ]);

    // Tour Specific State
    const [tourData, setTourData] = useState({
        objective: '',
        targetAudience: '',
        season: 'Winter',
        transportMode: 'Bus',
        transportDetails: '',
        accommodationType: 'Standard Hotel',
        accommodationDetails: '',
        safetyMeasures: '',
        outcomes: '',
        days: [{ day: 1, activities: '' }],
        budget: [{ item: 'Transport', cost: '' }, { item: 'Hotel', cost: '' }, { item: 'Food', cost: '' }]
    });

    const navigate = useNavigate();

    const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

    const handleTourChange = (e) => setTourData({ ...tourData, [e.target.name]: e.target.value });

    const handlePrizeChange = (index, key, value) => {
        setPrizes((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], [key]: value };
            return next;
        });
    };

    const handleDayChange = (index, value) => {
        const newDays = [...tourData.days];
        newDays[index].activities = value;
        setTourData({ ...tourData, days: newDays });
    };

    const addDay = () => {
        setTourData({ ...tourData, days: [...tourData.days, { day: tourData.days.length + 1, activities: '' }] });
    };

    const removeDay = (index) => {
        if (tourData.days.length === 1) return;
        const newDays = tourData.days.filter((_, i) => i !== index).map((d, i) => ({ ...d, day: i + 1 }));
        setTourData({ ...tourData, days: newDays });
    };

    const handleBudgetChange = (index, field, value) => {
        const newBudget = [...tourData.budget];
        newBudget[index][field] = value;
        setTourData({ ...tourData, budget: newBudget });
    };

    const addBudgetItem = () => {
        setTourData({ ...tourData, budget: [...tourData.budget, { item: '', cost: '' }] });
    };

    const removeBudgetItem = (index) => {
        const newBudget = tourData.budget.filter((_, i) => i !== index);
        setTourData({ ...tourData, budget: newBudget });
    };

    const generateTourDescription = () => {
        const totalCost = tourData.budget.reduce((acc, curr) => acc + (parseFloat(curr.cost) || 0), 0);

        let desc = `## 🎯 Objective\n${tourData.objective}\n\n`;
        desc += `## 👥 Target Audience\n${tourData.targetAudience}\n\n`;
        desc += `## 📍 Tour Information\n- **Destination**: ${formData.location}\n- **Season**: ${tourData.season}\n\n`;

        desc += `## 🗺️ Itinerary\n`;
        tourData.days.forEach(day => {
            desc += `### Day ${day.day}\n${day.activities}\n\n`;
        });

        desc += `## 🚌 Transportation\n- **Mode**: ${tourData.transportMode}\n- **Details**: ${tourData.transportDetails}\n\n`;
        desc += `## 🏨 Accommodation\n- **Type**: ${tourData.accommodationType}\n- **Details**: ${tourData.accommodationDetails}\n\n`;

        desc += `## 💰 Estimated Budget\n| Item | Cost (৳) |\n| :--- | :--- |\n`;
        tourData.budget.forEach(item => {
            desc += `| ${item.item} | ${item.cost} |\n`;
        });
        desc += `| **Total** | **${totalCost}** |\n\n`;

        desc += `## 🛡️ Safety & Management\n${tourData.safetyMeasures}\n\n`;
        desc += `## ✨ Expected Outcome\n${tourData.outcomes}`;

        return desc;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const token = localStorage.getItem('token');
            const dataToSubmit = { ...formData };

            if (activityType === 'tour') {
                dataToSubmit.type = 'tour';
                dataToSubmit.description = generateTourDescription(); // Keep description for backward compat / fallback display
                // Ensure tags include 'Tour'
                dataToSubmit.tags = dataToSubmit.tags ? `${dataToSubmit.tags}, Tour` : 'Tour';

                // Add structured data
                dataToSubmit.objective = tourData.objective;
                dataToSubmit.targetAudience = tourData.targetAudience;
                dataToSubmit.days = tourData.days;
                dataToSubmit.budget = tourData.budget;
                dataToSubmit.safetyMeasures = tourData.safetyMeasures;
                dataToSubmit.outcomes = tourData.outcomes;
                dataToSubmit.transportMode = tourData.transportMode;
                dataToSubmit.accommodationDetails = `${tourData.accommodationType} - ${tourData.accommodationDetails}`;
                // Note: accommodationDetails in DB is single field, combining type and details here or could add accommodation_type to DB if strictly needed. 
                // For now, combining is fine as per schema "accommodation_details TEXT".
            }

            if (formData.tags === 'Esports') {
                dataToSubmit.gameName = formData.gameName;
            }

            if (prizesEnabled) {
                const cleaned = prizes
                    .map((p, i) => ({
                        rank: Number(p.rank) || i + 1,
                        type: p.type,
                        title: String(p.title || '').trim(),
                        description: String(p.description || '').trim(),
                        value: p.value === '' ? null : Number(p.value),
                        currency: String(p.currency || '').trim()
                    }))
                    .filter((p) => p.title);
                if (cleaned.length > 0) dataToSubmit.prizes = cleaned;
            }

            await axios.post(`${API_BASE_URL}/activities`, dataToSubmit, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            alert('Activity created successfully!');
            navigate('/');
        } catch (err) {
            alert('Failed to create activity: ' + (err.response?.data?.error || err.message));
        }
    };

    return (
        <div className="max-w-3xl mx-auto pb-20">
            <div className="card border-2 border-white/5 hover:border-accent/20">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-gradient-to-br from-primary/20 to-accent/20 rounded-xl">
                            {activityType === 'tour' ? <Plane className="text-secondary" size={28} /> : <PlusCircle className="text-primary" size={28} />}
                        </div>
                        <div>
                            <h2 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-accent">
                                {activityType === 'tour' ? 'Plan a Tour' : 'Create New Activity'}
                            </h2>
                            <p className="text-text-muted text-sm">
                                {activityType === 'tour' ? 'Organize a memorable trip for your group' : 'Share an event with your campus community'}
                            </p>
                        </div>
                    </div>

                    {/* Type Toggle */}
                    <div className="bg-surface/50 p-1 rounded-xl flex border border-white/10">
                        <button
                            onClick={() => setActivityType('standard')}
                            className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activityType === 'standard' ? 'bg-primary text-white shadow-lg' : 'text-text-muted hover:text-white'}`}
                        >
                            Standard
                        </button>
                        <button
                            onClick={() => setActivityType('tour')}
                            className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activityType === 'tour' ? 'bg-secondary text-white shadow-lg' : 'text-text-muted hover:text-white'}`}
                        >
                            Tour Plan
                        </button>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Common Fields */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                <FileText size={14} /> Activity Title
                            </label>
                            <input name="title" type="text" className="input-field" placeholder={activityType === 'tour' ? "e.g., Saint Martin's Island Tour 2024" : "e.g., Basketball Tournament"} onChange={handleChange} required />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                <Calendar size={14} /> Start Time
                            </label>
                            <input name="start_time" type="datetime-local" className="input-field" onChange={handleChange} required />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                <Clock size={14} /> End Time
                            </label>
                            <input name="end_time" type="datetime-local" className="input-field" onChange={handleChange} required />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                <MapPin size={14} /> Location / Destination
                            </label>
                            <input name="location" type="text" className="input-field" placeholder={activityType === 'tour' ? "e.g., Cox's Bazar" : "e.g., Main Sports Hall"} onChange={handleChange} required />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                <Users size={14} /> Capacity
                            </label>
                            <input name="capacity" type="number" className="input-field" value={formData.capacity} onChange={handleChange} required />
                        </div>
                    </div>

                    {/* Standard Description */}
                    {activityType === 'standard' && (
                        <div className="animate-fade-in">
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                <FileText size={14} /> Description
                            </label>
                            <textarea name="description" rows="6" className="input-field" placeholder="Describe your activity..." onChange={handleChange} required></textarea>
                        </div>
                    )}

                    {/* Tour Specific Fields */}
                    {activityType === 'tour' && (
                        <div className="space-y-8 animate-fade-in pt-4 border-t border-white/5">
                            {/* Objective & Audience */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                        <Target size={14} className="text-accent" /> Objective
                                    </label>
                                    <textarea name="objective" rows="3" className="input-field text-sm" placeholder="e.g., Relaxing weekend getaway..." value={tourData.objective} onChange={handleTourChange}></textarea>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                        <Users size={14} className="text-accent" /> Target Audience
                                    </label>
                                    <textarea name="targetAudience" rows="3" className="input-field text-sm" placeholder="e.g., Students, Nature Lovers..." value={tourData.targetAudience} onChange={handleTourChange}></textarea>
                                </div>
                            </div>

                            {/* Itinerary */}
                            <div className="bg-surface/30 p-4 rounded-2xl border border-white/5">
                                <div className="flex items-center justify-between mb-4">
                                    <label className="text-sm font-bold text-white flex items-center gap-2">
                                        <ListOrdered size={16} className="text-secondary" /> Itinerary Plan
                                    </label>
                                    <button type="button" onClick={addDay} className="text-xs bg-primary/20 text-primary px-2 py-1 rounded hover:bg-primary/30 transition">+ Add Day</button>
                                </div>
                                <div className="space-y-4">
                                    {tourData.days.map((day, index) => (
                                        <div key={index} className="flex gap-4">
                                            <div className="w-16 pt-3 text-center text-xs font-bold text-text-muted">Day {day.day}</div>
                                            <div className="flex-1">
                                                <textarea
                                                    rows="3"
                                                    className="input-field text-sm"
                                                    placeholder="e.g., Morning: Departure, Afternoon: Sightseeing..."
                                                    value={day.activities}
                                                    onChange={(e) => handleDayChange(index, e.target.value)}
                                                />
                                            </div>
                                            {tourData.days.length > 1 && (
                                                <button type="button" onClick={() => removeDay(index)} className="text-red-400 hover:text-red-300 self-start mt-2">×</button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Logistics */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-surface/30 p-4 rounded-2xl border border-white/5">
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-3 flex items-center gap-2">
                                        <Bus size={14} className="text-green-400" /> Transportation
                                    </label>
                                    <select name="transportMode" className="input-field mb-2" value={tourData.transportMode} onChange={handleTourChange}>
                                        <option className="bg-surface text-text-main">Bus</option>
                                        <option className="bg-surface text-text-main">Train</option>
                                        <option className="bg-surface text-text-main">Private Car</option>
                                        <option className="bg-surface text-text-main">Flight</option>
                                    </select>
                                    <textarea name="transportDetails" rows="2" className="input-field text-sm" placeholder="Pickup location, timings..." value={tourData.transportDetails} onChange={handleTourChange}></textarea>
                                </div>
                                <div className="bg-surface/30 p-4 rounded-2xl border border-white/5">
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-3 flex items-center gap-2">
                                        <Hotel size={14} className="text-orange-400" /> Accommodation
                                    </label>
                                    <select name="accommodationType" className="input-field mb-2" value={tourData.accommodationType} onChange={handleTourChange}>
                                        <option className="bg-surface text-text-main">Budget Hotel</option>
                                        <option className="bg-surface text-text-main">Standard Hotel</option>
                                        <option className="bg-surface text-text-main">Luxury Resort</option>
                                        <option className="bg-surface text-text-main">Camping</option>
                                    </select>
                                    <textarea name="accommodationDetails" rows="2" className="input-field text-sm" placeholder="Sharing preference, amenities..." value={tourData.accommodationDetails} onChange={handleTourChange}></textarea>
                                </div>
                            </div>

                            {/* Budget */}
                            <div className="bg-surface/30 p-4 rounded-2xl border border-white/5">
                                <div className="flex items-center justify-between mb-4">
                                    <label className="text-sm font-bold text-white flex items-center gap-2">
                                        <DollarSign size={16} className="text-yellow-400" /> Budget Estimation
                                    </label>
                                    <button type="button" onClick={addBudgetItem} className="text-xs bg-primary/20 text-primary px-2 py-1 rounded hover:bg-primary/30 transition">+ Add Item</button>
                                </div>
                                <div className="space-y-2">
                                    {tourData.budget.map((item, index) => (
                                        <div key={index} className="flex gap-2">
                                            <input
                                                type="text"
                                                className="input-field flex-1"
                                                placeholder="Item (e.g. Food)"
                                                value={item.item}
                                                onChange={(e) => handleBudgetChange(index, 'item', e.target.value)}
                                            />
                                            <input
                                                type="number"
                                                className="input-field w-32"
                                                placeholder="Cost"
                                                value={item.cost}
                                                onChange={(e) => handleBudgetChange(index, 'cost', e.target.value)}
                                            />
                                            <button type="button" onClick={() => removeBudgetItem(index)} className="text-red-400 hover:text-red-300 px-2">×</button>
                                        </div>
                                    ))}
                                    <div className="flex justify-end pt-2 text-sm font-bold text-white">
                                        Total: ৳ {tourData.budget.reduce((acc, curr) => acc + (parseFloat(curr.cost) || 0), 0)}
                                    </div>
                                </div>
                            </div>

                            {/* Safety & Outcomes */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                        <ShieldCheck size={14} className="text-blue-400" /> Safety & Management
                                    </label>
                                    <textarea name="safetyMeasures" rows="3" className="input-field text-sm" placeholder="First aid, guide details..." value={tourData.safetyMeasures} onChange={handleTourChange}></textarea>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                        <Heart size={14} className="text-pink-400" /> Expected Outcome
                                    </label>
                                    <textarea name="outcomes" rows="3" className="input-field text-sm" placeholder="Enjoyable experience, team bonding..." value={tourData.outcomes} onChange={handleTourChange}></textarea>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Additional Options */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-white/5 pt-6">
                        {activityType === 'standard' && (
                            <div>
                                <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1 flex items-center gap-2">
                                    <Tag size={14} /> Category
                                </label>
                                <select
                                    name="tags"
                                    className="input-field appearance-none bg-surface"
                                    onChange={handleChange}
                                    defaultValue=""
                                    required
                                >
                                    <option value="" disabled className="bg-surface text-text-muted">Select a category</option>
                                    <option value="Education" className="bg-surface text-text-main">Education</option>
                                    <option value="Sports" className="bg-surface text-text-main">Sports</option>
                                    <option value="Esports" className="bg-surface text-text-main">Esports</option>
                                    <option value="Travel" className="bg-surface text-text-main">Travel & Tour</option>
                                    <option value="Social" className="bg-surface text-text-main">Social</option>
                                    <option value="Arts" className="bg-surface text-text-main">Arts</option>
                                    <option value="Technology" className="bg-surface text-text-main">Technology</option>
                                    <option value="Health" className="bg-surface text-text-main">Health & Wellness</option>
                                    <option value="Business" className="bg-surface text-text-main">Business</option>
                                    <option value="Entertainment" className="bg-surface text-text-main">Entertainment</option>
                                    <option value="Workshop" className="bg-surface text-text-main">Workshop</option>
                                </select>
                            </div>
                        )}
                        {/* Department Selection */}
                        <div>
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1 flex items-center gap-2">
                                <Building2 size={14} /> Department (Optional)
                            </label>
                            <select
                                name="department"
                                className="input-field appearance-none bg-surface"
                                onChange={handleChange}
                                defaultValue=""
                            >
                                <option value="" className="bg-surface text-text-muted">Open to All</option>
                                <option value="CSE" className="bg-surface text-text-main">CSE</option>
                                <option value="EEE" className="bg-surface text-text-main">EEE</option>
                                <option value="BBA" className="bg-surface text-text-main">BBA</option>
                            </select>
                        </div>
                    </div>

                    {/* Trophy / Prize (Optional) */}
                    <div className="border-t border-white/5 pt-6 space-y-4">
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <p className="text-sm font-bold text-text-main flex items-center gap-2">
                                    <Trophy size={16} className="text-yellow-400" /> Trophy / Prize (Optional)
                                </p>
                                <p className="text-xs text-text-muted mt-1">Add rewards like trophies or cash prizes for winners.</p>
                            </div>

                            <label className="inline-flex items-center gap-2 text-xs font-bold text-text-muted uppercase tracking-wider">
                                <input
                                    type="checkbox"
                                    checked={prizesEnabled}
                                    onChange={(e) => setPrizesEnabled(e.target.checked)}
                                />
                                Enable
                            </label>
                        </div>

                        {prizesEnabled && (
                            <div className="space-y-3">
                                {prizes.map((p, index) => (
                                    <div key={index} className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-surface/30 border border-white/10 rounded-2xl p-4">
                                        <div className="md:col-span-1 text-xs font-black text-text-muted uppercase tracking-wider flex items-center">
                                            #{p.rank}
                                        </div>
                                        <div className="md:col-span-3">
                                            <select
                                                className="input-field appearance-none bg-surface"
                                                value={p.type}
                                                onChange={(e) => handlePrizeChange(index, 'type', e.target.value)}
                                            >
                                                <option value="trophy" className="bg-surface text-text-main">Trophy</option>
                                                <option value="prize" className="bg-surface text-text-main">Prize</option>
                                            </select>
                                        </div>
                                        <div className="md:col-span-5">
                                            <input
                                                className="input-field"
                                                placeholder="Title (e.g., Champion Trophy / Cash Prize)"
                                                value={p.title}
                                                onChange={(e) => handlePrizeChange(index, 'title', e.target.value)}
                                            />
                                        </div>
                                        <div className="md:col-span-3 grid grid-cols-3 gap-2">
                                            <input
                                                className="input-field col-span-1"
                                                placeholder="Value"
                                                type="number"
                                                value={p.value}
                                                onChange={(e) => handlePrizeChange(index, 'value', e.target.value)}
                                            />
                                            <div className="col-span-2 flex items-center gap-2">
                                                <DollarSign size={16} className="text-text-muted" />
                                                <input
                                                    className="input-field"
                                                    placeholder="Currency (e.g., BDT)"
                                                    value={p.currency}
                                                    onChange={(e) => handlePrizeChange(index, 'currency', e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div className="md:col-span-12">
                                            <input
                                                className="input-field"
                                                placeholder="Description (optional)"
                                                value={p.description}
                                                onChange={(e) => handlePrizeChange(index, 'description', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Esports Game Name */}
                    {formData.tags === 'Esports' && (
                        <div className="animate-fade-in">
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                                <Target size={14} /> Game Name
                            </label>
                            <input
                                name="gameName"
                                type="text"
                                className="input-field"
                                placeholder="e.g., Valorant, League of Legends, CS2"
                                value={formData.gameName}
                                onChange={handleChange}
                                required
                            />
                        </div>
                    )}

                    {/* Platform & Language (Hidden for Tour to simplify, or kept optional) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Recommended Skill</label>
                            <select
                                name="skill_level"
                                className="input-field appearance-none bg-surface"
                                value={formData.skill_level}
                                onChange={handleChange}
                            >
                                <option value="" className="bg-surface text-text-muted">Any</option>
                                <option value="beginner" className="bg-surface text-text-main">Beginner</option>
                                <option value="intermediate" className="bg-surface text-text-main">Intermediate</option>
                                <option value="advanced" className="bg-surface text-text-main">Advanced</option>
                            </select>
                        </div>
                    </div>

                    <button type="submit" className={`w-full py-4 text-lg font-bold rounded-2xl flex items-center justify-center gap-2 transition-all transform hover:scale-[1.01] active:scale-[0.99] shadow-xl ${activityType === 'tour' ? 'bg-gradient-to-r from-secondary to-accent hover:shadow-secondary/30' : 'bg-gradient-to-r from-primary to-accent hover:shadow-primary/30'}`}>
                        <Sparkles size={20} /> {activityType === 'tour' ? 'Publish Tour Plan' : 'Create Activity'}
                    </button>
                </form>
            </div >
        </div >
    );
};

export default CreateActivity;
