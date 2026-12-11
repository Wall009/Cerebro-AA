const { iniciar, cliente, CPFS, tokenDoLink } = require('./helpers');
const test = require('node:test'); const assert = require('node:assert');
const db = require('../src/db'); const { criar } = require('../src/colaboradores');

let s, adm, maria, joao;
const dados = (i, funcao, nome) => ({ nome, cpf: CPFS[i], whatsapp: '11912345670', area: 'Operação', funcao });
const PDF = () => { const fd = new FormData(); fd.append('arquivo', new Blob(['%PDF-1.4\n%teste\n'], { type: 'application/pdf' }), 'Manual Ativos.pdf'); return fd; };

async function entrar(i, papel, funcao, nome) {
  const c = await db.pool.connect(); const n = await criar(c, dados(i, funcao, nome), papel); c.release();
  const u = cliente(s.base);
  await u('POST', '/api/auth/primeiro-acesso', { token: tokenDoLink(n.link), senha: 'Senha1234' });
  assert.equal((await u('POST', '/api/auth/login', { cpf: CPFS[i], senha: 'Senha1234' })).status, 200);
  return u;
}
test.before(async () => {
  s = await iniciar();
  adm = await entrar(0, 'admin', 'Analista de TI', 'Admin Teste');
  maria = await entrar(1, 'colaborador', 'Operadora de triagem', 'Maria Teste');
  joao = await entrar(2, 'colaborador', 'Motorista', 'Joao Teste');
});
test.after(() => s.parar());

let trilhaId, mods = [];

test('só admin gerencia trilhas', async () => {
  assert.equal((await maria('GET', '/api/admin/trilhas')).status, 403);
  assert.equal((await cliente(s.base)('GET', '/api/admin/trilhas')).status, 401);
});

test('admin cria trilha com validade e valida regras', async () => {
  assert.equal((await adm('POST', '/api/admin/trilhas', { titulo: 'x' })).status, 400);
  assert.equal((await adm('POST', '/api/admin/trilhas', { titulo: 'Trilha sem meses', tem_validade: true })).status, 400);
  const r = await adm('POST', '/api/admin/trilhas', { titulo: 'Integração AA Alternativa', descricao: 'Boas-vindas', nota_minima: 70, tem_validade: true, validade_meses: 12 });
  assert.equal(r.status, 201); trilhaId = r.json.id; assert.equal(r.json.status, 'rascunho'); assert.equal(r.json.validade_meses, 12);
});

test('não publica trilha sem módulos; módulos nascem em ordem', async () => {
  assert.equal((await adm('PATCH', `/api/admin/trilhas/${trilhaId}/status`, { status: 'publicada' })).status, 400);
  for (const t of ['Boas-vindas', 'Controle de Ativos', 'Segurança']) {
    const r = await adm('POST', `/api/admin/trilhas/${trilhaId}/modulos`, { titulo: t, tipo: 'texto', conteudo: 'Texto de ' + t });
    assert.equal(r.status, 201); mods.push(r.json.id);
  }
  const t = (await adm('GET', `/api/admin/trilhas/${trilhaId}`)).json;
  assert.deepEqual(t.modulos.map((m) => m.ordem), [1, 2, 3]);
});

test('reordenar e excluir módulo mantém a sequência', async () => {
  await adm('POST', `/api/admin/modulos/${mods[2]}/mover`, { direcao: 'subir' });
  let t = (await adm('GET', `/api/admin/trilhas/${trilhaId}`)).json;
  assert.deepEqual(t.modulos.map((m) => m.titulo), ['Boas-vindas', 'Segurança', 'Controle de Ativos']);
  const extra = (await adm('POST', `/api/admin/trilhas/${trilhaId}/modulos`, { titulo: 'Apagar', tipo: 'texto' })).json.id;
  await adm('DELETE', `/api/admin/modulos/${extra}`);
  t = (await adm('GET', `/api/admin/trilhas/${trilhaId}`)).json;
  assert.deepEqual(t.modulos.map((m) => m.ordem), [1, 2, 3]);
});

