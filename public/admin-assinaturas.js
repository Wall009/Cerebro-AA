function form(prefixo, url, d, extra = '') {
  const tem = d?.tem_imagem;
  return `<form data-url="${url}" class="linha" style="align-items:flex-end;margin:8px 0 0">
    <div style="flex:1;min-width:180px"><label>Nome</label><input name="nome" value="${esc(d?.nome || '')}" maxlength="100" required></div>
    <div style="flex:1;min-width:160px"><label>Cargo</label><input name="cargo" value="${esc(d?.cargo || '')}" maxlength="100" required></div>
    <div style="min-width:220px"><label>Imagem da assinatura (PNG ou JPG)</label><input type="file" name="imagem" accept="image/png,image/jpeg"></div>
    ${tem ? `<img src="${url}/imagem?${Date.now()}" alt="Assinatura atual" style="height:48px;background:#fff;border:1px solid #E6EEE9;border-radius:8px;padding:4px">` : ''}
    <button type="submit" style="width:auto;margin:0;padding:0 20px">Salvar</button><span class="erro" style="margin:0;min-height:0"></span></form>${extra}`;
}
async function carregar() {
  const { json } = await api('GET', '/api/admin/assinaturas');
  $('rh').innerHTML = form('rh', '/api/admin/assinaturas/rh', json.rh);
  $('areas').innerHTML = json.areas.map((a) => `<div class="item"><div class="linha" style="margin:0;justify-content:space-between"><b>${esc(a.area)}</b>
    <span><span class="mini">${a.colaboradores} colaborador(es)</span> ${a.tem_imagem && a.nome ? '<span class="chip">Cadastrado</span>' : '<span class="chip alerta">Pendente</span>'}</span></div>${form('a' + a.area_id, '/api/admin/assinaturas/areas/' + a.area_id, a)}</div>`).join('');
}
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-url]'); if (!f) return; e.preventDefault();
  const fd = new FormData(f); if (!fd.get('imagem')?.size) fd.delete('imagem');
  const erro = f.querySelector('.erro'); erro.textContent = '';
  const r = await api('PUT', f.dataset.url, fd);
  if (!r.ok) { erro.textContent = r.json?.erro || 'Erro ao salvar'; return; }
  await carregar();
  $('msg').textContent = r.json.emitidos ? `Salvo. ${r.json.emitidos} certificado(s) que estavam aguardando foram emitidos.` : 'Salvo.';
});
iniciarPagina(['admin']).then((u) => { if (u) carregar(); });
