/* ============================================================
   PAINEL DO DONO - ÍNDICE DESTE ARQUIVO
   1. Conexão e tema claro/escuro   2. Ajudantes e estado   3. Login, abas e carregamento
   4. Categorias   5. Fotos   6. Produtos (lista e formulário)   7. Peças e tamanhos
   8. Pedidos (lista, aviso sonoro, detalhe)   9. Configurações da loja   10. Área dev   11. Inicialização
   Dica: use Ctrl+F e procure pelo número ou nome da seção.
   ============================================================ */

/* ============================================================
   1. CONEXÃO COM O BANCO
   ============================================================ */
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let LOJA = null, lojaInfo = null, modoLimitado = false; /* LOJA = loja deste domínio (se ativa); modoLimitado = só a aba Dev (domínio sem loja ou loja suspensa) */
const $ = (id) => document.getElementById(id);
/* ============================================================
   TEMA CLARO / ESCURO DO PAINEL
   ============================================================ */
/* Modo claro / escuro do painel (abre sempre no claro; o dono pode trocar e a escolha é lembrada) */
const isDark = () => document.documentElement.dataset.theme === "dark";
function paintTheme() {
  const b = $("theme"), d = isDark();
  b.innerHTML = d
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  b.setAttribute("aria-label", d ? "Mudar para o modo claro" : "Mudar para o modo escuro");
  b.title = d ? "Modo claro" : "Modo escuro";
  /* botões de tema da Central DEV (ficam dentro do menu dela) */
  document.querySelectorAll(".cd-tm").forEach((x) => { x.innerHTML = b.innerHTML; x.setAttribute("aria-label", b.getAttribute("aria-label")); x.title = b.title; });
}
$("theme").addEventListener("click", () => {
  const t = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("lojatheme", t); } catch (e) {}
  paintTheme();
});
paintTheme();
/* ============================================================
   2. AJUDANTES E ESTADO (h cria elementos, say mostra mensagem, brl formata preço)
   ============================================================ */
function h(t, a = {}, ...k) {
  const e = document.createElement(t);
  for (const [x, v] of Object.entries(a)) {
    if (x.startsWith("on")) e.addEventListener(x.slice(2), v);
    else e.setAttribute(x, v);
  }
  e.append(...k.flat().filter((c) => c != null && c !== false));
  return e;
}
let cats = [], prods = [], cfg = {}, editing = null, photos = [], removed = [];
const say = (t, ok) => {
  if (t && !ok) somErro();
  const m = $("msg"); m.textContent = t || ""; m.className = "msg " + (t ? (ok ? "ok" : "err") : "");
  /* na Central DEV o aviso é flutuante: some sozinho depois de alguns segundos */
  clearTimeout(say.t);
  if (t && document.body.classList.contains("cdx")) say.t = setTimeout(() => { if (m.textContent === t) { m.textContent = ""; m.className = "msg"; } }, 4500);
};
const num = (v) => parseFloat(String(v).trim().replace(/\./g, "").replace(",", "."));
const brl = (n) => "R$ " + Number(n).toFixed(2).replace(".", ",");
const btn = (text, cls, fn, label) => h("button", { type: "button", class: "btn " + cls, onclick: fn, ...(label ? { "aria-label": label } : {}) }, text);

/* ============================================================
   3. LOGIN, ABAS (TABS) E CARREGAMENTO DOS DADOS
   ============================================================ */
function applyLogo(c) {
  if (!c || !c.logo_url) return;
  const lg = $("logo");
  lg.textContent = "";
  lg.append(h("img", { src: c.logo_url, alt: c.store_name || "Logo", style: "height:44px" }));
}
window.resolverLoja(db).then(async (L) => { if (L && L.id && L.active) { const { data } = await db.from("site_settings").select("store_name,logo_url").eq("loja_id", L.id).maybeSingle(); applyLogo(data); } });

async function route(session) {
  if (!session) { document.body.classList.remove("cdx"); $("login").hidden = false; $("panel").hidden = true; return; }
  const negar = async (msg) => { await db.auth.signOut(); $("login").hidden = false; $("panel").hidden = true; $("loginMsg").textContent = msg; somErro(); };
  lojaInfo = await window.resolverLoja(db);
  LOJA = lojaInfo && lojaInfo.id && lojaInfo.active ? lojaInfo : null;
  /* as duas verificações saem juntas (mais rápido que uma depois da outra) */
  const [any, mine] = await Promise.all([db.rpc("is_owner"), LOJA ? db.rpc("is_store_owner", { p_loja: LOJA.id }) : Promise.resolve(null)]);
  if (any.error || any.data !== true) { await negar(any.error ? "Erro ao verificar permissão: " + any.error.message : "Acesso negado."); return; }
  if (mine && (mine.error || mine.data !== true)) { await negar(mine.error ? "Erro ao verificar permissão: " + mine.error.message : "Este e-mail não é dono desta loja."); return; }
  modoLimitado = !LOJA;
  document.querySelectorAll("[data-tab]").forEach((x) => { x.style.display = modoLimitado && x.dataset.tab !== "dev" ? "none" : ""; });
  $("login").hidden = true; $("panel").hidden = false;
  if (modoLimitado) { openTab("dev"); return; }
  try { openTab(localStorage.getItem("lojatab") || "cats"); } catch (e) { openTab("cats"); }
  await loadAll();
}
/* Olhinho da senha: mostra/esconde o que o dono digita (funciona no celular e no PC) */
const EYE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.9 10.9 0 0112 19C5 19 1 12 1 12a19.8 19.8 0 015.06-5.94M9.9 4.24A10.4 10.4 0 0112 4c7 0 11 8 11 8a19.9 19.9 0 01-3.17 4.19M14.12 14.12A3 3 0 119.88 9.88"/><path d="M1 1l22 22"/></svg>';
function senhaVisivel(v) {
  $("senha").type = v ? "text" : "password";
  const b = $("verSenha"); b.innerHTML = v ? EYE_OFF : EYE;
  b.setAttribute("aria-label", v ? "Esconder senha" : "Mostrar senha"); b.setAttribute("aria-pressed", v ? "true" : "false");
}
senhaVisivel(false);
$("verSenha").addEventListener("click", () => { senhaVisivel($("senha").type === "password"); $("senha").focus(); });
$("loginForm").addEventListener("submit", () => senhaVisivel(false));
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  let lk = {};
  try { lk = JSON.parse(localStorage.getItem("lojalock") || "{}"); } catch (x) {}
  if (lk.until && Date.now() < lk.until) { $("loginMsg").textContent = "Muitas tentativas. Aguarde " + Math.ceil((lk.until - Date.now()) / 1000) + " segundos."; somErro(); return; }
  $("loginMsg").textContent = ""; $("loginBtn").disabled = true;
  const { data, error } = await db.auth.signInWithPassword({ email: $("email").value.trim(), password: $("senha").value });
  $("loginBtn").disabled = false;
  if (error) {
    const f = (lk.fails || 0) + 1;
    try { localStorage.setItem("lojalock", JSON.stringify(f >= 5 ? { fails: 0, until: Date.now() + 60000 } : { fails: f })); } catch (x) {}
    $("loginMsg").textContent = "Não foi possível entrar. Confira o e-mail, a senha e a internet."; somErro();
    return;
  }
  try { localStorage.removeItem("lojalock"); } catch (x) {}
  $("senha").value = "";
  await route(data.session);
  if (!$("panel").hidden) somEntrar();
});
$("logout").addEventListener("click", async () => { somSair(); devPass = ""; devToken = ""; await db.auth.signOut(); await route(null); });
const TABS = ["cats", "prods", "cfg", "orders", "dev"];
let ultimaAba = "cats"; /* aba em que o dono estava antes de abrir a Dev (para o botão Voltar) */
function openTab(k) {
  if (!TABS.includes(k)) k = "cats";
  if (k !== "dev") ultimaAba = k;
  document.body.classList.toggle("cdx", k === "dev"); /* Central DEV ocupa a tela toda (visual próprio) */
  document.querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("on", x.dataset.tab === k));
  TABS.forEach((t) => { $("tab-" + t).hidden = t !== k; });
  if (k === "dev") renderDev();
  try { localStorage.setItem("lojatab", k); } catch (e) {}
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { somToque(); openTab(b.dataset.tab); say(""); }));

async function loadAll() {
  if (!LOJA) return;
  const [c, p, s] = await Promise.all([
    db.from("categories").select("*").eq("loja_id", LOJA.id).order("position").order("created_at"),
    db.from("products").select("*").eq("loja_id", LOJA.id).order("position").order("created_at", { ascending: false }),
    db.from("site_settings").select("*").eq("loja_id", LOJA.id).maybeSingle(),
  ]);
  const err = c.error || p.error || s.error;
  if (err) { say("Erro ao carregar: " + err.message); return; }
  cats = c.data; prods = p.data; cfg = s.data || {}; applyLogo(cfg);
  renderCats(); renderProds(); fillCfg(); loadOrders();
}
async function run(q, okMsg) {
  const { error } = await q;
  if (error) say("Erro: " + error.message); else if (okMsg) say(okMsg, true);
  await loadAll();
}

