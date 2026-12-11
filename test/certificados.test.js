const { iniciar, cliente, CPFS, tokenDoLink } = require('./helpers');
const test = require('node:test'); const assert = require('node:assert');
const db = require('../src/db'); const { criar } = require('../src/colaboradores');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
let s, adm, maria, ana, rh, trilha, trilhaSem;
async function entrar(i, papel, funcao, nome, area = 'Operação') {
  const c = await db.pool.connect(); const n = await criar(c, { nome, cpf: CPFS[i], whatsapp: '11912345670', area, funcao }, papel); c.release();
  const u = cliente(s.base); await u('POST', '/api/auth/primeiro-acesso', { token: tokenDoLink(n.link), senha: 'Senha1234' });
  assert.equal((await u('POST', '/api/auth/login', { cpf: CPFS[i], senha: 'Senha1234' })).status, 200); return u;
}
const Q = (e, ops, c) => ({ enunciado: e, opcoes: ops, correta: c, explicacao: 'x' });
function assinatura(nome, cargo, arquivo = new Blob([PNG], { type: 'image/png' })) {
  const f = new FormData(); f.set('nome', nome); f.set('cargo', cargo); if (arquivo) f.set('imagem', arquivo, 'ass.png'); return f;
}
async function concluirTrilha(u, id) {
  for (const m of (await u('GET', `/api/trilhas/${id}`)).json.modulos) {
    if (m.concluido) continue;
    if (m.perguntas) {
      const q = (await u('GET', `/api/modulos/${m.id}/quiz`)).json; const resp = {};
      // o gabarito é "a primeira opção original" (texto 'certa')
      q.perguntas.forEach((p) => { resp[p.n] = p.opcoes.find((o) => o.texto === 'certa').i; });
      const r = await u('POST', `/api/modulos/${m.id}/quiz`, { respostas: resp }); assert.equal(r.json.aprovado, true);
    } else assert.equal((await u('POST', `/api/modulos/${m.id}/concluir`)).status, 200);
  }
}
test.before(async () => {
  s = await iniciar();
  adm = await entrar(0, 'admin', 'TI', 'Admin Teste', 'TI'); maria = await entrar(1, 'colaborador', 'Operadora', 'Maria da Silva Santos');
  ana = await entrar(2, 'colaborador', 'Motorista', 'Ana Teste'); rh = await entrar(3, 'rh', 'RH', 'RH Teste', 'RH');
  const mk = async (titulo, validade) => {
    const r = await adm('POST', '/api/admin/trilhas/importar', { titulo, nota_minima: 70, tem_validade: validade, validade_meses: validade ? 12 : null, modulos: [
      { titulo: 'Módulo A', conteudo: 'Conteúdo do módulo A com bastante texto.', perguntas: [Q('P1', ['certa', 'errada'], 0), Q('P2', ['errada', 'certa'], 1)] },
      { titulo: 'Módulo B', conteudo: 'Conteúdo do módulo B com bastante texto.' }] });
    await adm('PATCH', `/api/admin/trilhas/${r.json.id}/status`, { status: 'publicada' }); return r.json.id;
  };
  trilha = await mk('Trilha com validade', true); trilhaSem = await mk('Trilha sem validade', false);
  const f = (await adm('GET', '/api/admin/funcoes')).json.find((x) => x.nome === 'Operadora');
  await adm('PUT', `/api/admin/funcoes/${f.id}/trilhas`, { trilhas: [{ trilha_id: trilha, obrigatoria: true, prazo_dias: 7 }, { trilha_id: trilhaSem, obrigatoria: false, prazo_dias: null }] });
});
test.after(() => s.parar());

test('sem assinaturas cadastradas o certificado fica aguardando (bloqueado)', async () => {
  await concluirTrilha(maria, trilha);
  const r = (await maria('GET', '/api/meus-certificados')).json;
  assert.equal(r.certificados.length, 0); assert.equal(r.pendentes.length, 1); assert.match(r.pendentes[0].motivo, /RH/);
  assert.equal((await db.query('SELECT count(*)::int n FROM certificados')).rows[0].n, 0);
});

test('só admin cadastra assinaturas; valida imagem e tamanho', async () => {
  assert.equal((await maria('PUT', '/api/admin/assinaturas/rh', assinatura('X Y Z', 'RH'))).status, 403);
  assert.equal((await rh('GET', '/api/admin/assinaturas')).status, 403);
  const falsa = await adm('PUT', '/api/admin/assinaturas/rh', assinatura('Fulana RH', 'Recursos Humanos', new Blob(['<script>alert(1)</script>'], { type: 'image/png' })));
  assert.equal(falsa.status, 400); assert.match(falsa.json.erro, /PNG ou JPG/);
  const grande = await adm('PUT', '/api/admin/assinaturas/rh', assinatura('Fulana RH', 'Recursos Humanos', new Blob([Buffer.concat([PNG, Buffer.alloc(600 * 1024)])], { type: 'image/png' })));
  assert.equal(grande.status, 400); assert.match(grande.json.erro, /grande/);
  assert.equal((await adm('PUT', '/api/admin/assinaturas/rh', assinatura('Fulana RH', 'Recursos Humanos', null))).status, 400);   // sem imagem na 1ª vez
  assert.equal((await adm('PUT', '/api/admin/assinaturas/rh', assinatura('A', 'RH'))).status, 400);                              // nome curto
});

