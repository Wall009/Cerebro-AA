async function carregar() {
  const { json: l } = await api('GET', '/api/admin/trilhas');
  $('t').innerHTML = l.map((t) => `<tr><td><b>${esc(t.titulo)}</b></td><td>${t.modulos}</td><td>${t.funcoes}</td>
    <td>${t.tem_validade ? 'Válido ' + t.validade_meses + ' meses' : 'Sem validade'}</td>
    <td><span class="chip ${t.status === 'publicada' ? '' : 'cinza'}">${t.status === 'publicada' ? 'Publicada' : 'Rascunho'}</span></td>
    <td><a href="/admin-trilha.html?id=${t.id}" style="color:#00893B;font-weight:600">Editar</a></td></tr>`).join('') || '<tr><td colspan="6">Nenhuma trilha ainda.</td></tr>';
}
iniciarPagina(['admin']).then((u) => u && carregar());
$('criar').onclick = async () => {
  $('e').textContent = ''; const r = await api('POST', '/api/admin/trilhas', { titulo: $('novo').value });
  r.ok ? (location.href = '/admin-trilha.html?id=' + r.json.id) : ($('e').textContent = r.json?.erro || 'Erro');
};

$('imp').onclick = async () => {
  $('e').textContent = ''; $('ok').textContent = ''; const f = $('arq').files[0];
  if (!f) { $('e').textContent = 'Escolha o arquivo .json primeiro.'; return; }
  let corpo; try { corpo = JSON.parse(await f.text()); } catch { $('e').textContent = 'Arquivo inválido: não é um JSON.'; return; }
  const r = await api('POST', '/api/admin/trilhas/importar', corpo);
  if (!r.ok) { $('e').textContent = r.json?.erro || 'Erro ao importar'; return; }
  $('ok').textContent = `Trilha importada como rascunho: ${r.json.modulos} módulos e ${r.json.perguntas} perguntas de quiz.`; $('arq').value = ''; carregar();
};
