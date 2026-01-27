const path = require('path');
const serverRoot = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { db, dbGet, dbAll, dbRun } = require('../src/db');
const { setUserInterests } = require('../src/services/lookups');

async function testInterests() {
    try {
        console.log('Starting Interest Test...');

        // 1. Create a dummy user if not exists (or use ID 1 if it exists)
        let user = await dbGet('SELECT * FROM users LIMIT 1');
        if (!user) {
            await dbRun(`INSERT INTO users (name, email, password) VALUES ('Test User', 'test@test.com', 'hashed')`);
            user = await dbGet('SELECT * FROM users WHERE email = ?', ['test@test.com']);
        }
        const userId = user.id;
        console.log(`Using User ID: ${userId}`);

        // 2. Clear existing interests for this user
        await dbRun('DELETE FROM user_interests WHERE user_id = ?', [userId]);
        console.log('Cleared existing interests.');

        // 3. Set new interests
        const newInterests = ['Coding', 'Music', 'Hiking'];
        console.log(`Setting interests: ${JSON.stringify(newInterests)}`);
        await setUserInterests(userId, newInterests);

        // 4. Verify
        const savedInterests = await dbAll(`
            SELECT i.name 
            FROM user_interests ui 
            JOIN interests i ON i.id = ui.interest_id 
            WHERE ui.user_id = ?`, [userId]);

        console.log('Saved Interests:', savedInterests.map(r => r.name));

        const savedNames = savedInterests.map(r => r.name).sort();
        const inputNames = newInterests.sort();

        // 5. Check if they match matched (case-insensitive check usually, but here we expect exact recall if inserted new)
        // Note: IF 'Coding' already existed as 'coding', it might return 'coding'.
        // So we should normalize to lower case for comparison.

        const savedLower = savedNames.map(s => s.toLowerCase());
        const inputLower = inputNames.map(s => s.toLowerCase());

        const match = JSON.stringify(savedLower) === JSON.stringify(inputLower);
        console.log(`Match success: ${match}`);

        if (!match) {
            console.error('Interests mismatch!');
        }

        // 6. Update interests (remove one, add one)
        const updateInterests = ['Coding', 'Gaming']; // Removed Music, Hiking. Added Gaming.
        console.log(`Updating interests: ${JSON.stringify(updateInterests)}`);
        await setUserInterests(userId, updateInterests);

        const updatedSaved = await dbAll(`
            SELECT i.name 
            FROM user_interests ui 
            JOIN interests i ON i.id = ui.interest_id 
            WHERE ui.user_id = ?`, [userId]);
        console.log('Updated Saved Interests:', updatedSaved.map(r => r.name));

    } catch (err) {
        console.error('Test Failed:', err);
    } finally {
        // Clean up? maybe not if we want to inspect
        // db.close(); // db.js uses a singleton that might not close easily, but process exit will handle it
    }
}

testInterests();