test('com RH mas sem gestor da área continua bloqueado; ao cadastrar o gestor o certificado sai sozinho', async () => {
  const ok = await adm('PUT', '/api/admin/assinaturas/rh', assinatura('Fulana RH', 'Recursos Humanos'));
  assert.equal(ok.status, 200); assert.equal(ok.json.emitidos, 0);
  let r = (await maria('GET', '/api/meus-certificados')).json;
  assert.equal(r.certificados.length, 0); assert.match(r.pendentes[0].motivo, /gestor da área Operação/);
  const painel = (await rh('GET', '/api/rh/certificados')).json; assert.equal(painel.indicadores.bloqueados, 1);
  const area = (await adm('GET', '/api/admin/assinaturas')).json.areas.find((a) => a.area === 'Operação');
  const g = await adm('PUT', `/api/admin/assinaturas/areas/${area.area_id}`, assinatura('Beltrano Gestor', 'Gestor de Operação'));
  assert.equal(g.status, 200); assert.equal(g.json.emitidos, 1);
  r = (await maria('GET', '/api/meus-certificados')).json;
  assert.equal(r.certificados.length, 1); assert.equal(r.pendentes.length, 0);
  const c = r.certificados[0]; assert.match(c.codigo, /^CA-[A-Z0-9]{4}-[A-Z0-9]{4}$/); assert.equal(c.situacao, 'valido'); assert.equal(c.nota, 100); assert.equal(c.pode_refazer, false);
  const d = (await db.query('SELECT emitido_em, valido_ate FROM certificados')).rows[0];
  const meses = (new Date(d.valido_ate).getFullYear() - new Date(d.emitido_em).getFullYear()) * 12 + new Date(d.valido_ate).getMonth() - new Date(d.emitido_em).getMonth();
  assert.equal(meses, 12);
});

