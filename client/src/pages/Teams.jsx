import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Shuffle, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API_BASE_URL from '../api/config';
import Avatar from '../components/Avatar';

const skillBadge = (skill) => {
  const s = String(skill || 'intermediate').toLowerCase();
  if (s === 'advanced') return { label: 'Advanced', bg: 'rgba(167, 139, 250, 0.15)', color: 'var(--c-secondary)' };
  if (s === 'beginner') return { label: 'Beginner', bg: 'rgba(45, 212, 191, 0.12)', color: 'var(--c-primary)' };
  return { label: 'Intermediate', bg: 'rgba(245, 158, 11, 0.12)', color: 'var(--c-warning)' };
};

const computeSkillCounts = (members = []) => {
  const counts = { beginner: 0, intermediate: 0, advanced: 0 };
  members.forEach((m) => {
    const s = String(m.skill_level || 'intermediate').toLowerCase();
    if (s === 'beginner') counts.beginner += 1;
    else if (s === 'advanced') counts.advanced += 1;
    else counts.intermediate += 1;
  });
  return counts;
};

const Teams = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activity, setActivity] = useState(null);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState(null); // { user_id, team_id, name }
  const [actionBusy, setActionBusy] = useState(false);
  const [teamMode, setTeamMode] = useState('size'); // size | count
  const [teamSize, setTeamSize] = useState(3);
  const [teamCount, setTeamCount] = useState(2);

  const token = useMemo(() => localStorage.getItem('token'), []);
  const authHeaders = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : {}), [token]);
  const isOwner = Boolean(user && activity && (user.role === 'admin' || user.id === activity.organizer_id));

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [aRes, tRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/activities/${id}`),
        axios.get(`${API_BASE_URL}/activities/${id}/teams`)
      ]);
      setActivity(aRes.data);
      setTeams(Array.isArray(tRes.data) ? tRes.data : []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load teams');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const regenerate = async () => {
    if (!isOwner) return;
    setActionBusy(true);
    setError('');
    try {
      const payload = teamMode === 'count'
        ? { num_teams: Number(teamCount) || 2 }
        : { team_size: Number(teamSize) || 3 };
      await axios.post(`${API_BASE_URL}/activities/${id}/teams/generate`, payload, { headers: authHeaders });
      await fetchAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate teams');
    } finally {
      setActionBusy(false);
    }
  };

  const moveSelectedToTeam = async (toTeamId) => {
    if (!isOwner) return;
    if (!selected) return;
    if (Number(toTeamId) === Number(selected.team_id)) return;

    setActionBusy(true);
    setError('');
    try {
      await axios.post(
        `${API_BASE_URL}/activities/${id}/teams/move`,
        { user_id: selected.user_id, to_team_id: toTeamId },
        { headers: authHeaders }
      );
      setSelected(null);
      await fetchAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to move member');
    } finally {
      setActionBusy(false);
    }
  };

  const exportText = async () => {
    const lines = [];
    teams.forEach((t) => {
      lines.push(`${t.name}:`);
      (t.members || []).forEach((m) => {
        const skill = String(m.skill_level || 'intermediate');
        lines.push(`- ${m.name} (${skill})`);
      });
      lines.push('');
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // ignore clipboard failures
    }
  };

  if (loading) {
    return (
      <div className="page-container py-8" style={{ color: 'var(--txt-muted)' }}>
        Loading teams...
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-container py-8">
        <button onClick={() => navigate(-1)} className="mb-6 flex items-center gap-2" style={{ color: 'var(--txt-muted)' }}>
          <ArrowLeft size={18} /> Back
        </button>
        <div className="card" style={{ borderColor: 'rgba(239, 68, 68, 0.2)', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--c-danger)' }}>
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="page-container py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <button onClick={() => navigate(-1)} className="mb-3 flex items-center gap-2" style={{ color: 'var(--txt-muted)' }}>
            <ArrowLeft size={18} /> Back
          </button>
          <h1 className="page-title">Teams</h1>
          <p className="page-subtitle">
            {activity?.title ? `Activity: ${activity.title}` : `Activity #${id}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={exportText} disabled={teams.length === 0}>
            Copy
          </button>
          {isOwner && (
            <button type="button" className="btn-primary flex items-center gap-2" onClick={regenerate} disabled={actionBusy}>
              <Shuffle size={16} />
              {actionBusy ? 'Working…' : 'Regenerate'}
            </button>
          )}
        </div>
      </div>

      {isOwner && (
        <div className="card mb-6">
          <div className="flex flex-col md:flex-row md:items-end gap-3">
            <div className="flex-1">
              <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--txt-muted)' }}>
                Team generation
              </label>
              <div className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  className="input-field"
                  value={teamMode}
                  onChange={(e) => setTeamMode(e.target.value)}
                >
                  <option value="size">By team size</option>
                  <option value="count">By number of teams</option>
                </select>
                {teamMode === 'count' ? (
                  <input
                    className="input-field"
                    value={teamCount}
                    onChange={(e) => setTeamCount(e.target.value)}
                    placeholder="Teams"
                    inputMode="numeric"
                  />
                ) : (
                  <input
                    className="input-field"
                    value={teamSize}
                    onChange={(e) => setTeamSize(e.target.value)}
                    placeholder="Team size"
                    inputMode="numeric"
                  />
                )}
                <button className="btn-secondary" type="button" onClick={regenerate} disabled={actionBusy}>
                  Generate
                </button>
              </div>
              <p className="text-xs mt-3" style={{ color: 'var(--txt-muted)' }}>
                Generation uses skill level to balance teams (snake draft).
              </p>
            </div>

            <div className="min-w-[220px]">
              <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--txt-muted)' }}>
                Move members
              </label>
              <div className="mt-2 text-sm" style={{ color: 'var(--txt-primary)' }}>
                {selected ? (
                  <>
                    Selected: <span className="font-semibold">{selected.name}</span>
                    <button
                      type="button"
                      className="ml-3 text-xs underline"
                      onClick={() => setSelected(null)}
                      style={{ color: 'var(--txt-muted)' }}
                    >
                      Clear
                    </button>
                  </>
                ) : (
                  <span style={{ color: 'var(--txt-muted)' }}>Click a member, then click a team.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {teams.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <Users size={24} />
          </div>
          <p className="empty-state-title">No teams yet</p>
          <p className="empty-state-text">
            {isOwner ? 'Generate teams to see them here.' : 'The organizer has not generated teams yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {teams.map((t) => {
            const members = Array.isArray(t.members) ? t.members : [];
            const counts = computeSkillCounts(members);
            const isTarget = Boolean(selected && Number(selected.team_id) !== Number(t.id));

            return (
              <div
                key={t.id}
                className="card p-0 overflow-hidden"
                style={{
                  borderColor: isOwner && isTarget ? 'rgba(45, 212, 191, 0.35)' : undefined
                }}
              >
                <button
                  type="button"
                  onClick={() => (isOwner && selected ? moveSelectedToTeam(t.id) : null)}
                  className="w-full px-5 py-4 flex items-center justify-between"
                  style={{
                    background: 'var(--bg-elevated)',
                    borderBottom: '1px solid var(--border-subtle)',
                    cursor: isOwner && selected ? 'pointer' : 'default'
                  }}
                  title={isOwner && selected ? 'Move selected member to this team' : undefined}
                >
                  <div className="text-left">
                    <div className="font-black" style={{ color: 'var(--txt-primary)' }}>{t.name}</div>
                    <div className="text-xs mt-1" style={{ color: 'var(--txt-muted)' }}>
                      {members.length} members • B {counts.beginner} / I {counts.intermediate} / A {counts.advanced}
                    </div>
                  </div>
                  {isOwner && selected && (
                    <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--c-primary)' }}>
                      Click to move
                    </div>
                  )}
                </button>

                <div className="p-4 space-y-2">
                  {members.map((m) => {
                    const badge = skillBadge(m.skill_level);
                    const active = selected && Number(selected.user_id) === Number(m.user_id);
                    return (
                      <button
                        key={`${t.id}-${m.user_id}`}
                        type="button"
                        className="w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors"
                        onClick={() => (isOwner ? setSelected({ user_id: m.user_id, team_id: t.id, name: m.name }) : null)}
                        style={{
                          background: active ? 'rgba(45, 212, 191, 0.10)' : 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                          cursor: isOwner ? 'pointer' : 'default'
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar size="sm" src={m.avatar_url} name={m.name} fallback="initial" />
                          <div className="min-w-0 text-left">
                            <div className="text-sm font-semibold truncate" style={{ color: 'var(--txt-primary)' }}>
                              {m.name}
                              {m.role === 'Leader' ? <span className="ml-2 text-xs" style={{ color: 'var(--txt-muted)' }}>(Leader)</span> : null}
                            </div>
                            <div className="text-xs truncate" style={{ color: 'var(--txt-muted)' }}>
                              {m.email}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold px-2 py-1 rounded-full whitespace-nowrap" style={{ background: badge.bg, color: badge.color }}>
                          {badge.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Teams;

