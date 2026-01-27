const path = require('path');
const serverRoot = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

process.env.SEED_ONLY = 'true';
process.env.SEED_IF_EMPTY = process.env.SEED_IF_EMPTY || 'true';
process.env.FORCE_SEED = process.env.FORCE_SEED || 'true';

const { init } = require('./init');

init();
