const { iniciar, cliente, CPFS, tokenDoLink } = require('./helpers');
const test = require('node:test'); const assert = require('node:assert');
const db = require('../src/db');
const { criar } = require('../src/colaboradores');
const XLSX = require('xlsx');

let s, rh, anon;
const dados = (i, extra = {}) => ({ nome: 'Pessoa Teste ' + i, cpf: CPFS[i], whatsapp: '(11) 91234-567' + i, email: `p${i}@x.com`, area: 'Operação', funcao: 'Operadora de triagem', ...extra });

test.before(async () => {
  s = await iniciar(); anon = cliente(s.base); rh = cliente(s.base);
  const c = await db.pool.connect();
  const adm = await criar(c, { ...dados(0), nome: 'Admin Teste' }, 'admin'); c.release();
  const r = await anon('POST', '/api/auth/primeiro-acesso', { token: tokenDoLink(adm.link), senha: 'Senha1234' });
  assert.equal(r.status, 200);
  const l = await rh('POST', '/api/auth/login', { cpf: CPFS[0], senha: 'Senha1234' });
  assert.equal(l.status, 200);
});
test.after(() => s.parar());

test('sem login não acessa API do RH', async () => {
  assert.equal((await anon('GET', '/api/colaboradores')).status, 401);
});

test('login: senha errada e CPF inexistente dão a mesma mensagem', async () => {
  const a = await anon('POST', '/api/auth/login', { cpf: CPFS[0], senha: 'errada123' });
  const b = await anon('POST', '/api/auth/login', { cpf: CPFS[4], senha: 'qualquer123' });
  assert.equal(a.status, 401); assert.deepEqual(a.json, b.json);
});

test('RH cadastra colaborador, ele cria senha pelo link e entra', async () => {
  const r = await rh('POST', '/api/colaboradores', dados(1));
  assert.equal(r.status, 201); assert.match(r.json.link, /^http:\/\/teste\.local\/primeiro-acesso\?token=/);
  const token = tokenDoLink(r.json.link);
  assert.equal((await anon('GET', '/api/auth/primeiro-acesso/' + token)).status, 200);
  assert.equal((await anon('POST', '/api/auth/primeiro-acesso', { token, senha: 'fraca' })).status, 400);
  assert.equal((await anon('POST', '/api/auth/primeiro-acesso', { token, senha: 'Forte12345' })).status, 200);
  // link só vale uma vez
  assert.equal((await anon('POST', '/api/auth/primeiro-acesso', { token, senha: 'Outra12345' })).status, 404);
  // login com formatação de CPF
  const u = cliente(s.base);
  assert.equal((await u('POST', '/api/auth/login', { cpf: '111.444.777-35', senha: 'Forte12345' })).status, 200);
  assert.equal((await u('GET', '/api/auth/me')).json.papel, 'colaborador');
  // colaborador comum não acessa o RH
  assert.equal((await u('GET', '/api/colaboradores')).status, 403);
});

test('não loga sem ter criado a senha', async () => {
  await rh('POST', '/api/colaboradores', dados(2));
  assert.equal((await anon('POST', '/api/auth/login', { cpf: CPFS[2], senha: 'Qualquer123' })).status, 401);
});

test('CPF duplicado e dados inválidos são recusados', async () => {
  assert.equal((await rh('POST', '/api/colaboradores', dados(1))).status, 409);
  assert.equal((await rh('POST', '/api/colaboradores', dados(3, { cpf: '11111111111' }))).status, 400);
});

test('lista mascara o CPF', async () => {
  const r = await rh('GET', '/api/colaboradores');
  assert.ok(r.json.length >= 3); assert.ok(r.json.every((c) => /^\*\*\*\./.test(c.cpf) && !c.cpf_cifrado));
});

test('reenviar link invalida o anterior', async () => {
  const lista = (await rh('GET', '/api/colaboradores')).json; const c2 = lista.find((c) => c.nome.endsWith('2'));
  const antigo = (await db.query('SELECT count(*) FROM primeiro_acesso_tokens WHERE colaborador_id=$1 AND usado_em IS NULL', [c2.id])).rows[0].count;
  assert.equal(antigo, '1');
  const r = await rh('POST', `/api/colaboradores/${c2.id}/reenviar-link`);
  assert.equal(r.status, 200);
  const ativos = (await db.query('SELECT count(*) FROM primeiro_acesso_tokens WHERE colaborador_id=$1 AND usado_em IS NULL', [c2.id])).rows[0].count;
  assert.equal(ativos, '1');
});

