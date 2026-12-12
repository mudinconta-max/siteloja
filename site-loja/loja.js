/* ============================================================
   LOJA (o que o cliente vê) - ÍNDICE DESTE ARQUIVO
   1. Conexão e ajudantes   2. Dados e carrinho   3. Produtos (peças/cartão)
   4. Tela de entrada       5. Botão voltar       6. Pedido no WhatsApp (checkout)
   7. Som e animação        8. Carrinho           9. Telas do site (home, categoria,
   produto, carrinho, ofertas, sobre, contato)    10. Menu, rodapé e atualização da tela
   11. Inicialização
   Dica: use Ctrl+F e procure pelo número ou nome da seção.
   ============================================================ */

/* ============================================================
   1. CONEXÃO COM O BANCO E FUNÇÕES AJUDANTES ($, brl = preço em R$, h = cria elementos)
   ============================================================ */
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let lojaAtual = null; /* loja deste domínio ({ id, name, active, legacy_assets }), definida em loja-id.js */
const $ = (s) => document.querySelector(s);
const brl = (n) => "R$ " + Number(n).toFixed(2).replace(".", ",");
function h(t, a = {}, ...k) {
  const e = document.createElement(t);
  for (const [x, v] of Object.entries(a)) {
    if (x.startsWith("on")) e.addEventListener(x.slice(2), v);
    else e.setAttribute(x, v);
  }
  e.append(...k.flat().filter((c) => c != null && c !== false));
  return e;
}
/* ============================================================
   2. DADOS DA LOJA E CARRINHO (HOME_N = quantos produtos aparecem por categoria no início)
   ============================================================ */
const HOME_N = 6; // quantos produtos de cada categoria aparecem no início
let cats = [], prods = [], cfg = {}, cart = [], ready = false;
try { cart = JSON.parse(localStorage.getItem("lojacart") || "[]"); } catch (e) {}
const save = () => {
  try { localStorage.setItem("lojacart", JSON.stringify(cart)); } catch (e) {}
  $("#cnt").textContent = cart.reduce((s, i) => s + i.qty, 0);
};
/* ============================================================
   3. PRODUTOS: peças/tamanhos e cartão do produto (card, grid)
   ============================================================ */
const partsOf = (p) => (Array.isArray(p.parts) && p.parts.length ? p.parts : (p.sizes && p.sizes.length ? [{ name: "", sizes: p.sizes }] : []));
const picksOf = (i) => i.picks || (i.size ? [{ part: "", size: i.size }] : []);
const picksTxt = (i) => picksOf(i).map((k) => (k.part ? k.part + ": " : "") + k.size).join(" | ");
const chips = (p) => { const ps = partsOf(p); return ps.length > 1 ? ps.map((x) => x.name) : (ps[0] ? ps[0].sizes : []); };
const card = (p) => h("a", { class: "cd", href: "#p=" + p.id },
  h("div", { class: "im" }, p.image_urls[0] ? h("img", { src: p.image_urls[0], alt: p.name, loading: "lazy", decoding: "async" }) : "Sem foto"),
  h("div", { class: "in" }, h("p", {}, p.name), p.old_price ? h("s", {}, brl(p.old_price)) : null, h("strong", {}, brl(p.price)),
    h("div", { class: "sz" }, chips(p).map((s) => h("span", {}, s)))));
/* Cartão "Ver mais" (aparece no fim da fila quando a categoria tem mais produtos que HOME_N) */
const maisCard = (href) => h("a", { class: "cd mais", href }, h("div", { class: "mi", "aria-hidden": "true" }, "\u203A"), h("strong", {}, "Ver mais"));
const grid = (list, wrap, more) => h("div", { class: "gr" + (wrap ? " wrap" : "") }, list.map((p) => card(p)), more || null);
/* Nome da loja em duas linhas (ex.: "Sua Marca" vira SUA / MARCA), sempre vindo das Configurações */
const brandNode = (cls, style) => {
  const parts = String(cfg.store_name || "").trim().split(/\s+/), first = parts.shift() || "";
  return h("div", { class: cls, style: style || "" }, h("b", {}, first), parts.length ? h("i", {}, parts.join(" ").toUpperCase()) : null);
};
/* ============================================================
   4. TELA DE ENTRADA (logo animada ao abrir o site)
   ============================================================ */
/* A animação em si é iniciada no index.html (script logo abaixo de #intro) para começar na hora.
   Aqui só guardamos, para o próximo acesso, a logo da entrada que a Central DEV enviou (pasta da loja, subpasta "intro"). */
