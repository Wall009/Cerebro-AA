const ROT = { concluido: ['Concluído', ''], atrasado: ['Atrasado', 'alerta'], andamento: ['Em andamento', ''], nao_iniciou: ['Não iniciou', 'cinza'], sem_trilhas: ['Sem trilhas', 'cinza'] };
let dados = null, aberto = null;
const dt = (v) => (v ? new Date(v).toLocaleDateString('pt-BR') : '—');
function kpis() {
  const i = dados.indicadores;
  $('kpis').innerHTML = [['Com trilhas atribuídas', i.com_trilhas, '#0F1F17'], ['Concluíram tudo', i.concluido, '#00893B'], ['Em andamento', i.andamento, '#0F1F17'], ['Atrasados', i.atrasado, '#B42318'], ['Não iniciaram', i.nao_iniciou, '#B25E09']]
    .map(([l, v, c]) => `<div class="item" style="margin:0"><div class="mini">${l}</div><div style="font-size:30px;font-weight:700;color:${c}">${v}</div></div>`).join('');
}
function tabela() {
  const q = $('busca').value.toLowerCase(), a = $('area').value, s = $('sit').value;
  const l = dados.colaboradores.filter((c) => (!q || c.nome.toLowerCase().includes(q)) && (!a || c.area === a) && (!s || c.status === s));
  $('t').innerHTML = l.map((c) => {
    const [r, cls] = ROT[c.status];
    let h = `<tr class="clicavel" data-id="${c.id}" style="cursor:pointer"><td><b>${esc(c.nome)}</b></td><td>${esc(c.area || '—')} · ${esc(c.funcao || '—')}</td>
      <td style="min-width:140px">${c.modulos_total ? `<div class="barra"><i style="width:${c.percentual}%"></i></div><span class="mini">${c.percentual}%</span>` : '—'}</td>
      <td>${c.modulos_concluidos} de ${c.modulos_total}</td><td><span class="chip ${cls}">${r}</span></td><td>${dt(c.ultima_atividade)}</td></tr>`;
    if (aberto === c.id) h += `<tr><td colspan="6" style="background:#F4F8F5">${c.trilhas.map((t) => `<div style="padding:6px 0"><b>${esc(t.titulo)}</b> · ${t.concluidos} de ${t.total} módulos
      <span class="chip ${ROT[t.status][1]}">${ROT[t.status][0]}</span>${t.prazo_dias ? `<span class="mini">prazo até ${dt(t.vence_em)}</span>` : ''}</div>`).join('') || 'Nenhuma trilha atribuída.'}</td></tr>`;
    return h;
  }).join('') || '<tr><td colspan="6">Nenhum colaborador encontrado.</td></tr>';
  $('rod').textContent = `${l.length} de ${dados.colaboradores.length} colaboradores · clique numa linha para ver as trilhas`;
}
['busca', 'area', 'sit'].forEach((id) => ($(id).oninput = tabela));
$('t').onclick = (e) => { const tr = e.target.closest('tr.clicavel'); if (!tr) return; const id = Number(tr.dataset.id); aberto = aberto === id ? null : id; tabela(); };
iniciarPagina(['rh', 'admin']).then(async (u) => {
  if (!u) return; dados = (await api('GET', '/api/rh/progresso')).json; kpis();
  [...new Set(dados.colaboradores.map((c) => c.area).filter(Boolean))].sort().forEach((a) => ($('area').innerHTML += `<option>${esc(a)}</option>`)); tabela();
});
