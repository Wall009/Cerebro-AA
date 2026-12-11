const id = qs('id'); let trilha, modSel = null, perguntas = [];
async function carregar() {
  const r = await api('GET', '/api/admin/trilhas/' + encodeURIComponent(id));
  if (!r.ok) { $('h').textContent = 'Trilha não encontrada'; return; }
  trilha = r.json; $('h').textContent = trilha.titulo; $('prev').href = '/trilha.html?id=' + id;
  $('titulo').value = trilha.titulo; $('descricao').value = trilha.descricao; $('nota').value = trilha.nota_minima;
  $('val').checked = trilha.tem_validade; $('meses').value = trilha.validade_meses ?? ''; $('meses').disabled = !trilha.tem_validade;
  const pub = trilha.status === 'publicada';
  $('st').textContent = pub ? 'Publicada' : 'Rascunho'; $('st').className = 'chip ' + (pub ? '' : 'cinza'); $('pub').textContent = pub ? 'Voltar para rascunho' : 'Publicar trilha';
  $('mods').innerHTML = trilha.modulos.map((m, i) => `<div class="item" style="margin-top:8px"><b>${m.ordem}. ${esc(m.titulo)}</b> <span class="chip cinza">${m.tipo === 'pdf' ? 'PDF' : 'Texto'}</span>${m.quiz?.length ? `<span class="chip">Quiz: ${m.quiz.length}</span>` : ''}
    <div class="linha"><button class="sec" data-a="subir" data-m="${m.id}" ${i === 0 ? 'disabled' : ''}>↑</button><button class="sec" data-a="descer" data-m="${m.id}" ${i === trilha.modulos.length - 1 ? 'disabled' : ''}>↓</button>
    <button class="sec" data-a="editar" data-m="${m.id}">Editar</button><button class="perigo" data-a="excluir" data-m="${m.id}">Excluir</button></div></div>`).join('') || '<p class="mini">Nenhum módulo ainda.</p>';
}
$('val').onchange = () => { $('meses').disabled = !$('val').checked; if ($('val').checked && !$('meses').value) $('meses').value = 12; };
$('salvar').onclick = async () => {
  $('e1').textContent = ''; $('ok1').textContent = '';
  const r = await api('PUT', '/api/admin/trilhas/' + id, { titulo: $('titulo').value, descricao: $('descricao').value, nota_minima: $('nota').value, tem_validade: $('val').checked, validade_meses: $('meses').value });
  if (r.ok) { $('ok1').textContent = 'Regras salvas.'; carregar(); } else $('e1').textContent = r.json?.erro || 'Erro';
};
$('pub').onclick = async () => {
  const r = await api('PATCH', `/api/admin/trilhas/${id}/status`, { status: trilha.status === 'publicada' ? 'rascunho' : 'publicada' });
  r.ok ? carregar() : ($('e1').textContent = r.json?.erro || 'Erro');
};
$('del').onclick = async () => { if (confirm('Excluir esta trilha e todos os módulos? O progresso dos colaboradores nela também será apagado.')) { await api('DELETE', '/api/admin/trilhas/' + id); location.href = '/admin-trilhas.html'; } };
$('addMod').onclick = async () => {
  $('e2').textContent = ''; const r = await api('POST', `/api/admin/trilhas/${id}/modulos`, { titulo: $('novoMod').value, tipo: 'texto' });
  if (!r.ok) { $('e2').textContent = r.json?.erro || 'Erro'; return; } $('novoMod').value = ''; await carregar(); abrir(r.json.id);
};
function abrir(mid) {
  const m = trilha.modulos.find((x) => x.id === Number(mid)); if (!m) return; modSel = m;
  perguntas = JSON.parse(JSON.stringify(m.quiz || [])); renderQuiz(); $('editor').hidden = false; $('mt').value = m.titulo; $('mtipo').value = m.tipo; $('mc').value = m.conteudo; $('marq').value = '';
  $('manexo').textContent = m.anexo_nome ? `Anexo atual: ${m.anexo_nome}` : 'Nenhum anexo.'; $('ok2').textContent = ''; $('e3').textContent = '';
  $('editor').scrollIntoView({ behavior: 'smooth' });
}
$('mods').onclick = async (e) => {
  const a = e.target.dataset?.a, mid = e.target.dataset?.m; if (!a) return;
  if (a === 'editar') return abrir(mid);
  if (a === 'excluir') { if (!confirm('Excluir este módulo?')) return; await api('DELETE', '/api/admin/modulos/' + mid); if (modSel?.id === Number(mid)) $('editor').hidden = true; }
  else await api('POST', `/api/admin/modulos/${mid}/mover`, { direcao: a });
  carregar();
};
$('msalvar').onclick = async () => {
  $('e3').textContent = ''; $('ok2').textContent = '';
  let r = await api('PUT', '/api/admin/modulos/' + modSel.id, { titulo: $('mt').value, tipo: $('mtipo').value, conteudo: $('mc').value, perguntas });
  if (r.ok && $('marq').files[0]) { const fd = new FormData(); fd.append('arquivo', $('marq').files[0]); r = await api('POST', `/api/admin/modulos/${modSel.id}/anexo`, fd); }
  if (!r.ok) { $('e3').textContent = r.json?.erro || 'Erro'; return; }
  $('ok2').textContent = 'Módulo salvo.'; const sel = modSel.id; await carregar(); modSel = trilha.modulos.find((x) => x.id === sel);
  $('manexo').textContent = modSel?.anexo_nome ? `Anexo atual: ${modSel.anexo_nome}` : 'Nenhum anexo.'; $('marq').value = '';
};
iniciarPagina(['admin']).then((u) => u && carregar());