const intro = window.LojaIntro || { close() {}, finish() {}, setUrl() {}, none() {} };
(async function guardaLogoEntrada() {
  try {
    const L = await window.resolverLoja(db);
    if (!L || L.erro || !L.active) { try { localStorage.removeItem("lojaintrourl"); } catch (e) {} intro.none(); return; }
    const acha = async (dir) => {
      const r = await db.storage.from("product-images").list(dir, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
      const f = r && r.data && r.data.find((x) => /\.(png|jpe?g|webp)$/i.test(x.name || ""));
      return f ? db.storage.from("product-images").getPublicUrl(dir + "/" + f.name).data.publicUrl : "";
    };
    /* pasta própria da loja; a loja antiga ainda pode ter a logo na pasta "intro" (raiz) */
    const u = (await acha(L.id + "/intro")) || (L.legacy_assets ? await acha("intro") : "");
    if (u) {
      try { localStorage.setItem("lojaintrourl", u); } catch (e) {}
      intro.setUrl(u); /* primeira visita: mostra a logo agora; nas outras, ela já aparece do aparelho */
    } else {
      try { localStorage.removeItem("lojaintrourl"); } catch (e) {}
      intro.none();
    }
  } catch (e) { intro.none(); }
})();
/* ============================================================
   5. BOTÃO VOLTAR
   ============================================================ */
const stack = [location.hash];
const back = () => {
  const b = h("button", { type: "button", class: "bk", "aria-label": "Voltar", onclick: () => { somClique(); if (stack.length > 1) history.back(); else location.hash = ""; } });
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 5l-7 7 7 7"/></svg><span>Voltar</span>';
  return h("div", { style: "text-align:left" }, b);
};

/* ============================================================
   6. PEDIDO NO WHATSAPP: textos da mensagem (buildMsg, buildShort) e envio (checkout)
   ============================================================ */
/* Emojis montados por código (o arquivo fica só com texto simples, sem risco de quebrar na hospedagem) */
const EM = { bag: "\u{1F6CD}\uFE0F", tag: "\u{1F516}", user: "\u{1F464}", clock: "\u{1F552}", box: "\u{1F4E6}", money: "\u{1F4B0}", ok: "\u2705", heart: "\u{1F5A4}" };
const fx = (s) => [...s].map((ch) => { const c = ch.charCodeAt(0); return c >= 65 && c <= 90 ? String.fromCodePoint(0x1D400 + c - 65) : c >= 97 && c <= 122 ? String.fromCodePoint(0x1D41A + c - 97) : c >= 48 && c <= 57 ? String.fromCodePoint(0x1D7CE + c - 48) : ch; }).join("");
const clean = (s) => String(s).replace(/[*_~`]/g, "").trim();
function orderCode() {
  const pre = "P9"; /* prefixo fixo do código do pedido (igual em todas as lojas) */
  const d = new Date(), dm = String(d.getDate()).padStart(2, "0") + String(d.getMonth() + 1).padStart(2, "0");
  const al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = new Uint32Array(4);
  crypto.getRandomValues(r);
  return pre + "-" + dm + "-" + [...r].map((x) => al[x % al.length]).join("");
}
function buildMsg(items, name, code) {
  const loja = clean(cfg.store_name || "Loja").toUpperCase(), d = new Date();
  let tot = 0;
  let t = "" + EM.bag + " *" + fx("NOVO PEDIDO") + "* — *" + loja + "*\n" + fx("Pedido") + " nº *" + code + "*\n" + fx("Data") + ": " + d.toLocaleDateString("pt-BR") + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + "\n" + fx("Cliente") + ": *" + clean(name) + "*\n" + "\u2501".repeat(18) + "\n";
  items.forEach((i, ix) => {
    const sub = i.price * i.qty;
    tot += sub;
    t += "\n*" + (ix + 1) + ") " + clean(i.name) + "*\n";
    picksOf(i).forEach((k) => { t += "• " + clean(k.part || "Tamanho") + ": " + clean(k.size) + "\n"; });
    t += "Qtd: " + i.qty + "  •  " + brl(sub) + "\n";
  });
  t += "\n" + "\u2501".repeat(18) + "\n*" + fx("TOTAL") + ": " + brl(tot) + "*\n\n" + EM.ok + " Pedido enviado com sucesso! Aguarde, nossa equipe irá conferir e separar seus produtos. Em seguida, um vendedor dará continuidade ao atendimento.\n\n" + EM.heart + " *" + loja + "*";
  return t;
}
function buildShort(items, name, code) {
  const loja = clean(cfg.store_name || "Loja").toUpperCase(), d = new Date();
  const pecas = items.reduce((s, i) => s + i.qty * Math.max(1, picksOf(i).length), 0);
  const tot = items.reduce((s, i) => s + i.price * i.qty, 0);
  return "" + EM.bag + " *" + fx("NOVO PEDIDO") + "*\n" + EM.tag + " " + "Pedido nº *" + code + "*\n" + EM.user + " *" + clean(name) + "*\n" + EM.clock + " " + d.toLocaleDateString("pt-BR") + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + "\n" + EM.box + " " + pecas + (pecas === 1 ? " peça" : " peças") + "  •  " + EM.money + " *" + brl(tot) + "*\n\n" + EM.ok + " Pedido enviado com sucesso! Aguarde, nossa equipe irá conferir e separar seus produtos. Em seguida, um vendedor dará continuidade ao atendimento.\n\n" + EM.heart + " *" + loja + "*";
}
/* Mensagem personalizada (Central DEV): troca {loja} {codigo} {cliente} {data} {hora} {itens} {pecas} {total} */
function buildCustom(items, name, code) {
  const loja = clean(cfg.store_name || "Loja").toUpperCase(), d = new Date();
  let tot = 0, lista = "", pecas = 0;
  items.forEach((i, ix) => {
    const sub = i.price * i.qty; tot += sub; pecas += i.qty * Math.max(1, picksOf(i).length);
    lista += "*" + (ix + 1) + ") " + clean(i.name) + "*\n";
    picksOf(i).forEach((k) => { lista += "\u2022 " + clean(k.part || "Tamanho") + ": " + clean(k.size) + "\n"; });
    lista += "Qtd: " + i.qty + "  \u2022  " + brl(sub) + "\n\n";
  });
  const v = { loja, codigo: code, cliente: clean(name), data: d.toLocaleDateString("pt-BR"), hora: d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), itens: lista.trim(), pecas: String(pecas), total: brl(tot) };
  return String(cfg.whatsapp_msg).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
}
const savedName = () => { try { return localStorage.getItem("lojaname") || ""; } catch (e) { return ""; } };
const askName = () => dlg({ title: "Seu nome", text: "Para enviar o pedido, informe seu nome.", input: { label: "Seu nome", value: savedName() }, ok: "Enviar pedido" });
async function checkout(items, name, fromCart) {
  name = (name || "").trim().slice(0, 80);
  const n = (cfg.whatsapp || "").replace(/\D/g, "");
  if (!name) { notice("Informe seu nome", "Digite seu nome para enviar o pedido."); return; }
  if (!n) { notice("WhatsApp não configurado", "O WhatsApp da loja ainda não foi configurado. Avise o responsável pela loja."); return; }
  try { localStorage.setItem("lojaname", name); } catch (e) {}
  somEnviar();
  const w = window.open("", "_blank");
  const rows = items.map((i) => ({ name: i.name, price: i.price, qty: i.qty, img: i.img || "", picks: picksOf(i) }));
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  let code = orderCode(), saved = false;
  try {
    for (let t = 0; t < 3 && !saved && lojaAtual; t++) {
      const r = await Promise.race([db.from("orders").insert({ loja_id: lojaAtual.id, code, customer_name: name, items: rows, total, status: "novo" }), new Promise((res) => setTimeout(() => res({ error: { code: "timeout" } }), 6000))]);
      if (!r.error) saved = true; else if (r.error.code === "23505") code = orderCode(); else break;
    }
  } catch (e) {}
  const url = "https://wa.me/" + n + "?text=" + encodeURIComponent(((cfg.whatsapp_msg || "").trim() ? buildCustom : saved ? buildShort : buildMsg)(items, name, code));
  if (w) w.location.href = url; else location.href = url;
  if (fromCart) { cart = []; save(); render(); }
  notice("Pedido enviado", "Seu pedido nº " + code + (saved ? " foi registrado." : " foi preparado.") + " Conclua o envio na conversa do WhatsApp.");
}
/* ============================================================
   7. SOM E ANIMAÇÃO DO CARRINHO (plop/fly = colocar; somMais/somMenos/somLixeira = mudar quantidade e remover; somClique = navegação e botão Voltar; somCarrinho = ícone do carrinho; o ícone do dono usa o clique normal (somClique); somErro = dado errado)
   ============================================================ */
/* Som e animação do carrinho (o áudio é liberado no primeiro toque, exigência do celular) */
let ac = null;
const VOLUME_GERAL = 2; /* aumenta o volume de TODOS os sons de uma vez (1 = antigo; 2 = bem mais alto; passe de 3 e pode distorcer) */
function montaSaida(ctx) {
  try {
    const lim = ctx.createDynamicsCompressor(); /* limitador: segura os picos para o alto-falante do celular não estourar */
    lim.threshold.value = -8; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
    const mestre = ctx.createGain(); mestre.gain.value = VOLUME_GERAL;
    mestre.connect(lim); lim.connect(ctx.destination); ctx.saida = mestre;
  } catch (e) {}
}
function audioOn() {
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    if (!ac) { ac = new A({ latencyHint: "interactive" }); montaSaida(ac); }
    if (ac.state === "suspended") ac.resume();
    return ac;
  } catch (e) { return null; }
}
["pointerdown", "touchend", "click", "keydown"].forEach((ev) => document.addEventListener(ev, audioOn, { passive: true }));
function plop() {
  const c = audioOn(); if (!c) return;
  try {
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.12);
    o.connect(g); g.connect((c.saida || c.destination));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.start(t); o.stop(t + 0.22);
  } catch (e) {}
}
/* Sininho: toca quando a miniatura do produto CHEGA no carrinho (som novo, só desse momento).
   Sino de verdade tem notas "tortas" misturadas (1, 2.76, 5.4) que somem em tempos diferentes; por isso soa limpo e cristalino.
   Para mudar o volume, mexa no 0.14; para durar menos, diminua o 0.9. */
function sino() {
  const c = audioOn(); if (!c) return;
  try {
    const t = c.currentTime, mestre = c.createGain();
    mestre.connect((c.saida || c.destination)); mestre.gain.value = 0.14;
    [[1, 1, 0.9], [2.76, 0.35, 0.5], [5.4, 0.15, 0.25]].forEach(([mult, vol, dur]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(1760 * mult, t);
      o.connect(g); g.connect(mestre);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.05);
    });
  } catch (e) {}
}
let cartAnim = null;
/* Animação de "colocar no carrinho": a miniatura do produto sobe em arco até o carrinho, o carrinho balança e o número dá um pulo.
   Funciona no celular e no computador (se o aparelho pedir "menos movimento", roda uma versão mais calma, em linha reta). */
function fly(from, imgSrc) {
  const cartBtn = $("#cnt") && $("#cnt").parentElement, badge = $("#cnt");
  const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const shake = () => {
    sino();
    try {
      if (badge) badge.textContent = cart.reduce((n, i) => n + i.qty, 0); /* o número sobe só quando a miniatura chega */
      if (!cartBtn || !cartBtn.animate) return;
      if (cartAnim) cartAnim.cancel();
      cartBtn.style.transformOrigin = "50% 20%";
      cartBtn.style.willChange = "transform";
      cartAnim = cartBtn.animate(reduce
        ? [{ transform: "rotate(0deg)" }, { transform: "rotate(-10deg)", offset: 0.25 }, { transform: "rotate(10deg)", offset: 0.55 }, { transform: "rotate(-5deg)", offset: 0.8 }, { transform: "rotate(0deg)" }]
        : [{ transform: "rotate(0deg)" }, { transform: "rotate(-20deg)", offset: 0.18 }, { transform: "rotate(16deg)", offset: 0.38 },
           { transform: "rotate(-11deg)", offset: 0.58 }, { transform: "rotate(6deg)", offset: 0.78 }, { transform: "rotate(0deg)" }],
        { duration: reduce ? 450 : 700, easing: "ease-in-out" });
      if (badge && badge.animate) badge.animate([{ transform: "scale(1)" }, { transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 400, easing: "ease-out" });
    } catch (e) {}
  };
  plop();
  try {
    if (!from || !cartBtn || !from.getBoundingClientRect || !document.body.animate) { shake(); return; }
    const a = from.getBoundingClientRect(); /* sai do botão "Colocar no carrinho" */
    const b = cartBtn.getBoundingClientRect(), S = Math.round(Math.min(46, Math.max(34, innerWidth * 0.1)));
    const pc = !!(window.matchMedia && matchMedia("(hover:hover) and (min-width:861px)").matches); /* no PC o trajeto é maior: mais devagar */
    const cx = a.left + a.width / 2, cy = Math.min(Math.max(a.top + a.height / 2, 100), innerHeight - 60);
    const x0 = cx - S / 2, y0 = cy - S / 2, dx = b.left + b.width / 2 - cx, dy = b.top + b.height / 2 - cy;
    const lift = reduce ? 0 : Math.min(150, Math.max(70, Math.abs(dy) * 0.35));
    const el = h("div", { "aria-hidden": "true", style: "position:fixed;left:0;top:0;width:" + S + "px;height:" + S + "px;box-sizing:border-box;border-radius:12px;overflow:hidden;border:2px solid #fff;background:#25d366;box-shadow:0 6px 16px rgba(0,0,0,.35);z-index:9999;pointer-events:none;will-change:transform,opacity;transform:translate(" + x0 + "px," + y0 + "px)" });
    if (imgSrc) el.append(h("img", { src: imgSrc, alt: "", style: "width:100%;height:100%;object-fit:cover;display:block" }));
    document.body.append(el);
    const kf = reduce
      ? [{ transform: "translate(" + x0 + "px," + y0 + "px) scale(1)", opacity: 1 }, { transform: "translate(" + (x0 + dx) + "px," + (y0 + dy) + "px) scale(.3)", opacity: 0.2 }]
      : [{ transform: "translate(" + x0 + "px," + y0 + "px) scale(.6) rotate(0deg)", opacity: 0.9 },
         { transform: "translate(" + (x0 + dx * 0.4) + "px," + (y0 + dy * 0.4 - lift) + "px) scale(.85) rotate(-10deg)", opacity: 1, offset: 0.4 },
         { transform: "translate(" + (x0 + dx) + "px," + (y0 + dy) + "px) scale(.25) rotate(12deg)", opacity: 0.85 }];
    const an = el.animate(kf, { duration: reduce ? 450 : (pc ? 1600 : 1200), easing: "cubic-bezier(.4,0,.2,1)", fill: "both" });
    let feito = false;
    const fim = () => { if (feito) return; feito = true; el.remove(); shake(); };
    an.onfinish = fim; an.oncancel = fim;
    setTimeout(fim, 2600); /* garantia: nunca deixa a miniatura presa na tela */
  } catch (e) { shake(); }
}
/* Sons do carrinho: tom() faz um bipe que sobe ou desce; up/down/lixeira usam ele */
function tom(c, t0, f1, f2, dur, tipo, vol) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
  o.type = tipo; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  o.connect(g); g.connect((c.saida || c.destination));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t); o.stop(t + dur + 0.02);
}
/* Som de ENVIAR O PEDIDO (botão "Finalizar no WhatsApp"): um "uush" subindo + dois toquinhos de triângulo.
   É propositalmente diferente do toque de pedido novo do painel do dono (sino em arpejo), para ninguém confundir. */
function somEnviar() {
  const c = audioOn(); if (!c) return;
  try {
    tom(c, 0, 280, 1100, 0.2, "sawtooth", 0.05);
    tom(c, 0.16, 740, 740, 0.09, "triangle", 0.2);
    tom(c, 0.27, 988, 988, 0.16, "triangle", 0.2);
  } catch (e) {}
}
function somMais() { const c = audioOn(); if (c) try { tom(c, 0, 600, 900, 0.1, "sine", 0.22); } catch (e) {} }
function somMenos() { const c = audioOn(); if (c) try { tom(c, 0, 600, 380, 0.1, "sine", 0.22); } catch (e) {} }
function somLixeira() {
  const c = audioOn(); if (!c) return;
  try { tom(c, 0, 420, 140, 0.22, "triangle", 0.28); tom(c, 0.12, 260, 90, 0.2, "triangle", 0.2); } catch (e) {}
}

/* Som de clique na navegação: menu do topo (inclui itens que o dono criar), categorias, "Ver todos", cartões de produto,
   tamanhos, botões do WhatsApp, botões de contato, links do rodapé e botões das janelas de aviso.
   Para tirar o som, apague este bloco; para mudar o volume, mexa no 0.12 */
function somClique() { const c = audioOn(); if (c) try { tom(c, 0, 700, 520, 0.06, "sine", 0.12); } catch (e) {} }
const SOM_RAPIDO = "#mn, #theme, .szb, .dbtn button, #nav button";
let somRapidoEm = 0;
document.addEventListener("pointerdown", (e) => {
  const t = e.target;
  if (t && t.closest && t.closest(SOM_RAPIDO) && ac && ac.state === "running") { somRapidoEm = Date.now(); somClique(); }
}, { passive: true });
document.addEventListener("click", (e) => {
  const rapido = (e.composedPath ? e.composedPath() : []).some((n) => n.matches && n.matches(SOM_RAPIDO));
  if (rapido && Date.now() - somRapidoEm < 800) return; /* já tocou ao encostar */
  if ((e.composedPath ? e.composedPath() : []).some((n) => n.matches && n.matches(SOM_RAPIDO + ", #nav a, a.cd, a.vt, .gw, a.cbtn, .ft a"))) somClique();
}, { passive: true });
/* faz o :active (efeito ao tocar) responder na hora no iPhone */
document.addEventListener("touchstart", () => {}, { passive: true });

/* Sons do ícone do carrinho (próprio) e do ícone do dono (clique normal). O botão Voltar também usa o clique normal (somClique). */
function somCarrinho() { const c = audioOn(); if (c) try { tom(c, 0, 1000, 1000, 0.12, "sine", 0.2); tom(c, 0.09, 1500, 1500, 0.2, "sine", 0.2); } catch (e) {} }
document.addEventListener("click", (e) => {
  const t = e.target.closest ? e.target : null; if (!t) return;
  if (t.closest('a[href="#carrinho"]')) { somCarrinho(); return; }
  const dono = t.closest('a[href="admin.html"]');
  if (dono) {
    somClique();
    /* espera o som tocar antes de abrir o painel (clique normal; ctrl/botão do meio abrem sem espera) */
    if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); setTimeout(() => { location.href = "admin.html"; }, 150); }
  }
});

/* Som de erro (dado errado ou faltando): dois tons graves descendo */
function somErro() { const c = audioOn(); if (c) try { tom(c, 0, 230, 170, 0.12, "square", 0.1); tom(c, 0.14, 200, 130, 0.18, "square", 0.1); } catch (e) {} }

/* ============================================================
   8. CARRINHO: adicionar item (add) e mudar quantidade (chg)
   ============================================================ */
function add(it) {
  const k = JSON.stringify(it.picks);
  const f = cart.find((c) => c.id === it.id && JSON.stringify(picksOf(c)) === k);
  if (f) f.qty += 1; else cart.push(it);
  save();
}
const chg = (ix, d) => {
  cart[ix].qty += d;
  if (cart[ix].qty < 1) { cart.splice(ix, 1); somLixeira(); } else if (d > 0) somMais(); else somMenos();
  save(); render();
};

/* ============================================================
   9. TELAS DO SITE: viewHome, viewCat, viewProd (botões do produto), viewCart, viewOfertas, viewSobre, viewContato
   ============================================================ */
function viewHome(m) {
  m.append(cfg.banner_url ? h("img", { class: "bn", src: cfg.banner_url, alt: cfg.store_name || "Banner", decoding: "async" })
    : h("div", { class: "ban" }, h("b", {}, (cfg.store_name || "").trim().split(/\s+/)[0] || ""), h("span", {}, (cfg.store_name || "").trim().split(/\s+/).slice(1).join(" ").toUpperCase())));
  const q = h("input", { type: "text", class: "sr", placeholder: "Buscar produtos...", "aria-label": "Buscar produtos" });
  const res = h("div", {});
  const list = () => {
    const t = q.value.trim().toLowerCase();
    res.textContent = "";
    if (t) {
      const f = prods.filter((p) => p.name.toLowerCase().includes(t));
      res.append(h("p", { class: "sub" }, f.length + " produto(s) encontrado(s)"), grid(f, true));
      return;
    }
    cats.forEach((c) => {
      const all = prods.filter((p) => p.category_id === c.id), ps = all.slice(0, HOME_N);
      if (!ps.length) return;
      res.append(h("div", { class: "sh" }, h("h2", {}, c.name), h("a", { class: "vt", href: "#cat=" + c.id }, "Ver todos ›")), grid(ps, false, all.length > HOME_N ? maisCard("#cat=" + c.id) : null));
    });
    if (!res.children.length) res.append(h("p", { class: "sub" }, "Nenhum produto cadastrado ainda."));
  };
  q.addEventListener("input", list);
  list();
  m.append(h("div", { class: "ct" }, h("div", { class: "srw" }, h("div", { class: "sbx" }, h("span", { class: "si", "aria-hidden": "true" }), q), h("div", { class: "ch" }, cats.map((c) => h("a", { class: "vt", href: "#cat=" + c.id }, c.name)))), res));
}
function viewCat(m, id) {
  const c = cats.find((x) => x.id === id), ps = prods.filter((p) => p.category_id === id);
  m.append(h("div", { class: "ct" }, back(), h("h1", { style: "text-align:center;text-transform:uppercase" }, c ? c.name : "Categoria"),
    h("p", { class: "sub", style: "text-align:center" }, ps.length + " produto(s) encontrado(s)"), grid(ps, true)));
}
function viewProd(m, id) {
  const p = prods.find((x) => x.id === id);
  if (!p) { m.append(h("div", { class: "ct" }, back(), h("p", { class: "sub" }, "Produto não encontrado."))); return; }
  const ps = partsOf(p), sel = ps.map((x) => (x.sizes.length === 1 ? x.sizes[0] : ""));
  const warn = h("div", { class: "msg err", role: "alert" });
  const groups = ps.map((x, gi) => {
    const bs = x.sizes.map((s) => h("button", { type: "button", class: "szb" + (s === sel[gi] ? " on" : ""), "aria-pressed": s === sel[gi] ? "true" : "false",
      onclick: () => { sel[gi] = s; bs.forEach((b) => { const on = b.textContent === s; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }); } }, s));
    return h("div", { class: "grp" }, x.name ? h("div", { class: "gl" }, "Tamanho — " + x.name) : null, h("div", { class: "sz" }, bs));
  });
  const ok = () => {
    const miss = ps.filter((x, gi) => x.sizes.length && !sel[gi]).map((x) => x.name).filter(Boolean);
    if (ps.some((x, gi) => x.sizes.length && !sel[gi])) { warn.textContent = "Escolha o tamanho" + (miss.length ? " de: " + miss.join(", ") : "") + "."; somErro(); return false; }
    warn.textContent = ""; return true;
  };
  const item = () => ({ id: p.id, name: p.name, price: p.price, qty: 1, img: p.image_urls[0] || "", picks: ps.map((x, gi) => ({ part: x.name, size: sel[gi] })).filter((k) => k.size) });
  m.append(h("div", { class: "pv" }, back(), h("div", { class: "pvg" },
    h("div", { class: "pvi" }, p.image_urls[0] ? h("img", { src: p.image_urls[0], alt: p.name }) : null),
    h("div", { class: "pvt" },
      h("h1", {}, p.name), p.old_price ? h("s", {}, brl(p.old_price)) : null, h("h2", { style: "margin:4px 0 16px" }, brl(p.price)),
      groups, warn,
      h("button", { class: "btn full", type: "button", onclick: (e) => { if (ok()) { const antes = $("#cnt").textContent; add(item()); $("#cnt").textContent = antes; fly(e.currentTarget, p.image_urls[0]); } } }, "Colocar no carrinho"),
      h("button", { class: "btn sec full", type: "button", onclick: () => { if (ok()) { add(item()); somCarrinho(); location.hash = "carrinho"; } } }, "Comprar"),
      h("button", { class: "gw", type: "button", onclick: () => { if (ok()) askName().then((nm) => { if (nm && nm.trim()) checkout([item()], nm, false); }); } }, "Finalizar no WhatsApp"),
      h("h3", {}, "Descrição do produto"), h("p", { class: "sub" }, p.description || "Sem descrição disponível.")))));
}
function viewCart(m) {
  const nIt = cart.reduce((n, i) => n + i.qty, 0);
  const box = h("div", { class: "ct cart" }, back(), h("h1", { style: "text-align:center;margin-bottom:4px" }, "Carrinho de Compras"));
  if (!cart.length) {
    box.append(h("div", { class: "vazio" }, h("p", { style: "margin:0 0 16px" }, "Seu carrinho está vazio."), h("a", { class: "vt", href: "#" }, "Ir às compras")));
    m.append(box); return;
  }
  box.append(h("p", { class: "sub", style: "text-align:center;margin-bottom:20px" }, nIt + (nIt === 1 ? " item" : " itens") + " no carrinho"));
  const lista = h("div", { class: "clist" });
  cart.forEach((i, ix) => lista.append(h("div", { class: "row ci" },
    i.img ? h("img", { class: "th", src: i.img, alt: "" }) : h("div", { class: "th" }),
    h("div", { class: "cinfo" }, h("b", {}, i.name), picksTxt(i) ? h("span", { class: "cnt" }, picksTxt(i)) : null, h("span", { class: "cunit" }, brl(i.price) + (i.qty > 1 ? " cada" : ""))),
    h("div", { class: "qty" },
      h("button", { class: "qb", type: "button", "aria-label": "Diminuir", onclick: () => chg(ix, -1) }, "\u2212"), h("span", {}, i.qty),
      h("button", { class: "qb", type: "button", "aria-label": "Aumentar", onclick: () => chg(ix, 1) }, "+")),
    h("b", { class: "csub" }, brl(i.price * i.qty)),
    h("button", { class: "btn sec del dl xdel", type: "button", "aria-label": "Remover item", title: "Remover item", onclick: () => chg(ix, -999) }, h("span", { class: "ti", "aria-hidden": "true" })))));
  const tot = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const nm = h("input", { type: "text", id: "nm", maxlength: "80", placeholder: "Digite seu nome", "aria-label": "Seu nome" });
  nm.value = savedName();
  const warnN = h("div", { class: "msg err", role: "alert" });
  const resumo = h("div", { class: "tot" },
    h("div", { class: "trow" }, h("span", {}, "Itens"), h("span", {}, nIt)),
    h("div", { class: "trow big" }, h("span", {}, "Total"), h("strong", {}, brl(tot))),
    h("label", { for: "nm" }, "Seu nome (obrigatório)"), nm, warnN,
    h("button", { class: "gw", type: "button", style: "margin:0", onclick: () => { if (!nm.value.trim()) { warnN.textContent = "Digite seu nome para enviar o pedido."; somErro(); nm.focus(); return; } warnN.textContent = ""; checkout(cart, nm.value, true); } }, "Finalizar compra pelo WhatsApp"));
  box.append(h("div", { class: "cgrid" }, lista, resumo));
  m.append(box);
}
const page = (title, ...kids) => h("div", { class: "ct" }, back(), h("h1", { style: "text-align:center" }, title), ...kids);
function viewOfertas(m) {
  const promo = new Set(cats.filter((c) => c.is_promo).map((c) => c.id));
  const ps = prods.filter((p) => (p.old_price && p.old_price > p.price) || promo.has(p.category_id));
  m.append(page("Ofertas", h("p", { class: "sub", style: "text-align:center" }, ps.length + " produto(s) em oferta"),
    ps.length ? grid(ps, true) : h("p", { class: "sub", style: "text-align:center" }, "No momento não há ofertas. Volte em breve!")));
}
function viewSobre(m) {
  const paras = (cfg.about_text || "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
  m.append(page("Sobre", h("div", { class: "txt" }, paras.length ? paras.map((t) => h("p", {}, t)) : h("p", {}, "Em breve vamos contar mais sobre a nossa loja."))));
}
function viewContato(m) {
  const n = (cfg.whatsapp || "").replace(/\D/g, "");
  const ig = (cfg.instagram || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/^@/, "").replace(/\/$/, "");
  const ICO = {
    wa: '<path d="M20 12a8 8 0 0 1-11.7 7L4 20l1.1-4.2A8 8 0 1 1 20 12z"/><path d="M9.5 9c0 3 2.5 5.500 5.500 5.500l1-1.300-2-1-.8.800c-.8-.4-1.500-1.100-1.900-1.900l.8-.8-1-2z"/>',
    ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8"/>',
    pin: '<path d="M12 21s7-6.200 7-11a7 7 0 1 0-14 0c0 4.800 7 11 7 11z"/><circle cx="12" cy="10" r="2.500"/>',
  };
  const cb = (cls, ic, title, sub, href) => {
    const a = h("a", { class: "cbtn " + cls, href, target: "_blank", rel: "noopener" });
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICO[ic] + "</svg>";
    a.append(h("span", { class: "cl" }, h("b", {}, title), sub ? h("small", {}, sub) : null));
    return a;
  };
  const btns = [
    n ? cb("wa", "wa", "Falar no WhatsApp", "", "https://wa.me/" + n + "?text=" + encodeURIComponent("Olá! Vim pelo site e gostaria de atendimento.")) : null,
    ig ? cb("ig", "ig", "Instagram", "", "https://instagram.com/" + ig) : null,
    cfg.address ? cb("mp", "pin", "Como chegar", "", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(cfg.address)) : null,
  ].filter(Boolean);
  m.append(page("Contato", h("div", { class: "cbox" },
    btns.length ? btns : h("p", { class: "sub", style: "text-align:center" }, "Em breve teremos nosso contato por aqui."),
    cfg.hours ? h("div", { class: "ci", style: "align-items:center;text-align:center;border:0" }, h("b", {}, "Horário de atendimento"), h("span", {}, cfg.hours)) : null)));
}
/* ============================================================
   10. MENU DO TOPO (buildNav), DESENHAR A TELA (render), RODAPÉ (footer) E MODO CLARO/ESCURO (10b)
   ============================================================ */
function buildNav() {
  const nav = $("#nav");
  nav.textContent = "";
  const dd = h("div", { class: "dd" });
  const bt = h("button", { type: "button", "aria-haspopup": "true", "aria-expanded": "false", "data-k": "cat" }, "Categorias ▾");
  const menu = h("div", { class: "ddm" }, cats.length ? cats.map((c) => h("a", { href: "#cat=" + c.id }, c.name)) : h("span", { class: "sub", style: "padding:10px 14px;margin:0" }, "Sem categorias"));
  bt.addEventListener("click", () => { const o = dd.classList.toggle("open"); bt.setAttribute("aria-expanded", o ? "true" : "false"); });
  dd.append(bt, menu);
  const lk = (t, href, k) => h("a", { href, "data-k": k }, t);
  nav.append(lk("Início", "#", "home"), dd, lk("Ofertas", "#ofertas", "ofertas"), lk("Sobre", "#sobre", "sobre"), lk("Contato", "#contato", "contato"));
}
/* Ouvintes do menu: ligados UMA vez só (buildNav pode rodar de novo quando os dados atualizam) */
(() => {
  const nav = $("#nav"), mn = $("#mn");
  const close = () => { nav.classList.remove("open"); const dd = $(".dd"); if (dd) dd.classList.remove("open"); mn.setAttribute("aria-expanded", "false"); };
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) close(); });
  mn.addEventListener("click", () => { const o = nav.classList.toggle("open"); mn.setAttribute("aria-expanded", o ? "true" : "false"); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".dd")) { const dd = $(".dd"); if (dd) dd.classList.remove("open"); } });
})();
function render() {
  if (!ready) return;
  const hs = location.hash.slice(1), m = $("#main");
  m.textContent = "";
  save();
  const key = hs === "" ? "home" : hs.startsWith("cat=") ? "cat" : ["ofertas", "sobre", "contato"].includes(hs) ? hs : "";
  document.querySelectorAll("#nav [data-k]").forEach((el) => el.classList.toggle("on", el.dataset.k === key));
  if (hs === "carrinho") viewCart(m);
  else if (hs === "ofertas") viewOfertas(m);
  else if (hs === "sobre") viewSobre(m);
  else if (hs === "contato") viewContato(m);
  else if (hs.startsWith("p=")) viewProd(m, hs.slice(2));
  else if (hs.startsWith("cat=")) viewCat(m, hs.slice(4));
  else viewHome(m);
}
function footer() {
  const f = $("#ft");
  f.textContent = "";
  f.append(cfg.logo_url ? h("img", { src: cfg.logo_url, alt: cfg.store_name || "Logo", style: "height:52px;margin-bottom:12px" }) : brandNode("lg", "align-items:center;margin-bottom:12px"));
  if (cfg.cnpj) f.append(h("p", {}, "CNPJ: " + cfg.cnpj));
  f.append(h("p", {}, "© " + new Date().getFullYear() + " Todos os direitos reservados"));
  if (cfg.developer_name) {
    const n = (cfg.developer_whatsapp || "").replace(/\D/g, "");
    f.append(h("p", { style: "border-top:1px solid #333;padding-top:14px;font-size:13px" }, "Desenvolvido por ",
      n ? h("a", { href: "https://wa.me/" + n, target: "_blank", rel: "noopener" }, cfg.developer_name) : cfg.developer_name));
  }
}
/* ============================================================
   10b. MODO CLARO / ESCURO (botão de sol e lua no topo; abre sempre no claro e o cliente pode trocar)
   ============================================================ */
const MQ = window.matchMedia("(prefers-color-scheme: dark)");
/* Padrão: SEMPRE modo claro, mesmo que o celular esteja no escuro. Só fica escuro se o cliente tocar no botão (a escolha é lembrada). */
const isDark = () => document.documentElement.dataset.theme === "dark";
function paintTheme() {
  const b = $("#theme"), d = isDark();
  if (!b) return;
  b.innerHTML = d
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  b.setAttribute("aria-label", d ? "Mudar para o modo claro" : "Mudar para o modo escuro");
  b.title = d ? "Modo claro" : "Modo escuro";
}
if ($("#theme")) $("#theme").addEventListener("click", () => {
  const t = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("lojatheme", t); } catch (e) {}
  paintTheme();
});
paintTheme();

/* ============================================================
   11. NAVEGAÇÃO E INICIALIZAÇÃO (carrega dados do banco e abre o site)
   ============================================================ */
window.addEventListener("hashchange", () => {
  const hs = location.hash;
  if (stack.length > 1 && stack[stack.length - 2] === hs) stack.pop(); else stack.push(hs);
  render(); window.scrollTo(0, 0);
});
/* Mostra primeiro o que ficou salvo do último acesso (abre na hora) e atualiza em seguida com o banco */
const CACHE_KEY = "lojadata";
function paintAll() {
  if (window.LojaBrand) window.LojaBrand(cfg);
  footer();
  buildNav();
  ready = true;
  render();
}
(async () => {
  let hadCache = false;
  try {
    const d = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (d && Array.isArray(d.c) && Array.isArray(d.p)) { cats = d.c; prods = d.p; cfg = d.s || {}; lojaAtual = d.l || null; hadCache = true; save(); paintAll(); intro.finish(); }
  } catch (e) {}
  try {
    save();
    const L = await window.resolverLoja(db);
    if (L && L.erro) throw new Error(L.erro);
    if (!L || !L.active) {
      /* domínio sem loja, ou loja suspensa: não mostra nada que estava guardado */
      lojaAtual = null;
      try { localStorage.removeItem(CACHE_KEY); localStorage.removeItem("lojacfg"); localStorage.removeItem("lojaintrourl"); } catch (e) {}
      intro.close(); document.title = L ? L.name : "Loja";
      $("#main").textContent = ""; $("#main").append(h("p", { class: "sub ct", style: "padding:48px 20px" }, L ? "Esta loja está temporariamente indisponível." : "Loja não encontrada para o endereço " + location.hostname + "."));
      return;
    }
    lojaAtual = L;
    const [c, p, s] = await Promise.all([
      db.from("categories").select("*").eq("loja_id", L.id).eq("visible", true).order("position").order("created_at"),
      db.from("products").select("*").eq("loja_id", L.id).eq("visible", true).order("position").order("created_at", { ascending: false }),
      db.from("site_settings").select("*").eq("loja_id", L.id).maybeSingle(),
    ]);
    const err = c.error || p.error || s.error;
    if (err) {
      if (!hadCache) { intro.close(); $("#main").textContent = ""; $("#main").append(h("p", { class: "sub ct" }, "Erro ao carregar a loja: " + err.message)); }
      return;
    }
    const nc = c.data, np = p.data, ns = s.data || {};
    const novo = JSON.stringify({ c: nc, p: np, s: ns, l: { id: L.id, name: L.name, active: true, legacy_assets: L.legacy_assets } });
    let velho = ""; try { velho = localStorage.getItem(CACHE_KEY) || ""; } catch (e) {}
    try { localStorage.setItem(CACHE_KEY, novo); localStorage.setItem("lojacfg", JSON.stringify({ store_name: ns.store_name, logo_url: ns.logo_url })); } catch (e) {}
    if (!hadCache || novo !== velho) { cats = nc; prods = np; cfg = ns; paintAll(); }
    intro.finish();
  } catch (e) {
    console.error("Erro ao carregar a loja:", e);
    if (!hadCache) { intro.close(); $("#main").textContent = ""; $("#main").append(h("p", { class: "sub ct" }, "Não foi possível carregar a loja agora. Recarregue a página.")); }
  }
})();