/* ============================================================
   4. CATEGORIAS
   ============================================================ */
/* Categorias */
function renderCats() {
  const list = $("list");
  list.textContent = "";
  $("pcat").textContent = "";
  cats.forEach((c) => $("pcat").append(h("option", { value: c.id }, c.name)));
  if (!cats.length) { list.append(h("p", { class: "sub" }, "Nenhuma categoria ainda. Adicione a primeira acima.")); return; }
  cats.forEach((c, i) => {
    const up = btn("▲", "", () => move(i, -1), "Subir " + c.name); up.disabled = i === 0;
    const dn = btn("▼", "", () => move(i, 1), "Descer " + c.name); dn.disabled = i === cats.length - 1;
    const ck = h("input", { type: "checkbox" }); ck.checked = c.visible;
    ck.addEventListener("change", () => run(db.from("categories").update({ visible: ck.checked }).eq("id", c.id)));
    const n = prods.filter((p) => p.category_id === c.id).length;
    list.append(h("div", { class: "row" + (c.visible ? "" : " off") },
      h("div", { class: "l" }, h("div", { class: "mv" }, up, dn),
        h("div", { class: "nm" }, h("b", {}, c.name), h("span", { class: "cnt" }, n + (n === 1 ? " produto" : " produtos"))),
        c.is_promo ? h("span", { class: "tag promo" }, "Promoção") : null, c.visible ? null : h("span", { class: "tag" }, "Oculta")),
      h("div", { class: "r" }, h("label", { class: "ck", style: "margin:0;font-size:13px" }, ck, "Visível"),
        btn("Editar", "sec", () => askText("Renomear categoria", "Novo nome da categoria", c.name).then((n) => { if (n && n.trim() && n.trim() !== c.name) run(db.from("categories").update({ name: n.trim() }).eq("id", c.id)); })),
        btn("Excluir", "sec del", () => (somCancelarClique(), askConfirm("Excluir categoria", 'Excluir "' + c.name + '"? Os produtos dentro dela também serão excluídos.', "Excluir", true).then((ok) => { if (ok) { somCancelado(); run(db.from("categories").delete().eq("id", c.id)); } }))))));
  });
}
$("addForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("newName").value.trim();
  if (!name) return;
  say("");
  const { error } = await db.from("categories").insert({ loja_id: LOJA.id, name, is_promo: $("newPromo").checked, position: cats.length });
  if (error) { say("Erro ao adicionar: " + error.message); return; }
  $("newName").value = ""; $("newPromo").checked = false;
  somAdicionado(); say("Categoria adicionada.", true);
  await loadAll();
});
async function move(i, d) {
  const j = i + d;
  if (j < 0 || j >= cats.length) return;
  if (d < 0) somSobe(); else somDesce();
  const arr = cats.slice();
  [arr[i], arr[j]] = [arr[j], arr[i]];
  const ch = arr.map((c, idx) => ({ c, idx })).filter(({ c, idx }) => c.position !== idx);
  const rs = await Promise.all(ch.map(({ c, idx }) => db.from("categories").update({ position: idx }).eq("id", c.id)));
  const f = rs.find((r) => r.error);
  if (f) say("Erro ao mudar a ordem: " + f.error.message);
  await loadAll();
}

/* ============================================================
   5. FOTOS (reduzir, enviar, apagar)
   ============================================================ */
