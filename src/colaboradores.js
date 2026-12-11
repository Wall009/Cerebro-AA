const crypto = require('crypto');
const db = require('./db');
const config = require('./config');
const { soDigitos, validarCpf, hashCpf, cifrarCpf } = require('./cpf');

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

async function obterFuncaoId(client, areaNome, funcaoNome) {
  if (!areaNome || !funcaoNome) return null;
  const a = await client.query(
    `INSERT INTO areas(nome) VALUES ($1) ON CONFLICT (nome) DO UPDATE SET nome=EXCLUDED.nome RETURNING id`, [areaNome.trim()]);
  const f = await client.query(
    `INSERT INTO funcoes(area_id,nome) VALUES ($1,$2) ON CONFLICT (area_id,nome) DO UPDATE SET nome=EXCLUDED.nome RETURNING id`,
    [a.rows[0].id, funcaoNome.trim()]);
  return f.rows[0].id;
}

function validar(d) {
  const erros = [];
  if (!d.nome || d.nome.trim().length < 3) erros.push('nome inválido');
  if (!validarCpf(d.cpf)) erros.push('CPF inválido');
  const w = soDigitos(d.whatsapp);
  if (w.length < 10 || w.length > 13) erros.push('WhatsApp inválido');
  if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) erros.push('e-mail inválido');
  if (!d.area || !d.funcao) erros.push('área e função são obrigatórias');
  return erros;
}

async function gerarToken(client, colaboradorId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await client.query('UPDATE primeiro_acesso_tokens SET usado_em=now() WHERE colaborador_id=$1 AND usado_em IS NULL', [colaboradorId]);
  await client.query(
    `INSERT INTO primeiro_acesso_tokens(colaborador_id,token_hash,expira_em) VALUES ($1,$2, now() + ($3 || ' hours')::interval)`,
    [colaboradorId, sha(token), String(config.tokenHoras())]);
  return token;
}
const linkPrimeiroAcesso = (token) => `${config.appUrl()}/primeiro-acesso?token=${token}`;

async function criar(client, d, papel = 'colaborador') {
  const funcaoId = await obterFuncaoId(client, d.area, d.funcao);
  const r = await client.query(
    `INSERT INTO colaboradores(nome,cpf_hash,cpf_cifrado,whatsapp,email,funcao_id,papel)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [d.nome.trim(), hashCpf(d.cpf), cifrarCpf(d.cpf), soDigitos(d.whatsapp), d.email?.trim() || null, funcaoId, papel]);
  const id = r.rows[0].id;
  const token = await gerarToken(client, id);
  return { id, token, link: linkPrimeiroAcesso(token) };
}

// Avisa o n8n (que envia o WhatsApp). Falha aqui NUNCA derruba o cadastro.
async function notificarN8n(evento, payload) {
  const url = config.n8nWebhook();
  if (!url) return false;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ evento, ...payload }), signal: AbortSignal.timeout(5000) });
    return r.ok;
  } catch { return false; }
}

module.exports = { validar, criar, gerarToken, linkPrimeiroAcesso, notificarN8n, sha };
