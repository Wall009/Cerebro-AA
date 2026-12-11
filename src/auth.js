const jwt = require('jsonwebtoken');
const config = require('./config');
const db = require('./db');

const COOKIE = 'cerebro_sessao';
function emitirSessao(res, colab) {
  const t = jwt.sign({ sub: colab.id, papel: colab.papel }, config.jwtSecret(), { expiresIn: '8h' });
  res.cookie(COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure(), maxAge: 8 * 3600 * 1000 });
}
async function exigirLogin(req, res, next) {
  try {
    const p = jwt.verify(req.cookies?.[COOKIE] || '', config.jwtSecret());
    const { rows } = await db.query('SELECT id,nome,papel,ativo FROM colaboradores WHERE id=$1', [p.sub]);
    if (!rows[0] || !rows[0].ativo) return res.status(401).json({ erro: 'Sessão inválida' });
    req.usuario = rows[0];
    next();
  } catch { res.status(401).json({ erro: 'Faça login' }); }
}
const exigirPapel = (...papeis) => (req, res, next) =>
  papeis.includes(req.usuario.papel) ? next() : res.status(403).json({ erro: 'Sem permissão' });

module.exports = { COOKIE, emitirSessao, exigirLogin, exigirPapel };
