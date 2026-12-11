iniciarPagina().then(async (u) => {
  if (!u) return;
  const id = qs('id'); const r = await api('GET', '/api/modulos/' + encodeURIComponent(id));
  if (!r.ok) { $('t').textContent = r.json?.erro || 'Módulo não encontrado'; $('ok').hidden = true; return; }
  const m = r.json; $('voltar').href = '/trilha.html?id=' + m.trilha_id; $('pos').textContent = `Módulo ${m.ordem} de ${m.total}`;
  $('t').textContent = m.titulo; $('c').innerHTML = renderTexto(m.conteudo);
  if (m.anexo) $('anexo').innerHTML = `<a class="item" href="/api/modulos/${m.id}/anexo" target="_blank" rel="noopener"><b>📄 ${esc(m.anexo.nome)}</b><div class="mini">${(m.anexo.bytes / 1048576).toFixed(1)} MB · abrir PDF</div></a>`;
  if (m.anterior) { $('ant').hidden = false; $('ant').onclick = () => (location.href = '/modulo.html?id=' + m.anterior); }
  $('ok').textContent = m.proximo ? 'Concluir e continuar' : 'Concluir módulo';
  $('ok').onclick = async () => {
    const c = await api('POST', `/api/modulos/${m.id}/concluir`);
    if (!c.ok) { $('e').textContent = c.json?.erro || 'Erro'; return; }
    location.href = m.proximo ? '/modulo.html?id=' + m.proximo : '/trilha.html?id=' + m.trilha_id;
  };
});
