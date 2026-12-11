const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dt = (v) => (v ? new Date(v).toLocaleDateString('pt-BR') : 'sem vencimento');
const linha = (k, v) => `<div style="display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-top:1px solid #E6EEE9;text-align:left"><span class="mini">${k}</span><b style="text-align:right">${esc(v)}</b></div>`;
async function validar(codigo) {
  $('res').innerHTML = ''; if (!codigo) return;
  const r = await fetch('/api/validar/' + encodeURIComponent(codigo)); let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 429) { $('res').innerHTML = `<p class="erro">${esc(j.erro || 'Muitas consultas.')}</p>`; return; }
  if (j.situacao === 'nao_encontrado') {
    $('res').innerHTML = `<div class="item" style="background:#fff"><div style="font-size:34px">✕</div><h2 style="margin:6px 0;color:#B42318">Código não encontrado</h2><p>Confira o código impresso no certificado e tente novamente. Se o problema continuar, fale com o RH.</p>${linha('Código consultado', j.codigo || codigo)}</div>`; return;
  }
  const ok = j.situacao === 'valido';
  $('res').innerHTML = `<div class="item" style="background:#fff"><div style="font-size:34px;color:${ok ? '#00893B' : '#B25E09'}">${ok ? '✓' : '⏱'}</div>
    <h2 style="margin:6px 0;color:${ok ? '#0B3D24' : '#B25E09'}">${ok ? 'Certificado válido' : 'Certificado vencido'}</h2>
    <p>${ok ? 'Este certificado foi emitido pela AA Alternativa e está dentro da validade.' : 'O certificado é autêntico, mas a validade terminou. O colaborador precisa refazer a trilha.'}</p>
    ${linha('Colaborador', j.colaborador)}${linha('Trilha', j.trilha)}${linha('Concluído em', dt(j.emitido_em))}${linha(ok ? 'Válido até' : 'Venceu em', dt(j.valido_ate))}${linha('Código', j.codigo)}</div>`;
}
$('f').onsubmit = (e) => { e.preventDefault(); const c = $('cod').value.trim().toUpperCase(); history.replaceState(null, '', c ? '/validar/' + encodeURIComponent(c) : '/validar'); validar(c); };
const inicial = decodeURIComponent(location.pathname.split('/')[2] || '').toUpperCase(); if (inicial) { $('cod').value = inicial; validar(inicial); }
