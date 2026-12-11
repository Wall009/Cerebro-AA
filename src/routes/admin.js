const router = require('express').Router();
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../db');
const config = require('../config');
const { exigirLogin, exigirPapel } = require('../auth');

router.use(exigirLogin, exigirPapel('admin'));

const int = (v) => (v === '' || v == null ? null : Number.parseInt(v, 10));
function validarTrilha(b) {
  const e = [];
  if (!b.titulo || b.titulo.trim().length < 3) e.push('título inválido');
  const nota = int(b.nota_minima ?? 70); if (!(nota >= 0 && nota <= 100)) e.push('nota mínima deve ser de 0 a 100');
  if (b.tem_validade && !(int(b.validade_meses) > 0)) e.push('informe a validade em meses');
  return e;
}
const campos = (b) => [b.titulo.trim(), (b.descricao || '').trim(), int(b.nota_minima ?? 70), !!b.tem_validade, b.tem_validade ? int(b.validade_meses) : null];

// ---- trilhas
router.get('/trilhas', async (req, res) => {
  const { rows } = await db.query(
    `SELECT t.*, (SELECT count(*)::int FROM modulos m WHERE m.trilha_id=t.id) modulos,
            (SELECT count(*)::int FROM funcao_trilhas ft WHERE ft.trilha_id=t.id) funcoes
     FROM trilhas t ORDER BY t.atualizado_em DESC`);
  res.json(rows);
});
router.post('/trilhas', async (req, res) => {
  const e = validarTrilha(req.body || {}); if (e.length) return res.status(400).json({ erro: e.join('; ') });
  const { rows } = await db.query(
    `INSERT INTO trilhas(titulo,descricao,nota_minima,tem_validade,validade_meses) VALUES ($1,$2,$3,$4,$5) RETURNING *`, campos(req.body));
  res.status(201).json(rows[0]);
});
router.get('/trilhas/:id', async (req, res) => {
  const t = (await db.query('SELECT * FROM trilhas WHERE id=$1', [req.params.id])).rows[0];
  if (!t) return res.status(404).json({ erro: 'Trilha não encontrada' });
  t.modulos = (await db.query('SELECT * FROM modulos WHERE trilha_id=$1 ORDER BY ordem', [t.id])).rows;
  res.json(t);
});
router.put('/trilhas/:id', async (req, res) => {
  const e = validarTrilha(req.body || {}); if (e.length) return res.status(400).json({ erro: e.join('; ') });
  const { rows } = await db.query(
    `UPDATE trilhas SET titulo=$1,descricao=$2,nota_minima=$3,tem_validade=$4,validade_meses=$5,atualizado_em=now() WHERE id=$6 RETURNING *`,
    [...campos(req.body), req.params.id]);
  rows[0] ? res.json(rows[0]) : res.status(404).json({ erro: 'Trilha não encontrada' });
});
router.patch('/trilhas/:id/status', async (req, res) => {
  const { status } = req.body || {};
  if (!['rascunho', 'publicada'].includes(status)) return res.status(400).json({ erro: 'status inválido' });
  if (status === 'publicada') {
    const n = (await db.query('SELECT count(*)::int n FROM modulos WHERE trilha_id=$1', [req.params.id])).rows[0].n;
    if (!n) return res.status(400).json({ erro: 'Adicione ao menos um módulo antes de publicar' });
  }
  const { rows } = await db.query('UPDATE trilhas SET status=$1, atualizado_em=now() WHERE id=$2 RETURNING *', [status, req.params.id]);
  rows[0] ? res.json(rows[0]) : res.status(404).json({ erro: 'Trilha não encontrada' });
});
router.delete('/trilhas/:id', async (req, res) => {
  const anexos = (await db.query('SELECT anexo_arquivo FROM modulos WHERE trilha_id=$1 AND anexo_arquivo IS NOT NULL', [req.params.id])).rows;
  const r = await db.query('DELETE FROM trilhas WHERE id=$1', [req.params.id]);
  anexos.forEach((a) => fs.rm(path.join(config.uploadDir(), a.anexo_arquivo), { force: true }, () => {}));
  r.rowCount ? res.json({ ok: true }) : res.status(404).json({ erro: 'Trilha não encontrada' });
});

