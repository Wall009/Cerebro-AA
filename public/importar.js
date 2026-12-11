iniciarPagina(['rh', 'admin']);
async function enviar(query) {
  $('e').textContent = ''; if (!$('arq').files[0]) { $('e').textContent = 'Escolha o arquivo primeiro.'; return null; }
  const fd = new FormData(); fd.append('arquivo', $('arq').files[0]);
  const r = await fetch('/api/importacao' + query, { method: 'POST', body: fd }); const j = await r.json();
  if (!r.ok && !j.total) { $('e').textContent = j.erro || 'Erro'; return null; } return j;
}
function mostrar(j, final) {
  const prob = (j.problemas || []).map((p) => `<li>Linha ${p.linha} — ${esc(p.nome)}: ${esc(p.erros.join(', '))}</li>`).join('');
  $('res').hidden = false;
  $('res').innerHTML = (final ? `<b>${j.importados} colaboradores importados.</b><br>` : '') +
    `${j.total} linhas · <b>${j.validas} válidas</b> · ${j.com_problema} com problema` + (prob ? `<ul>${prob}</ul>` : '');
}
$('sim').onclick = async () => { const j = await enviar(''); if (!j) return; mostrar(j, false); $('imp').hidden = !j.validas; };
$('imp').onclick = async () => {
  if (!confirm('Importar as linhas válidas agora?')) return;
  const j = await enviar('?simular=0&ignorar_erros=1'); if (j) { mostrar(j, true); $('imp').hidden = true; }
};
