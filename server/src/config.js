const fs = require('fs');
const path = require('path');

const SERVER_ROOT = path.resolve(__dirname, '..');

const resolveDbPath = () => {
  const configured = process.env.DB_PATH;
  if (configured) {
    if (path.isAbsolute(configured)) return configured;
    return path.resolve(SERVER_ROOT, configured);
  }

  const legacyRelative = 'database/groupfinder.db';
  const defaultRelative = 'database/data/groupfinder.db';

  const legacyCandidate = path.resolve(SERVER_ROOT, legacyRelative);
  const chosen = fs.existsSync(legacyCandidate) ? legacyRelative : defaultRelative;

  return path.resolve(SERVER_ROOT, chosen);
};

const PORT = process.env.PORT || 3000;
const SECRET_KEY = process.env.SECRET_KEY || 'super_secret_key_demo_only';

module.exports = {
  PORT,
  SECRET_KEY,
  SERVER_ROOT,
  resolveDbPath
};
