const crypto = require('crypto');
const config = require('./config');

const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');

function validarCpf(v) {
  const c = soDigitos(v);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  for (const t of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(c[i]) * (t + 1 - i);
    const d = ((soma * 10) % 11) % 10;
    if (d !== Number(c[t])) return false;
  }
  return true;
}
const hashCpf = (v) => crypto.createHmac('sha256', config.cpfSecret()).update(soDigitos(v)).digest('hex');
const key = () => crypto.createHash('sha256').update('cpf-enc:' + config.cpfSecret()).digest();
function cifrarCpf(v) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(soDigitos(v), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}
function decifrarCpf(s) {
  const [iv, tag, enc] = s.split('.').map((x) => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}
const mascararCpf = (v) => { const c = soDigitos(v); return `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**`; };
const formatarCpf = (v) => soDigitos(v).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');

module.exports = { soDigitos, validarCpf, hashCpf, cifrarCpf, decifrarCpf, mascararCpf, formatarCpf };
