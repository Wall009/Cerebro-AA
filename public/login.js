cpf.oninput=()=>{let v=cpf.value.replace(/\D/g,'').slice(0,11);cpf.value=v.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2')};
f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;e_.textContent='';
const r=await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({cpf:cpf.value,senha:senha.value})});
const j=await r.json();b.disabled=false;if(r.ok)location.href='/inicio.html';else e_.textContent=j.erro};const e_=document.getElementById('e');
