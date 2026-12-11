const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const { exigirLogin, exigirPapel } = require('../auth');
const cert = require('../certificados');
const { gerarPdf } = require('../pdf');

// ---- público: validação por código (sem login, sem CPF, nome abreviado)
const limite = rateLimit({ windowMs: 60_000, limit: process.env.NODE_ENV === 'test' ? 1000 : 40, standardHeaders: true, legacyHeaders: false, message: { erro: 'Muitas consultas. Tente de novo em instantes.' } });
router.get('/validar/:codigo', limite, async (req, res) => {
  const codigo = cert.normalizarCodigo(req.params.codigo);
  const c = /^CA-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(codigo) ? (await db.query('SELECT * FROM certificados WHERE codigo=$1', [codigo])).rows[0] : null;
  if (!c) return res.status(404).json({ situacao: 'nao_encontrado', codigo });
  const sit = cert.situacao(c.valido_ate);
  res.json({ situacao: sit === 'vencido' ? 'vencido' : 'valido', codigo: c.codigo, colaborador: cert.nomeAbreviado(c.colaborador_nome), trilha: c.trilha_titulo, emitido_em: c.emitido_em, valido_ate: c.valido_ate });
});

// ---- colaborador
const linhaCert = (c, ultimos) => {
  const sit = cert.situacao(c.valido_ate);
  return { id: c.id, codigo: c.codigo, trilha_id: c.trilha_id, trilha_titulo: c.trilha_titulo, nota: c.nota, emitido_em: c.emitido_em, valido_ate: c.valido_ate,
    situacao: sit, dias_para_vencer: c.valido_ate ? cert.diasPara(c.valido_ate) : null, pode_refazer: !!c.trilha_id && ultimos.has(c.id) && sit !== 'valido' };
};
router.get('/meus-certificados', exigirLogin, async (req, res) => {
  const { bloqueados } = await cert.emitirPendentes(req.usuario.id);
  const { rows } = await db.query(
    `SELECT id,codigo,trilha_id,trilha_titulo,nota,emitido_em,valido_ate,
            (id = first_value(id) OVER (PARTITION BY trilha_id ORDER BY emitido_em DESC, id DESC)) ultimo
     FROM certificados WHERE colaborador_id=$1 ORDER BY emitido_em DESC, id DESC`, [req.usuario.id]);
  const ultimos = new Set(rows.filter((r) => r.ultimo).map((r) => r.id));
  res.json({ certificados: rows.map((r) => linhaCert(r, ultimos)), pendentes: bloqueados.map((b) => ({ trilha_titulo: b.titulo, motivo: b.motivo })) });
});
router.get('/certificados/:id/pdf', exigirLogin, async (req, res) => {
  const c = (await db.query('SELECT * FROM certificados WHERE id=$1', [req.params.id])).rows[0];
  if (!c || (c.colaborador_id !== req.usuario.id && !['rh', 'admin'].includes(req.usuario.papel))) return res.status(404).json({ erro: 'Certificado não encontrado' });
  const pdf = await gerarPdf(c);
  res.type('application/pdf').set('Content-Disposition', `attachment; filename="certificado-${c.codigo}.pdf"`).send(pdf);
});
// Refazer: zera o progresso da trilha (as tentativas de quiz continuam no histórico) para a pessoa concluir de novo e receber outro certificado
router.post('/certificados/:id/refazer', exigirLogin, async (req, res) => {
  const c = (await db.query('SELECT * FROM certificados WHERE id=$1 AND colaborador_id=$2', [req.params.id, req.usuario.id])).rows[0];
  if (!c || !c.trilha_id) return res.status(404).json({ erro: 'Certificado não encontrado' });
  if (cert.situacao(c.valido_ate) === 'valido') return res.status(400).json({ erro: 'Este certificado ainda está longe de vencer.' });
  const mais = (await db.query('SELECT 1 FROM certificados WHERE colaborador_id=$1 AND trilha_id=$2 AND id > $3', [req.usuario.id, c.trilha_id, c.id])).rowCount;
  if (mais) return res.status(400).json({ erro: 'Já existe um certificado mais recente desta trilha.' });
  await db.query('DELETE FROM progresso_modulos WHERE colaborador_id=$1 AND modulo_id IN (SELECT id FROM modulos WHERE trilha_id=$2)', [req.usuario.id, c.trilha_id]);
  res.json({ ok: true, trilha_id: c.trilha_id });
});

// ---- RH / admin
async function listaRh() {
  const { rows } = await db.query(
    `SELECT DISTINCT ON (ce.colaborador_id, ce.trilha_id) ce.id, ce.codigo, ce.colaborador_nome, ce.trilha_titulo, ce.area_nome, ce.nota, ce.emitido_em, ce.valido_ate, f.nome funcao
     FROM certificados ce JOIN colaboradores c ON c.id=ce.colaborador_id LEFT JOIN funcoes f ON f.id=c.funcao_id
     ORDER BY ce.colaborador_id, ce.trilha_id, ce.emitido_em DESC, ce.id DESC`);
  return rows.map((r) => ({ ...r, situacao: cert.situacao(r.valido_ate), dias_para_vencer: r.valido_ate ? cert.diasPara(r.valido_ate) : null }))
    .sort((a, b) => (a.valido_ate ? new Date(a.valido_ate) : Infinity) - (b.valido_ate ? new Date(b.valido_ate) : Infinity));
}
router.get('/rh/certificados', exigirLogin, exigirPapel('rh', 'admin'), async (req, res) => {
  const lista = await listaRh(), ass = await cert.assinaturas();
  const bloq = (await cert.candidatos(null)).map((c) => ({ colaborador_nome: c.colaborador_nome, area_nome: c.area_nome, trilha_titulo: c.titulo, motivo: cert.motivoBloqueio(c, ass) })).filter((b) => b.motivo);
  const n = (s) => lista.filter((l) => l.situacao === s).length;
  res.json({ indicadores: { emitidos: lista.length, validos: n('valido') + n('a_vencer'), a_vencer: n('a_vencer'), vencidos: n('vencido'), bloqueados: bloq.length }, certificados: lista, bloqueados: bloq });
});
router.get('/rh/certificados.csv', exigirLogin, exigirPapel('rh', 'admin'), async (req, res) => {
  const ROT = { valido: 'Válido', a_vencer: 'A vencer', vencido: 'Vencido' };
  const d = (v) => (v ? new Date(v).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
  const cel = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const linhas = [['Colaborador', 'Área', 'Função', 'Trilha', 'Código', 'Nota', 'Emitido em', 'Válido até', 'Situação'].map(cel).join(';')];
  for (const l of await listaRh()) linhas.push([l.colaborador_nome, l.area_nome, l.funcao, l.trilha_titulo, l.codigo, l.nota != null ? l.nota + '%' : '', d(l.emitido_em), d(l.valido_ate), ROT[l.situacao]].map(cel).join(';'));
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="certificados.csv"').send('﻿' + linhas.join('\r\n'));
});
module.exports = router;
