iniciarPagina().then(async (u) => {
  if (!u) return;
  $('t').textContent = 'Olá, ' + u.nome.split(' ')[0] + '!';
  const { json: l } = await api('GET', '/api/minhas-trilhas');
  const feitos = l.reduce((a, t) => a + t.concluidos, 0), total = l.reduce((a, t) => a + t.total, 0);
  $('sub').textContent = l.length ? `Você concluiu ${feitos} de ${total} módulos.` : 'Você ainda não tem trilhas atribuídas. Fale com o RH.';
  $('lista').innerHTML = l.map((t) => {
    const pct = t.total ? Math.round((t.concluidos / t.total) * 100) : 0;
    const estado = pct === 100 ? '<span class="chip">Concluída</span>' : t.concluidos ? '<span class="chip">Em andamento</span>' : '<span class="chip cinza">Nova</span>';
    return `<a class="item" href="/trilha.html?id=${t.id}">${estado}${t.obrigatoria ? '<span class="chip alerta">Obrigatória</span>' : ''}${t.prazo_dias ? `<span class="mini">prazo: ${t.prazo_dias} dias</span>` : ''}
      <h3 style="margin-top:10px">${esc(t.titulo)}</h3><div class="mini">${esc(t.descricao)}</div>
      <div class="barra" style="margin:12px 0 6px"><i style="width:${pct}%"></i></div><div class="mini">${t.concluidos} de ${t.total} módulos · ${pct}%</div></a>`;
  }).join('');
});
