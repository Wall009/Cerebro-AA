let dados = null; const dt = (v) => (v ? new Date(v).toLocaleDateString('pt-BR') : '—');
const ROT = { valido: ['Válido', ''], a_vencer: ['A vencer', 'alerta'], vencido: ['Vencido', 'vermelho'] };
function kpis() {
  const i = dados.indicadores;
  $('kpis').innerHTML = [['Emitidos', i.emitidos, '#0F1F17'], ['Válidos', i.validos, '#00893B'], ['A vencer em 30 dias', i.a_vencer, '#B25E09'], ['Vencidos', i.vencidos, '#B42318']]
    .map(([l, v, c]) => `<div class="item" style="margin:0"><div class="mini">${l}</div><div style="font-size:30px;font-weight:700;color:${c}">${v}</div></div>`).join('');
  $('bloq').innerHTML = dados.bloqueados.length ? `<div class="item" style="background:#FDF1E0;border-color:#F3D9AE"><b>${dados.bloqueados.length} certificado(s) aguardando assinatura</b>
    <div class="mini">${dados.bloqueados.map((b) => `${esc(b.colaborador_nome)} — ${esc(b.trilha_titulo)}: ${esc(b.motivo)}`).join('<br>')}</div><div class="mini" style="margin-top:6px"><a href="/admin-assinaturas.html">Cadastrar assinaturas</a> (só admin). Os certificados saem sozinhos depois.</div></div>` : '';
}
function tabela() {
  const q = $('busca').value.toLowerCase(), s = $('sit').value;
  const l = dados.certificados.filter((c) => (!s || c.situacao === s) && (!q || (c.colaborador_nome + ' ' + c.trilha_titulo).toLowerCase().includes(q)));
  $('t').innerHTML = l.map((c) => { const [r, cls] = ROT[c.situacao];
    const rot = c.situacao === 'a_vencer' ? `Vence em ${c.dias_para_vencer} dias` : r;
    return `<tr><td><b>${esc(c.colaborador_nome)}</b><div class="mini">${esc(c.area_nome || '')}</div></td><td>${esc(c.trilha_titulo)}</td><td>${dt(c.emitido_em)}</td><td>${c.valido_ate ? dt(c.valido_ate) : 'sem vencimento'}</td>
      <td><span class="chip ${cls}"${cls === 'vermelho' ? ' style="background:#FDECEA;color:#B42318"' : ''}>${rot}</span></td><td><a href="/api/certificados/${c.id}/pdf">PDF</a></td></tr>`; }).join('') || '<tr><td colspan="6">Nenhum certificado encontrado.</td></tr>';
  $('rod').textContent = `${l.length} de ${dados.certificados.length} certificados`;
}
['busca', 'sit'].forEach((id) => ($(id).oninput = tabela));
iniciarPagina(['rh', 'admin']).then(async (u) => { if (!u) return; dados = (await api('GET', '/api/rh/certificados')).json; kpis(); tabela(); });
