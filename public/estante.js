let trilha = null, timer;
const marcar = (txt, q) => {
  const e = esc(txt); if (!q) return e;
  const re = new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  return e.replace(re, (m) => `<mark>${m}</mark>`);
};
async function buscar() {
  const q = $('q').value.trim();
  const { json: j } = await api('GET', `/api/estante?q=${encodeURIComponent(q)}${trilha ? '&trilha=' + trilha : ''}`);
  $('filtros').innerHTML = j.trilhas.length > 1 ? `<button class="pilula${trilha ? '' : ' on'}" data-t="">Todas as trilhas</button>` + j.trilhas.map((t) => `<button class="pilula${trilha === t.id ? ' on' : ''}" data-t="${t.id}">${esc(t.titulo)}</button>`).join('') : '';
  document.querySelectorAll('.pilula').forEach((b) => (b.onclick = () => { trilha = b.dataset.t ? Number(b.dataset.t) : null; buscar(); }));
  if (q.length < 2) { $('cont').textContent = j.trilhas.length ? 'Digite ao menos 2 letras para buscar.' : 'Você ainda não concluiu nenhum capítulo. Quando concluir, ele aparece aqui.'; $('res').innerHTML = ''; return; }
  $('cont').textContent = j.resultados.length ? `${j.resultados.length} resultado${j.resultados.length === 1 ? '' : 's'} para “${q}”` : `Nada encontrado para “${q}”.`;
  $('res').innerHTML = j.resultados.map((r) => `<a class="resultado" href="/modulo.html?id=${r.id}"><div style="flex:1;min-width:0"><h3>${marcar(r.titulo, q)}</h3><span class="chip">${esc(r.trilha_titulo)} · cap. ${r.ordem}</span><p>${marcar(r.trecho, q)}</p></div><span class="ab">Abrir</span></a>`).join('');
}
iniciarPagina().then((u) => {
  if (!u) return;
  const q0 = qs('q'); if (q0) $('q').value = q0;
  $('f').onsubmit = (e) => { e.preventDefault(); buscar(); };
  $('q').oninput = () => { clearTimeout(timer); timer = setTimeout(buscar, 250); };
  buscar();
});
