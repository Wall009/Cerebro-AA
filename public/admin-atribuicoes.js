let modo = 'funcao', funcoes = [], pessoas = [], trilhas = [], sel = null;
const alvos = () => (modo === 'funcao' ? funcoes : pessoas.filter((p) => (p.nome + ' ' + (p.funcao || '')).toLowerCase().includes($('busca').value.toLowerCase())).slice(0, 40));
function lista() {
  $('alvos').innerHTML = alvos().map((a) => `<a href="#" class="item${sel?.id === a.id ? ' sel' : ''}" data-i="${a.id}" style="margin-top:8px;padding:12px 14px"><b>${esc(a.nome)}</b>
    <div class="mini">${modo === 'funcao' ? `${esc(a.area)} · ${a.colaboradores} colab. · ${a.trilhas.length} trilha(s)` : `${esc(a.area || '—')} · ${esc(a.funcao || 'sem função')}${a.trilhas ? ' · ' + a.trilhas.length + ' individual(is)' : ''}`}</div></a>`).join('')
    || '<p class="mini">Nada encontrado. Importe os colaboradores primeiro.</p>';
}
function painel() {
  $('fn').textContent = sel.nome; $('salvar').hidden = false; $('ok').textContent = '';
  $('fc').textContent = modo === 'funcao' ? `${sel.area} · ${sel.colaboradores} colaboradores nesta função` : `Atribuição individual: vale só para esta pessoa, além das trilhas da função dela (${sel.funcao || 'sem função'}).`;
  $('trilhas').innerHTML = trilhas.map((t) => {
    const a = (sel.trilhas || []).find((x) => x.trilha_id === t.id);
    return `<div class="item" style="margin-top:8px"><div class="linha" style="margin:0"><label><input type="checkbox" data-t="${t.id}" ${a ? 'checked' : ''}> <b>${esc(t.titulo)}</b></label>
      <span class="chip ${t.status === 'publicada' ? '' : 'cinza'}">${t.status === 'publicada' ? 'Publicada' : 'Rascunho — não aparece ainda'}</span></div>
      <div class="linha"><label><input type="checkbox" data-o="${t.id}" ${!a || a.obrigatoria ? 'checked' : ''}> Obrigatória</label>
      <label>Prazo (dias) <input class="pequeno" type="number" min="1" data-p="${t.id}" value="${a?.prazo_dias ?? ''}"></label></div></div>`;
  }).join('') || '<p class="mini">Crie ou importe trilhas primeiro.</p>';
}
async function trocar(m) {
  modo = m; sel = null; $('busca').hidden = m === 'funcao'; $('salvar').hidden = true; $('trilhas').innerHTML = ''; $('fn').textContent = 'Escolha na lista ao lado'; $('fc').textContent = '';
  $('aba-f').className = m === 'funcao' ? '' : 'sec'; $('aba-p').className = m === 'pessoa' ? '' : 'sec'; lista();
}
$('aba-f').onclick = () => trocar('funcao'); $('aba-p').onclick = () => trocar('pessoa'); $('busca').oninput = lista;
$('alvos').onclick = async (e) => {
  const a = e.target.closest('a[data-i]'); if (!a) return; e.preventDefault();
  sel = alvos().find((x) => x.id === Number(a.dataset.i));
  if (modo === 'pessoa') sel.trilhas = (await api('GET', `/api/admin/colaboradores/${sel.id}/trilhas`)).json;
  lista(); painel();
};
$('salvar').onclick = async () => {
  $('e').textContent = ''; $('ok').textContent = '';
  const marcadas = [...document.querySelectorAll('input[data-t]:checked')].map((c) => {
    const t = c.dataset.t; const p = document.querySelector(`input[data-p="${t}"]`).value;
    return { trilha_id: Number(t), obrigatoria: document.querySelector(`input[data-o="${t}"]`).checked, prazo_dias: p ? Number(p) : null };
  });
  const url = modo === 'funcao' ? `/api/admin/funcoes/${sel.id}/trilhas` : `/api/admin/colaboradores/${sel.id}/trilhas`;
  const r = await api('PUT', url, { trilhas: marcadas });
  if (!r.ok) { $('e').textContent = r.json?.erro || 'Erro'; return; }
  sel.trilhas = marcadas; $('ok').textContent = 'Atribuições salvas.'; lista();
};
iniciarPagina(['admin']).then(async (u) => {
  if (!u) return;
  funcoes = (await api('GET', '/api/admin/funcoes')).json; trilhas = (await api('GET', '/api/admin/trilhas')).json;
  pessoas = (await api('GET', '/api/colaboradores')).json.filter((c) => c.ativo); lista();
});
