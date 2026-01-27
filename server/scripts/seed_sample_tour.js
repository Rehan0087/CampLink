const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { resolveDbPath } = require('../src/config');

const dbPath = resolveDbPath();
console.log('Seeding Tour into:', dbPath);

const db = new sqlite3.Database(dbPath);

const sampleTour = {
    title: "Cox's Bazar & Saint Martin's Island Tour 2024",
    description: "## 🎯 Objective\nTo explore the longest sea beach in the world and the beautiful coral island.\n\n## 👥 Target Audience\nUniversity Students, Nature Lovers\n\n## 🗺️ Itinerary\n### Day 1\nNight Journey to Cox's Bazar by AC Bus.\n\n### Day 2\nCheck-in at Hotel. Beach activities. Sunset viewing.\n\n### Day 3\nCruise to Saint Martin's Island. Island exploration.\n\n## 💰 Estimated Budget\nTotal: 5000 BDT",
    location: "Cox's Bazar",
    start_time: "2024-02-14T22:00:00",
    end_time: "2024-02-18T06:00:00",
    capacity: 40,
    platform: "Offline",
    language: "Bangla",
    timezone: "Asia/Dhaka",
    skill_level: "beginner",
    department: "CSE",
    type: "tour",
    objective: "To explore the longest sea beach in the world and the beautiful coral island.",
    target_audience: "University Students, Nature Lovers",
    itinerary: JSON.stringify([
        { day: 1, activities: "Night Journey to Cox's Bazar by AC Bus." },
        { day: 2, activities: "Check-in at Hotel. Beach activities. Sunset viewing." },
        { day: 3, activities: "Cruise to Saint Martin's Island. Island exploration." },
        { day: 4, activities: "Return journey to campus." }
    ]),
    budget: JSON.stringify([
        { item: "Transport", cost: "2000" },
        { item: "Hotel", cost: "2000" },
        { item: "Food", cost: "1000" }
    ]),
    safety_measures: "First Aid kit available. Two faculty guides accompaniment.",
    outcomes: "Refreshment, Bonding, Cultural exchange.",
    transport_mode: "Bus",
    accommodation_details: "Standard Hotel - Sea View",
    game_name: null
};

db.serialize(() => {
    const sql = `
        INSERT INTO activities (
            title, description, location, start_time, end_time, 
            capacity, platform, language, timezone, skill_level, department,
            type, objective, target_audience, itinerary, budget, safety_measures, outcomes, transport_mode, accommodation_details, game_name, organizer_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const params = [
        sampleTour.title, sampleTour.description, sampleTour.location, sampleTour.start_time, sampleTour.end_time,
        sampleTour.capacity, sampleTour.platform, sampleTour.language, sampleTour.timezone, sampleTour.skill_level, sampleTour.department,
        sampleTour.type, sampleTour.objective, sampleTour.target_audience, sampleTour.itinerary, sampleTour.budget, sampleTour.safety_measures, sampleTour.outcomes, sampleTour.transport_mode, sampleTour.accommodation_details, sampleTour.game_name, 1 // Assuming user ID 1 exists
    ];

    db.run(sql, params, function (err) {
        if (err) {
            console.error('Error inserting tour:', err.message);
        } else {
            console.log(`Tour created with ID: ${this.lastID}`);
        }
    });
});

db.close();
