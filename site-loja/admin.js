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
const $ = (id) => document.getElementById(id);
/* ============================================================
   TEMA CLARO / ESCURO DO PAINEL
   ============================================================ */
/* Modo claro / escuro do painel (segue o aparelho, e o dono pode trocar) */
const MQ = window.matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : MQ.matches);
function paintTheme() {
  const b = $("theme"), d = isDark();
  b.innerHTML = d
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  b.setAttribute("aria-label", d ? "Mudar para o modo claro" : "Mudar para o modo escuro");
  b.title = d ? "Modo claro" : "Modo escuro";
}
$("theme").addEventListener("click", () => {
  const t = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("lojatheme", t); } catch (e) {}
  paintTheme();
});
if (MQ.addEventListener) MQ.addEventListener("change", paintTheme);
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
const say = (t, ok) => { if (t && !ok) somErro(); const m = $("msg"); m.textContent = t || ""; m.className = "msg " + (t ? (ok ? "ok" : "err") : ""); };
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
db.from("site_settings").select("store_name,logo_url").eq("id", 1).maybeSingle().then(({ data }) => applyLogo(data));

async function route(session) {
  if (!session) { $("login").hidden = false; $("panel").hidden = true; return; }
  const { data, error } = await db.from("owners").select("user_id").eq("user_id", session.user.id).maybeSingle();
  if (error || !data) {
    await db.auth.signOut();
    $("login").hidden = false; $("panel").hidden = true;
    $("loginMsg").textContent = error ? "Erro ao verificar permissão: " + error.message : "Acesso negado."; somErro();
    return;
  }
  $("login").hidden = true; $("panel").hidden = false;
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
$("logout").addEventListener("click", async () => { somSair(); devPass = ""; await db.auth.signOut(); await route(null); });
const TABS = ["cats", "prods", "cfg", "orders", "dev"];
let ultimaAba = "cats"; /* aba em que o dono estava antes de abrir a Dev (para o botão Voltar) */
function openTab(k) {
  if (!TABS.includes(k)) k = "cats";
  if (k !== "dev") ultimaAba = k;
  document.querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("on", x.dataset.tab === k));
  TABS.forEach((t) => { $("tab-" + t).hidden = t !== k; });
  if (k === "dev") renderDev();
  try { localStorage.setItem("lojatab", k); } catch (e) {}
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { somToque(); openTab(b.dataset.tab); say(""); }));

