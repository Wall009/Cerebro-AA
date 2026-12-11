const router = require('express').Router();
const db = require('../db');
const { exigirLogin, exigirPapel } = require('../auth');

router.use(exigirLogin, exigirPapel('rh', 'admin'));

const ROTULOS = { concluido: 'Concluído', atrasado: 'Atrasado', andamento: 'Em andamento', nao_iniciou: 'Não iniciou', sem_trilhas: 'Sem trilhas' };

async function montar() {
  const pessoas = (await db.query(
    `SELECT c.id, c.nome, c.papel, a.nome area, f.nome funcao FROM colaboradores c
     LEFT JOIN funcoes f ON f.id=c.funcao_id LEFT JOIN areas a ON a.id=f.area_id WHERE c.ativo ORDER BY c.nome`)).rows;
  const trilhas = (await db.query(
    `SELECT c.id cid, t.id tid, t.titulo,
            COALESCE(ct.obrigatoria, ft.obrigatoria) obrigatoria, COALESCE(ct.prazo_dias, ft.prazo_dias) prazo_dias,
            GREATEST(COALESCE(ct.atribuida_em, ft.atribuida_em), c.criado_em) inicio,
            (SELECT count(*)::int FROM modulos m WHERE m.trilha_id=t.id) total,
            (SELECT count(*)::int FROM modulos m JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=c.id WHERE m.trilha_id=t.id) concluidos,
            (SELECT max(p.concluido_em) FROM modulos m JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=c.id WHERE m.trilha_id=t.id) ultima_atividade
     FROM colaboradores c CROSS JOIN trilhas t
     LEFT JOIN funcao_trilhas ft ON ft.funcao_id=c.funcao_id AND ft.trilha_id=t.id
     LEFT JOIN colaborador_trilhas ct ON ct.colaborador_id=c.id AND ct.trilha_id=t.id
     WHERE c.ativo AND t.status='publicada' AND (ft.trilha_id IS NOT NULL OR ct.trilha_id IS NOT NULL)
     ORDER BY t.titulo`)).rows;
  const agora = Date.now(), porPessoa = new Map();
  for (const r of trilhas) {
    const venc = r.prazo_dias ? new Date(r.inicio).getTime() + r.prazo_dias * 86400000 : null;
    const feita = r.total > 0 && r.concluidos >= r.total;
    r.status = feita ? 'concluido' : venc && agora > venc ? 'atrasado' : r.concluidos > 0 ? 'andamento' : 'nao_iniciou';
    r.vence_em = venc ? new Date(venc).toISOString() : null;
    (porPessoa.get(r.cid) || porPessoa.set(r.cid, []).get(r.cid)).push(r);
  }
  return pessoas.map((p) => {
    const ts = porPessoa.get(p.id) || [];
    const total = ts.reduce((a, t) => a + t.total, 0), concl = ts.reduce((a, t) => a + t.concluidos, 0);
    const status = !ts.length ? 'sem_trilhas' : ts.some((t) => t.status === 'atrasado') ? 'atrasado' : ts.every((t) => t.status === 'concluido') ? 'concluido' : ts.some((t) => t.concluidos > 0) ? 'andamento' : 'nao_iniciou';
    const ult = ts.map((t) => t.ultima_atividade).filter(Boolean).sort().pop() || null;
    return { id: p.id, nome: p.nome, area: p.area, funcao: p.funcao, status, trilhas_total: ts.length, trilhas_concluidas: ts.filter((t) => t.status === 'concluido').length,
      modulos_total: total, modulos_concluidos: concl, percentual: total ? Math.round((concl / total) * 100) : 0, ultima_atividade: ult,
      trilhas: ts.map(({ cid, ...t }) => t) };
  });
}

router.get('/progresso', async (req, res) => {
  const lista = await montar(); const comTrilhas = lista.filter((p) => p.status !== 'sem_trilhas');
  const cont = (s) => comTrilhas.filter((p) => p.status === s).length;
  res.json({ indicadores: { com_trilhas: comTrilhas.length, concluido: cont('concluido'), andamento: cont('andamento'), atrasado: cont('atrasado'), nao_iniciou: cont('nao_iniciou'), sem_trilhas: lista.length - comTrilhas.length }, colaboradores: lista });
});

router.get('/progresso.csv', async (req, res) => {
  const lista = await montar();
  const cel = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;   // evita fórmula no Excel
  const linhas = [['Nome', 'Área', 'Função', 'Situação', 'Trilhas', 'Trilhas concluídas', 'Módulos concluídos', 'Módulos total', 'Percentual', 'Última atividade'].map(cel).join(';')];
  for (const p of lista) linhas.push([p.nome, p.area, p.funcao, ROTULOS[p.status], p.trilhas_total, p.trilhas_concluidas, p.modulos_concluidos, p.modulos_total, p.percentual + '%',
    p.ultima_atividade ? new Date(p.ultima_atividade).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : ''].map(cel).join(';'));
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="progresso-treinamentos.csv"').send('﻿' + linhas.join('\r\n'));
});

module.exports = router;
