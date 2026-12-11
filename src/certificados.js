const crypto = require('crypto');
const db = require('./db');

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // sem 0/O/1/I/L para não confundir na leitura
function gerarCodigo() {
  const b = crypto.randomBytes(8);
  const s = Array.from(b, (x) => ALFABETO[x % ALFABETO.length]).join('');
  return `CA-${s.slice(0, 4)}-${s.slice(4)}`;
}
const normalizarCodigo = (c) => String(c || '').trim().toUpperCase();

// valido | a_vencer (até 30 dias) | vencido
function situacao(valido_ate, agora = Date.now()) {
  if (!valido_ate) return 'valido';
  const v = new Date(valido_ate).getTime();
  if (agora >= v) return 'vencido';
  return v - agora <= 30 * 86400000 ? 'a_vencer' : 'valido';
}
const diasPara = (valido_ate, agora = Date.now()) => Math.ceil((new Date(valido_ate).getTime() - agora) / 86400000);

// "Maria da Silva Santos" -> "Maria S."  (página pública não mostra o nome completo)
function nomeAbreviado(nome) {
  const p = String(nome).trim().split(/\s+/);
  return p.length < 2 ? p[0] : `${p[0]} ${p[p.length - 1][0].toUpperCase()}.`;
}

// Trilhas concluídas que ainda não têm certificado cobrindo essa conclusão.
// (se a pessoa refez a trilha, a nova conclusão é mais recente que o certificado antigo e precisa de outro)
async function candidatos(colabId) {
  const { rows } = await db.query(
    `SELECT c.id colaborador_id, c.nome colaborador_nome, a.id area_id, a.nome area_nome,
            t.id trilha_id, t.titulo, t.tem_validade, t.validade_meses, t.nota_minima, x.ultima
     FROM colaboradores c
     LEFT JOIN funcoes f ON f.id=c.funcao_id LEFT JOIN areas a ON a.id=f.area_id
     CROSS JOIN trilhas t
     JOIN LATERAL (
       SELECT count(*)::int total, count(p.modulo_id)::int feitos, max(p.concluido_em) ultima
       FROM modulos m LEFT JOIN progresso_modulos p ON p.modulo_id=m.id AND p.colaborador_id=c.id WHERE m.trilha_id=t.id) x
       ON x.total>0 AND x.feitos=x.total
     WHERE c.ativo AND ($1::int IS NULL OR c.id=$1) AND t.status='publicada'
       AND (EXISTS (SELECT 1 FROM funcao_trilhas ft WHERE ft.trilha_id=t.id AND ft.funcao_id=c.funcao_id)
            OR EXISTS (SELECT 1 FROM colaborador_trilhas ct WHERE ct.trilha_id=t.id AND ct.colaborador_id=c.id))
       AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.colaborador_id=c.id AND ce.trilha_id=t.id AND ce.emitido_em >= x.ultima)`, [colabId ?? null]);
  return rows;
}
async function assinaturas() {
  const rh = (await db.query(`SELECT * FROM assinaturas WHERE tipo='rh'`)).rows[0] || null;
  const g = new Map((await db.query(`SELECT * FROM assinaturas WHERE tipo='gestor'`)).rows.map((r) => [r.area_id, r]));
  return { rh: rh?.imagem ? rh : null, gestor: (areaId) => { const r = g.get(areaId); return r?.imagem ? r : null; } };
}
async function notaDaTrilha(colabId, trilhaId) {
  const { rows } = await db.query(
    `SELECT round(avg(u.nota))::int nota FROM (
       SELECT DISTINCT ON (q.modulo_id) q.nota FROM quiz_tentativas q JOIN modulos m ON m.id=q.modulo_id
       WHERE q.colaborador_id=$1 AND m.trilha_id=$2 AND q.aprovado ORDER BY q.modulo_id, q.id DESC) u`, [colabId, trilhaId]);
  return rows[0]?.nota ?? null;
}
// Por que um certificado ainda não pôde ser emitido (para mostrar ao colaborador e ao RH)
function motivoBloqueio(cand, ass) {
  if (!ass.rh) return 'Aguardando cadastro da assinatura do RH';
  if (!cand.area_id) return 'Colaborador sem área definida';
  if (!ass.gestor(cand.area_id)) return `Aguardando cadastro do gestor da área ${cand.area_nome}`;
  return null;
}
// Emite o que for possível. Retorna {emitidos, bloqueados:[{...cand, motivo}]}
let fila = Promise.resolve();   // uma emissão por vez: evita certificado duplicado se duas conclusões chegarem juntas
function emitirPendentes(colabId) {
  const r = fila.then(() => emitir(colabId)); fila = r.catch(() => {}); return r;
}
async function emitir(colabId) {
  const cands = await candidatos(colabId); if (!cands.length) return { emitidos: 0, bloqueados: [] };
  const ass = await assinaturas(); let emitidos = 0; const bloqueados = [];
  for (const c of cands) {
    const motivo = motivoBloqueio(c, ass);
    if (motivo) { bloqueados.push({ ...c, motivo }); continue; }
    const rh = ass.rh, g = ass.gestor(c.area_id), nota = await notaDaTrilha(c.colaborador_id, c.trilha_id);
    for (let tent = 0; tent < 5; tent++) {
      try {
        await db.query(
          `INSERT INTO certificados(codigo,colaborador_id,trilha_id,colaborador_nome,trilha_titulo,area_nome,nota,valido_ate,
             rh_nome,rh_cargo,rh_imagem,gestor_nome,gestor_cargo,gestor_imagem)
           VALUES ($1,$2,$3,$4,$5,$6,$7, CASE WHEN $8::int IS NULL THEN NULL ELSE now() + make_interval(months => $8::int) END, $9,$10,$11,$12,$13,$14)`,
          [gerarCodigo(), c.colaborador_id, c.trilha_id, c.colaborador_nome, c.titulo, c.area_nome, nota, c.tem_validade ? c.validade_meses : null,
            rh.nome, rh.cargo, rh.imagem, g.nome, g.cargo, g.imagem]);
        emitidos++; break;
      } catch (e) { if (e.code !== '23505' || tent === 4) throw e; }   // colisão de código: tenta outro
    }
  }
  return { emitidos, bloqueados };
}
module.exports = { gerarCodigo, normalizarCodigo, situacao, diasPara, nomeAbreviado, candidatos, assinaturas, motivoBloqueio, emitirPendentes };
