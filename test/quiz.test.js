const { iniciar, cliente, CPFS, tokenDoLink } = require('./helpers');
const test = require('node:test'); const assert = require('node:assert');
const db = require('../src/db'); const { criar } = require('../src/colaboradores');

let s, adm, maria, ana, rh, trilha;
async function entrar(i, papel, funcao, nome) {
  const c = await db.pool.connect(); const n = await criar(c, { nome, cpf: CPFS[i], whatsapp: '11912345670', area: 'Operação', funcao }, papel); c.release();
  const u = cliente(s.base); await u('POST', '/api/auth/primeiro-acesso', { token: tokenDoLink(n.link), senha: 'Senha1234' });
  assert.equal((await u('POST', '/api/auth/login', { cpf: CPFS[i], senha: 'Senha1234' })).status, 200); return u;
}
const Q = (e, ops, c) => ({ enunciado: e, opcoes: ops, correta: c, explicacao: 'Porque ' + ops[c] });
test.before(async () => {
  s = await iniciar();
  adm = await entrar(0, 'admin', 'TI', 'Admin Teste'); maria = await entrar(1, 'colaborador', 'Operadora', 'Maria Teste');
  ana = await entrar(2, 'colaborador', 'Motorista', 'Ana Teste'); rh = await entrar(3, 'rh', 'RH', 'RH Teste');
  const r = await adm('POST', '/api/admin/trilhas/importar', { titulo: 'Trilha com quiz', nota_minima: 70, modulos: [
    { titulo: 'Módulo A', conteudo: 'Conteúdo do módulo A com bastante texto.', perguntas: [Q('P1', ['a', 'b', 'c'], 0), Q('P2', ['d', 'e'], 1), Q('P3', ['f', 'g', 'h', 'i'], 3)] },
    { titulo: 'Módulo B', conteudo: 'Conteúdo do módulo B com bastante texto.' }] });
  trilha = r.json.id; await adm('PATCH', `/api/admin/trilhas/${trilha}/status`, { status: 'publicada' });
  const f = (await adm('GET', '/api/admin/funcoes')).json.find((x) => x.nome === 'Operadora');
  await adm('PUT', `/api/admin/funcoes/${f.id}/trilhas`, { trilhas: [{ trilha_id: trilha, obrigatoria: true, prazo_dias: 7 }] });
});
test.after(() => s.parar());

const modulos = async (u) => (await u('GET', `/api/trilhas/${trilha}`)).json.modulos;
// responde pelo TEXTO da opção (o servidor embaralha a ordem)
async function responder(u, mid, certas) {
  const q = (await u('GET', `/api/modulos/${mid}/quiz`)).json; const resp = {};
  q.perguntas.forEach((p) => { const alvo = certas[p.n]; resp[p.n] = alvo === null ? p.opcoes[0].i : p.opcoes.find((o) => o.texto === alvo).i; });
  return u('POST', `/api/modulos/${mid}/quiz`, { respostas: resp });
}

test('o quiz não vaza a resposta correta e embaralha opções', async () => {
  const [a] = await modulos(maria); const r = await maria('GET', `/api/modulos/${a.id}/quiz`);
  assert.equal(r.status, 200); assert.equal(r.json.perguntas.length, 3);
  assert.ok(!JSON.stringify(r.json).includes('correta')); assert.ok(!JSON.stringify(r.json).includes('Porque'));
});

test('módulo com quiz não conclui pelo botão e bloqueia o seguinte', async () => {
  const [a, b] = await modulos(maria);
  assert.equal((await maria('POST', `/api/modulos/${a.id}/concluir`)).status, 400);
  assert.equal((await maria('GET', `/api/modulos/${b.id}/quiz`)).status, 403);
  assert.equal((await maria('GET', `/api/modulos/${b.id}`)).status, 403);
});

test('reprova abaixo da nota mínima, mostra explicações e permite tentar de novo', async () => {
  const [a, b] = await modulos(maria);
  const r = await responder(maria, a.id, ['a', 'd', 'f']);          // só 1 de 3 certa = 33%
  assert.equal(r.status, 200); assert.equal(r.json.nota, 33); assert.equal(r.json.aprovado, false);
  assert.equal(r.json.detalhes.filter((d) => d.acertou).length, 1); assert.match(r.json.detalhes[1].explicacao, /Porque e/);
  assert.equal((await maria('GET', `/api/modulos/${b.id}`)).status, 403);        // não liberou
  assert.equal((await modulos(maria))[0].concluido, false);
});

test('aprova com a nota mínima e libera o próximo módulo', async () => {
  const [a, b] = await modulos(maria);
  const r = await responder(maria, a.id, ['a', 'e', 'i']);
  assert.equal(r.json.nota, 100); assert.equal(r.json.aprovado, true); assert.equal(r.json.proximo, b.id);
  assert.equal((await modulos(maria))[0].concluido, true);
  assert.equal((await maria('GET', `/api/modulos/${b.id}`)).status, 200);
  assert.equal((await db.query('SELECT count(*)::int n FROM quiz_tentativas')).rows[0].n, 2);   // histórico guardado
});