test('anexo PDF: aceita PDF, recusa outro arquivo', async () => {
  assert.equal((await adm('POST', `/api/admin/modulos/${mods[1]}/anexo`, PDF())).status, 200);
  const fake = new FormData(); fake.append('arquivo', new Blob(['MZ não é pdf'], { type: 'application/pdf' }), 'x.pdf');
  assert.equal((await adm('POST', `/api/admin/modulos/${mods[1]}/anexo`, fake)).status, 400);
  const exe = new FormData(); exe.append('arquivo', new Blob(['%PDF-'], { type: 'application/x-msdownload' }), 'x.exe');
  assert.equal((await adm('POST', `/api/admin/modulos/${mods[1]}/anexo`, exe)).status, 400);
});

test('colaborador não vê trilha em rascunho nem não atribuída', async () => {
  const f = (await adm('GET', '/api/admin/funcoes')).json; const op = f.find((x) => x.nome === 'Operadora de triagem');
  await adm('PUT', `/api/admin/funcoes/${op.id}/trilhas`, { trilhas: [{ trilha_id: trilhaId, obrigatoria: true, prazo_dias: 7 }] });
  assert.deepEqual((await maria('GET', '/api/minhas-trilhas')).json, []);          // ainda rascunho
  assert.equal((await maria('GET', `/api/trilhas/${trilhaId}`)).status, 404);
  assert.equal((await adm('PATCH', `/api/admin/trilhas/${trilhaId}/status`, { status: 'publicada' })).status, 200);
  const l = (await maria('GET', '/api/minhas-trilhas')).json;
  assert.equal(l.length, 1); assert.equal(l[0].total, 3); assert.equal(l[0].concluidos, 0); assert.equal(l[0].prazo_dias, 7);
  assert.deepEqual((await joao('GET', '/api/minhas-trilhas')).json, []);             // outra função
  assert.equal((await joao('GET', `/api/trilhas/${trilhaId}`)).status, 404);
  assert.equal((await joao('GET', `/api/modulos/${mods[0]}`)).status, 404);
});

test('módulos liberam em sequência e o progresso é gravado', async () => {
  const t = (await maria('GET', `/api/trilhas/${trilhaId}`)).json;
  assert.deepEqual(t.modulos.map((m) => m.bloqueado), [false, true, true]);
  assert.equal((await maria('GET', `/api/modulos/${t.modulos[1].id}`)).status, 403);
  assert.equal((await maria('POST', `/api/modulos/${t.modulos[1].id}/concluir`)).status, 403);
  const m1 = (await maria('GET', `/api/modulos/${t.modulos[0].id}`)).json;
  assert.equal(m1.proximo, t.modulos[1].id); assert.equal(m1.concluido, false);
  assert.equal((await maria('POST', `/api/modulos/${m1.id}/concluir`)).status, 200);
  assert.equal((await maria('POST', `/api/modulos/${m1.id}/concluir`)).status, 200);   // idempotente
  const t2 = (await maria('GET', `/api/trilhas/${trilhaId}`)).json;
  assert.deepEqual(t2.modulos.map((m) => m.concluido), [true, false, false]);
  assert.equal((await maria('GET', `/api/modulos/${t2.modulos[1].id}`)).status, 200);
  assert.equal((await maria('GET', '/api/minhas-trilhas')).json[0].concluidos, 1);
});

test('baixa o anexo só quem tem acesso', async () => {
  const idComPdf = mods[1];
  const ok = await fetch(`${s.base}/api/modulos/${idComPdf}/anexo`, { headers: { cookie: await cookieDe(maria) } });
  assert.equal(ok.status, 200); assert.equal(ok.headers.get('content-type'), 'application/pdf');
  const no = await fetch(`${s.base}/api/modulos/${idComPdf}/anexo`, { headers: { cookie: await cookieDe(joao) } });
  assert.equal(no.status, 404);
});
async function cookieDe(u) { // reaproveita o login: faz novo login só para capturar o cookie
  const r = await fetch(s.base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ cpf: u === maria ? CPFS[1] : CPFS[2], senha: 'Senha1234' }) });
  return r.headers.get('set-cookie').split(';')[0];
}

