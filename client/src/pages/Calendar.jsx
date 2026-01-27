import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Calendar as CalendarIcon, Clock, Plus, Trash2 } from 'lucide-react';
import API_BASE_URL from '../api/config';

const Calendar = () => {
    const [timetable, setTimetable] = useState([]);
    const [formData, setFormData] = useState({
        course_code: '',
        day_of_week: 'Monday',
        start_time: '',
        end_time: ''
    });
    const { user } = useAuth();

    const fetchTimetable = useCallback(async () => {
        try {
            const res = await axios.get(`${API_BASE_URL}/timetable`, {
                headers: {
                    Authorization: `Bearer ${localStorage.getItem('token')}`
                }
            });
            setTimetable(res.data);
        } catch (err) {
            console.error('Error fetching timetable', err);
        }
    }, []);

    useEffect(() => {
        if (!user) return;
        const kickoff = setTimeout(() => {
            fetchTimetable();
        }, 0);
        return () => clearTimeout(kickoff);
    }, [user, fetchTimetable]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!user) {
            alert('Please login to add classes');
            return;
        }
        try {
            await axios.post(`${API_BASE_URL}/timetable`, formData, {
                headers: {
                    Authorization: `Bearer ${localStorage.getItem('token')}`
                }
            });
            setFormData({ course_code: '', day_of_week: 'Monday', start_time: '', end_time: '' });
            fetchTimetable();
            alert('Class added successfully!');
        } catch (err) {
            alert('Error adding class: ' + (err.response?.data?.error || err.message));
        }
    };

    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    if (!user) {
        return (
            <div className="max-w-4xl mx-auto text-center py-12">
                <p className="text-text-muted">Please login to view your timetable</p>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto">
            <h1 className="text-3xl font-bold mb-8">My Weekly Timetable</h1>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Add Class Form */}
                <div className="md:col-span-1">
                    <div className="glass p-6 rounded-3xl sticky top-8">
                        <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                            <Plus size={20} className="text-primary" /> Add Class
                        </h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Course Code</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. CS101"
                                    className="input-field"
                                    value={formData.course_code}
                                    onChange={e => setFormData({ ...formData, course_code: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Day</label>
                                <select
                                    className="input-field bg-surface"
                                    value={formData.day_of_week}
                                    onChange={e => setFormData({ ...formData, day_of_week: e.target.value })}
                                >
                                    {days.map(day => <option key={day} value={day} className="bg-surface text-text-main">{day}</option>)}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Start</label>
                                    <input
                                        type="time"
                                        required
                                        className="input-field"
                                        value={formData.start_time}
                                        onChange={e => setFormData({ ...formData, start_time: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1">End</label>
                                    <input
                                        type="time"
                                        required
                                        className="input-field"
                                        value={formData.end_time}
                                        onChange={e => setFormData({ ...formData, end_time: e.target.value })}
                                    />
                                </div>
                            </div>
                            <button type="submit" className="w-full btn-primary mt-2">
                                Add to Schedule
                            </button>
                        </form>
                    </div>
                </div>

                {/* Timetable Display */}
                <div className="md:col-span-2 space-y-6">
                    {days.map(day => {
                        const classes = timetable.filter(t => t.day_of_week === day).sort((a, b) => a.start_time.localeCompare(b.start_time));
                        if (classes.length === 0) return null;

                        return (
                            <div key={day} className="glass rounded-3xl overflow-hidden">
                                <div className="bg-white/5 px-6 py-3 font-semibold text-secondary">
                                    {day}
                                </div>
                                <div className="divide-y divide-white/5">
                                    {classes.map(cls => (
                                        <div key={cls.id} className="p-4 flex justify-between items-center hover:bg-white/5 transition-colors">
                                            <div>
                                                <div className="font-bold text-lg">{cls.course_code}</div>
                                                <div className="text-sm text-text-muted flex items-center gap-2">
                                                    <Clock size={14} />
                                                    {cls.start_time} - {cls.end_time}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                    {timetable.length === 0 && (
                        <div className="glass rounded-3xl border border-white/10 text-center py-12 text-text-muted">
                            <CalendarIcon size={48} className="mx-auto mb-4 opacity-50 text-text-muted" />
                            <p>No classes added yet. Add your schedule to detect clashes!</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Calendar;
