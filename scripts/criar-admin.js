// Uso: ADMIN_NOME=... ADMIN_CPF=... ADMIN_WHATSAPP=... node scripts/criar-admin.js  → imprime o link de primeiro acesso
const db = require('../src/db');
const migrate = require('../src/migrate');
const { criar, validar } = require('../src/colaboradores');
(async () => {
  await migrate();
  const d = { nome: process.env.ADMIN_NOME, cpf: process.env.ADMIN_CPF, whatsapp: process.env.ADMIN_WHATSAPP,
    email: process.env.ADMIN_EMAIL, area: 'TI', funcao: 'Analista de TI' };
  const erros = validar(d); if (erros.length) throw new Error(erros.join('; '));
  const c = await db.pool.connect();
  try { await c.query('BEGIN'); const r = await criar(c, d, 'admin'); await c.query('COMMIT'); console.log('Admin criado. Link de primeiro acesso:\n' + r.link); }
  catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