test('bloqueia após 5 senhas erradas', async () => {
  const u = cliente(s.base);
  for (let i = 0; i < 5; i++) assert.equal((await u('POST', '/api/auth/login', { cpf: CPFS[1], senha: 'errada123' })).status, 401);
  assert.equal((await u('POST', '/api/auth/login', { cpf: CPFS[1], senha: 'Forte12345' })).status, 429);
});

test('token expirado não funciona', async () => {
  const lista = (await rh('GET', '/api/colaboradores')).json; const c2 = lista.find((c) => c.nome.endsWith('2'));
  await db.query("UPDATE primeiro_acesso_tokens SET expira_em = now() - interval '1 minute' WHERE colaborador_id=$1", [c2.id]);
  const novo = (await rh('POST', `/api/colaboradores/${c2.id}/reenviar-link`)).json;
  await db.query("UPDATE primeiro_acesso_tokens SET expira_em = now() - interval '1 minute' WHERE colaborador_id=$1", [c2.id]);
  assert.equal((await anon('GET', '/api/auth/primeiro-acesso/' + tokenDoLink(novo.link))).status, 404);
});

function planilha(linhas, nome = 'colab.xlsx') {
  const ws = XLSX.utils.json_to_sheet(linhas); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Planilha1');
  const fd = new FormData(); fd.append('arquivo', new Blob([XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })]), nome); return fd;
}
const linha = (i, extra = {}) => ({ Nome: 'Importado ' + i, CPF: CPFS[i], Celular: '11 98888-777' + i, 'E-mail': '', 'Setor': 'Frota', 'Cargo': 'Motorista', ...extra });

test('importação: simula, aponta problemas e só grava quando confirmado', async () => {
  const antes = (await rh('GET', '/api/colaboradores')).json.length;
  const linhas = [linha(4), linha(3, { CPF: '123' }), linha(1)];   // 1 válida, 1 CPF inválido, 1 já cadastrado
  const sim = await rh('POST', '/api/importacao', planilha(linhas));
  assert.equal(sim.status, 200); assert.equal(sim.json.validas, 1); assert.equal(sim.json.com_problema, 2);
  assert.equal((await rh('GET', '/api/colaboradores')).json.length, antes);
  assert.equal((await rh('POST', '/api/importacao?simular=0', planilha(linhas))).status, 422);
  const ok = await rh('POST', '/api/importacao?simular=0&ignorar_erros=1', planilha(linhas));
  assert.equal(ok.status, 201); assert.equal(ok.json.importados, 1);
  const depois = (await rh('GET', '/api/colaboradores')).json;
  assert.equal(depois.length, antes + 1);
  assert.equal(depois.find((c) => c.nome === 'Importado 4').funcao, 'Motorista');
});

test('importação aceita CSV com ponto e vírgula', async () => {
  const csv = 'nome;cpf;whatsapp;email;area;funcao\nCsv Pessoa;12345678909;11977776666;;Financeiro;Analista\n';
  const fd = new FormData(); fd.append('arquivo', new Blob([csv]), 'a.csv');
  const r = await rh('POST', '/api/importacao', fd);
  assert.equal(r.json.validas, 1);
});

test('colaborador comum não importa planilha', async () => {
  await db.query('UPDATE colaboradores SET tentativas_falhas=0, bloqueado_ate=NULL');
  const u = cliente(s.base); await u('POST', '/api/auth/login', { cpf: CPFS[1], senha: 'Forte12345' });
  assert.equal((await u('POST', '/api/importacao', planilha([linha(4)]))).status, 403);
});

test('importação usa o primeiro telefone quando há dois e aceita "Deparmento"', async () => {
  const fd = planilha([{ Nome: 'Dois Telefones', CPF: '15350946056', Telefone: '11 98888-1111 / 11 97777-2222', Deparmento: 'Operacional', 'Função': 'Motorista' }]);
  const r = await rh('POST', '/api/importacao', fd);
  assert.equal(r.json.validas, 1);
});

test('importação exige RH/admin', async () => {
  const r = await anon('POST', '/api/importacao', planilha([linha(4)]));
  assert.equal(r.status, 401);
});
