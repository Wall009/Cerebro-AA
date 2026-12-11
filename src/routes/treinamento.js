const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const db = require('../db');
const config = require('../config');
const { exigirLogin } = require('../auth');

router.use(exigirLogin);

// trilha só é visível se publicada e atribuída à função do colaborador (admin pode pré-visualizar qualquer uma)
async function trilhaAcessivel(usuario, trilhaId) {
  const adm = usuario.papel === 'admin';
  const { rows } = await db.query(
    `SELECT t.*, ft.obrigatoria, ft.prazo_dias FROM trilhas t
     LEFT JOIN colaboradores c ON c.id=$2
     LEFT JOIN funcao_trilhas ft ON ft.trilha_id=t.id AND ft.funcao_id=c.funcao_id
     WHERE t.id=$1 AND ($3 OR (t.status='publicada' AND ft.trilha_id IS NOT NULL))`, [trilhaId, usuario.id, adm]);
  return rows[0];
}
async function modulosComProgresso(trilhaId, colabId) {
  const { rows } = await db.query(
    `SELECT m.id,m.ordem,m.titulo,m.tipo,(p.modulo_id IS NOT NULL) concluido FROM modulos m
     LEFT JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=$2 WHERE m.trilha_id=$1 ORDER BY m.ordem`, [trilhaId, colabId]);
  let liberado = true;
  return rows.map((m) => { const r = { ...m, bloqueado: !liberado && !m.concluido }; if (!m.concluido) liberado = false; return r; });
}

router.get('/minhas-trilhas', async (req, res) => {
  const { rows } = await db.query(
    `SELECT t.id,t.titulo,t.descricao,ft.obrigatoria,ft.prazo_dias,
            (SELECT count(*)::int FROM modulos m WHERE m.trilha_id=t.id) total,
            (SELECT count(*)::int FROM modulos m JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=c.id WHERE m.trilha_id=t.id) concluidos
     FROM colaboradores c JOIN funcao_trilhas ft ON ft.funcao_id=c.funcao_id JOIN trilhas t ON t.id=ft.trilha_id
     WHERE c.id=$1 AND t.status='publicada' ORDER BY ft.obrigatoria DESC, t.titulo`, [req.usuario.id]);
  res.json(rows);
});

router.get('/trilhas/:id', async (req, res) => {
  const t = await trilhaAcessivel(req.usuario, req.params.id);
  if (!t) return res.status(404).json({ erro: 'Trilha não encontrada' });
  res.json({ id: t.id, titulo: t.titulo, descricao: t.descricao, nota_minima: t.nota_minima, tem_validade: t.tem_validade,
    validade_meses: t.validade_meses, modulos: await modulosComProgresso(t.id, req.usuario.id) });
});

router.get('/modulos/:id', async (req, res) => {
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!m || !(await trilhaAcessivel(req.usuario, m.trilha_id))) return res.status(404).json({ erro: 'Módulo não encontrado' });
  const lista = await modulosComProgresso(m.trilha_id, req.usuario.id);
  const eu = lista.find((x) => x.id === m.id);
  if (eu.bloqueado && req.usuario.papel !== 'admin') return res.status(403).json({ erro: 'Conclua o módulo anterior primeiro' });
  const i = lista.findIndex((x) => x.id === m.id);
  res.json({ id: m.id, trilha_id: m.trilha_id, ordem: m.ordem, titulo: m.titulo, tipo: m.tipo, conteudo: m.conteudo,
    anexo: m.anexo_arquivo ? { nome: m.anexo_nome, bytes: m.anexo_bytes } : null, concluido: eu.concluido,
    total: lista.length, proximo: lista[i + 1]?.id ?? null, anterior: lista[i - 1]?.id ?? null });
});

router.post('/modulos/:id/concluir', async (req, res) => {
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!m || !(await trilhaAcessivel(req.usuario, m.trilha_id))) return res.status(404).json({ erro: 'Módulo não encontrado' });
  const eu = (await modulosComProgresso(m.trilha_id, req.usuario.id)).find((x) => x.id === m.id);
  if (eu.bloqueado) return res.status(403).json({ erro: 'Conclua o módulo anterior primeiro' });
  await db.query('INSERT INTO progresso_modulos(colaborador_id,modulo_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.usuario.id, m.id]);
  res.json({ ok: true });
});

router.get('/modulos/:id/anexo', async (req, res) => {
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!m?.anexo_arquivo || !(await trilhaAcessivel(req.usuario, m.trilha_id))) return res.status(404).json({ erro: 'Arquivo não encontrado' });
  const arq = path.join(config.uploadDir(), m.anexo_arquivo);
  if (!fs.existsSync(arq)) return res.status(404).json({ erro: 'Arquivo não encontrado' });
  res.type('application/pdf').set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(m.anexo_nome)}`).sendFile(arq);
});

module.exports = router;
