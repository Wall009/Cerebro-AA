const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const db = require('../db');
const config = require('../config');
const { exigirLogin } = require('../auth');
const { emitirPendentes } = require('../certificados');

router.use(exigirLogin);

// trilha só é visível se publicada e atribuída à função do colaborador (admin pode pré-visualizar qualquer uma)
async function trilhaAcessivel(usuario, trilhaId) {
  const adm = usuario.papel === 'admin';
  const { rows } = await db.query(
    `SELECT t.*, COALESCE(ct.obrigatoria, ft.obrigatoria) obrigatoria, COALESCE(ct.prazo_dias, ft.prazo_dias) prazo_dias FROM trilhas t
     LEFT JOIN colaboradores c ON c.id=$2
     LEFT JOIN funcao_trilhas ft ON ft.trilha_id=t.id AND ft.funcao_id=c.funcao_id
     LEFT JOIN colaborador_trilhas ct ON ct.trilha_id=t.id AND ct.colaborador_id=c.id
     WHERE t.id=$1 AND ($3 OR (t.status='publicada' AND (ft.trilha_id IS NOT NULL OR ct.trilha_id IS NOT NULL)))`, [trilhaId, usuario.id, adm]);
  return rows[0];
}
async function modulosComProgresso(trilhaId, colabId) {
  const { rows } = await db.query(
    `SELECT m.id,m.ordem,m.titulo,m.tipo,jsonb_array_length(m.quiz) perguntas,(p.modulo_id IS NOT NULL) concluido FROM modulos m
     LEFT JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=$2 WHERE m.trilha_id=$1 ORDER BY m.ordem`, [trilhaId, colabId]);
  let liberado = true;
  return rows.map((m) => { const r = { ...m, bloqueado: !liberado && !m.concluido }; if (!m.concluido) liberado = false; return r; });
}

router.get('/minhas-trilhas', async (req, res) => {
  const { rows } = await db.query(
    `SELECT t.id,t.titulo,t.descricao,COALESCE(ct.obrigatoria, ft.obrigatoria) obrigatoria,COALESCE(ct.prazo_dias, ft.prazo_dias) prazo_dias,
            (SELECT m.id FROM modulos m WHERE m.trilha_id=t.id AND NOT EXISTS (SELECT 1 FROM progresso_modulos p WHERE p.modulo_id=m.id AND p.colaborador_id=c.id) ORDER BY m.ordem LIMIT 1) proximo_id,
            (SELECT m.titulo FROM modulos m WHERE m.trilha_id=t.id AND NOT EXISTS (SELECT 1 FROM progresso_modulos p WHERE p.modulo_id=m.id AND p.colaborador_id=c.id) ORDER BY m.ordem LIMIT 1) proximo_titulo,
            (SELECT m.ordem FROM modulos m WHERE m.trilha_id=t.id AND NOT EXISTS (SELECT 1 FROM progresso_modulos p WHERE p.modulo_id=m.id AND p.colaborador_id=c.id) ORDER BY m.ordem LIMIT 1) proximo_ordem,
            (SELECT count(*)::int FROM modulos m WHERE m.trilha_id=t.id) total,
            (SELECT count(*)::int FROM modulos m JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=c.id WHERE m.trilha_id=t.id) concluidos
     FROM colaboradores c CROSS JOIN trilhas t
     LEFT JOIN funcao_trilhas ft ON ft.funcao_id=c.funcao_id AND ft.trilha_id=t.id
     LEFT JOIN colaborador_trilhas ct ON ct.colaborador_id=c.id AND ct.trilha_id=t.id
     WHERE c.id=$1 AND t.status='publicada' AND (ft.trilha_id IS NOT NULL OR ct.trilha_id IS NOT NULL)
     ORDER BY COALESCE(ct.obrigatoria, ft.obrigatoria) DESC, t.titulo`, [req.usuario.id]);
  res.json(rows);
});

