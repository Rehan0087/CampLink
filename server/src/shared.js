const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SKILL_ORDER = { beginner: 0, intermediate: 1, advanced: 2 };

const safeTimeZone = (timeZone) => {
  if (!timeZone || typeof timeZone !== 'string') return 'UTC';
  try {
    // Throws RangeError for invalid IANA time zones
    Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return 'UTC';
  }
};

const normalizeSkillLevel = (skillLevel) => {
  if (!skillLevel || typeof skillLevel !== 'string') return null;
  const normalized = skillLevel.trim().toLowerCase();
  return SKILL_ORDER[normalized] !== undefined ? normalized : null;
};

const parseTagList = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);

  const str = String(value).trim();
  if (!str) return [];

  try {
    const parsed = JSON.parse(str);
    if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
  } catch {
    /* ignore */
  }

  return str
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

const toKeySet = (arr) => new Set(arr.map((s) => String(s).trim().toLowerCase()).filter(Boolean));

const computeJaccard = (a, b) => {
  const setA = toKeySet(a);
  const setB = toKeySet(b);
  if (setA.size === 0 && setB.size === 0) return 0;
  let intersection = 0;
  for (const v of setA) if (setB.has(v)) intersection++;
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

const computeSkillMatchScore = (userSkill, targetSkill) => {
  const u = normalizeSkillLevel(userSkill);
  const t = normalizeSkillLevel(targetSkill);
  if (!u || !t) return 0;
  const diff = Math.abs(SKILL_ORDER[u] - SKILL_ORDER[t]);
  if (diff === 0) return 1.5;
  if (diff === 1) return 0.75;
  return -0.5;
};

const userInterestsCsvSql = (userAlias) => `
    (SELECT group_concat(i.name, ',')
     FROM user_interests ui
     JOIN interests i ON i.id = ui.interest_id
     WHERE ui.user_id = ${userAlias}.id)
`;

const activityTagsCsvSql = (activityAlias) => `
    (SELECT group_concat(t.name, ',')
     FROM activity_tags at
     JOIN tags t ON t.id = at.tag_id
     WHERE at.activity_id = ${activityAlias}.id)
`;

const normalizeMultiValueList = (value) => {
  const raw = parseTagList(value);
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const name = String(item).trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
};

const listForResponse = (value) => normalizeMultiValueList(value);

module.exports = {
  DAYS,
  SKILL_ORDER,
  activityTagsCsvSql,
  computeJaccard,
  computeSkillMatchScore,
  listForResponse,
  normalizeMultiValueList,
  normalizeSkillLevel,
  parseTagList,
  safeTimeZone,
  toKeySet,
  userInterestsCsvSql
};

