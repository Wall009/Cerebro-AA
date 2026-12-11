iniciarPagina().then(async (u) => {
  if (!u) return;
  const r = await api('GET', '/api/trilhas/' + encodeURIComponent(qs('id')));
  if (!r.ok) { $('t').textContent = 'Trilha não encontrada'; return; }
  const t = r.json, feitos = t.modulos.filter((m) => m.concluido).length, pct = Math.round((feitos / t.modulos.length) * 100);
  $('t').textContent = t.titulo; $('d').textContent = t.descricao; $('b').style.width = pct + '%';
  $('p').textContent = `${feitos} de ${t.modulos.length} módulos · ${pct}%`;
  if (feitos === t.modulos.length) $('p').innerHTML += ' · <b>Trilha concluída!</b> <a href="/certificados.html">Ver meu certificado</a>';
  $('lista').innerHTML = t.modulos.map((m) => {
    const estado = m.concluido ? '<span class="chip">Concluído</span>' : m.bloqueado ? '<span class="chip cinza">Bloqueado</span>' : '<span class="chip alerta">Disponível</span>';
    const inner = `${estado}<h3 style="margin-top:8px">${m.ordem}. ${esc(m.titulo)}</h3><div class="mini">${m.tipo === 'pdf' ? 'Material em PDF' : 'Leitura'}${m.perguntas ? ` · quiz de ${m.perguntas} perguntas` : ''}</div>`;
    return m.bloqueado && u.papel !== 'admin' ? `<div class="item bloq">${inner}</div>` : `<a class="item" href="/modulo.html?id=${m.id}">${inner}</a>`;
  }).join('');
});
