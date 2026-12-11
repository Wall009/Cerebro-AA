fetch('/api/auth/me').then(async r=>{if(!r.ok)return location.href='/';const j=await r.json();document.getElementById('t').textContent='Olá, '+j.nome.split(' ')[0]+'!'});
document.getElementById('s').onclick=async()=>{await fetch('/api/auth/logout',{method:'POST'});location.href='/'};
