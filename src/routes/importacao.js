const router = require('express').Router();
const multer = require('multer');
const XLSX = require('xlsx');
const { parse } = require('csv-parse/sync');
const db = require('../db');
const { exigirLogin, exigirPapel } = require('../auth');
const { validar, criar } = require('../colaboradores');
const { soDigitos, hashCpf } = require('../cpf');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
// Se a célula tiver mais de um telefone ("11 9xxxx-xxxx / 11 9yyyy-yyyy"), usa o primeiro válido.
function primeiroTelefone(v) {
  const partes = String(v ?? '').split(/[\/;,]|\s+e\s+|\s+ou\s+/i);
  const bom = partes.find((p) => { const d = soDigitos(p); return d.length >= 10 && d.length <= 13; });
  return bom ?? String(v ?? '').trim();
}
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ALIAS = { nome: ['nome', 'nome completo', 'colaborador'], cpf: ['cpf'], whatsapp: ['whatsapp', 'celular', 'telefone', 'whats'],
  email: ['email', 'e-mail'], area: ['area', 'setor', 'departamento', 'deparmento'], funcao: ['funcao', 'cargo'] };

function lerLinhas(file) {
  let rows;
  if (/\.csv$/i.test(file.originalname)) {
    const txt = file.buffer.toString('utf8').replace(/^﻿/, '');
    const delim = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    rows = parse(txt, { columns: true, skip_empty_lines: true, delimiter: delim, trim: true });
  } else {
    const wb = XLSX.read(file.buffer, { type: 'buffer' });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
  }
  return rows.map((r) => {
    const o = {}; const chaves = Object.keys(r).map((k) => [norm(k), r[k]]);
    for (const [campo, nomes] of Object.entries(ALIAS)) { const f = chaves.find(([k]) => nomes.includes(k)); o[campo] = f ? String(f[1]).trim() : ''; }
    o.whatsapp = primeiroTelefone(o.whatsapp);
    return o;
  });
}

router.post('/', exigirLogin, exigirPapel('rh', 'admin'), upload.single('arquivo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ erro: 'Envie o arquivo no campo "arquivo"' });
  let linhas;
  try { linhas = lerLinhas(req.file); } catch { return res.status(400).json({ erro: 'Não consegui ler o arquivo (use .xlsx ou .csv)' }); }
  if (!linhas.length) return res.status(400).json({ erro: 'Arquivo sem linhas' });
  if (linhas.length > 2000) return res.status(400).json({ erro: 'Máximo de 2000 linhas por importação' });

  const existentes = new Set((await db.query('SELECT cpf_hash FROM colaboradores')).rows.map((r) => r.cpf_hash));
  const vistos = new Set(); const validas = []; const problemas = [];
  linhas.forEach((l, i) => {
    const n = i + 2; const erros = validar(l);
    if (!erros.length) {
      const h = hashCpf(l.cpf);
      if (vistos.has(h)) erros.push('CPF repetido na planilha'); else if (existentes.has(h)) erros.push('CPF já cadastrado');
      vistos.add(h);
    }
    erros.length ? problemas.push({ linha: n, nome: l.nome, erros }) : validas.push(l);
  });
  const resumo = { total: linhas.length, validas: validas.length, com_problema: problemas.length, problemas };
  if (req.query.simular !== '0') return res.json({ simulacao: true, ...resumo });
  if (problemas.length && req.query.ignorar_erros !== '1')
    return res.status(422).json({ erro: 'Há linhas com problema. Corrija ou importe só as válidas (ignorar_erros=1).', ...resumo });

  const c = await db.pool.connect();
  try {
    await c.query('BEGIN');
    for (const l of validas) await criar(c, l);   // tokens ficam prontos; o link é enviado depois pelo RH/n8n
    await c.query('COMMIT');
    res.status(201).json({ importados: validas.length, ...resumo });
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
});

module.exports = router;
