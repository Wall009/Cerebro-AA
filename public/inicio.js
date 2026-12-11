const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
function livroHtml(t, i) {
  const pct = t.total ? Math.round((t.concluidos / t.total) * 100) : 0;
  const feito = pct === 100;
  const leg = feito ? '<div class="leg ok">Certificado disponível</div>' : `<div class="leg">${t.prazo_dias ? 'Prazo: ' + t.prazo_dias + ' dias' : t.obrigatoria ? 'Obrigatória' : 'Sem prazo'}</div>`;
  return `<a class="livro" href="/trilha.html?id=${t.id}"><div class="capa c${t.id % 4}"><div><div class="etq">${t.obrigatoria ? 'Obrigatória' : 'Trilha'}</div><h3>${esc(t.titulo)}</h3></div>
    ${feito ? '<span class="feito">✓ Concluída</span>' : `<div><div class="barra"><i style="width:${pct}%"></i></div><small>${pct}% concluído</small></div>`}</div>${leg}</a>`;
}
iniciarPagina().then(async (u) => {
  if (!u) return;
  $('t').textContent = `${saudacao()}, ${u.nome.split(' ')[0]}`;
  const { json: l } = await api('GET', '/api/minhas-trilhas');
  const feitas = l.filter((t) => t.total && t.concluidos === t.total), fazer = l.filter((t) => !(t.total && t.concluidos === t.total));
  $('sub').textContent = l.length ? 'O que vamos aprender hoje?' : 'Você ainda não tem trilhas atribuídas. Fale com o RH.';
  const atual = fazer.find((t) => t.concluidos > 0) || fazer[0];
  if (atual) {
    const pct = Math.round((atual.concluidos / atual.total) * 100);
    const href = atual.proximo_id ? '/modulo.html?id=' + atual.proximo_id : '/trilha.html?id=' + atual.id;
    $('continue').innerHTML = `<a class="continue" href="${href}"><div class="info"><div class="rot">${atual.concluidos ? 'CONTINUE DE ONDE PAROU' : 'COMECE POR AQUI'}</div><h2>${esc(atual.titulo)}</h2>
      <div class="mini">${atual.proximo_titulo ? `Capítulo ${atual.proximo_ordem} de ${atual.total} — ${esc(atual.proximo_titulo)}` : ''}</div>
      <div class="barra" style="margin-top:12px;max-width:380px"><i style="width:${pct}%"></i></div></div><span class="btn">${atual.concluidos ? 'Continuar leitura' : 'Começar'}</span></a>`;
  }
  let h = '';
  if (fazer.length) h += `<h2>Para fazer agora</h2><p>Trilhas atribuídas a você</p><div class="prateleira">${fazer.map(livroHtml).join('')}</div>`;
  if (feitas.length) h += `<h2>Na sua estante</h2><p>Já concluídas — releia quando precisar</p><div class="prateleira">${feitas.map(livroHtml).join('')}</div>`;
  $('lista').innerHTML = h;
});
