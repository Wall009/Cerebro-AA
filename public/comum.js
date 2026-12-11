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
  const livro = ['/inicio.html', '/trilha.html', '/modulo.html', '/quiz.html'];
  const itens = [['/inicio.html', 'Biblioteca'], ['/estante.html', 'Minha estante'], ['/certificados.html', 'Meus certificados']];
  const gestao = [];
  if (['rh', 'admin'].includes(u.papel)) gestao.push(['/progresso.html', 'Progresso'], ['/rh-certificados.html', 'Certificados'], ['/colaboradores.html', 'Colaboradores'], ['/importar.html', 'Importar']);
  if (u.papel === 'admin') gestao.push(['/admin-trilhas.html', 'Trilhas'], ['/admin-atribuicoes.html', 'Atribuições'], ['/admin-assinaturas.html', 'Assinaturas']);
  const ativo = (h) => location.pathname === h || (h === '/inicio.html' && livro.includes(location.pathname));
  const link = ([h, t]) => `<a href="${h}"${ativo(h) ? ' class="ativo"' : ''}>${t}</a>`;
  const principal = document.querySelector('main');
  if (principal && !document.querySelector('.app')) {
    principal.querySelectorAll('.logo-img, nav#nav').forEach((x) => x.remove());
    const app = document.createElement('div'); app.className = 'app';
    const lat = document.createElement('aside'); lat.className = 'lateral';
    lat.innerHTML = `<div><div class="placa"><img src="/img/logo.png" alt="Grupo AA Alternativa"></div>
      <nav id="nav">${itens.map(link).join('')}${gestao.length ? '<div class="grupo">Gestão</div>' + gestao.map(link).join('') : ''}</nav></div>
      <div class="usuario"><div class="av">${esc((u.nome || '?')[0].toUpperCase())}</div><div class="quem"><b>${esc(u.nome)}</b><span>${esc({ colaborador: 'Colaborador', rh: 'RH', admin: 'Administrador' }[u.papel] || '')}</span></div><a href="#" id="sair">Sair</a></div>`;
    const dir = document.createElement('div'); dir.style.flex = '1'; dir.style.minWidth = '0';
    dir.innerHTML = '<div class="topo-mobile"><img src="/img/logo.png" alt="Grupo AA Alternativa"></div>';
    const pr = document.createElement('div'); pr.className = 'principal'; pr.appendChild(principal); dir.appendChild(pr);
    app.append(lat, dir); document.body.prepend(app);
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
