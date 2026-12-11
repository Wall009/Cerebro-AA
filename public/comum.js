const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function api(metodo, url, corpo) {
  const opt = { method: metodo, headers: {} };
  if (corpo instanceof FormData) opt.body = corpo; else if (corpo) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(corpo); }
  const r = await fetch(url, opt);
  if (r.status === 401) { location.href = '/'; throw new Error('sessão'); }
  let json = null; try { json = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, json };
}
// Carrega o usuário, monta o menu e (opcional) exige papel.
async function iniciarPagina(papeis) {
  const { ok, json: u } = await api('GET', '/api/auth/me');
  if (!ok) { location.href = '/'; return null; }
  if (papeis && !papeis.includes(u.papel)) { location.href = '/inicio.html'; return null; }
  const itens = [['/inicio.html', 'Minhas trilhas'], ['/certificados.html', 'Meus certificados']];
  if (['rh', 'admin'].includes(u.papel)) itens.push(['/progresso.html', 'Progresso'], ['/rh-certificados.html', 'Certificados'], ['/colaboradores.html', 'Colaboradores'], ['/importar.html', 'Importar']);
  if (u.papel === 'admin') itens.push(['/admin-trilhas.html', 'Trilhas'], ['/admin-atribuicoes.html', 'Atribuições'], ['/admin-assinaturas.html', 'Assinaturas']);
  const nav = $('nav');
  if (nav) {
    nav.innerHTML = itens.map(([h, t]) => `<a href="${h}"${location.pathname === h ? ' class="ativo"' : ''}>${t}</a>`).join('') + '<a href="#" id="sair" style="margin-left:auto;color:#5B6B62">Sair</a>';
    $('sair').onclick = async (e) => { e.preventDefault(); await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/'; };
  }
  return u;
}
const qs = (k) => new URLSearchParams(location.search).get(k);
// Texto simples → HTML seguro: parágrafos, listas com "- " e linhas numeradas.
function renderTexto(t) {
  return String(t || '').split(/\n{2,}/).map((bloco) => {
    const linhas = bloco.split('\n');
    if (linhas.every((l) => /^\s*[-•]\s+/.test(l))) return '<ul>' + linhas.map((l) => `<li>${esc(l.replace(/^\s*[-•]\s+/, ''))}</li>`).join('') + '</ul>';
    if (linhas.every((l) => /^\s*\d+[.)]\s+/.test(l))) return '<ol>' + linhas.map((l) => `<li>${esc(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('') + '</ol>';
    return '<p>' + linhas.map(esc).join('<br>') + '</p>';
  }).join('');
}
