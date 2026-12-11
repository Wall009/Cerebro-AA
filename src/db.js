const { Pool } = require('pg');
const config = require('./config');
let pool;
module.exports = {
  get pool() { return (pool ??= new Pool({ connectionString: config.databaseUrl() })); },
  query: (...a) => module.exports.pool.query(...a),
  async close() { if (pool) { await pool.end(); pool = undefined; } },
};