// ---- importar trilha completa (rascunho) a partir de um JSON
function validarPerguntas(perguntas, n = 'quiz') {
  const e = [];
  (perguntas || []).forEach((q, j) => {
    if (!q.enunciado || !q.enunciado.trim() || !Array.isArray(q.opcoes) || q.opcoes.length < 2 || q.opcoes.length > 5 || q.opcoes.some((o) => !String(o).trim())) e.push(`${n}, pergunta ${j + 1}: enunciado e 2 a 5 opções preenchidas`);
    else if (!Number.isInteger(q.correta) || q.correta < 0 || q.correta >= q.opcoes.length) e.push(`${n}, pergunta ${j + 1}: marque a resposta correta`);
  });
  return e;
}
function validarImportacao(b) {
  const e = validarTrilha(b || {});
  if (!Array.isArray(b?.modulos) || !b.modulos.length) e.push('a trilha precisa ter módulos');
  (b?.modulos || []).forEach((m, i) => {
    const n = `módulo ${i + 1}`;
    if (!m.titulo || m.titulo.trim().length < 2) e.push(`${n}: título inválido`);
    if (m.tipo && m.tipo !== 'texto') e.push(`${n}: só módulos de texto podem ser importados`);
    if (!m.conteudo || m.conteudo.trim().length < 20) e.push(`${n}: conteúdo muito curto`);
    (m.perguntas || []).forEach((q, j) => {
      if (!q.enunciado || !Array.isArray(q.opcoes) || q.opcoes.length < 2 || q.opcoes.length > 5) e.push(`${n}, pergunta ${j + 1}: enunciado e 2 a 5 opções`);
      else if (!Number.isInteger(q.correta) || q.correta < 0 || q.correta >= q.opcoes.length) e.push(`${n}, pergunta ${j + 1}: resposta correta inválida`);
    });
  });
  return e;
}
router.post('/trilhas/importar', async (req, res) => {
  const e = validarImportacao(req.body); if (e.length) return res.status(400).json({ erro: e.slice(0, 8).join('; ') });
  const b = req.body; const c = await db.pool.connect();
  try {
    await c.query('BEGIN');
    const t = (await c.query(`INSERT INTO trilhas(titulo,descricao,nota_minima,tem_validade,validade_meses) VALUES ($1,$2,$3,$4,$5) RETURNING id`, campos(b))).rows[0];
    for (const [i, m] of b.modulos.entries())
      await c.query(`INSERT INTO modulos(trilha_id,ordem,titulo,tipo,conteudo,quiz) VALUES ($1,$2,$3,'texto',$4,$5)`,
        [t.id, i + 1, m.titulo.trim(), m.conteudo.trim(), JSON.stringify(m.perguntas || [])]);
    await c.query('COMMIT'); res.status(201).json({ id: t.id, modulos: b.modulos.length, perguntas: b.modulos.reduce((a, m) => a + (m.perguntas?.length || 0), 0) });
  } catch (err) { await c.query('ROLLBACK'); throw err; } finally { c.release(); }
});