/* Fotos */
/* Reduz fotos grandes (celular) antes de enviar: site mais rápido */
async function shrink(file) {
  if (file.size < 600 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch (e) { return file; }
}
async function rmFiles(urls) {
  const paths = (urls || []).map((u) => (u.split("/product-images/")[1] || "")).filter(Boolean).map(decodeURIComponent);
  if (paths.length) await db.storage.from("product-images").remove(paths);
}
async function up(file, keep) {
  if (!keep) file = await shrink(file);
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = LOJA.id + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
  const { error } = await db.storage.from("product-images").upload(path, file, { contentType: file.type });
  if (error) throw error;
  return db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}

/* ============================================================
   6. PRODUTOS (lista, editar, formulário, fotos do produto)
   ============================================================ */
/* Produtos */
/* Busca de produtos: por nome do produto OU nome da categoria (sem diferença de maiúscula/acento: "calca" acha "Calças") */
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function renderProds() {
  const l = $("plist"), pq = $("psearch").value, t = norm(pq), busca = !!t;
  let achou = 0;
  l.textContent = "";
  /* atalhos: um botão por categoria (toque para filtrar) */
  const chips = $("pschips"); chips.textContent = "";
  if (cats.length) {
    chips.append(h("button", { type: "button", class: "chip" + (busca ? "" : " on"), onclick: () => setBusca("") }, "Todos"));
    cats.forEach((c) => chips.append(h("button", { type: "button", class: "chip" + (busca && norm(c.name) === t ? " on" : ""), onclick: () => setBusca(c.name) }, c.name)));
  }
  $("psclear").hidden = !busca;
  if (!prods.length) l.append(h("p", { class: "sub" }, "Nenhum produto ainda."));
  cats.forEach((c, ci) => {
    const todos = prods.filter((p) => p.category_id === c.id);
    const same = busca && !norm(c.name).includes(t) ? todos.filter((p) => norm(p.name).includes(t)) : todos; /* nome da categoria bate: mostra todos dela */
    if (busca && !same.length) return;
    achou += same.length;
    const cu = btn("▲", "", () => move(ci, -1), "Subir a categoria " + c.name); cu.disabled = busca || ci === 0;
    const cd = btn("▼", "", () => move(ci, 1), "Descer a categoria " + c.name); cd.disabled = busca || ci === cats.length - 1;
    l.append(h("div", { class: "gh2" }, h("div", { class: "mv h" }, cu, cd), h("h3", { class: "gh" }, c.name + " (" + same.length + ")")));
    if (!same.length) { l.append(h("p", { class: "sub", style: "margin:0 0 8px" }, "Nenhum produto nesta categoria.")); return; }
    same.forEach((p) => {
      const i = todos.indexOf(p); /* posição real dentro da categoria (a busca não muda a ordem) */
      const up = btn("▲", "", () => moveProd(c.id, i, -1), "Subir " + p.name); up.disabled = busca || i === 0;
      const dn = btn("▼", "", () => moveProd(c.id, i, 1), "Descer " + p.name); dn.disabled = busca || i === todos.length - 1;
      const ck = h("input", { type: "checkbox" }); ck.checked = p.visible;
      ck.addEventListener("change", () => run(db.from("products").update({ visible: ck.checked }).eq("id", p.id)));
      l.append(h("div", { class: "row" + (p.visible ? "" : " off") },
        h("div", { class: "l" }, h("div", { class: "mv" }, up, dn), p.image_urls[0] ? h("img", { class: "th", src: p.image_urls[0], alt: "" }) : h("div", { class: "th" }),
          h("div", { class: "nm" }, h("b", {}, p.name), h("span", { class: "cnt" }, p.old_price ? h("s", {}, brl(p.old_price)) : null, p.old_price ? " " : "", h("strong", {}, brl(p.price)))),
          p.visible ? null : h("span", { class: "tag" }, "Oculto")),
        h("div", { class: "r" }, h("label", { class: "ck", style: "margin:0;font-size:13px" }, ck, "Visível"),
          btn("Editar", "sec", () => startEdit(p)),
          btn("Excluir", "sec del", () => delProd(p)))));
    });
  });
  $("psinfo").textContent = busca ? (achou ? achou + (achou === 1 ? " produto encontrado" : " produtos encontrados") : "") : "";
  if (busca && !achou) l.append(h("p", { class: "sub", style: "grid-column:1/-1" }, 'Nenhum produto ou categoria encontrado para "' + pq.trim() + '". Confira a escrita ou toque em "Todos".'));
}
function setBusca(v) { $("psearch").value = v; renderProds(); }
$("psearch").addEventListener("input", renderProds);
$("psclear").addEventListener("click", () => { setBusca(""); $("psearch").focus(); });
async function moveProd(catId, i, d) {
  const same = prods.filter((p) => p.category_id === catId), k = i + d;
  if (k < 0 || k >= same.length) return;
  if (d < 0) somSobe(); else somDesce();
  const arr = same.slice();
  [arr[i], arr[k]] = [arr[k], arr[i]];
  const ch = arr.map((p, idx) => ({ p, idx })).filter(({ p, idx }) => p.position !== idx);
  const rs = await Promise.all(ch.map(({ p, idx }) => db.from("products").update({ position: idx }).eq("id", p.id)));
  const f = rs.find((r) => r.error);
  if (f) say("Erro ao mudar a ordem: " + f.error.message);
  await loadAll();
}
function dobra(abrir) { /* celular: o formulário de produto fica recolhido para a lista aparecer primeiro; no PC ele fica sempre visível ao lado */
  $("pf").classList.toggle("open", !!abrir);
  $("pnew").textContent = abrir ? "\u2715  Fechar formulário" : "\uFF0B  Novo produto";
  $("pnew").setAttribute("aria-expanded", abrir ? "true" : "false");
}
function resetForm() { dobra(false); $("pfh").textContent = "Novo produto"; editing = null; photos = []; removed = []; renderPhotos(); pieces = [{ name: "", sizes: "" }]; renderPieces(); $("pf").reset(); $("pbtn").textContent = "Adicionar produto"; $("pcancel").hidden = true; }
function startEdit(p) {
  dobra(true); $("pfh").textContent = "Editando produto";
  editing = p; photos = p.image_urls.map((url) => ({ url })); removed = []; renderPhotos();
  $("pcat").value = p.category_id; $("pname").value = p.name;
  $("pprice").value = String(p.price).replace(".", ","); $("pold").value = p.old_price != null ? String(p.old_price).replace(".", ",") : "";
  pieces = (Array.isArray(p.parts) && p.parts.length ? p.parts : [{ name: "", sizes: p.sizes || [] }]).map((x) => ({ name: x.name || "", sizes: (x.sizes || []).join(", ") })); renderPieces(); $("pdesc").value = p.description || "";
  $("pbtn").textContent = "Salvar alterações"; $("pcancel").hidden = false;
  $("pf").scrollIntoView({ behavior: "smooth" });
  say("Editando. Use os ícones nas fotos para trocar, remover ou escolher a principal.", true);
}
const IC = {
  swap: '<path d="M20 11a8 8 0 0 0-14-4M4 4v4h4M4 13a8 8 0 0 0 14 4M20 20v-4h-4"/>',
  del: '<path d="M6 6l12 12M18 6L6 18"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
function ib(cls, name, label, fn) {
  const b = h("button", { type: "button", class: "ib " + cls, "aria-label": label, title: label, onclick: fn });
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[name] + "</svg>";
  return b;
}
function swapPhoto(i) {
  const f = document.createElement("input");
  f.type = "file"; f.accept = "image/*";
  f.onchange = () => {
    const file = f.files[0];
    if (!file) return;
    if (photos[i].url) removed.push(photos[i].url);
    photos[i] = { file, prev: URL.createObjectURL(file) };
    renderPhotos();
  };
  f.click();
}
function renderPhotos() {
  const box = $("pphotos");
  box.textContent = "";
  photos.forEach((it, i) => box.append(h("div", { class: "ph" },
    h("img", { src: it.prev || it.url, alt: "Foto " + (i + 1) }),
    ib("m", "swap", "Trocar esta foto", () => swapPhoto(i)),
    ib("t", "del", "Remover esta foto", () => { const x = photos.splice(i, 1)[0]; if (x.url) removed.push(x.url); renderPhotos(); }),
    i === 0 ? h("span", { class: "bdg" }, "Principal") : ib("s", "star", "Tornar principal", () => { photos.unshift(photos.splice(i, 1)[0]); renderPhotos(); }))));
  const add = h("button", { type: "button", class: "addph", onclick: () => $("pfiles").click() }, h("span", {}, "Adicionar fotos"));
  add.prepend(Object.assign(document.createElementNS("http://www.w3.org/2000/svg", "svg"), {}));
  add.firstChild.setAttribute("viewBox", "0 0 24 24");
  add.firstChild.innerHTML = IC.plus;
  box.append(add);
}
$("pfiles").addEventListener("change", (e) => {
  for (const f of e.target.files) photos.push({ file: f, prev: URL.createObjectURL(f) });
  e.target.value = "";
  renderPhotos();
});
renderPhotos();
async function delProd(p) {
  somCancelarClique();
  if (!(await askConfirm("Excluir produto", 'Excluir "' + p.name + '"? As fotos dele também serão apagadas.', "Excluir", true))) return;
  somCancelado();
  const { error } = await db.from("products").delete().eq("id", p.id);
  if (error) say("Erro: " + error.message); else await rmFiles(p.image_urls);
  await loadAll();
}
/* ============================================================
   7. PEÇAS E TAMANHOS DO PRODUTO
   ============================================================ */
const NAMES = ["Camisa", "Calça", "Tênis", "Bermuda"];
let pieces = [{ name: "", sizes: "" }];
function renderPieces() {
  const box = $("pparts");
  box.textContent = "";
  pieces.forEach((pc, i) => {
    const nm = h("input", { type: "text", maxlength: "40", placeholder: "Nome da peça (ex.: Camisa). Pode ficar vazio em produto simples", "aria-label": "Nome da peça " + (i + 1) });
    const sz = h("input", { type: "text", placeholder: "Tamanhos separados por vírgula (ex.: P, M, G)", "aria-label": "Tamanhos da peça " + (i + 1) });
    nm.value = pc.name; sz.value = pc.sizes;
    nm.addEventListener("input", () => { pc.name = nm.value; });
    sz.addEventListener("input", () => { pc.sizes = sz.value; });
    const pre = h("div", { class: "pre" }, h("span", {}, "Escolher peça:"),
      NAMES.map((k) => btn(k, "sec", () => { nm.value = pc.name = k; sz.focus(); })));
    box.append(h("div", { class: "pc" }, nm, sz, pre, pieces.length > 1 ? btn("Remover peça", "sec del", () => { pieces.splice(i, 1); renderPieces(); }) : null));
  });
}
$("paddpart").addEventListener("click", () => { pieces.push({ name: "", sizes: "" }); renderPieces(); });
renderPieces();
$("pnew").addEventListener("click", () => { const abrir = !$("pf").classList.contains("open"); dobra(abrir); if (abrir) $("pf").scrollIntoView({ behavior: "smooth", block: "start" }); });
$("pcancel").addEventListener("click", () => { resetForm(); say(""); });
$("pf").addEventListener("submit", async (e) => {
  e.preventDefault();
  say(""); $("pbtn").disabled = true;
  try {
    if (!cats.length) throw new Error("Crie uma categoria primeiro.");
    const urls = [];
    for (const it of photos) urls.push(it.url || await up(it.file));
    const parts = pieces.map((x) => ({ name: x.name.trim(), sizes: x.sizes.split(",").map((s) => s.trim()).filter(Boolean) })).filter((x) => x.name || x.sizes.length);
    if (parts.length > 1 && parts.some((x) => !x.name)) throw new Error("Dê um nome para cada peça do kit (ex.: Camisa, Calça).");
    const row = {
      category_id: $("pcat").value, name: $("pname").value.trim(), price: num($("pprice").value),
      old_price: $("pold").value.trim() ? num($("pold").value) : null,
      sizes: parts.length === 1 ? parts[0].sizes : [], parts,
      description: $("pdesc").value.trim() || null, image_urls: urls,
    };
    if (isNaN(row.price) || (row.old_price !== null && isNaN(row.old_price))) throw new Error("Preço inválido.");
    const r = editing ? await db.from("products").update(row).eq("id", editing.id) : await db.from("products").insert({ ...row, loja_id: LOJA.id, position: 0 });
    if (r.error) throw r.error;
    const gone = removed.slice(); resetForm(); await rmFiles(gone); somAdicionado(); say("Produto salvo.", true); await loadAll();
  } catch (x) { say("Erro: " + x.message); }
  $("pbtn").disabled = false;
});

/* ============================================================
   8. PEDIDOS (lista, detalhe, busca)
   ============================================================ */
/* Pedidos */
let orders = [], openOrder = null;
const ST = { novo: "Novo", atendido: "Em atendimento", cancelado: "Cancelado" };
const fmtDate = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
let knownIds = null, lastSig = "";
const TITLE0 = document.title;
const toast = h("div", { class: "toast", role: "status", "aria-live": "polite" });
document.body.append(toast);
let toastT = 0;
function showToast(t) {
  toast.textContent = t;
  toast.classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => toast.classList.remove("on"), 7000);
}
/* ============================================================
   8b. SONS DO PAINEL: aviso de pedido novo (beep, notifyNew; verificação a cada 8000 ms), erro, entrar e botões dos pedidos
   ============================================================ */
/* Celular só toca som se o áudio for liberado por um toque do dono; liberamos no primeiro toque na página */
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
/* Som de erro (login errado, campo inválido, falha ao salvar): dois tons graves descendo */
function somErro() {
  somNoClique = true;
  try {
    const c = audioOn(); if (!c) return;
    [[0, 230, 170, 0.12], [0.14, 200, 130, 0.18]].forEach(([t0, f1, f2, d]) => {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
      o.type = "square"; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
      o.connect(g); g.connect((c.saida || c.destination));
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.start(t); o.stop(t + d + 0.02);
    });
  } catch (e) {}
}
/* Sons leves do painel: entrar, botões dos pedidos (iniciar, entregue, cancelar) e confirmações.
   tom() faz um bipe que sobe ou desce; volumes baixos de propósito */
function tom(c, t0, f1, f2, dur, tipo, vol) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
  o.type = tipo; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  o.connect(g); g.connect((c.saida || c.destination));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t); o.stop(t + dur + 0.02);
}
let somNoClique = false; /* vira true quando um som específico tocou neste clique (evita clique duplo) */
const som = (fn) => { somNoClique = true; const c = audioOn(); if (c) try { fn(c); } catch (e) {} };
const somEntrar = () => som((c) => { tom(c, 0, 392, 392, 0.1, "triangle", 0.18); tom(c, 0.1, 523, 523, 0.1, "triangle", 0.18); tom(c, 0.2, 659, 659, 0.2, "triangle", 0.18); });
const somAtender = () => som((c) => { tom(c, 0, 500, 700, 0.09, "sine", 0.18); tom(c, 0.09, 700, 900, 0.1, "sine", 0.18); });
const somEntregueClique = () => som((c) => { tom(c, 0, 880, 880, 0.08, "sine", 0.18); tom(c, 0.08, 1175, 1175, 0.12, "sine", 0.18); });
const somCancelarClique = () => som((c) => { tom(c, 0, 400, 300, 0.1, "triangle", 0.2); });
const somConcluido = () => som((c) => { [523, 659, 784, 1047].forEach((f, i) => tom(c, i * 0.09, f, f, 0.14, "triangle", 0.18)); });
const somToque = () => som((c) => { tom(c, 0, 700, 520, 0.06, "sine", 0.12); });
const somDevEntrar = () => som((c) => { tom(c, 0, 523, 523, 0.08, "triangle", 0.18); tom(c, 0.08, 784, 784, 0.08, "triangle", 0.18); tom(c, 0.16, 1047, 1047, 0.22, "triangle", 0.18); });
const somAdicionado = () => som((c) => { tom(c, 0, 659, 659, 0.08, "sine", 0.2); tom(c, 0.08, 880, 880, 0.08, "sine", 0.2); tom(c, 0.16, 1319, 1319, 0.2, "sine", 0.2); });
const somChave = () => som((c) => { tom(c, 0, 880, 880, 0.07, "sine", 0.18); tom(c, 0.09, 660, 660, 0.07, "sine", 0.18); tom(c, 0.18, 990, 990, 0.14, "sine", 0.18); });
const somSair = () => som((c) => { tom(c, 0, 520, 380, 0.08, "triangle", 0.18); tom(c, 0.08, 380, 280, 0.1, "triangle", 0.16); });
const somSobe = () => som((c) => { tom(c, 0, 500, 750, 0.07, "triangle", 0.16); });
const somDesce = () => som((c) => { tom(c, 0, 750, 500, 0.07, "triangle", 0.16); });
/* Clique suave em todo botão do painel que não tem som próprio (abas, Entrar, olhinho, Editar, Escolher logo, etc.) */
document.addEventListener("click", () => { somNoClique = false; }, true);
document.addEventListener("click", (e) => {
  /* composedPath: funciona mesmo quando o botão troca o próprio ícone ao ser clicado (ex.: tema claro/escuro) */
  if (!somNoClique && (e.composedPath ? e.composedPath() : []).some((n) => n.matches && n.matches("button, label.btn, label.ck"))) somToque();
}, { passive: true });
const somCancelado = () => som((c) => { tom(c, 0, 420, 140, 0.22, "triangle", 0.26); tom(c, 0.12, 260, 90, 0.2, "triangle", 0.18); });
/* Toque de PEDIDO NOVO (só ele toca quando chega pedido; toca UMA vez só).
   Três notas de sino de vidro subindo (mi, lá, dó#: acorde de Lá maior, som alegre e suave); a última fica soando e some devagar.
   Para mudar o volume, mexa no 0.28 da linha "const go"; para mudar as notas, mexa nos números de frequência. */
