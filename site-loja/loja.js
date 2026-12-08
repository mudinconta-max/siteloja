<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta name="color-scheme" content="light dark">
<title>Loja</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="style.css?v=51">
<script>try{var t=localStorage.getItem("lojatheme");if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
</head>
<body>
<noscript><style>#intro{display:none}</style></noscript>
<div id="intro" aria-hidden="true"><div id="introLogo"></div><div class="sp-bar"><span></span></div></div>
<script>
/* Entrada animada: aparece em TODO carregamento (menos ao voltar pelo navegador).
   Se a logo já está guardada no aparelho, aparece na hora; na primeira visita, espera o site buscar a logo no servidor. */
(function(){
var el=document.getElementById("intro");if(!el)return;
var STUB={close:function(){},finish:function(){},setUrl:function(){},none:function(){}};
var nv=null;try{nv=performance.getEntriesByType("navigation")[0]}catch(e){}
if(nv&&nv.type==="back_forward"){el.remove();window.LojaIntro=STUB;return}
var box=document.getElementById("introLogo"),shown=0,closed=false,wantClose=false,loadingImg=false,waitSrv=false,MIN=3000;
function close(){if(closed)return;closed=true;el.classList.add("out");document.body.classList.remove("sp-lock");setTimeout(function(){el.remove()},700)}
function tryClose(){if(closed||!wantClose||loadingImg||waitSrv)return;setTimeout(close,shown?Math.max(0,shown+MIN-Date.now()):0)}
function show(u){loadingImg=true;var im=new Image();im.alt="";
im.onload=function(){loadingImg=false;if(closed)return;box.appendChild(im);void box.offsetWidth;box.classList.add("go");shown=Date.now();tryClose()};
im.onerror=function(){try{localStorage.removeItem("lojaintrourl")}catch(e){}loadingImg=false;close()};
im.src=u;setTimeout(function(){if(!shown)close()},6000)}
var url="";try{url=localStorage.getItem("lojaintrourl")||""}catch(e){}
if(url){show(url)}else{waitSrv=true;setTimeout(function(){if(waitSrv){waitSrv=false;if(!loadingImg&&!shown)close()}},3500)}
document.body.classList.add("sp-lock");
el.addEventListener("click",close);
setTimeout(close,12000);
window.LojaIntro={close:close,
finish:function(){wantClose=true;tryClose()},
setUrl:function(u){if(closed||shown||loadingImg||!u)return;waitSrv=false;show(u)},
none:function(){if(!waitSrv)return;waitSrv=false;if(!loadingImg&&!shown)close()}};
})();
</script>
<header class="hd hd-fix">
  <a class="lg" id="logo" href="#" aria-label="Início"></a>
  <script>
  /* Marca do topo: vem do último acesso (salvo no aparelho), assim nunca aparece nome errado nem pisca */
  window.LojaBrand=function(c,el){try{if(!c)return;el=el||document.getElementById("logo");if(c.store_name)document.title=c.store_name;el.textContent="";if(c.logo_url){var i=new Image();i.alt=c.store_name||"Logo";i.style.height="44px";i.src=c.logo_url;el.appendChild(i)}else if(c.store_name){var p=String(c.store_name).trim().split(/\s+/),b=document.createElement("b"),t=document.createElement("i");b.textContent=p.shift()||"";t.textContent=p.join(" ").toUpperCase();el.appendChild(b);if(p.length)el.appendChild(t)}}catch(e){}};
  try{window.LojaBrand(JSON.parse(localStorage.getItem("lojacfg")||"null"))}catch(e){}
  </script>
  <nav class="nv" id="nav" aria-label="Menu principal"></nav>
  <div class="ic">
    <button class="mn" id="mn" type="button" aria-label="Abrir menu" aria-expanded="false"><svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
    <button class="tg" id="theme" type="button" aria-label="Alternar entre modo claro e escuro"></button>
    <a href="admin.html" aria-label="Acesso do dono"><svg width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/></svg></a>
    <a href="#carrinho" aria-label="Carrinho"><svg width="26" height="26" viewBox="0 0 24 24"><path d="M2 3h3l3 12h11l2-8H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg><span class="bd" id="cnt">0</span></a>
  </div>
</header>
<main id="main"><div class="sk" aria-hidden="true"><div class="sk1"></div><div class="sk2"></div><div class="sk3"><i></i><i></i><i></i></div></div></main>
<footer class="ft" id="ft"></footer>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>
<script src="config.js?v=17" charset="utf-8"></script>
<script src="dialog.js?v=17" charset="utf-8"></script>
<script src="loja-id.js?v=1" charset="utf-8"></script>
<script>if(typeof supabase==='undefined'||typeof SUPABASE_URL==='undefined'){document.body.insertAdjacentHTML('afterbegin','<p style="padding:20px;color:#b00020">Erro: não carreguei a biblioteca do Supabase ou o config.js. Confira se todos os arquivos estão na mesma pasta e se há internet.</p>')}</script>
<script src="arrastar.js?v=1" charset="utf-8"></script>
<script src="loja.js?v=43" charset="utf-8"></script>
</body>
</html>