router.get('/trilhas/:id', async (req, res) => {
  const t = await trilhaAcessivel(req.usuario, req.params.id);
  if (!t) return res.status(404).json({ erro: 'Trilha não encontrada' });
  res.json({ id: t.id, titulo: t.titulo, descricao: t.descricao, nota_minima: t.nota_minima, tem_validade: t.tem_validade,
    validade_meses: t.validade_meses, modulos: await modulosComProgresso(t.id, req.usuario.id) });
});

// ---- Minha estante: busca nos capítulos já concluídos
router.get('/estante', async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const trilha = parseInt(req.query.trilha, 10) || null;
  const base = `FROM modulos m JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=$1
    JOIN trilhas t ON t.id=m.trilha_id AND t.status='publicada'
    JOIN colaboradores c ON c.id=$1
    LEFT JOIN funcao_trilhas ft ON ft.trilha_id=t.id AND ft.funcao_id=c.funcao_id
    LEFT JOIN colaborador_trilhas ct ON ct.trilha_id=t.id AND ct.colaborador_id=c.id
    WHERE (ft.trilha_id IS NOT NULL OR ct.trilha_id IS NOT NULL)`;
  const trilhas = (await db.query(`SELECT DISTINCT t.id,t.titulo ${base} ORDER BY t.titulo`, [req.usuario.id])).rows;
  if (q.length < 2) return res.json({ q, trilhas, resultados: [] });
  const like = '%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
  const { rows } = await db.query(
    `SELECT m.id,m.ordem,m.titulo,t.id trilha_id,t.titulo trilha_titulo,m.conteudo ${base}
     AND (m.titulo ILIKE $2 OR m.conteudo ILIKE $2) AND ($3::int IS NULL OR t.id=$3) ORDER BY (m.titulo ILIKE $2) DESC, t.titulo, m.ordem LIMIT 30`,
    [req.usuario.id, like, trilha]);
  const resultados = rows.map((r) => {
    const txt = String(r.conteudo || '').replace(/\s+/g, ' ');
    const i = txt.toLowerCase().indexOf(q.toLowerCase());
    let trecho = '';
    if (i >= 0) { const a = Math.max(0, i - 70); trecho = (a > 0 ? '…' : '') + txt.slice(a, i + q.length + 150) + (i + q.length + 150 < txt.length ? '…' : ''); }
    else trecho = txt.slice(0, 160) + (txt.length > 160 ? '…' : '');
    return { id: r.id, ordem: r.ordem, titulo: r.titulo, trilha_id: r.trilha_id, trilha_titulo: r.trilha_titulo, trecho };
  });
  res.json({ q, trilhas, resultados });
});

router.get('/modulos/:id', async (req, res) => {
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!m || !(await trilhaAcessivel(req.usuario, m.trilha_id))) return res.status(404).json({ erro: 'Módulo não encontrado' });
  const lista = await modulosComProgresso(m.trilha_id, req.usuario.id);
  const eu = lista.find((x) => x.id === m.id);
  if (eu.bloqueado && req.usuario.papel !== 'admin') return res.status(403).json({ erro: 'Conclua o módulo anterior primeiro' });
  const i = lista.findIndex((x) => x.id === m.id);
  res.json({ id: m.id, trilha_id: m.trilha_id, ordem: m.ordem, titulo: m.titulo, tipo: m.tipo, conteudo: m.conteudo,
    anexo: m.anexo_arquivo ? { nome: m.anexo_nome, bytes: m.anexo_bytes } : null, concluido: eu.concluido, perguntas: eu.perguntas,
    total: lista.length, proximo: lista[i + 1]?.id ?? null, anterior: lista[i - 1]?.id ?? null });
});

router.post('/modulos/:id/concluir', async (req, res) => {
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!m || !(await trilhaAcessivel(req.usuario, m.trilha_id))) return res.status(404).json({ erro: 'Módulo não encontrado' });
  const eu = (await modulosComProgresso(m.trilha_id, req.usuario.id)).find((x) => x.id === m.id);
  if (eu.bloqueado) return res.status(403).json({ erro: 'Conclua o módulo anterior primeiro' });
  if (eu.perguntas > 0) return res.status(400).json({ erro: 'Este módulo tem quiz: responda o quiz para concluir.' });
  await db.query('INSERT INTO progresso_modulos(colaborador_id,modulo_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.usuario.id, m.id]);
  const cert = await emitirPendentes(req.usuario.id);
  res.json({ ok: true, certificado_emitido: cert.emitidos > 0 });
});