// ---- editor de quiz
function renderQuiz() {
  $('qz').innerHTML = perguntas.map((q, n) => `<div class="item" style="margin-top:10px" data-q="${n}">
    <div class="linha" style="margin:0;justify-content:space-between"><b>Pergunta ${n + 1}</b><button class="perigo" data-a="delq" data-q="${n}">Remover</button></div>
    <label>Enunciado</label><input data-f="enunciado" data-q="${n}" value="${esc(q.enunciado)}">
    <label>Opções (marque a correta)</label>${q.opcoes.map((o, k) => `<div class="linha" style="margin:6px 0"><input type="radio" name="c${n}" data-f="correta" data-q="${n}" data-k="${k}" ${q.correta === k ? 'checked' : ''} style="width:18px;height:18px">
      <input data-f="opcao" data-q="${n}" data-k="${k}" value="${esc(o)}" style="flex:1">${q.opcoes.length > 2 ? `<button class="sec" data-a="delo" data-q="${n}" data-k="${k}">✕</button>` : ''}</div>`).join('')}
    ${q.opcoes.length < 5 ? `<button class="sec" data-a="addo" data-q="${n}">+ Opção</button>` : ''}
    <label>Explicação (aparece depois que a pessoa responde)</label><input data-f="explicacao" data-q="${n}" value="${esc(q.explicacao || '')}"></div>`).join('') || '<p class="mini">Nenhuma pergunta: o módulo conclui com um clique.</p>';
}
$('addq').onclick = () => { perguntas.push({ enunciado: '', opcoes: ['', ''], correta: 0, explicacao: '' }); renderQuiz(); };
$('qz').oninput = (e) => { const d = e.target.dataset, q = perguntas[d.q]; if (!q) return;
  if (d.f === 'enunciado') q.enunciado = e.target.value; else if (d.f === 'explicacao') q.explicacao = e.target.value; else if (d.f === 'opcao') q.opcoes[d.k] = e.target.value; };
$('qz').onchange = (e) => { const d = e.target.dataset; if (d.f === 'correta') perguntas[d.q].correta = Number(d.k); };
$('qz').onclick = (e) => { const d = e.target.dataset, q = perguntas[d.q]; if (!d.a || !q) return;
  if (d.a === 'delq') perguntas.splice(d.q, 1);
  if (d.a === 'addo') q.opcoes.push('');
  if (d.a === 'delo') { q.opcoes.splice(d.k, 1); if (q.correta === Number(d.k)) q.correta = 0; else if (q.correta > Number(d.k)) q.correta--; }
  renderQuiz(); };