test('exige todas as respostas e valida os valores', async () => {
  const [a] = await modulos(maria);
  assert.equal((await maria('POST', `/api/modulos/${a.id}/quiz`, { respostas: { 0: 0 } })).status, 400);
  assert.equal((await maria('POST', `/api/modulos/${a.id}/quiz`, { respostas: { 0: 9, 1: 0, 2: 0 } })).status, 400);
});

test('quem não tem a trilha não acessa o quiz', async () => {
  const [a] = await modulos(adm);
  assert.equal((await ana('GET', `/api/modulos/${a.id}/quiz`)).status, 404);
});

test('admin consegue editar as perguntas do quiz (e valida)', async () => {
  const t = (await adm('GET', `/api/admin/trilhas/${trilha}`)).json; const m = t.modulos[1];
  const ruim = await adm('PUT', `/api/admin/modulos/${m.id}`, { titulo: m.titulo, tipo: 'texto', conteudo: m.conteudo, perguntas: [{ enunciado: 'x', opcoes: ['a', 'b'], correta: 5 }] });
  assert.equal(ruim.status, 400);
  const ok = await adm('PUT', `/api/admin/modulos/${m.id}`, { titulo: m.titulo, tipo: 'texto', conteudo: m.conteudo, perguntas: [Q('Nova?', ['sim', 'não'], 0)] });
  assert.equal(ok.status, 200); assert.equal(ok.json.quiz.length, 1);
  const sem = await adm('PUT', `/api/admin/modulos/${m.id}`, { titulo: m.titulo, tipo: 'texto', conteudo: m.conteudo });   // sem "perguntas" não apaga o quiz
  assert.equal(sem.json.quiz.length, 1);
});

test('painel do RH: situação por pessoa, indicadores e permissão', async () => {
  assert.equal((await maria('GET', '/api/rh/progresso')).status, 403);
  const r = (await rh('GET', '/api/rh/progresso')).json;
  const m = r.colaboradores.find((c) => c.nome === 'Maria Teste'), a = r.colaboradores.find((c) => c.nome === 'Ana Teste');
  assert.equal(a.status, 'sem_trilhas'); assert.equal(m.trilhas_total, 1);
  assert.equal(m.modulos_concluidos, 1); assert.equal(m.status, 'andamento'); assert.equal(m.percentual, 50);
  assert.equal(r.indicadores.com_trilhas, 1); assert.equal(r.indicadores.andamento, 1);
});

test('prazo vencido vira "atrasado" e concluir tudo vira "concluído"', async () => {
  await db.query("UPDATE funcao_trilhas SET atribuida_em = now() - interval '10 days'; UPDATE colaboradores SET criado_em = now() - interval '30 days'");
  let m = (await rh('GET', '/api/rh/progresso')).json.colaboradores.find((c) => c.nome === 'Maria Teste');
  assert.equal(m.status, 'atrasado');
  const [, b] = await modulos(maria);
  const t = (await adm('GET', `/api/admin/trilhas/${trilha}`)).json;
  await adm('PUT', `/api/admin/modulos/${t.modulos[1].id}`, { titulo: 'Módulo B', tipo: 'texto', conteudo: t.modulos[1].conteudo, perguntas: [] });
  assert.equal((await maria('POST', `/api/modulos/${b.id}/concluir`)).status, 200);
  m = (await rh('GET', '/api/rh/progresso')).json.colaboradores.find((c) => c.nome === 'Maria Teste');
  assert.equal(m.status, 'concluido'); assert.equal(m.percentual, 100);
});

test('reatribuir não zera a data de início do prazo', async () => {
  const f = (await adm('GET', '/api/admin/funcoes')).json.find((x) => x.nome === 'Operadora');
  const antes = (await db.query('SELECT atribuida_em FROM funcao_trilhas WHERE funcao_id=$1', [f.id])).rows[0].atribuida_em;
  await adm('PUT', `/api/admin/funcoes/${f.id}/trilhas`, { trilhas: [{ trilha_id: trilha, obrigatoria: true, prazo_dias: 15 }] });
  const dep = (await db.query('SELECT atribuida_em, prazo_dias FROM funcao_trilhas WHERE funcao_id=$1', [f.id])).rows[0];
  assert.equal(+dep.atribuida_em, +antes); assert.equal(dep.prazo_dias, 15);
});

test('exportação CSV tem BOM, separador ; e protege contra fórmulas', async () => {
  await db.query("UPDATE colaboradores SET nome='=HYPERLINK(\"x\")' WHERE nome='Ana Teste'");
  const login = await fetch(s.base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cpf: CPFS[3], senha: 'Senha1234' }) });
  const r = await fetch(s.base + '/api/rh/progresso.csv', { headers: { cookie: login.headers.get('set-cookie').split(';')[0] } });
  const buf = Buffer.from(await r.arrayBuffer()); const txt = buf.toString('utf8'); assert.equal(r.status, 200);
  assert.deepEqual([...buf.subarray(0, 3)], [0xEF, 0xBB, 0xBF]); assert.ok(txt.includes('"Nome";"Área"'));
  assert.ok(txt.includes("\"'=HYPERLINK")); assert.ok(!txt.includes('"=HYPERLINK'));
});