test('PDF: dono e RH baixam, outro colaborador não', async () => {
  const id = (await maria('GET', '/api/meus-certificados')).json.certificados[0].id;
  const dono = await maria('GET', `/api/certificados/${id}/pdf`, null, { raw: true });
  assert.equal(dono.status, 200); assert.equal(dono.headers.get('content-type'), 'application/pdf');
  assert.equal(dono.buf.subarray(0, 5).toString(), '%PDF-'); assert.ok(dono.buf.length > 2000);
  assert.match(dono.headers.get('content-disposition'), /attachment; filename="certificado-CA-/);
  assert.equal((await rh('GET', `/api/certificados/${id}/pdf`, null, { raw: true })).status, 200);
  assert.equal((await ana('GET', `/api/certificados/${id}/pdf`)).status, 404);
  assert.equal((await cliente(s.base)('GET', `/api/certificados/${id}/pdf`)).status, 401);
  require('fs').writeFileSync('/tmp/certificado-teste.pdf', dono.buf);
});

test('validação pública: sem login, nome abreviado, sem CPF; código inválido dá 404', async () => {
  const { codigo } = (await maria('GET', '/api/meus-certificados')).json.certificados[0];
  const anon = await fetch(`${s.base}/api/validar/${codigo.toLowerCase()}`);
  assert.equal(anon.status, 200); const j = await anon.json(); const txt = JSON.stringify(j);
  assert.equal(j.situacao, 'valido'); assert.equal(j.colaborador, 'Maria S.'); assert.equal(j.trilha, 'Trilha com validade');
  assert.ok(!txt.includes('Silva') && !txt.includes(CPFS[1]) && !txt.includes('cpf') && !txt.includes('whatsapp'));
  assert.equal((await fetch(`${s.base}/api/validar/CA-ZZZZ-ZZZZ`)).status, 404);
  assert.equal((await fetch(`${s.base}/api/validar/' OR 1=1 --`)).status, 404);
  const pg = await fetch(`${s.base}/validar/${codigo}`); assert.equal(pg.status, 200); assert.match(await pg.text(), /Validação de certificados/);
});

test('trilha sem validade: certificado não vence', async () => {
  await concluirTrilha(maria, trilhaSem);
  const c = (await maria('GET', '/api/meus-certificados')).json.certificados.find((x) => x.trilha_titulo === 'Trilha sem validade');
  assert.equal(c.valido_ate, null); assert.equal(c.situacao, 'valido'); assert.equal(c.pode_refazer, false);
});

test('trocar o gestor não altera certificados já emitidos', async () => {
  const area = (await adm('GET', '/api/admin/assinaturas')).json.areas.find((a) => a.area === 'Operação');
  await adm('PUT', `/api/admin/assinaturas/areas/${area.area_id}`, assinatura('Outro Gestor', 'Novo cargo', null));
  const nomes = (await db.query('SELECT DISTINCT gestor_nome FROM certificados')).rows.map((r) => r.gestor_nome);
  assert.deepEqual(nomes, ['Beltrano Gestor']);
  assert.equal((await cliente(s.base)('GET', `/api/admin/assinaturas/areas/${area.area_id}/imagem`)).status, 401);
  const img = await adm('GET', `/api/admin/assinaturas/areas/${area.area_id}/imagem`, null, { raw: true }); assert.equal(img.headers.get('content-type'), 'image/png');
});

test('vencido: validação mostra vencido, refazer zera o progresso e a nova conclusão gera outro certificado', async () => {
  await db.query(`UPDATE certificados SET valido_ate = now() - interval '2 days' WHERE trilha_id=$1`, [trilha]);
  const antes = (await maria('GET', '/api/meus-certificados')).json.certificados.find((x) => x.trilha_id === trilha);
  assert.equal(antes.situacao, 'vencido'); assert.equal(antes.pode_refazer, true);
  assert.equal((await fetch(`${s.base}/api/validar/${antes.codigo}`).then((r) => r.json())).situacao, 'vencido');
  // sem refazer, completar de novo não é possível e o vencido não gera outro sozinho
  assert.equal((await maria('GET', '/api/meus-certificados')).json.certificados.filter((x) => x.trilha_id === trilha).length, 1);
  assert.equal((await ana('POST', `/api/certificados/${antes.id}/refazer`)).status, 404);   // de outra pessoa
  const rf = await maria('POST', `/api/certificados/${antes.id}/refazer`); assert.equal(rf.json.ok, true, JSON.stringify(rf));
  assert.equal((await maria('GET', `/api/trilhas/${trilha}`)).json.modulos.filter((m) => m.concluido).length, 0);
  await concluirTrilha(maria, trilha);
  const lista = (await maria('GET', '/api/meus-certificados')).json.certificados.filter((x) => x.trilha_id === trilha);
  assert.equal(lista.length, 2); assert.equal(lista.filter((x) => x.situacao === 'valido').length, 1);
  assert.equal(lista.find((x) => x.situacao === 'vencido').pode_refazer, false);   // só o mais recente pode ser refeito
  assert.equal((await db.query(`SELECT count(*)::int n FROM certificados WHERE gestor_nome='Outro Gestor'`)).rows[0].n, 1);   // o novo leva o gestor atual
});

test('certificado ainda longe de vencer não pode ser "refeito"', async () => {
  const c = (await maria('GET', '/api/meus-certificados')).json.certificados.find((x) => x.situacao === 'valido' && x.trilha_id === trilha);
  assert.equal((await maria('POST', `/api/certificados/${c.id}/refazer`)).status, 400);
});

test('painel do RH: indicadores, CSV seguro e permissões', async () => {
  await db.query(`UPDATE certificados SET valido_ate = now() + interval '10 days' WHERE id=(SELECT id FROM certificados WHERE trilha_id=$1 ORDER BY id DESC LIMIT 1)`, [trilha]);
  const p = (await rh('GET', '/api/rh/certificados')).json;
  assert.equal(p.indicadores.emitidos, 2); assert.equal(p.indicadores.a_vencer, 1); assert.equal(p.indicadores.vencidos, 0); assert.equal(p.indicadores.bloqueados, 0);
  assert.equal((await maria('GET', '/api/rh/certificados')).status, 403);
  await db.query(`UPDATE certificados SET colaborador_nome='=HYPERLINK("x")' `);
  const csv = await rh('GET', '/api/rh/certificados.csv', null, { raw: true });
  assert.equal(csv.status, 200); assert.deepEqual([...csv.buf.subarray(0, 3)], [0xef, 0xbb, 0xbf]);   // BOM para o Excel
  const txt = csv.buf.toString('utf8'); assert.match(txt, /Maria da Silva Santos|HYPERLINK/); assert.ok(!txt.includes(';"=HYPERLINK') && txt.includes("\"'=HYPERLINK"));
  assert.equal((await maria('GET', '/api/rh/certificados.csv')).status, 403);
});

test('estante: busca só em capítulos concluídos, sem curinga SQL', async () => {
  const antes = await maria('GET', '/api/estante?q=bastante');
  assert.equal(antes.status, 200);
  const j0 = antes.json;
  // concluir tudo e buscar
  await concluirTrilha(maria, trilha);
  const r = (await maria('GET', '/api/estante?q=bastante texto')).json;
  assert.ok(r.resultados.length >= 2); assert.ok(r.resultados[0].trecho.toLowerCase().includes('bastante'));
  assert.ok(r.trilhas.length >= 1);
  assert.equal((await maria('GET', '/api/estante?q=%25%25')).json.resultados.length, 0); // "%%" não vira curinga
  assert.equal((await maria('GET', '/api/estante?q=a')).json.resultados.length, 0); // mínimo 2 letras
  assert.equal((await ana('GET', '/api/estante?q=bastante')).json.resultados.length, 0); // outro usuário não vê
  assert.ok(Array.isArray(j0.resultados));
});