// ---- quiz
const embaralhar = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
async function moduloDoQuiz(req, res) {
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  const t = m && (await trilhaAcessivel(req.usuario, m.trilha_id));
  if (!t) { res.status(404).json({ erro: 'Módulo não encontrado' }); return null; }
  const eu = (await modulosComProgresso(m.trilha_id, req.usuario.id)).find((x) => x.id === m.id);
  if (eu.bloqueado && req.usuario.papel !== 'admin') { res.status(403).json({ erro: 'Conclua o módulo anterior primeiro' }); return null; }
  if (!m.quiz.length) { res.status(404).json({ erro: 'Este módulo não tem quiz' }); return null; }
  return { m, t, eu };
}
router.get('/modulos/:id/quiz', async (req, res) => {
  const x = await moduloDoQuiz(req, res); if (!x) return;
  const ult = (await db.query('SELECT nota,aprovado,criada_em FROM quiz_tentativas WHERE colaborador_id=$1 AND modulo_id=$2 ORDER BY id DESC LIMIT 1', [req.usuario.id, x.m.id])).rows[0] || null;
  res.json({ modulo_id: x.m.id, trilha_id: x.m.trilha_id, titulo: x.m.titulo, nota_minima: x.t.nota_minima, concluido: x.eu.concluido, ultima: ult,
    perguntas: x.m.quiz.map((q, n) => ({ n, enunciado: q.enunciado, opcoes: embaralhar(q.opcoes.map((texto, i) => ({ i, texto }))) })) });
});
router.post('/modulos/:id/quiz', async (req, res) => {
  const x = await moduloDoQuiz(req, res); if (!x) return;
  const resp = req.body?.respostas || {};
  for (let n = 0; n < x.m.quiz.length; n++) if (!Number.isInteger(resp[n]) || resp[n] < 0 || resp[n] >= x.m.quiz[n].opcoes.length) return res.status(400).json({ erro: 'Responda todas as perguntas.' });
  const detalhes = x.m.quiz.map((q, n) => ({ n, enunciado: q.enunciado, sua_resposta: q.opcoes[resp[n]], resposta_correta: q.opcoes[q.correta], acertou: resp[n] === q.correta, explicacao: q.explicacao || '' }));
  const acertos = detalhes.filter((d) => d.acertou).length, total = detalhes.length, nota = Math.round((acertos / total) * 100), aprovado = nota >= x.t.nota_minima;
  await db.query('INSERT INTO quiz_tentativas(colaborador_id,modulo_id,acertos,total,nota,aprovado,respostas) VALUES ($1,$2,$3,$4,$5,$6,$7)', [req.usuario.id, x.m.id, acertos, total, nota, aprovado, JSON.stringify(resp)]);
  if (aprovado) await db.query('INSERT INTO progresso_modulos(colaborador_id,modulo_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.usuario.id, x.m.id]);
  const cert = aprovado ? await emitirPendentes(req.usuario.id) : { emitidos: 0 };
  const lista = await modulosComProgresso(x.m.trilha_id, req.usuario.id); const i = lista.findIndex((l) => l.id === x.m.id);
  res.json({ certificado_emitido: cert.emitidos > 0, nota, acertos, total, aprovado, nota_minima: x.t.nota_minima, proximo: lista[i + 1]?.id ?? null, detalhes });
});

router.get('/modulos/:id/anexo', async (req, res) => {
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!m?.anexo_arquivo || !(await trilhaAcessivel(req.usuario, m.trilha_id))) return res.status(404).json({ erro: 'Arquivo não encontrado' });
  const arq = path.join(config.uploadDir(), m.anexo_arquivo);
  if (!fs.existsSync(arq)) return res.status(404).json({ erro: 'Arquivo não encontrado' });
  res.type('application/pdf').set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(m.anexo_nome)}`).sendFile(arq);
});

module.exports = router;
