const path = require('path');
const serverRoot = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { db, dbGet, dbAll, dbRun } = require('../src/db');
const { setUserInterests, setActivityTags } = require('../src/services/lookups');
// We will test the logic by invoking the SQL queries directly or simulating the route logic.
// Simulating via SQL is best to verify valid DB state logic.

async function testRecommendations() {
    try {
        console.log('Starting Recommendation Test...');

        // 1. Setup User (ID 1)
        const userId = 1;
        await setUserInterests(userId, ['TestInterest']);
        console.log('Set User Interest: TestInterest');

        // 2. Setup Activity with matching tag
        const start = new Date(Date.now() + 86400000).toISOString(); // Tomorrow
        const end = new Date(Date.now() + 90000000).toISOString();

        const activityRes = await dbRun(
            `INSERT INTO activities (title, description, start_time, end_time, capacity, organizer_id) 
             VALUES (?, ?, ?, ?, ?, ?)`,
            ['Test Activity', 'Desc', start, end, 10, userId]
        );
        const activityId = activityRes.lastID;
        console.log(`Created Activity ${activityId}`);

        await setActivityTags(activityId, ['TestInterest', 'Other']);
        console.log('Set Activity Tags: TestInterest, Other');

        // 3. Verify Recommendation Logic (Mirroring recommendations.js)
        const nowIso = new Date().toISOString();
        const user = await dbGet(`SELECT u.id FROM users u WHERE u.id = ?`, [userId]);

        // Hardcoded query from recommendations.js (simplified for test)
        // We know 'TestInterest' -> lower 'testinterest'
        const userTagList = ['testinterest'];
        const placeholders = userTagList.map(() => '?').join(', ');

        console.log('Querying for recommendations...');
        const sql = `
            SELECT a.id, a.title
            FROM activities a
            WHERE a.end_time >= ? AND a.cancelled_at IS NULL
              AND EXISTS (
                SELECT 1
                FROM activity_tags at
                JOIN tags t ON t.id = at.tag_id
                WHERE at.activity_id = a.id
                  AND LOWER(t.name) IN (${placeholders})
              )
        `;

        const recs = await dbAll(sql, [nowIso, ...userTagList]);
        console.log('Found Recommendations:', recs);

        const found = recs.some(a => a.id === activityId);
        console.log(`Test Passed: ${found}`);

        if (!found) {
            console.error('FAILED: Created activity was not found in recommendations.');
        }

        // Cleanup
        await dbRun('DELETE FROM activities WHERE id = ?', [activityId]);
        await dbRun('DELETE FROM activity_tags WHERE activity_id = ?', [activityId]);

    } catch (err) {
        console.error('Test Failed:', err);
    }
}

testRecommendations();
