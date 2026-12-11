let funcoes = [], trilhas = [], sel = null;
function lista() {
  $('funcoes').innerHTML = funcoes.map((f) => `<a href="#" class="item${sel?.id === f.id ? ' sel' : ''}" data-f="${f.id}" style="margin-top:8px;padding:12px 14px"><b>${esc(f.nome)}</b><div class="mini">${esc(f.area)} · ${f.colaboradores} colab. · ${f.trilhas.length} trilha(s)</div></a>`).join('') || '<p class="mini">Nenhuma função ainda. Importe os colaboradores primeiro.</p>';
}
function painel() {
  $('fn').textContent = sel.nome; $('fc').textContent = `${sel.area} · ${sel.colaboradores} colaboradores nesta função`; $('salvar').hidden = false; $('ok').textContent = '';
  $('trilhas').innerHTML = trilhas.map((t) => {
    const a = sel.trilhas.find((x) => x.trilha_id === t.id);
    return `<div class="item" style="margin-top:8px"><div class="linha" style="margin:0"><label><input type="checkbox" data-t="${t.id}" ${a ? 'checked' : ''}> <b>${esc(t.titulo)}</b></label>
      <span class="chip ${t.status === 'publicada' ? '' : 'cinza'}">${t.status === 'publicada' ? 'Publicada' : 'Rascunho'}</span></div>
      <div class="linha"><label><input type="checkbox" data-o="${t.id}" ${!a || a.obrigatoria ? 'checked' : ''}> Obrigatória</label>
      <label>Prazo (dias) <input class="pequeno" type="number" min="1" data-p="${t.id}" value="${a?.prazo_dias ?? ''}"></label></div></div>`;
  }).join('') || '<p class="mini">Crie trilhas primeiro.</p>';
}
$('funcoes').onclick = (e) => { const a = e.target.closest('a[data-f]'); if (!a) return; e.preventDefault(); sel = funcoes.find((f) => f.id === Number(a.dataset.f)); lista(); painel(); };
$('salvar').onclick = async () => {
  $('e').textContent = ''; $('ok').textContent = '';
  const marcadas = [...document.querySelectorAll('input[data-t]:checked')].map((c) => {
    const t = c.dataset.t; const p = document.querySelector(`input[data-p="${t}"]`).value;
    return { trilha_id: Number(t), obrigatoria: document.querySelector(`input[data-o="${t}"]`).checked, prazo_dias: p ? Number(p) : null };
  });
  const r = await api('PUT', `/api/admin/funcoes/${sel.id}/trilhas`, { trilhas: marcadas });
  if (!r.ok) { $('e').textContent = r.json?.erro || 'Erro'; return; }
  sel.trilhas = marcadas; $('ok').textContent = 'Atribuições salvas.'; lista();
};
iniciarPagina(['admin']).then(async (u) => { if (!u) return; funcoes = (await api('GET', '/api/admin/funcoes')).json; trilhas = (await api('GET', '/api/admin/trilhas')).json; lista(); });
