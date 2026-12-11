iniciarPagina().then(async (u) => {
  if (!u) return;
  const r = await api('GET', '/api/trilhas/' + encodeURIComponent(qs('id')));
  if (!r.ok) { $('t').textContent = 'Trilha não encontrada'; return; }
  const t = r.json, total = t.modulos.length, feitos = t.modulos.filter((m) => m.concluido).length, pct = total ? Math.round((feitos / total) * 100) : 0;
  const prox = t.modulos.find((m) => !m.concluido);
  $('t').textContent = t.titulo; $('d').textContent = t.descricao || ''; $('b').style.width = pct + '%';
  $('capa').innerHTML = `<div class="capa grande c${t.id % 4}"><div><div class="etq">Trilha</div><h3>${esc(t.titulo)}</h3></div>${feitos === total ? '<span class="feito">✓ Concluída</span>' : `<div><div class="barra"><i style="width:${pct}%"></i></div><small>${pct}% concluído</small></div>`}</div>`;
  $('chips').innerHTML = `<span class="chip cinza">${total} capítulo${total === 1 ? '' : 's'}</span>`;
  $('p').textContent = `${feitos} de ${total} capítulos · ${pct}%`;
  if (feitos === total && total) $('acao').innerHTML = '<a class="btn-link" href="/certificados.html">Ver meu certificado</a>';
  else if (prox) $('acao').innerHTML = `<a class="btn-link" href="/modulo.html?id=${prox.id}">${feitos ? 'Continuar' : 'Começar'}: ${esc(prox.titulo)}</a>`;
  const cert = [`Nota mínima ${t.nota_minima}% nos quizzes`];
  if (t.tem_validade && t.validade_meses) cert.push(`válido por ${t.validade_meses} meses`);
  cert.push('assinado pelo RH e pelo gestor da área');
  $('cert').innerHTML = `<b>Certificado ao concluir</b><span class="mini">${cert.join(' · ')}</span>`;
  $('lista').innerHTML = t.modulos.map((m) => {
    const estado = m.concluido ? '<span class="chip">✓ Concluído</span>' : m.bloqueado ? '<span class="chip cinza">Bloqueado</span>' : '<span class="chip alerta">Em andamento</span>';
    const inner = `<span class="n">${m.ordem}</span><span class="t"><b>${esc(m.titulo)}</b><span class="mini">${m.tipo === 'pdf' ? 'Material em PDF' : 'Leitura'}${m.perguntas ? ` · quiz de ${m.perguntas} perguntas` : ''}</span></span>${estado}`;
    return m.bloqueado && u.papel !== 'admin' ? `<div class="cap bloq">${inner}</div>` : `<a class="cap" href="/modulo.html?id=${m.id}">${inner}</a>`;
  }).join('');
});
