const token=new URLSearchParams(location.search).get('token')||'';const $=id=>document.getElementById(id);
fetch('/api/auth/primeiro-acesso/'+encodeURIComponent(token)).then(async r=>{const j=await r.json();
 if(r.ok){$('p').textContent='Olá, '+j.nome.split(' ')[0]+'! Escolha uma senha para acessar seus treinamentos.';$('f').hidden=false}else{$('t').textContent='Link inválido';$('p').textContent=j.erro}});
$('f').onsubmit=async e=>{e.preventDefault();$('e').textContent='';if($('s1').value!==$('s2').value){$('e').textContent='As senhas não conferem.';return}
 const r=await fetch('/api/auth/primeiro-acesso',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,senha:$('s1').value})});const j=await r.json();
 if(r.ok){$('f').hidden=true;$('t').textContent='Senha criada!';$('p').innerHTML='Agora é só <a href="/">entrar com seu CPF e senha</a>.'}else $('e').textContent=j.erro};
