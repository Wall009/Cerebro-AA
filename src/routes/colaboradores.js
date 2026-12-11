const router = require('express').Router();
const db = require('../db');
const { exigirLogin, exigirPapel } = require('../auth');
const { validar, criar, gerarToken, linkPrimeiroAcesso, notificarN8n } = require('../colaboradores');
const { decifrarCpf, mascararCpf } = require('../cpf');

router.use(exigirLogin, exigirPapel('rh', 'admin'));

router.post('/', async (req, res) => {
  const d = req.body || {};
  const erros = validar(d);
  if (erros.length) return res.status(400).json({ erro: erros.join('; ') });
  const c = await db.pool.connect();
  try {
    await c.query('BEGIN');
    const novo = await criar(c, d);
    await c.query('COMMIT');
    const enviado = await notificarN8n('colaborador_criado', { nome: d.nome, whatsapp: d.whatsapp, link: novo.link });
    res.status(201).json({ id: novo.id, link: novo.link, whatsapp_enviado: enviado });
  } catch (e) {
    await c.query('ROLLBACK');
    if (e.code === '23505') return res.status(409).json({ erro: 'Já existe colaborador com este CPF' });
    throw e;
  } finally { c.release(); }
});

router.get('/', async (req, res) => {
  const { rows } = await db.query(
    `SELECT c.id,c.nome,c.cpf_cifrado,c.whatsapp,c.email,c.ativo,c.papel,c.senha_hash IS NOT NULL AS acesso_criado,
            a.nome area, f.nome funcao
     FROM colaboradores c LEFT JOIN funcoes f ON f.id=c.funcao_id LEFT JOIN areas a ON a.id=f.area_id ORDER BY c.nome`);
  res.json(rows.map(({ cpf_cifrado, ...r }) => ({ ...r, cpf: mascararCpf(decifrarCpf(cpf_cifrado)) })));
});

router.post('/:id/reenviar-link', async (req, res) => {
  const { rows } = await db.query('SELECT id,nome,whatsapp FROM colaboradores WHERE id=$1 AND ativo', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ erro: 'Colaborador não encontrado' });
  const link = linkPrimeiroAcesso(await gerarToken(db, rows[0].id));
  const enviado = await notificarN8n('reenviar_link', { nome: rows[0].nome, whatsapp: rows[0].whatsapp, link });
  res.json({ link, whatsapp_enviado: enviado });
});

router.patch('/:id/desativar', async (req, res) => {
  const r = await db.query('UPDATE colaboradores SET ativo=FALSE WHERE id=$1 AND papel<>$2', [req.params.id, 'admin']);
  r.rowCount ? res.json({ ok: true }) : res.status(404).json({ erro: 'Colaborador não encontrado' });
});

module.exports = router;
