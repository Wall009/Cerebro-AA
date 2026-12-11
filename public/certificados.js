const dt = (v) => (v ? new Date(v).toLocaleDateString('pt-BR') : null);
function chip(c) {
  if (c.situacao === 'vencido') return '<span class="chip" style="background:#FDECEA;color:#B42318">Vencido</span>';
  if (c.situacao === 'a_vencer') return `<span class="chip alerta">Vence em ${c.dias_para_vencer} ${c.dias_para_vencer === 1 ? 'dia' : 'dias'}</span>`;
  return '<span class="chip">Válido</span>';
}
async function carregar() {
  const { json } = await api('GET', '/api/meus-certificados');
  $('aviso').innerHTML = json.pendentes.map((p) => `<div class="item" style="background:#FDF1E0;border-color:#F3D9AE"><b>${esc(p.trilha_titulo)}</b><div class="mini">Trilha concluída. ${esc(p.motivo)} — o certificado sai sozinho assim que o RH resolver.</div></div>`).join('');
  $('lista').innerHTML = json.certificados.map((c) => `<div class="item"><div class="linha" style="margin:0;justify-content:space-between">
      <div><h3>${esc(c.trilha_titulo)}</h3><div class="mini">Emitido em ${dt(c.emitido_em)}${c.valido_ate ? ' · válido até ' + dt(c.valido_ate) : ' · sem vencimento'}${c.nota != null ? ' · nota ' + c.nota + '%' : ''}</div></div>
      <div class="linha" style="margin:0">${chip(c)}${c.pode_refazer ? `<button class="sec refazer" data-id="${c.id}">Refazer trilha</button>` : ''}<a class="item" style="margin:0;padding:9px 16px;background:#00893B;color:#fff;font-weight:600" href="/api/certificados/${c.id}/pdf">Baixar PDF</a></div></div></div>`).join('');
  $('vazio').textContent = !json.certificados.length && !json.pendentes.length ? 'Você ainda não tem certificados. Conclua uma trilha para receber o primeiro.' : '';
}
$('lista').onclick = async (e) => {
  const b = e.target.closest('.refazer'); if (!b) return;
  if (!confirm('Refazer a trilha zera o seu progresso nela para você concluir de novo e receber um certificado novo. O certificado atual continua valendo até vencer. Continuar?')) return;
  const r = await api('POST', `/api/certificados/${b.dataset.id}/refazer`);
  if (!r.ok) return alert(r.json?.erro || 'Não foi possível refazer.');
  location.href = '/trilha.html?id=' + r.json.trilha_id;
};
iniciarPagina().then((u) => { if (u) carregar(); });
