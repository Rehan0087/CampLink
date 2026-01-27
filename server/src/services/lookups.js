const { dbAllL, dbRunL } = require('../db');
const { normalizeMultiValueList } = require('../shared');

const ensureLookupIds = async (table, names) => {
  if (table !== 'interests' && table !== 'tags') throw new Error('Unsupported lookup table');
  if (!Array.isArray(names) || names.length === 0) return [];

  console.log(`[LOOKUP] ensureLookupIds for ${table}:`, names);

  for (const name of names) {
    await dbRunL('services.lookups.ensureLookupIds.insertName', `INSERT OR IGNORE INTO ${table} (name) VALUES (?)`, [
      name
    ]);
  }

  const placeholders = names.map(() => '?').join(', ');
  const rows = await dbAllL(
    'services.lookups.ensureLookupIds.selectByNames',
    `SELECT id, name FROM ${table} WHERE name IN (${placeholders})`,
    names
  );

  console.log(`[LOOKUP] DB returned rows for ${table}:`, rows);

  const byKey = new Map(rows.map((r) => [String(r.name).trim().toLowerCase(), r.id]));
  const result = names.map((n) => byKey.get(String(n).trim().toLowerCase())).filter((id) => id !== undefined);

  console.log(`[LOOKUP] Mapped IDs for ${table}:`, result);

  // Critical check: if we have names but no IDs, something is wrong
  if (names.length > 0 && result.length === 0) {
    console.warn(`[LOOKUP WARNING] Input names ${JSON.stringify(names)} resulted in NO IDs!`);
  } else if (names.length !== result.length) {
    console.warn(`[LOOKUP WARNING] Mismatch in counts: Input ${names.length} vs Output ${result.length}. Missing some IDs?`);
  }

  return result;
};

const setUserInterests = async (userId, value) => {
  const names = normalizeMultiValueList(value);
  console.log(`[SET INTERESTS] User ${userId} setting interests:`, names);

  await dbRunL('services.lookups.setUserInterests.clear', `DELETE FROM user_interests WHERE user_id = ?`, [userId]);
  if (names.length === 0) {
    console.log(`[SET INTERESTS] Cleared interests for user ${userId}`);
    return;
  }

  const ids = await ensureLookupIds('interests', names);
  if (ids.length === 0) {
    console.error(`[SET INTERESTS ERROR] Could not resolve any IDs for interests: ${names}`);
    return;
  }
  for (const interestId of ids) {
    await dbRunL(
      'services.lookups.setUserInterests.insertRelation',
      `INSERT OR IGNORE INTO user_interests (user_id, interest_id) VALUES (?, ?)`,
      [userId, interestId]
    );
  }
  console.log(`[SET INTERESTS] User ${userId} inserted ${ids.length} interest relationships.`);
};

const setActivityTags = async (activityId, value) => {
  const names = normalizeMultiValueList(value);
  await dbRunL('services.lookups.setActivityTags.clear', `DELETE FROM activity_tags WHERE activity_id = ?`, [activityId]);
  if (names.length === 0) return;
  const ids = await ensureLookupIds('tags', names);
  for (const tagId of ids) {
    await dbRunL(
      'services.lookups.setActivityTags.insertRelation',
      `INSERT OR IGNORE INTO activity_tags (activity_id, tag_id) VALUES (?, ?)`,
      [activityId, tagId]
    );
  }
};

module.exports = {
  ensureLookupIds,
  setActivityTags,
  setUserInterests
};
