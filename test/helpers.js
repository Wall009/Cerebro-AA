process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ||= 'postgres://postgres@localhost:5433/cerebro_test?host=/tmp';
process.env.JWT_SECRET = 'segredo-de-teste-jwt-1234567890';
process.env.CPF_SECRET = 'segredo-de-teste-cpf-1234567890-abcdef';
process.env.APP_URL = 'http://teste.local';
process.env.UPLOAD_DIR = require('path').join(require('os').tmpdir(), 'cerebro-uploads-teste');
const http = require('http');
const db = require('../src/db');
const migrate = require('../src/migrate');
const criarApp = require('../src/app');

async function iniciar() {
  await migrate();
  await db.query('TRUNCATE certificados, assinaturas, quiz_tentativas, colaborador_trilhas, progresso_modulos, funcao_trilhas, modulos, trilhas, primeiro_acesso_tokens, colaboradores, funcoes, areas RESTART IDENTITY CASCADE');
  const server = http.createServer(criarApp()); await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, async parar() { await new Promise((r) => server.close(r)); await db.close(); } };
}
// cliente HTTP simples com cookie
function cliente(base) {
  let cookie = '';
  return async (metodo, rota, corpo, opcoes = {}) => {
    const headers = { cookie, ...(opcoes.headers || {}) };
    let body;
    if (corpo instanceof FormData) body = corpo; else if (corpo) { headers['content-type'] = 'application/json'; body = JSON.stringify(corpo); }
    const r = await fetch(base + rota, { method: metodo, headers, body });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    if (opcoes.raw) return { status: r.status, headers: r.headers, buf: Buffer.from(await r.arrayBuffer()) };
    let json = null; try { json = await r.json(); } catch {}
    return { status: r.status, json };
  };
}
const CPFS = ['52998224725', '11144477735', '39053344705', '16899535009', '71428793860'];
const tokenDoLink = (l) => new URL(l).searchParams.get('token');
module.exports = { iniciar, cliente, CPFS, tokenDoLink };
