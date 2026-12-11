const fs = require('fs');
const path = require('path');
const db = require('./db');
async function migrate() {
  await db.query('CREATE TABLE IF NOT EXISTS _migracoes (nome TEXT PRIMARY KEY, aplicada_em TIMESTAMPTZ DEFAULT now())');
  const dir = path.join(__dirname, '..', 'db');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    const { rowCount } = await db.query('SELECT 1 FROM _migracoes WHERE nome=$1', [f]);
    if (rowCount) continue;
    const c = await db.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await c.query('INSERT INTO _migracoes(nome) VALUES ($1)', [f]);
      await c.query('COMMIT');
      console.log('Migração aplicada:', f);
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
}
module.exports = migrate;