function beep() {
  try {
    const c = audioOn(); if (!c) return;
    const nota = (t0, f, dur, vol) => {
      [[1, 1, dur], [2, 0.22, dur * 0.6], [3, 0.06, dur * 0.3]].forEach(([m, v, d]) => {
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
        o.type = "sine"; o.frequency.value = f * m; o.connect(g); g.connect((c.saida || c.destination));
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * v, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.start(t); o.stop(t + d + 0.03);
      });
    };
    const go = () => { [[0, 659, 0.5], [0.16, 880, 0.5], [0.32, 1109, 1.6]].forEach(([dt, f, d]) => nota(dt, f, d, 0.28)); };
    if (c.state === "running") go(); else c.resume().then(go).catch(() => {});
  } catch (e) {}
}
/* Cartão de aviso de PEDIDO NOVO (aparece no topo, some sozinho em 9 segundos ou ao tocar no X) */
const ont = h("div", { class: "ont", role: "status", "aria-live": "polite" });
document.body.append(ont);
let ontT = 0;
function hideOrderToast() { ont.classList.remove("on"); clearTimeout(ontT); }
function showOrderToast(list) {
  const um = list.length === 1, o = list[0];
  ont.textContent = "";
  ont.append(
    h("span", { class: "ont-ic", "aria-hidden": "true" }, h("i", {})),
    h("div", { class: "ont-tx" },
      h("b", {}, um ? "Novo pedido" : list.length + " novos pedidos"),
      um ? h("div", { class: "ont-cd" }, h("span", { class: "ont-code" }, o.code), h("span", {}, o.customer_name)) : h("div", { class: "ont-cd" }, h("span", {}, "Chegaram agora, veja a lista")),
      h("div", { class: "ont-ft" },
        um ? h("span", { class: "ont-tt" }, brl(o.total)) : null,
        h("button", { type: "button", class: "ont-go", onclick: () => { hideOrderToast(); openTab("orders"); window.scrollTo({ top: 0, behavior: "smooth" }); } }, um ? "Ver pedido" : "Ver pedidos"))),
    h("button", { type: "button", class: "ont-x", "aria-label": "Fechar aviso", onclick: hideOrderToast }, "×"),
    h("span", { class: "ont-bar", "aria-hidden": "true" }));
  ont.classList.remove("on"); void ont.offsetWidth; ont.classList.add("on");
  clearTimeout(ontT); ontT = setTimeout(hideOrderToast, 9000);
}
function notifyNew(list) {
  beep();
  showOrderToast(list);
  if (document.hidden) document.title = "" + "\u{1F514}" + " Pedido novo — " + TITLE0;
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = TITLE0; });
window.addEventListener("focus", () => { document.title = TITLE0; });
async function loadOrders(silent) {
  if (!LOJA) return;
  const { data, error } = await db.from("orders").select("*").eq("loja_id", LOJA.id).order("created_at", { ascending: false }).limit(300);
  if (error) {
    if (silent) return;
    $("olist").textContent = "";
    $("olist").append(h("p", { class: "sub" }, "Não foi possível carregar os pedidos: " + error.message + " (o SQL da tabela de pedidos já foi rodado no Supabase?)"));
    return;
  }
  const fresh = data || [];
  const novos = knownIds ? fresh.filter((o) => !knownIds.has(o.id)) : [];
  knownIds = new Set(fresh.map((o) => o.id));
  orders = fresh;
  const sig = fresh.map((o) => o.id + o.status).join("|");
  if (sig !== lastSig) { lastSig = sig; renderOrders(); }
  if (novos.length) notifyNew(novos);
}
setInterval(() => { if (!$("panel").hidden) loadOrders(true); }, 8000);
let ofil = "novo"; /* filtro de status: novo | atendido (abre sempre em Novos) */
function renderOrders() {
  const box = $("olist");
  box.textContent = "";
  const cont = (st) => orders.filter((o) => o.status === st).length, nn = cont("novo");
  document.querySelector('.tabs [data-tab="orders"]').textContent = nn ? "Pedidos (" + nn + ")" : "Pedidos";
  const bd = document.querySelector('#bnav [data-tab="orders"] em'); if (bd) { bd.textContent = nn > 99 ? "99+" : String(nn); bd.hidden = !nn; }
  const chips = $("ochips"); chips.textContent = "";
  [["novo", "Novos", nn], ["atendido", "Em atendimento", cont("atendido")]].forEach(([k, t, n]) =>
    chips.append(h("button", { type: "button", class: "chip" + (ofil === k ? " on" : ""), onclick: () => { ofil = k; renderOrders(); } }, t + " (" + n + ")")));
  const q = $("osearch").value.trim().toLowerCase();
  const list = orders.filter((o) => (q || o.status === ofil) && (!q || o.code.toLowerCase().includes(q) || o.customer_name.toLowerCase().includes(q)));
  $("oinfo").textContent = q ? list.length + (list.length === 1 ? " pedido" : " pedidos") : "";
  if (!list.length) { box.append(h("div", { class: "vazio" }, orders.length ? (q ? "Nenhum pedido encontrado." : ofil === "novo" ? "Nenhum pedido novo no momento." : "Nenhum pedido em atendimento.") : "Nenhum pedido ainda. Quando um cliente finalizar a compra, ele aparece aqui.")); return; }
  list.forEach((o) => {
    const open = openOrder === o.id;
    box.append(h("div", { class: "row" + (o.status === "cancelado" ? " off" : "") + (open ? " opn" : "") },
      h("div", { class: "l" }, h("div", { class: "nm" }, h("b", {}, o.code), h("span", { class: "cnt" }, fmtDate(o.created_at) + " · " + o.customer_name)), h("span", { class: "tag st-" + o.status }, ST[o.status] || o.status)),
      h("div", { class: "r" }, h("b", { class: "tot2" }, brl(o.total)), btn(open ? "Fechar" : "Ver pedido", "sec", () => { openOrder = open ? null : o.id; renderOrders(); }))));
    if (open) box.append(orderDetail(o));
  });
}
function finishOrder(o, title, text, ok, danger) {
  askConfirm(title, text, ok, danger).then((yes) => { if (yes) { if (danger) somCancelado(); else somConcluido(); openOrder = null; run(db.from("orders").delete().eq("id", o.id)); } });
}
function orderDetail(o) {
  const d = h("div", { class: "od" });
  (o.items || []).forEach((i) => d.append(h("div", { class: "oi" },
    i.img ? h("img", { class: "th", src: i.img, alt: "" }) : h("div", { class: "th" }),
    h("div", {}, h("b", {}, i.name), ...(i.picks || []).map((k) => h("div", { class: "sub", style: "margin:0" }, (k.part || "Tamanho") + ": " + k.size)),
      h("div", { class: "sub", style: "margin:0" }, "Qtd: " + i.qty + " · " + brl(i.price * i.qty))))));
  d.append(h("div", { class: "otot" }, h("span", {}, "Total do pedido"), h("strong", {}, brl(o.total))));
  const b = h("div", { class: "r", style: "flex-wrap:wrap" });
  if (o.status !== "atendido") b.append(btn("Iniciar atendimento", "sec", () => { somAtender(); run(db.from("orders").update({ status: "atendido" }).eq("id", o.id)); }));
  b.append(btn("Entregue", "", () => { somEntregueClique(); finishOrder(o, "Pedido entregue", "Marcar o pedido " + o.code + " como entregue? Ele sai da lista e não fica no histórico.", "Entregue", false); }));
  b.append(btn("Cancelar pedido", "sec del", () => { somCancelarClique(); finishOrder(o, "Cancelar pedido", "Cancelar o pedido " + o.code + "? Ele sai da lista e não fica no histórico.", "Cancelar pedido", true); }));
  d.append(b);
  return d;
}
$("osearch").addEventListener("input", renderOrders);