async function loadAll() {
  const [c, p, s] = await Promise.all([
    db.from("categories").select("*").order("position").order("created_at"),
    db.from("products").select("*").order("position").order("created_at", { ascending: false }),
    db.from("site_settings").select("*").eq("id", 1).maybeSingle(),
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
  const { error } = await db.from("categories").insert({ name, is_promo: $("newPromo").checked, position: cats.length });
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
  const path = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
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
    const r = editing ? await db.from("products").update(row).eq("id", editing.id) : await db.from("products").insert({ ...row, position: 0 });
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
/* Toque de PEDIDO NOVO (som próprio, diferente de todos os outros do site): um arpejo ascendente de sino (sol, dó, mi, sol)
   que termina numa nota longa e brilhante, e se repete uma vez mais baixinho para quem não ouviu da primeira.
   Para mudar o volume, mexa no 0.3; para tocar só uma vez, apague a linha do "2º toque". */
function beep() {
  try {
    const c = audioOn(); if (!c) return;
    const sinoNota = (t0, f, dur, vol) => {
      [[1, 1, dur], [2, 0.28, dur * 0.55], [3.01, 0.1, dur * 0.3]].forEach(([m, v, d]) => {
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
        o.type = "sine"; o.frequency.value = f * m; o.connect(g); g.connect((c.saida || c.destination));
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * v, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.start(t); o.stop(t + d + 0.03);
      });
    };
    const toque = (t0, vol) => { [[0, 784, 0.22], [0.11, 1047, 0.22], [0.22, 1319, 0.24], [0.36, 1568, 0.95]].forEach(([dt, f, d]) => sinoNota(t0 + dt, f, d, vol)); };
    const go = () => { toque(0, 0.3); toque(1.3, 0.18); /* 2º toque, mais baixo */ };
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
  const { data, error } = await db.from("orders").select("*").order("created_at", { ascending: false }).limit(300);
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
let ofil = "todos"; /* filtro de status: todos | novo | atendido */
function renderOrders() {
  const box = $("olist");
  box.textContent = "";
  const cont = (st) => orders.filter((o) => o.status === st).length, nn = cont("novo");
  document.querySelector('[data-tab="orders"]').textContent = nn ? "Pedidos (" + nn + ")" : "Pedidos";
  const chips = $("ochips"); chips.textContent = "";
  [["todos", "Todos", orders.length], ["novo", "Novos", nn], ["atendido", "Em atendimento", cont("atendido")]].forEach(([k, t, n]) =>
    chips.append(h("button", { type: "button", class: "chip" + (ofil === k ? " on" : ""), onclick: () => { ofil = k; renderOrders(); } }, t + " (" + n + ")")));
  const q = $("osearch").value.trim().toLowerCase();
  const list = orders.filter((o) => (ofil === "todos" || o.status === ofil) && (!q || o.code.toLowerCase().includes(q) || o.customer_name.toLowerCase().includes(q)));
  $("oinfo").textContent = q || ofil !== "todos" ? list.length + (list.length === 1 ? " pedido" : " pedidos") : "";
  if (!list.length) { box.append(h("div", { class: "vazio" }, orders.length ? "Nenhum pedido encontrado." : "Nenhum pedido ainda. Quando um cliente finalizar a compra, ele aparece aqui.")); return; }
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
  $("cdev").value = cfg.developer_name || ""; $("cdevwa").value = cfg.developer_whatsapp || "";
  setPrev("plogo", cfg.logo_url, "Sem logo"); setPrev("pban", cfg.banner_url, "Sem banner");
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
    const { error } = await db.from("site_settings").update(row).eq("id", 1);
    if (error) throw error;
    somConcluido(); say("Configurações salvas.", true); await loadAll();
  } catch (x) { say("Erro: " + x.message); }
  $("cbtn").disabled = false;
});
/* Aparência (logo e banner) e rodapé "Desenvolvido por": ficam na aba Dev (só o desenvolvedor mexe), cada um com seu salvar */
$("cfApar").addEventListener("submit", async (e) => {
  e.preventDefault();
  say(""); $("cabtn").disabled = true;
  try {
    const row = {};
    if ($("clogo").files[0]) row.logo_url = await up($("clogo").files[0], true);
    if ($("cbanner").files[0]) row.banner_url = await up($("cbanner").files[0]);
    if (!Object.keys(row).length) { say("Escolha uma logo ou um banner antes de salvar."); $("cabtn").disabled = false; return; }
    const { error } = await db.from("site_settings").update(row).eq("id", 1);
    if (error) throw error;
    $("clogo").value = ""; $("cbanner").value = "";
    somConcluido(); say("Logo e banner salvos.", true); await loadAll();
  } catch (x) { say("Erro: " + x.message); }
  $("cabtn").disabled = false;
});
$("cfRod").addEventListener("submit", async (e) => {
  e.preventDefault();
  say(""); $("crbtn").disabled = true;
  try {
    const row = { developer_name: $("cdev").value.trim() || null, developer_whatsapp: $("cdevwa").value.replace(/\D/g, "") || null };
    const { error } = await db.from("site_settings").update(row).eq("id", 1);
    if (error) throw error;
    somConcluido(); say("Rodapé salvo.", true); await loadAll();
  } catch (x) { say("Erro: " + x.message); }
  $("crbtn").disabled = false;
});

/* ============================================================
   10. ÁREA DEV (aba "Dev" sempre visível; só funciona com a senha dev)
   Criar/excluir donos e trocar senha SEM abrir o Supabase. A senha dev e a chave secreta ficam
   dentro da função "admin-owners" no Supabase (arquivo funcao-dev-donos.ts, FORA da pasta do site).
   ============================================================ */
/* Endereço da função no Supabase: é o "slug" que aparece na URL da função (Edge Functions > a função > Settings), não o nome de exibição */
const DEV_FN = SUPABASE_URL + "/functions/v1/bright-responder";
let devPass = "", devOwners = [];
async function devCall(action, extra) {
  let r;
  try {
    r = await fetch(DEV_FN, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY }, body: JSON.stringify({ action, password: devPass, ...(extra || {}) }) });
  } catch (e) { throw new Error("Sem conexão com a função dev. Confira a internet."); }
  let d = {}; try { d = await r.json(); } catch (e) {}
  if (r.status === 404 && !d.error) throw new Error("A função dev ainda não foi publicada neste Supabase (nome: admin-owners).");
  if (!r.ok) { const er = new Error(d.error || "Erro " + r.status); er.status = r.status; throw er; }
  return d;
}
/* Botão Voltar da área dev: volta para a aba anterior, com o clique normal (o mesmo dos produtos e do menu) */
const devVoltar = () => btn("‹ Voltar", "sec", () => { somToque(); openTab(ultimaAba); say(""); }, "Voltar");
async function devLoad() { devOwners = (await devCall("list")).owners || []; renderDev(); }
async function devRun(fn, okMsg, snd) {
  say("");
  try { await fn(); await devLoad(); if (okMsg) { if (snd) snd(); say(okMsg, true); } }
  catch (e) { if (e.status === 401) { devPass = ""; renderDev(); } say(e.message); }
}
/* Logo da animação de entrada do site (troca pela aba Dev, sem mexer em arquivos).
   Fica guardada na pasta "intro" das fotos; sem ela o site abre direto, sem animação de entrada. */
const INTRO_BUCKET = "product-images", INTRO_DIR = "intro", INTRO_RE = /\.(png|jpe?g|webp)$/i;
async function introFiles() {
  const { data, error } = await db.storage.from(INTRO_BUCKET).list(INTRO_DIR, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
  if (error) throw error;
  return (data || []).filter((x) => INTRO_RE.test(x.name || ""));
}
const introUrl = (name) => db.storage.from(INTRO_BUCKET).getPublicUrl(INTRO_DIR + "/" + name).data.publicUrl;
function introCard() {
  const prev = h("div", { class: "prev", style: "min-height:120px" }, "Carregando...");
  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: "" });
  let chosen = null;
  const show = (url) => { prev.textContent = ""; if (url) prev.append(h("img", { src: url, alt: "Logo da entrada" })); else prev.textContent = "Nenhuma logo enviada ainda. O site abre direto, sem animação de entrada."; };
  const save = btn("Salvar logo da entrada", "", async () => {
    if (!chosen) return;
    say(""); save.disabled = true;
    try {
      const old = await introFiles();
      const ext = (chosen.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      const { error } = await db.storage.from(INTRO_BUCKET).upload(INTRO_DIR + "/" + Date.now() + "." + ext, chosen, { contentType: chosen.type, cacheControl: "31536000" });
      if (error) throw error;
      if (old.length) await db.storage.from(INTRO_BUCKET).remove(old.map((x) => INTRO_DIR + "/" + x.name));
      chosen = null; file.value = "";
      somAdicionado(); say("Logo da entrada trocada. Abra o site em aba anônima para ver a animação.", true);
      await refresh();
    } catch (e) { save.disabled = false; say("Erro: " + e.message); }
  });
  save.disabled = true;
  const reset = btn("Remover logo da entrada", "sec del", () => {
    somCancelarClique();
    askConfirm("Remover logo da entrada", "A logo da entrada será apagada e o site passará a abrir direto, sem animação de entrada.", "Remover", true).then(async (ok) => {
      if (!ok) return;
      somCancelado(); say("");
      try {
        const old = await introFiles();
        if (old.length) { const { error } = await db.storage.from(INTRO_BUCKET).remove(old.map((x) => INTRO_DIR + "/" + x.name)); if (error) throw error; }
        say("Logo da entrada removida.", true); await refresh();
      } catch (e) { say("Erro: " + e.message); }
    });
  });
  const refresh = async () => {
    try { const f = await introFiles(); show(f[0] ? introUrl(f[0].name) : ""); reset.disabled = !f.length; }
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
    h("p", { class: "hint" }, "PNG com fundo transparente e letras claras (a tela de entrada é preta), até 2 MB. A troca vale para todos os visitantes."),
    prev, file,
    h("div", { style: "display:flex;gap:10px;flex-wrap:wrap;margin-top:12px" }, btn("Escolher imagem", "sec", () => { somToque(); file.click(); }), save, reset));
}
/* Ícones e cabeçalhos dos blocos da aba Dev */
const DVI = {
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.5a3 3 0 0 1 0 5.5M18 14.5c2 .7 3.2 2.6 3.2 5.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  code: '<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>',
  play: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/>',
};
const dvIc = (k) => { const s = h("span", { class: "dvi", "aria-hidden": "true" }); s.innerHTML = '<svg viewBox="0 0 24 24">' + DVI[k] + "</svg>"; return s; };
const dvHead = (k, t, sub) => h("div", { class: "dvh" }, dvIc(k), h("div", {}, h("h2", {}, t), h("p", {}, sub)));
function renderDev() {
  const box = $("dev");
  box.textContent = "";
  $("cfApar").hidden = !devPass; $("cfRod").hidden = !devPass; /* logo, banner e rodapé só aparecem depois da senha dev */
  if (!devPass) {
    const pw = h("input", { type: "password", id: "devpw", autocomplete: "off", placeholder: "Senha dev", "aria-label": "Senha dev" });
    box.append(h("div", { class: "dvlogin" },
      h("div", { style: "margin-bottom:14px" }, devVoltar()),
      h("form", { class: "dvs", onsubmit: async (e) => {
        e.preventDefault();
        say(""); devPass = pw.value;
        try { await devLoad(); somDevEntrar(); } catch (x) { devPass = ""; renderDev(); say(x.message); }
      } }, dvHead("lock", "Área do desenvolvedor", "Acesso restrito. Digite a senha dev para continuar."),
        h("label", { for: "devpw", style: "margin-top:4px" }, "Senha dev"), pw,
        h("button", { class: "btn", type: "submit", style: "margin-top:14px;width:100%" }, "Entrar"))));
    return;
  }
  const em = h("input", { type: "email", id: "devemail", placeholder: "E-mail do novo dono", required: "", autocomplete: "off" });
  const sn = h("input", { type: "text", id: "devsenha", placeholder: "Senha do novo dono (mínimo 8 caracteres)", minlength: "8", required: "", autocomplete: "off" });
  /* barra do topo */
  box.append(h("div", { class: "dvbar" },
    dvIc("code"),
    h("div", { class: "dvt" }, h("h2", {}, "Área do desenvolvedor"), h("p", {}, "Donos, logo, banner, entrada e rodapé desta loja.")),
    h("div", { class: "dvb" }, devVoltar(), btn("Sair da área dev", "sec", () => { somSair(); devPass = ""; devOwners = []; renderDev(); say(""); }))));
  /* donos */
  const lista = h("div", { class: "dvlist" });
  if (!devOwners.length) lista.append(h("p", { class: "sub", style: "margin:0" }, "Nenhum dono cadastrado."));
  devOwners.forEach((o) => lista.append(h("div", { class: "row" },
    h("div", { class: "l" }, h("span", { class: "av", "aria-hidden": "true" }, ((o.email || "?").trim()[0] || "?").toUpperCase()),
      h("div", { class: "nm" }, h("b", {}, o.email || "(sem e-mail)"),
        h("span", { class: "cnt" }, o.last_sign_in_at ? "Último acesso: " + fmtDate(o.last_sign_in_at) : "Ainda não entrou")),
      h("span", { class: "tag " + (o.last_sign_in_at ? "okk" : "aguarda") }, o.last_sign_in_at ? "Já entrou" : "Aguardando")),
    h("div", { class: "r" },
      btn("Nova senha", "sec", () => (somToque(), askText("Nova senha", "Nova senha para " + o.email + " (mínimo 8 caracteres)", "").then((p) => { if (p && p.trim()) devRun(() => devCall("password", { user_id: o.user_id, ownerPassword: p.trim() }), "Senha trocada.", somChave); }))),
      btn("Excluir", "sec del", () => (somCancelarClique(), askConfirm("Excluir acesso", 'Excluir o acesso de "' + o.email + '"? Esse e-mail não poderá mais entrar no painel.', "Excluir", true).then((ok) => { if (ok) { somCancelado(); devRun(() => devCall("remove", { user_id: o.user_id }), "Acesso excluído."); } })))))));
  box.append(h("section", { class: "dvs dv-owners" },
    dvHead("users", "Donos desta loja", devOwners.length ? devOwners.length + (devOwners.length === 1 ? " pessoa pode" : " pessoas podem") + " entrar no painel." : "Quem pode entrar no painel desta loja."),
    h("form", { class: "dvadd", onsubmit: (e) => {
      e.preventDefault();
      devRun(async () => { await devCall("add", { email: em.value.trim(), ownerPassword: sn.value }); em.value = ""; sn.value = ""; }, "Dono adicionado. Passe o e-mail e a senha para ele.", somAdicionado);
    } }, h("label", { for: "devemail", style: "margin-top:0" }, "Adicionar dono"), em, sn, h("button", { class: "btn", type: "submit", style: "margin-top:12px;width:100%" }, "Adicionar dono")),
    lista));
  /* entrada do site */
  box.append(h("section", { class: "dvs dv-intro" }, dvHead("play", "Entrada do site", "Animação da logo que aparece ao abrir a loja."), introCard()));
}

/* ============================================================
   11. INICIALIZAÇÃO
   ============================================================ */
(async () => { const { data } = await db.auth.getSession(); await route(data.session); })();

/* faz o :active (efeito ao tocar) responder na hora no iPhone */
document.addEventListener("touchstart", () => {}, { passive: true });