// ---- módulos
router.post('/trilhas/:id/modulos', async (req, res) => {
  const b = req.body || {};
  if (!b.titulo || b.titulo.trim().length < 2) return res.status(400).json({ erro: 'título inválido' });
  if (!['texto', 'pdf'].includes(b.tipo || 'texto')) return res.status(400).json({ erro: 'tipo inválido' });
  const t = await db.query('SELECT 1 FROM trilhas WHERE id=$1', [req.params.id]);
  if (!t.rowCount) return res.status(404).json({ erro: 'Trilha não encontrada' });
  const { rows } = await db.query(
    `INSERT INTO modulos(trilha_id,ordem,titulo,tipo,conteudo)
     VALUES ($1,(SELECT coalesce(max(ordem),0)+1 FROM modulos WHERE trilha_id=$1),$2,$3,$4) RETURNING *`,
    [req.params.id, b.titulo.trim(), b.tipo || 'texto', b.conteudo || '']);
  await db.query('UPDATE trilhas SET atualizado_em=now() WHERE id=$1', [req.params.id]);
  res.status(201).json(rows[0]);
});
router.put('/modulos/:id', async (req, res) => {
  const b = req.body || {};
  if (!b.titulo || b.titulo.trim().length < 2) return res.status(400).json({ erro: 'título inválido' });
  if (!['texto', 'pdf'].includes(b.tipo)) return res.status(400).json({ erro: 'tipo inválido' });
  const eq = validarPerguntas(b.perguntas); if (eq.length) return res.status(400).json({ erro: eq[0] });
  const { rows } = await db.query('UPDATE modulos SET titulo=$1,tipo=$2,conteudo=$3,quiz=COALESCE($5::jsonb,quiz) WHERE id=$4 RETURNING *',
    [b.titulo.trim(), b.tipo, b.conteudo || '', req.params.id, b.perguntas ? JSON.stringify(b.perguntas) : null]);
  if (!rows[0]) return res.status(404).json({ erro: 'Módulo não encontrado' });
  await db.query('UPDATE trilhas SET atualizado_em=now() WHERE id=$1', [rows[0].trilha_id]);
  res.json(rows[0]);
});
router.post('/modulos/:id/mover', async (req, res) => {
  const dir = req.body?.direcao === 'subir' ? -1 : req.body?.direcao === 'descer' ? 1 : 0;
  if (!dir) return res.status(400).json({ erro: 'direcao deve ser subir ou descer' });
  const m = (await db.query('SELECT * FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!m) return res.status(404).json({ erro: 'Módulo não encontrado' });
  const o = (await db.query(
    `SELECT * FROM modulos WHERE trilha_id=$1 AND ordem ${dir < 0 ? '<' : '>'} $2 ORDER BY ordem ${dir < 0 ? 'DESC' : 'ASC'} LIMIT 1`, [m.trilha_id, m.ordem])).rows[0];
  if (o) {
    const c = await db.pool.connect();
    try { await c.query('BEGIN'); await c.query('UPDATE modulos SET ordem=-1 WHERE id=$1', [m.id]);
      await c.query('UPDATE modulos SET ordem=$1 WHERE id=$2', [m.ordem, o.id]); await c.query('UPDATE modulos SET ordem=$1 WHERE id=$2', [o.ordem, m.id]); await c.query('COMMIT'); }
    catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  res.json({ ok: true });
});
router.delete('/modulos/:id', async (req, res) => {
  const m = (await db.query('DELETE FROM modulos WHERE id=$1 RETURNING trilha_id,anexo_arquivo', [req.params.id])).rows[0];
  if (!m) return res.status(404).json({ erro: 'Módulo não encontrado' });
  if (m.anexo_arquivo) fs.rm(path.join(config.uploadDir(), m.anexo_arquivo), { force: true }, () => {});
  await db.query(`UPDATE modulos x SET ordem=n.novo FROM (SELECT id, row_number() OVER (ORDER BY ordem) novo FROM modulos WHERE trilha_id=$1) n WHERE x.id=n.id AND x.trilha_id=$1`, [m.trilha_id]);
  res.json({ ok: true });
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, f, cb) => { fs.mkdirSync(config.uploadDir(), { recursive: true }); cb(null, config.uploadDir()); },
    filename: (req, f, cb) => cb(null, crypto.randomUUID() + '.pdf'),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, f, cb) => cb(null, /\.pdf$/i.test(f.originalname) && f.mimetype === 'application/pdf'),
});
router.post('/modulos/:id/anexo', upload.single('arquivo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ erro: 'Envie um arquivo PDF de até 20 MB' });
  const head = fs.readFileSync(req.file.path).subarray(0, 5).toString();
  if (head !== '%PDF-') { fs.rmSync(req.file.path, { force: true }); return res.status(400).json({ erro: 'O arquivo não é um PDF válido' }); }
  const ant = (await db.query('SELECT anexo_arquivo FROM modulos WHERE id=$1', [req.params.id])).rows[0];
  if (!ant) { fs.rmSync(req.file.path, { force: true }); return res.status(404).json({ erro: 'Módulo não encontrado' }); }
  await db.query('UPDATE modulos SET anexo_arquivo=$1, anexo_nome=$2, anexo_bytes=$3 WHERE id=$4',
    [req.file.filename, Buffer.from(req.file.originalname, 'latin1').toString('utf8'), req.file.size, req.params.id]);
  if (ant.anexo_arquivo) fs.rm(path.join(config.uploadDir(), ant.anexo_arquivo), { force: true }, () => {});
  res.json({ ok: true, nome: req.file.originalname, bytes: req.file.size });
});

// ---- atribuições por função
router.get('/funcoes', async (req, res) => {
  const { rows } = await db.query(
    `SELECT f.id, f.nome, a.nome area, (SELECT count(*)::int FROM colaboradores c WHERE c.funcao_id=f.id AND c.ativo) colaboradores,
            coalesce((SELECT json_agg(json_build_object('trilha_id',ft.trilha_id,'obrigatoria',ft.obrigatoria,'prazo_dias',ft.prazo_dias)) FROM funcao_trilhas ft WHERE ft.funcao_id=f.id),'[]') trilhas
     FROM funcoes f JOIN areas a ON a.id=f.area_id ORDER BY a.nome, f.nome`);
  res.json(rows);
});
router.put('/funcoes/:id/trilhas', async (req, res) => {
  const lista = req.body?.trilhas;
  if (!Array.isArray(lista)) return res.status(400).json({ erro: 'Envie { trilhas: [...] }' });
  const f = await db.query('SELECT 1 FROM funcoes WHERE id=$1', [req.params.id]);
  if (!f.rowCount) return res.status(404).json({ erro: 'Função não encontrada' });
  const c = await db.pool.connect();
  try {
    await c.query('BEGIN'); await c.query('DELETE FROM funcao_trilhas WHERE funcao_id=$1 AND trilha_id <> ALL($2::int[])', [req.params.id, lista.map((t) => int(t.trilha_id))]);
    for (const t of lista) await c.query(`INSERT INTO funcao_trilhas(funcao_id,trilha_id,obrigatoria,prazo_dias) VALUES ($1,$2,$3,$4)
      ON CONFLICT (funcao_id,trilha_id) DO UPDATE SET obrigatoria=EXCLUDED.obrigatoria, prazo_dias=EXCLUDED.prazo_dias`,
      [req.params.id, int(t.trilha_id), t.obrigatoria !== false, int(t.prazo_dias)]);
    await c.query('COMMIT'); res.json({ ok: true });
  } catch (e) { await c.query('ROLLBACK'); if (e.code === '23503') return res.status(400).json({ erro: 'Trilha inexistente' }); throw e; } finally { c.release(); }
});

// ---- atribuição individual
router.get('/colaboradores/:id/trilhas', async (req, res) => {
  const { rows } = await db.query('SELECT trilha_id,obrigatoria,prazo_dias FROM colaborador_trilhas WHERE colaborador_id=$1', [req.params.id]);
  res.json(rows);
});
router.put('/colaboradores/:id/trilhas', async (req, res) => {
  const lista = req.body?.trilhas;
  if (!Array.isArray(lista)) return res.status(400).json({ erro: 'Envie { trilhas: [...] }' });
  if (!(await db.query('SELECT 1 FROM colaboradores WHERE id=$1', [req.params.id])).rowCount) return res.status(404).json({ erro: 'Colaborador não encontrado' });
  const c = await db.pool.connect();
  try {
    await c.query('BEGIN'); await c.query('DELETE FROM colaborador_trilhas WHERE colaborador_id=$1 AND trilha_id <> ALL($2::int[])', [req.params.id, lista.map((t) => int(t.trilha_id))]);
    for (const t of lista) await c.query(`INSERT INTO colaborador_trilhas(colaborador_id,trilha_id,obrigatoria,prazo_dias) VALUES ($1,$2,$3,$4)
      ON CONFLICT (colaborador_id,trilha_id) DO UPDATE SET obrigatoria=EXCLUDED.obrigatoria, prazo_dias=EXCLUDED.prazo_dias`,
      [req.params.id, int(t.trilha_id), t.obrigatoria !== false, int(t.prazo_dias)]);
    await c.query('COMMIT'); res.json({ ok: true });
  } catch (e) { await c.query('ROLLBACK'); if (e.code === '23503') return res.status(400).json({ erro: 'Trilha inexistente' }); throw e; } finally { c.release(); }
});


// ---- assinaturas dos certificados (RH + gestor de cada área)
const uploadImg = multer({ storage: multer.memoryStorage(), limits: { fileSize: 500 * 1024, files: 1 } }).single('imagem');
const ehImagem = (b) => b.length > 8 && ((b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) || (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff));
async function salvarAssinatura(req, res, tipo, areaId) {
  uploadImg(req, res, async (err) => {
    try {
      if (err) return res.status(400).json({ erro: err.code === 'LIMIT_FILE_SIZE' ? 'Imagem muito grande (máximo 500 KB).' : 'Falha ao enviar a imagem.' });
      const nome = String(req.body?.nome || '').trim(), cargo = String(req.body?.cargo || '').trim();
      if (nome.length < 3 || nome.length > 100 || cargo.length < 2 || cargo.length > 100) return res.status(400).json({ erro: 'Informe nome e cargo.' });
      if (tipo === 'gestor' && !(await db.query('SELECT 1 FROM areas WHERE id=$1', [areaId])).rowCount) return res.status(404).json({ erro: 'Área não encontrada' });
      const img = req.file?.buffer || null;
      if (img && !ehImagem(img)) return res.status(400).json({ erro: 'A imagem da assinatura precisa ser PNG ou JPG.' });
      const atual = (await db.query('SELECT imagem FROM assinaturas WHERE tipo=$1 AND area_id IS NOT DISTINCT FROM $2', [tipo, areaId])).rows[0];
      if (!img && !atual?.imagem) return res.status(400).json({ erro: 'Envie a imagem da assinatura.' });
      await db.query(
        `INSERT INTO assinaturas(tipo,area_id,nome,cargo,imagem) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (tipo, COALESCE(area_id,0)) DO UPDATE SET nome=$3, cargo=$4, imagem=COALESCE($5, assinaturas.imagem), atualizado_em=now()`, [tipo, areaId, nome, cargo, img]);
      const { emitidos } = await require('../certificados').emitirPendentes(null);   // libera certificados que estavam esperando esta assinatura
      res.json({ ok: true, emitidos });
    } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno' }); }
  });
}
router.get('/assinaturas', async (req, res) => {
  const rh = (await db.query(`SELECT nome,cargo,imagem IS NOT NULL tem_imagem FROM assinaturas WHERE tipo='rh'`)).rows[0] || null;
  const areas = (await db.query(
    `SELECT a.id area_id, a.nome area, g.nome, g.cargo, COALESCE(g.imagem IS NOT NULL, false) tem_imagem,
            (SELECT count(*)::int FROM colaboradores c JOIN funcoes f ON f.id=c.funcao_id WHERE f.area_id=a.id AND c.ativo) colaboradores
     FROM areas a LEFT JOIN assinaturas g ON g.tipo='gestor' AND g.area_id=a.id ORDER BY a.nome`)).rows;
  res.json({ rh, areas });
});
router.put('/assinaturas/rh', (req, res) => salvarAssinatura(req, res, 'rh', null));
router.put('/assinaturas/areas/:areaId', (req, res) => salvarAssinatura(req, res, 'gestor', Number.parseInt(req.params.areaId, 10)));
async function enviarImagem(res, tipo, areaId) {
  const a = (await db.query('SELECT imagem FROM assinaturas WHERE tipo=$1 AND area_id IS NOT DISTINCT FROM $2', [tipo, areaId])).rows[0];
  if (!a?.imagem) return res.status(404).json({ erro: 'Sem imagem' });
  res.type(a.imagem[0] === 0x89 ? 'image/png' : 'image/jpeg').set('Cache-Control', 'no-store').send(a.imagem);
}
router.get('/assinaturas/rh/imagem', (req, res) => enviarImagem(res, 'rh', null));
router.get('/assinaturas/areas/:areaId/imagem', (req, res) => enviarImagem(res, 'gestor', Number.parseInt(req.params.areaId, 10)));

module.exports = router;