/* ============================================================
   9. CONFIGURAÇÕES DA LOJA (cliente: nome, WhatsApp, CNPJ, Sobre, endereço, horário, Instagram). Logo, banner e rodapé estão na seção 10 (aba Dev)
   ============================================================ */
/* Configurações */
function setPrev(id, url, empty) {
  const b = $(id);
  b.textContent = "";
  if (url) b.append(h("img", { src: url, alt: "" })); else b.textContent = empty;
}
$("clogo").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) setPrev("plogo", URL.createObjectURL(f), "Sem logo"); });
$("cbanner").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) setPrev("pban", URL.createObjectURL(f), "Sem banner"); });
function fillCfg() {
  $("cname").value = cfg.store_name || ""; $("cwa").value = cfg.whatsapp || ""; $("ccnpj").value = cfg.cnpj || "";
  $("cabout").value = cfg.about_text || ""; $("caddr").value = cfg.address || ""; $("chours").value = cfg.hours || ""; $("cig").value = cfg.instagram || "";
}
$("cf").addEventListener("submit", async (e) => {
  e.preventDefault();
  say(""); $("cbtn").disabled = true;
  try {
    const row = {
      store_name: $("cname").value.trim() || "Sua Marca", whatsapp: $("cwa").value.replace(/\D/g, "") || null,
      cnpj: $("ccnpj").value.trim() || null,
      about_text: $("cabout").value.trim() || null, address: $("caddr").value.trim() || null,
      hours: $("chours").value.trim() || null, instagram: $("cig").value.trim() || null,
    };
    const { error } = await db.from("site_settings").update(row).eq("loja_id", LOJA.id);
    if (error) throw error;
    somConcluido(); say("Configurações salvas.", true); await loadAll();
  } catch (x) { say("Erro: " + x.message); }
  $("cbtn").disabled = false;
});
/* ============================================================
   10. CENTRAL DEV (aba "Dev"; só funciona com a senha dev)
   Lojas, domínios, donos, identidade visual (logo, banner, entrada, rodapé) e senha dev.
   Tudo passa pela função "bright-responder" do Supabase (arquivo funcao-dev-central.ts, FORA da pasta do site),
   que confere a senha dev e usa a chave secreta. Nada secreto fica neste arquivo.
   ============================================================ */
/* Endereço da função no Supabase: é o "slug" que aparece na URL da função (Edge Functions > a função > Settings) */
const DEV_FN = SUPABASE_URL + "/functions/v1/smart-action";
const BUCKET = "product-images";
let devSec = "lojas"; /* seção aberta na Central DEV (menu lateral) */
let devPass = "", devToken = "", devStores = [], devSel = null, devOwners = [], devIdent = {}, storeEdit = null;
async function devCall(action, extra) {
  let r;
  try {
    r = await fetch(DEV_FN, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY }, body: JSON.stringify({ action, password: devPass, token: devToken || undefined, ...(extra || {}) }) });
  } catch (e) { throw new Error("Sem conexão com a função dev. Confira a internet."); }
  let d = {}; try { d = await r.json(); } catch (e) {}
  if (r.status === 404 && !d.error) throw new Error("A função da Central DEV ainda não foi publicada neste Supabase.");
  if (!r.ok) { if (r.status === 401) devToken = ""; const er = new Error(d.error || "Erro " + r.status); er.status = r.status; throw er; }
  if (d.token) devToken = d.token; /* a função devolve um passe curto: as próximas chamadas não conferem a senha de novo (bem mais rápido) */
  return d;
}
/* Botão Voltar: volta para a aba anterior (some quando o painel está em modo limitado) */
const devVoltar = () => (modoLimitado ? "" : btn("← Painel", "sec", () => { somToque(); openTab(ultimaAba); say(""); }, "Voltar ao painel"));
const devLoja = () => devStores.find((x) => x.id === devSel) || null;
async function devLoadSel() {
  devOwners = []; devIdent = {};
  if (!devSel) return;
  const [o, i] = await Promise.all([devCall("owners_list", { loja_id: devSel }), devCall("identity_get", { loja_id: devSel })]);
  devOwners = o.owners || []; devIdent = i.identity || {};
}
async function devLoad() {
  devStores = (await devCall("stores_list")).stores || [];
  if (!devLoja()) devSel = (LOJA && devStores.find((x) => x.id === LOJA.id) ? LOJA.id : (devStores[0] && devStores[0].id)) || null;
  await devLoadSel(); renderDev();
}
/* se mexeu na loja que o painel está mostrando, atualiza o painel (logo do topo, etc.) */
async function devAtualizaPainel() { if (LOJA && devSel === LOJA.id) { try { await loadAll(); } catch (e) {} } }
async function devRun(fn, okMsg, snd) {
  say("");
  try { await fn(); await devLoad(); await devAtualizaPainel(); if (okMsg) { if (snd) snd(); say(okMsg, true); } }
  catch (e) { if (e.status === 401 || e.status === 429) { devPass = ""; renderDev(); } say(e.message); }
}
/* Envio de imagem pela Central: a função autoriza (URL assinada) e o navegador envia o arquivo direto ao Supabase */
async function devEnviar(kind, file) {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const { path, token } = await devCall("upload_url", { loja_id: devSel, kind, ext });
  const { error } = await db.storage.from(BUCKET).uploadToSignedUrl(path, token, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw error;
  return path;
}
$("clogo").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) setPrev("plogo", URL.createObjectURL(f), "Sem logo"); });
$("cbanner").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) setPrev("pban", URL.createObjectURL(f), "Sem banner"); });
$("cfApar").addEventListener("submit", async (e) => {
  e.preventDefault(); say("");
  const fl = $("clogo").files[0], fb = $("cbanner").files[0];
  if (!devSel) return;
  if (!fl && !fb) { say("Escolha uma logo ou um banner antes de salvar."); return; }
  $("cabtn").disabled = true;
  try {
    const body = { loja_id: devSel };
    if (fl) body.logo_path = await devEnviar("logo", fl);
    if (fb) body.banner_path = await devEnviar("banner", await shrink(fb));
    await devCall("identity_set", body);
    $("clogo").value = ""; $("cbanner").value = "";
    await devLoadSel(); renderDev(); await devAtualizaPainel();
    somConcluido(); say("Logo e banner salvos.", true);
  } catch (x) { if (x.status === 401 || x.status === 429) { devPass = ""; renderDev(); } say("Erro: " + x.message); }
  $("cabtn").disabled = false;
});
$("cfRod").addEventListener("submit", async (e) => {
  e.preventDefault(); say(""); if (!devSel) return;
  $("crbtn").disabled = true;
  try {
    await devCall("identity_set", { loja_id: devSel, developer_name: $("cdev").value.trim(), developer_whatsapp: $("cdevwa").value });
    await devLoadSel(); renderDev(); await devAtualizaPainel();
    somConcluido(); say("Rodapé salvo.", true);
  } catch (x) { if (x.status === 401 || x.status === 429) { devPass = ""; renderDev(); } say("Erro: " + x.message); }
  $("crbtn").disabled = false;
});