test('admin pré-visualiza qualquer trilha e despublicar esconde do colaborador', async () => {
  assert.equal((await adm('GET', `/api/trilhas/${trilhaId}`)).status, 200);
  await adm('PATCH', `/api/admin/trilhas/${trilhaId}/status`, { status: 'rascunho' });
  assert.deepEqual((await maria('GET', '/api/minhas-trilhas')).json, []);
  await adm('PATCH', `/api/admin/trilhas/${trilhaId}/status`, { status: 'publicada' });
});

test('excluir trilha apaga módulos, progresso e atribuições', async () => {
  assert.equal((await adm('DELETE', `/api/admin/trilhas/${trilhaId}`)).status, 200);
  for (const t of ['modulos', 'progresso_modulos', 'funcao_trilhas']) assert.equal((await db.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n, 0);
});

test('importa trilha completa como rascunho, com quiz', async () => {
  const ok = { titulo: 'Controle de Compras — Visão geral', descricao: 'Teste', nota_minima: 70, tem_validade: false,
    modulos: [{ titulo: 'Para que serve', conteudo: 'Texto do módulo com mais de vinte caracteres.', perguntas: [{ enunciado: 'Qual?', opcoes: ['A', 'B', 'C'], correta: 1, explicacao: 'Porque sim.' }] },
              { titulo: 'Outro módulo', conteudo: 'Outro texto com mais de vinte caracteres.' }] };
  const r = await adm('POST', '/api/admin/trilhas/importar', ok);
  assert.equal(r.status, 201); assert.equal(r.json.modulos, 2); assert.equal(r.json.perguntas, 1);
  const t = (await adm('GET', `/api/admin/trilhas/${r.json.id}`)).json;
  assert.equal(t.status, 'rascunho'); assert.deepEqual(t.modulos.map((m) => m.ordem), [1, 2]); assert.equal(t.modulos[0].quiz[0].correta, 1);
  const ruim = structuredClone(ok); ruim.modulos[0].perguntas[0].correta = 9;
  assert.equal((await adm('POST', '/api/admin/trilhas/importar', ruim)).status, 400);
  assert.equal((await adm('POST', '/api/admin/trilhas/importar', { titulo: 'Sem módulos' })).status, 400);
  assert.equal((await maria('POST', '/api/admin/trilhas/importar', ok)).status, 403);
  assert.equal((await db.query("SELECT count(*)::int n FROM trilhas WHERE titulo LIKE 'Sem módulos%'")).rows[0].n, 0);
});

test('atribuição individual: aparece para a pessoa mesmo com outra função', async () => {
  const t = (await adm('POST', '/api/admin/trilhas/importar', { titulo: 'Compras — Comprador', modulos: [{ titulo: 'Como cotar', conteudo: 'Conteúdo com mais de vinte caracteres.' }] })).json;
  await adm('PATCH', `/api/admin/trilhas/${t.id}/status`, { status: 'publicada' });
  assert.deepEqual((await joao('GET', '/api/minhas-trilhas')).json, []);
  const id = (await adm('GET', '/api/colaboradores')).json.find((c) => c.nome === 'Joao Teste').id;
  assert.equal((await adm('PUT', `/api/admin/colaboradores/${id}/trilhas`, { trilhas: [{ trilha_id: t.id, obrigatoria: true, prazo_dias: 5 }] })).status, 200);
  const l = (await joao('GET', '/api/minhas-trilhas')).json;
  assert.equal(l.length, 1); assert.equal(l[0].prazo_dias, 5);
  assert.equal((await joao('GET', `/api/trilhas/${t.id}`)).status, 200);
  assert.deepEqual((await maria('GET', '/api/minhas-trilhas')).json, []);        // outra pessoa não vê
  assert.equal((await joao('PUT', `/api/admin/colaboradores/${id}/trilhas`, { trilhas: [] })).status, 403);
  await adm('PUT', `/api/admin/colaboradores/${id}/trilhas`, { trilhas: [] });
  assert.deepEqual((await joao('GET', '/api/minhas-trilhas')).json, []);
});
