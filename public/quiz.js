let Q, atual = 0, resp = {};
function mostrar() {
  const p = Q.perguntas[atual]; $('pos').textContent = `${atual + 1} de ${Q.perguntas.length}`; $('bar').style.width = (atual / Q.perguntas.length) * 100 + '%';
  $('enun').textContent = p.enunciado;
  $('ops').innerHTML = p.opcoes.map((o, k) => `<label class="item opcao${resp[p.n] === o.i ? ' sel' : ''}" style="display:flex;gap:12px;align-items:center;cursor:pointer;margin-top:10px">
    <input type="radio" name="o" value="${o.i}" ${resp[p.n] === o.i ? 'checked' : ''} style="width:18px;height:18px"><span><b>${'ABCDE'[k]}</b> &nbsp;${esc(o.texto)}</span></label>`).join('');
  $('ant').hidden = atual === 0; $('prox').disabled = resp[p.n] === undefined; $('prox').textContent = atual === Q.perguntas.length - 1 ? 'Finalizar' : 'Próxima';
}
$('ops').onchange = (e) => { resp[Q.perguntas[atual].n] = Number(e.target.value); mostrar(); };
$('ant').onclick = () => { atual--; mostrar(); };
$('prox').onclick = async () => {
  if (atual < Q.perguntas.length - 1) { atual++; return mostrar(); }
  $('prox').disabled = true; $('e').textContent = '';
  const r = await api('POST', `/api/modulos/${Q.modulo_id}/quiz`, { respostas: resp });
  if (!r.ok) { $('e').textContent = r.json?.erro || 'Erro'; $('prox').disabled = false; return; }
  resultado(r.json);
};
function resultado(r) {
  $('quiz').hidden = true; $('res').hidden = false;
  const det = r.detalhes.map((d) => `<div class="item" style="border-color:${d.acertou ? '#00893B' : '#F1C0BB'}"><span class="chip ${d.acertou ? '' : 'alerta'}">${d.acertou ? 'Acertou' : 'Errou'}</span><h3 style="margin-top:8px">${esc(d.enunciado)}</h3>
    <div class="mini">Sua resposta: ${esc(d.sua_resposta)}</div>${d.acertou ? '' : `<div class="mini">Resposta certa: <b>${esc(d.resposta_correta)}</b></div>`}${d.explicacao ? `<p class="mini" style="margin:8px 0 0">${esc(d.explicacao)}</p>` : ''}</div>`).join('');
  $('res').innerHTML = `<h1 style="margin-top:0">${r.aprovado ? 'Parabéns, você passou!' : 'Quase lá!'}</h1>
    <p style="font-size:18px">Você acertou <b>${r.acertos} de ${r.total}</b> — nota <b>${r.nota}%</b> (mínimo ${r.nota_minima}%).</p>
    ${r.certificado_emitido ? '<div class="item" style="background:#E6F4EB;border-color:#00893B"><b>Seu certificado foi emitido!</b> <a href="/certificados.html">Ver meus certificados</a></div>' : ''}
    <div class="linha">${r.aprovado ? `<button id="cont">${r.proximo ? 'Continuar para o próximo módulo' : 'Voltar à trilha'}</button>` : '<button id="again">Tentar de novo</button><button class="sec" id="rever">Reler o módulo</button>'}</div>
    <h3 style="margin-top:28px">Revisão das respostas</h3>${det}`;
  if (r.aprovado) $('cont').onclick = () => (location.href = r.proximo ? '/modulo.html?id=' + r.proximo : '/trilha.html?id=' + Q.trilha_id);
  else { $('again').onclick = () => location.reload(); $('rever').onclick = () => (location.href = '/modulo.html?id=' + Q.modulo_id); }
}
iniciarPagina().then(async (u) => {
  if (!u) return;
  const r = await api('GET', '/api/modulos/' + encodeURIComponent(qs('id')) + '/quiz');
  if (!r.ok) { $('quiz').innerHTML = `<p>${esc(r.json?.erro || 'Quiz não encontrado')}</p>`; return; }
  Q = r.json; $('tt').textContent = 'Quiz · ' + Q.titulo; $('voltar').href = '/modulo.html?id=' + Q.modulo_id; mostrar();
});