/* Logo da animação de entrada (pasta "<loja>/intro" do bucket de fotos; a loja antiga ainda pode ter a pasta "intro" na raiz) */
const INTRO_RE = /\.(png|jpe?g|webp)$/i;
async function introFiles(lojaId, legacy) {
  const ls = async (dir) => {
    const { data, error } = await db.storage.from(BUCKET).list(dir, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
    if (error) throw error;
    return (data || []).filter((x) => INTRO_RE.test(x.name || "")).map((x) => dir + "/" + x.name);
  };
  const a = await ls(lojaId + "/intro");
  return a.length || !legacy ? a : await ls("intro");
}
const introUrl = (path) => db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
function introCard(lojaId, legacy) {
  const prev = h("div", { class: "prev", style: "min-height:120px" }, "Carregando...");
  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: "" });
  let chosen = null;
  const show = (url) => { prev.textContent = ""; if (url) prev.append(h("img", { src: url, alt: "Logo da entrada" })); else prev.textContent = "Nenhuma logo enviada ainda. O site abre direto, sem animação de entrada."; };
  const save = btn("Salvar logo da entrada", "", async () => {
    if (!chosen) return;
    say(""); save.disabled = true;
    try {
      const path = await devEnviar("intro", chosen);
      await devCall("intro_finish", { loja_id: lojaId, keep_path: path });
      chosen = null; file.value = "";
      somAdicionado(); say("Logo da entrada trocada. Abra o site em aba anônima para ver a animação.", true);
      await refresh();
    } catch (e) { save.disabled = false; if (e.status === 401 || e.status === 429) { devPass = ""; renderDev(); } say("Erro: " + e.message); }
  });
  save.disabled = true;
  const reset = btn("Remover logo da entrada", "sec del", () => {
    somCancelarClique();
    askConfirm("Remover logo da entrada", "A logo da entrada será apagada e o site passará a abrir direto, sem animação de entrada.", "Remover", true).then(async (ok) => {
      if (!ok) return;
      somCancelado(); say("");
      try { await devCall("intro_clear", { loja_id: lojaId }); say("Logo da entrada removida.", true); await refresh(); }
      catch (e) { say("Erro: " + e.message); }
    });
  });
  const refresh = async () => {
    try { const f = await introFiles(lojaId, legacy); show(f[0] ? introUrl(f[0]) : ""); reset.disabled = !f.length; }
    catch (e) { show(""); reset.disabled = true; }
  };
  file.addEventListener("change", () => {
    const f = file.files[0]; if (!f) return;
    if (f.size > 2 * 1024 * 1024) { say("Use uma imagem de até 2 MB."); file.value = ""; return; }
    say(""); chosen = f; show(URL.createObjectURL(f)); save.disabled = false;
  });
  refresh();
  return h("div", { class: "add" },
    h("label", { style: "margin-top:0" }, "Logo da animação de entrada"),
    h("p", { class: "hint" }, "PNG com fundo transparente e letras claras (a tela de entrada é preta), até 2 MB. A troca vale para todos os visitantes desta loja."),
    prev, file,
    h("div", { style: "display:flex;gap:10px;flex-wrap:wrap;margin-top:12px" }, btn("Escolher imagem", "sec", () => { somToque(); file.click(); }), save, reset));
}

/* Ícones e cabeçalhos dos blocos da Central DEV */
const DVI = {
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.5a3 3 0 0 1 0 5.5M18 14.5c2 .7 3.2 2.6 3.2 5.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  code: '<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>',
  play: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/>',
  store: '<path d="M4 9l1.5-5h13L20 9"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>',
  key: '<circle cx="8" cy="15" r="3.6"/><path d="M10.6 12.4L20 3m-4 4l3 3m-6-0.5l2 2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  resume: '<path d="M8 5l11 7-11 7z"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
  chevU: '<path d="M6 15l6-6 6 6"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  foot: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 15h18M7 18.2h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
};
/* ícone pequeno (sem fundo) e botão com ícone */
const dvMi = (k) => { const s = h("span", { class: "dvm", "aria-hidden": "true" }); s.innerHTML = '<svg viewBox="0 0 24 24">' + DVI[k] + "</svg>"; return s; };
const ibtn = (ic, text, cls, fn) => { const b = btn(text, cls, fn); b.prepend(dvMi(ic)); return b; };
const dvIc = (k) => { const s = h("span", { class: "dvi", "aria-hidden": "true" }); s.innerHTML = '<svg viewBox="0 0 24 24">' + DVI[k] + "</svg>"; return s; };
const dvHead = (k, t, sub) => h("div", { class: "dvh" }, dvIc(k), h("div", {}, h("h2", {}, t), h("p", {}, sub)));

/* Lojas: cadastro, domínios, e-mail do proprietário e status (ativa/suspensa) */
let storeNovo = false;
function storesCard() {
  const ed = storeEdit ? devStores.find((x) => x.id === storeEdit) : null;
  const aberto = !!ed || storeNovo;
  const nm = h("input", { type: "text", id: "stname", placeholder: "Ex.: Loja da Maria", required: "", autocomplete: "off", value: ed ? ed.name : "" });
  const dm = h("textarea", { id: "stdom", rows: "2", placeholder: "minhaloja.com.br", autocomplete: "off", spellcheck: "false" }); dm.value = ed ? ed.domains.join("\n") : "";
  const em = h("input", { type: "email", id: "stmail", placeholder: "dono@email.com", required: "", autocomplete: "off", value: ed ? (ed.owner_email || "") : "" });
  const pw = h("input", { type: "text", id: "stpass", placeholder: "Só se esse e-mail ainda não tem acesso", autocomplete: "off" });
  const stt = h("select", { id: "ststatus" }, h("option", { value: "1" }, "Ativa"), h("option", { value: "0" }, "Suspensa")); stt.value = ed && !ed.active ? "0" : "1";
  const campo = (ic, id, rot, dica, el) => h("div", { class: "dvf" }, h("label", { for: id }, dvMi(ic), rot), el, dica ? h("small", { class: "fhint" }, dica) : "");
  const rotSalvar = ed ? "Salvar alterações" : "Cadastrar loja";
  const salvar = h("button", { class: "btn", type: "submit", style: "flex:1" }, rotSalvar);
  const fechar = () => { storeEdit = null; storeNovo = false; renderDev(); say(""); };
  const form = h("form", { class: "dvadd dvform", onsubmit: (e) => {
    e.preventDefault();
    const dominios = dm.value.split(/[\n,;\s]+/).filter(Boolean);
    salvar.disabled = true; salvar.textContent = dominios.length ? "Verificando domínio…" : "Salvando…";
    devRun(async () => {
      const r = await devCall("store_save", { id: storeEdit || undefined, name: nm.value.trim(), domains: dominios, owner_email: em.value.trim(), ownerPassword: pw.value, active: stt.value === "1" });
      if (!storeEdit && r.id) devSel = r.id;
      storeEdit = null; storeNovo = false;
    }, ed ? "Loja atualizada." : "Loja cadastrada.", somAdicionado).then(() => { salvar.disabled = false; salvar.textContent = rotSalvar; });
  } },
    h("h3", { class: "dvft" }, ed ? "Editar loja" : "Nova loja"),
    campo("store", "stname", "Nome da loja", "", nm),
    campo("globe", "stdom", "Domínio da loja", "Um por linha. O domínio precisa existir: se não existir, a loja não é cadastrada.", dm),
    campo("mail", "stmail", "E-mail do proprietário", "", em),
    campo("key", "stpass", "Senha inicial", "Mínimo 8 caracteres. Deixe em branco se o e-mail já tem acesso.", pw),
    campo("check", "ststatus", "Status", "", stt),
    h("div", { class: "dvact" }, salvar, ibtn("close", "Cancelar", "sec", () => { somToque(); fechar(); })));
  const topo = aberto ? "" : h("div", { class: "dvtool" }, ibtn("plus", "Nova loja", "", () => { somToque(); storeNovo = true; renderDev(); say(""); const el = document.getElementById("stname"); if (el) el.focus(); }));
  const lista = h("div", { class: "dvlist" });
  if (!devStores.length) lista.append(h("p", { class: "sub", style: "margin:0" }, "Nenhuma loja cadastrada ainda."));
  devStores.forEach((x) => lista.append(h("div", { class: "row dvst" + (x.id === devSel ? " sel" : "") },
    h("div", { class: "l" }, h("span", { class: "av", "aria-hidden": "true" }, (x.name.trim()[0] || "?").toUpperCase()),
      h("div", { class: "nm" },
        h("div", { class: "dvtags" }, h("b", {}, x.name),
          h("span", { class: "tag " + (x.active ? "okk" : "susp") }, x.active ? "Ativa" : "Suspensa"),
          x.legacy_assets ? h("span", { class: "tag" }, "Original") : "",
          x.id === devSel ? h("span", { class: "tag" }, "Em gerenciamento") : ""),
        x.domains.length
          ? h("span", { class: "doms" }, x.domains.map((d) => h("span", { class: "dom" }, dvMi("globe"), d, h("button", { type: "button", class: "domx", "aria-label": "Remover domínio " + d, title: "Remover domínio", onclick: () => (somCancelarClique(), askConfirm("Remover domínio", 'Remover "' + d + '" da loja "' + x.name + '"? Esse endereço deixa de abrir a loja.', "Remover", true).then((ok) => { if (ok) { somCancelado(); devRun(() => devCall("domain_remove", { id: x.id, domain: d }), "Domínio removido."); } })) }, "×"))))
          : h("span", { class: "cnt dvsem" }, dvMi("globe"), "Sem domínio"),
        h("span", { class: "cnt" }, dvMi("mail"), x.owner_email || "Sem e-mail de proprietário"))),
    h("div", { class: "r dvact" },
      x.id === devSel ? "" : ibtn("sliders", "Gerenciar", "sec", async () => { somToque(); say(""); try { devSel = x.id; await devLoadSel(); renderDev(); } catch (er) { say(er.message); } }),
      ibtn("edit", "Editar", "sec", () => { somToque(); storeEdit = x.id; storeNovo = false; renderDev(); say(""); const el = document.getElementById("stname"); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }),
      x.active
        ? ibtn("pause", "Suspender", "sec", () => (somCancelarClique(), askConfirm("Suspender loja", 'Suspender "' + x.name + '"? O site dela deixa de abrir para os clientes e o painel do dono fica bloqueado até você reativar.', "Suspender", true).then((ok) => { if (ok) { somCancelado(); devRun(() => devCall("store_status", { id: x.id, active: false }), 'Loja "' + x.name + '" suspensa.'); } })))
        : ibtn("resume", "Reativar", "sec", () => { somToque(); devRun(() => devCall("store_status", { id: x.id, active: true }), 'Loja "' + x.name + '" reativada.', somConcluido); }),
      x.legacy_assets ? "" : ibtn("trash", "Excluir", "sec del", () => (somCancelarClique(), askText("Excluir loja", 'Isso apaga a loja "' + x.name + '" com categorias, produtos, pedidos, configurações e fotos, e não dá para desfazer. Digite o nome da loja para confirmar:', "").then((nome) => { if (nome && nome.trim()) devRun(async () => { await devCall("store_delete", { id: x.id, confirm_name: nome }); if (devSel === x.id) devSel = null; storeEdit = null; }, 'Loja "' + x.name + '" excluída.', somCancelado); })))))));
  return [aberto ? form : topo, lista];
}
/* Campo de senha com olhinho (mostrar/esconder), igual ao do login do dono */
function campoSenha(inp) {
  const b = h("button", { type: "button", "aria-pressed": "false", "aria-label": "Mostrar senha" });
  b.innerHTML = EYE;
  b.addEventListener("click", () => { const ver = inp.type === "password"; inp.type = ver ? "text" : "password"; b.innerHTML = ver ? EYE_OFF : EYE; b.setAttribute("aria-label", ver ? "Esconder senha" : "Mostrar senha"); b.setAttribute("aria-pressed", String(ver)); inp.focus(); });
  return h("div", { class: "pw" }, inp, b);
}
/* Senha DEV: troca dentro da Central, salva em hash no Supabase (nunca no código) */
function senhaDevCard() {
  const a = h("input", { type: "password", id: "devnova", minlength: "8", placeholder: "Nova senha DEV (mínimo 8 caracteres)", required: "", autocomplete: "new-password" });
  const b = h("input", { type: "password", id: "devnova2", minlength: "8", placeholder: "Repita a nova senha", required: "", autocomplete: "new-password" });
  return h("form", { class: "dvadd", onsubmit: async (e) => {
    e.preventDefault(); say("");
    if (a.value.length < 8) { say("A senha DEV precisa ter pelo menos 8 caracteres."); return; }
    if (a.value !== b.value) { say("As duas senhas não são iguais."); return; }
    try { await devCall("dev_password", { newPassword: a.value }); devPass = a.value; a.value = ""; b.value = ""; somChave(); say("Senha DEV salva. Use a nova senha no próximo acesso.", true); }
    catch (x) { if (x.status === 401 || x.status === 429) { devPass = ""; renderDev(); } say(x.message); }
  } },
    h("label", { for: "devnova", style: "margin-top:0" }, "Nova senha DEV"), campoSenha(a),
    h("label", { for: "devnova2" }, "Confirmar nova senha"), campoSenha(b),
    h("button", { class: "btn", type: "submit", style: "margin-top:12px;width:100%" }, "Salvar senha DEV"));
}

