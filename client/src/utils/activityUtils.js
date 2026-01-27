
import { Trophy, BookOpen, Music2, Palette, Cpu, Gamepad2, PartyPopper, Calendar } from 'lucide-react';

export const hexToRgba = (hex, alpha) => {
    const cleaned = String(hex || '').replace('#', '');
    if (cleaned.length !== 6) return `rgba(148, 163, 184, ${alpha})`;
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const normalizeTags = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
    return String(value).split(',').map((s) => s.trim()).filter(Boolean);
};

export const getCategoryKeyFromText = (text) => {
    const lower = String(text || '').toLowerCase();
    if (lower.includes('sport')) return 'sports';
    if (lower.includes('study') || lower.includes('academic') || lower.includes('class') || lower.includes('course')) return 'study';
    if (lower.includes('music') || lower.includes('band') || lower.includes('choir') || lower.includes('concert')) return 'music';
    if (lower.includes('art') || lower.includes('painting') || lower.includes('drawing') || lower.includes('design')) return 'art';
    if (lower.includes('tech') || lower.includes('technology') || lower.includes('coding') || lower.includes('programming')) return 'tech';
    if (lower.includes('gaming') || lower.includes('game') || lower.includes('esports')) return 'gaming';
    if (lower.includes('social') || lower.includes('event') || lower.includes('meetup') || lower.includes('hangout')) return 'social';
    return 'default';
};

export const getCategoryVisual = (activity) => {
    const tags = normalizeTags(activity?.tags);
    const title = String(activity?.title || '');
    const description = String(activity?.description || '');
    const key = getCategoryKeyFromText(`${tags.join(' ')} ${title} ${description}`);

    const visuals = {
        sports: { label: 'Sports', color: '#22C55E', Icon: Trophy },
        study: { label: 'Study Groups', color: '#3B82F6', Icon: BookOpen },
        music: { label: 'Music', color: '#A855F7', Icon: Music2 },
        art: { label: 'Art', color: '#EC4899', Icon: Palette },
        tech: { label: 'Technology', color: '#06B6D4', Icon: Cpu },
        gaming: { label: 'Gaming', color: '#F59E0B', Icon: Gamepad2 },
        social: { label: 'Social Events', color: '#8B5CF6', Icon: PartyPopper },
        default: { label: 'Activity', color: '#94A3B8', Icon: Calendar },
    };

    const base = visuals[key] || visuals.default;
    return {
        ...base,
        gradient: `linear-gradient(135deg, ${hexToRgba(base.color, 0.20)} 0%, ${hexToRgba(base.color, 0.08)} 100%)`,
    };
};

export const getCategoryDot = (tags) => {
    const tagArr = normalizeTags(tags);
    const lower = tagArr.join(' ').toLowerCase();
    if (lower.includes('sport')) return 'dot-sports';
    if (lower.includes('study')) return 'dot-study';
    if (lower.includes('music')) return 'dot-music';
    if (lower.includes('art')) return 'dot-art';
    if (lower.includes('tech')) return 'dot-tech';
    if (lower.includes('gaming')) return 'dot-gaming';
    if (lower.includes('social')) return 'dot-social';
    return 'dot-default';
};
