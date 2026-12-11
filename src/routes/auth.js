const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const { hashCpf, validarCpf } = require('../cpf');
const { sha } = require('../colaboradores');
const { COOKIE, emitirSessao, exigirLogin } = require('../auth');

const limite = rateLimit({ windowMs: 15 * 60 * 1000, limit: process.env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true, legacyHeaders: false, message: { erro: 'Muitas tentativas. Aguarde alguns minutos.' } });
const senhaForte = (s) => typeof s === 'string' && s.length >= 8 && /[A-Za-z]/.test(s) && /\d/.test(s);
const GENERICO = { erro: 'CPF ou senha incorretos' };
const MAX_FALHAS = 5;

router.post('/login', limite, async (req, res) => {
  const { cpf, senha } = req.body || {};
  if (!validarCpf(cpf) || typeof senha !== 'string') return res.status(401).json(GENERICO);
  const { rows } = await db.query('SELECT * FROM colaboradores WHERE cpf_hash=$1', [hashCpf(cpf)]);
  const c = rows[0];
  if (!c || !c.ativo || !c.senha_hash) { await bcrypt.compare(senha, '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv'); return res.status(401).json(GENERICO); }
  if (c.bloqueado_ate && c.bloqueado_ate > new Date()) return res.status(429).json({ erro: 'Conta bloqueada temporariamente. Tente em 15 minutos.' });
  if (!(await bcrypt.compare(senha, c.senha_hash))) {
    const falhas = c.tentativas_falhas + 1;
    await db.query('UPDATE colaboradores SET tentativas_falhas=$2, bloqueado_ate=$3 WHERE id=$1',
      [c.id, falhas >= MAX_FALHAS ? 0 : falhas, falhas >= MAX_FALHAS ? new Date(Date.now() + 15 * 60 * 1000) : null]);
    return res.status(401).json(GENERICO);
  }
  await db.query('UPDATE colaboradores SET tentativas_falhas=0, bloqueado_ate=NULL WHERE id=$1', [c.id]);
  emitirSessao(res, c);
  res.json({ id: c.id, nome: c.nome, papel: c.papel });
});

router.post('/logout', (req, res) => { res.clearCookie(COOKIE); res.json({ ok: true }); });

router.get('/me', exigirLogin, (req, res) => res.json(req.usuario));

async function tokenValido(token) {
  if (typeof token !== 'string' || token.length < 20) return null;
  const { rows } = await db.query(
    `SELECT t.id tid, c.id, c.nome FROM primeiro_acesso_tokens t JOIN colaboradores c ON c.id=t.colaborador_id
     WHERE t.token_hash=$1 AND t.usado_em IS NULL AND t.expira_em > now() AND c.ativo`, [sha(token)]);
  return rows[0] || null;
}
router.get('/primeiro-acesso/:token', async (req, res) => {
  const t = await tokenValido(req.params.token);
  t ? res.json({ nome: t.nome }) : res.status(404).json({ erro: 'Link inválido ou expirado. Peça um novo ao RH.' });
});
router.post('/primeiro-acesso', limite, async (req, res) => {
  const { token, senha } = req.body || {};
  if (!senhaForte(senha)) return res.status(400).json({ erro: 'A senha precisa ter 8+ caracteres, com letras e números.' });
  const t = await tokenValido(token);
  if (!t) return res.status(404).json({ erro: 'Link inválido ou expirado. Peça um novo ao RH.' });
  const hash = await bcrypt.hash(senha, 12);
  await db.query('UPDATE colaboradores SET senha_hash=$2, tentativas_falhas=0, bloqueado_ate=NULL WHERE id=$1', [t.id, hash]);
  await db.query('UPDATE primeiro_acesso_tokens SET usado_em=now() WHERE id=$1', [t.tid]);
  res.json({ ok: true });
});

module.exports = router;
module.exports.senhaForte = senhaForte;