/* Blocos que podem ser ocultados (ficam só com o título e um botão). true = oculto */
const devFech = {};
function dvColapsa(sec, key) {
  const hd = sec.querySelector(".dvh"); if (!hd) return;
  const velho = hd.querySelector(".dvtg"); if (velho) velho.remove();
  const tg = h("button", { type: "button", class: "dvtg" });
  const upd = () => { const f = !!devFech[key]; sec.classList.toggle("fechado", f); tg.textContent = ""; tg.append(dvMi(f ? "chevD" : "chevU"), f ? "Mostrar" : "Ocultar"); tg.setAttribute("aria-expanded", String(!f)); };
  hd.classList.add("dvhc");
  hd.onclick = () => { somToque(); devFech[key] = !devFech[key]; upd(); };
  hd.append(tg); upd();
}
/* Mensagem do pedido no WhatsApp (modelo com {loja} {codigo} {cliente} {data} {hora} {itens} {pecas} {total}) */
const ZAP_VARS = [["loja", "Loja"], ["codigo", "Código"], ["cliente", "Cliente"], ["data", "Data"], ["hora", "Hora"], ["itens", "Itens"], ["pecas", "Peças"], ["total", "Total"]];
function zapModelo() {
  const L = "\u2501".repeat(18);
  return "\u{1F6CD}\uFE0F *NOVO PEDIDO* \u2014 *{loja}*\nPedido nº *{codigo}*\nData: {data} às {hora}\nCliente: *{cliente}*\n" + L + "\n\n{itens}\n" + L + "\n*TOTAL: {total}*\n\n\u2705 Pedido enviado com sucesso! Aguarde, nossa equipe irá conferir e separar seus produtos.\n\n\u{1F5A4} *{loja}*";
}
function zapPrev(tpl, nome) {
  const d = new Date();
  const v = { loja: String(nome).toUpperCase(), codigo: "P9-0812-AB7K", cliente: "Maria", data: d.toLocaleDateString("pt-BR"), hora: d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    itens: "*1) Camiseta Preta*\n\u2022 Tamanho: M\nQtd: 2  \u2022  R$ 119,80\n\n*2) Boné*\nQtd: 1  \u2022  R$ 70,10", pecas: "3", total: "R$ 189,90" };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
}
function zapCard(loja) {
  const salva = devIdent.whatsapp_msg || "";
  const ta = h("textarea", { id: "dvzap", rows: "9", spellcheck: "false", placeholder: "Deixe em branco para usar a mensagem padrão do sistema." }); ta.value = salva;
  const prev = h("pre", { class: "dvprev" });
  const btnSalvar = ibtn("check", "Salvar mensagem", "", () => { somToque(); btnSalvar.disabled = true; devRun(() => devCall("identity_set", { loja_id: loja.id, whatsapp_msg: ta.value }), "Mensagem salva.", somConcluido).then(() => { btnSalvar.disabled = false; }); });
  /* parte de cima (explicação + botões de dados): some depois de salvar e volta ao clicar em "Inserir modelo" */
  const chips = h("div", { class: "dvchips" }, ZAP_VARS.map(([k, r]) => h("button", { type: "button", class: "dvchip", title: "Inserir {" + k + "}", onclick: () => { const a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, b2 = ta.selectionEnd == null ? a : ta.selectionEnd; ta.setRangeText("{" + k + "}", a, b2, "end"); ta.focus(); up(); } }, r)));
  const topo = h("div", { class: "dvzaptop" },
    h("p", { class: "hint", style: "margin-top:0" }, "Texto que chega no WhatsApp da loja quando o cliente envia o pedido. Toque em um botão para inserir o dado do pedido onde está o cursor. Use *texto* para negrito."),
    chips);
  topo.hidden = !!salva.trim();
  /* o botão Salvar só aparece quando há alteração ainda não salva */
  const up = () => {
    prev.textContent = ta.value.trim() ? zapPrev(ta.value, loja.name) : "Mensagem padrão do sistema (a que já funciona hoje).";
    btnSalvar.hidden = ta.value === salva;
  };
  ta.addEventListener("input", up); up();
  return h("div", { class: "dvzap" },
    topo, ta,
    h("label", { style: "margin-top:14px" }, "Prévia (exemplo)"), prev,
    h("div", { class: "dvact", style: "margin-top:12px" },
      btnSalvar,
      ibtn("edit", "Inserir modelo", "sec", () => { somToque(); ta.value = zapModelo(); topo.hidden = false; up(); }),
      ibtn("close", "Usar padrão", "sec", () => askConfirm("Usar mensagem padrão", "A mensagem personalizada será apagada e a loja volta a usar a mensagem padrão do sistema.", "Usar padrão", false).then((ok) => { if (ok) devRun(() => devCall("identity_set", { loja_id: loja.id, whatsapp_msg: "" }), "Mensagem padrão restaurada.", somConcluido); }))));
}
function renderDev() {
  const box = $("dev");
  $("tab-dev").append($("cfApar"), $("cfRod")); /* tira os blocos fixos de dentro do #dev antes de limpar */
  box.textContent = "";
  const loja = devLoja(), logada = !!devPass;
  $("cfApar").hidden = !logada || !loja; $("cfRod").hidden = !logada || !loja; /* logo, banner e rodapé só aparecem depois da senha dev */
  if (!logada) {
    const pw = h("input", { type: "password", id: "devpw", autocomplete: "off", placeholder: "Senha dev", "aria-label": "Senha dev" });
    box.append(h("div", { class: "cd-gate" },
      h("form", { class: "dvs cd-gbox", onsubmit: async (e) => {
        e.preventDefault();
        say(""); devPass = pw.value; devToken = "";
        try { await devLoad(); somDevEntrar(); } catch (x) { devPass = ""; renderDev(); say(x.message); }
      } }, dvIc("shield"), h("h2", {}, "Área restrita"), h("p", {}, "Digite a senha DEV para abrir a Central."),
        campoSenha(pw),
        h("button", { class: "btn", type: "submit" }, "Entrar"),
        devVoltar())));
    paintTheme();
    return;
  }
  /* identidade visual e rodapé da loja em gerenciamento */
  $("cfApar").querySelector("h2").textContent = "Identidade visual" + (loja ? " — " + loja.name : "");
  $("cfRod").querySelector("h2").textContent = "Rodapé" + (loja ? " — " + loja.name : "");
  setPrev("plogo", devIdent.logo_url, "Sem logo"); setPrev("pban", devIdent.banner_url, "Sem banner");
  $("cdev").value = devIdent.developer_name || ""; $("cdevwa").value = devIdent.developer_whatsapp || "";
  /* Visual da Central DEV: menu (esquerda no PC, embaixo no celular), resumo no topo e uma seção por vez */
  if (!loja && devSec !== "lojas") devSec = "lojas";
  const sair = btn("Sair", "sec", () => { somSair(); devPass = ""; devToken = ""; devOwners = []; devStores = []; renderDev(); say(""); });
  const MENU = [["lojas", "store", "Lojas", ""], ["id", "img", "Identidade", " visual"], ["ac", "users", "Acessos", ""], ["zp", "chat", "Mensagens", " do WhatsApp"], ["ro", "foot", "Rodapé", ""], ["se", "shield", "Senha", " DEV"]];
  const app = h("div", { class: "cd-app", "data-sec": devSec });
  const nav = h("nav", { class: "cd-nav", "aria-label": "Menu da Central DEV" });
  MENU.forEach(([k, ic, t, ex]) => nav.append(h("button", { type: "button", class: "cd-ni" + (k === devSec ? " on" : ""), "data-sec": k,
    onclick: () => { somToque(); devSec = k; app.dataset.sec = k; nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.sec === k)); $("tab-dev").scrollTop = 0; say(""); } },
    dvMi(ic), h("span", {}, t, ex ? h("em", {}, ex) : ""))));
  const ativas = devStores.filter((x) => x.active).length;
  const stat = (r, v) => h("div", { class: "cd-stat" }, h("small", {}, r), h("b", {}, String(v)));
  const sec = (k, ...nos) => h("div", { class: "cd-sec", "data-s": k }, ...nos);
  const avisoLim = modoLimitado ? h("p", { class: "dvwarn" }, lojaInfo && lojaInfo.erro ? "Não consegui identificar a loja deste endereço (" + lojaInfo.erro + "). Só a Central DEV está liberada." : lojaInfo && lojaInfo.id ? 'A loja "' + lojaInfo.name + '" está suspensa. Só a Central DEV está liberada; reative a loja abaixo para voltar a usar o painel.' : "Este endereço (" + location.hostname + ") ainda não está cadastrado em nenhuma loja. Cadastre o domínio abaixo, em Lojas, e recarregue a página.") : "";
  const cont = h("div", { class: "cd-c" }, avisoLim, h("div", { class: "cd-stats" }, stat("Lojas", devStores.length), stat("Ativas", ativas), stat("Suspensas", devStores.length - ativas)));
  /* lojas */
  const [stForm, stLista] = storesCard();
  const secLojas = h("section", { class: "dvs dv-stores" },
    dvHead("store", "Lojas", devStores.length + (devStores.length === 1 ? " loja cadastrada." : " lojas cadastradas.")),
    stForm, stLista);
  cont.append(sec("lojas", secLojas));
  if (loja) {
    /* acessos (donos da loja em gerenciamento) */
    const em = h("input", { type: "email", id: "devemail", placeholder: "E-mail do dono", required: "", autocomplete: "off" });
    const sn = h("input", { type: "text", id: "devsenha", placeholder: "Senha (só se o e-mail ainda não tem acesso; mínimo 8)", autocomplete: "off" });
    const lista = h("div", { class: "dvlist" });
    if (!devOwners.length) lista.append(h("p", { class: "sub", style: "margin:0" }, "Nenhum dono cadastrado."));
    devOwners.forEach((o) => lista.append(h("div", { class: "row" },
      h("div", { class: "l" }, h("span", { class: "av", "aria-hidden": "true" }, ((o.email || "?").trim()[0] || "?").toUpperCase()),
        h("div", { class: "nm" }, h("b", {}, o.email || "(sem e-mail)"),
          h("span", { class: "cnt" }, o.last_sign_in_at ? "Último acesso: " + fmtDate(o.last_sign_in_at) : "Ainda não entrou")),
        h("span", { class: "tag " + (o.last_sign_in_at ? "okk" : "aguarda") }, o.last_sign_in_at ? "Já entrou" : "Aguardando")),
      h("div", { class: "r" },
        btn("Nova senha", "sec", () => (somToque(), askText("Nova senha", "Nova senha para " + o.email + " (mínimo 8 caracteres)", "").then((p) => { if (p && p.trim()) devRun(() => devCall("owner_password", { user_id: o.user_id, ownerPassword: p.trim() }), "Senha trocada.", somChave); }))),
        btn("Excluir", "sec del", () => (somCancelarClique(), askConfirm("Excluir acesso", 'Excluir o acesso de "' + o.email + '" a esta loja? Se ele não for dono de outra loja, o e-mail deixa de entrar no painel.', "Excluir", true).then((ok) => { if (ok) { somCancelado(); devRun(() => devCall("owner_remove", { loja_id: devSel, user_id: o.user_id }), "Acesso excluído."); } })))))));
    const secDono = h("section", { class: "dvs dv-owners" },
      dvHead("users", "Acessos ao painel — " + loja.name, devOwners.length ? devOwners.length + (devOwners.length === 1 ? " pessoa pode" : " pessoas podem") + " entrar no painel desta loja." : "Quem pode entrar no painel desta loja."),
      h("form", { class: "dvadd", onsubmit: (e) => {
        e.preventDefault();
        devRun(async () => { await devCall("owner_add", { loja_id: devSel, email: em.value.trim(), ownerPassword: sn.value }); em.value = ""; sn.value = ""; }, "Dono adicionado.", somAdicionado);
      } }, h("label", { for: "devemail", style: "margin-top:0" }, "Adicionar dono"), em, sn, h("button", { class: "btn", type: "submit", style: "margin-top:12px;width:100%" }, "Adicionar dono")),
      lista);
    dvColapsa(secDono, "dono");
    /* mensagem do WhatsApp */
    const secZap = h("section", { class: "dvs dv-zap" }, dvHead("chat", "Mensagem do pedido — " + loja.name, "O texto que chega no WhatsApp da loja quando o cliente faz um pedido."), zapCard(loja));
    dvColapsa(secZap, "zap");
    /* identidade visual (logo e banner) + logo de entrada, e rodapé */
    dvColapsa($("cfApar"), "ident");
    const secIntro = h("section", { class: "dvs dv-intro" }, dvHead("play", "Logo de entrada — " + loja.name, "Animação da logo que aparece ao abrir a loja. Controle exclusivo da Central DEV."), introCard(loja.id, loja.legacy_assets));
    dvColapsa(secIntro, "intro");
    dvColapsa($("cfRod"), "rod");
    cont.append(sec("id", $("cfApar"), secIntro), sec("ac", secDono), sec("zp", secZap), sec("ro", $("cfRod")));
  }
  /* senha DEV */
  const secSenha = h("section", { class: "dvs dv-senha" }, dvHead("key", "Senha DEV", "Troque a senha de acesso a esta Central."), senhaDevCard());
  dvColapsa(secSenha, "senha");
  cont.append(sec("se", secSenha));
  const usr = h("div", { class: "cd-usr" }, h("button", { type: "button", class: "cd-tm", onclick: () => $("theme").click() }), devVoltar());
  app.append(
    h("aside", { class: "cd-side" },
      h("div", { class: "cd-emp" }, h("div", {}, h("small", {}, "Área restrita"), h("b", {}, "Central DEV")), sair),
      nav, usr),
    h("main", { class: "cd-main" }, cont));
  box.append(app);
  paintTheme();
}

/* ============================================================
   11. INICIALIZAÇÃO
   ============================================================ */
(async () => { const { data } = await db.auth.getSession(); await route(data.session); })();

/* faz o :active (efeito ao tocar) responder na hora no iPhone */
document.addEventListener("touchstart", () => {}, { passive: true });
