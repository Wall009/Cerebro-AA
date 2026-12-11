const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function carregar() {
  const r = await fetch('/api/colaboradores'); if (r.status === 401) return (location.href = '/'); if (r.status === 403) return (location.href = '/inicio.html');
  const l = await r.json();
  $('cont').textContent = `${l.length} colaboradores · ${l.filter((c) => c.acesso_criado).length} já criaram a senha`;
  $('t').innerHTML = l.map((c) => `<tr><td>${esc(c.nome)}</td><td>${esc(c.area || '—')} · ${esc(c.funcao || '—')}</td><td>${esc(c.whatsapp)}</td>
    <td>${c.acesso_criado ? 'Senha criada' : 'Pendente'}</td><td>${c.acesso_criado ? '' : `<button class="sec" data-id="${c.id}">Gerar link</button>`}</td></tr>`).join('');
}
$('t').onclick = async (e) => {
  const id = e.target.dataset?.id; if (!id) return;
  const r = await fetch(`/api/colaboradores/${id}/reenviar-link`, { method: 'POST' }); const j = await r.json();
  const caixa = $('link'); caixa.hidden = false;
  caixa.innerHTML = `Link de ${esc(e.target.closest('tr').children[0].textContent)} (vale 72 horas, uso único):<br><b>${esc(j.link)}</b>`;
  caixa.scrollIntoView({ behavior: 'smooth' });
};
carregar();
