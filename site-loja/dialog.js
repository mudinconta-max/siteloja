/* Janelas de aviso/confirmação dentro da página (substituem alert, confirm e prompt do navegador) */
function dlg({ title, text, input, ok = "OK", cancel = "Cancelar", danger = false, single = false }) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const ov = document.createElement("div"); ov.className = "ov";
    const box = document.createElement("div"); box.className = "dlg";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "dlgt");
    const h3 = document.createElement("h3"); h3.id = "dlgt"; h3.textContent = title; box.append(h3);
    if (text) { const p = document.createElement("p"); p.textContent = text; box.append(p); }
    let inp = null;
    if (input) { inp = document.createElement("input"); inp.type = "text"; inp.value = input.value || ""; inp.setAttribute("aria-label", input.label || title); box.append(inp); }
    const row = document.createElement("div"); row.className = "dbtn";
    const close = (v) => { document.removeEventListener("keydown", key); ov.remove(); if (prev && prev.focus) prev.focus(); resolve(v); };
    const mk = (t, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = t; b.addEventListener("click", fn); return b; };
    const okv = () => close(inp ? inp.value : true);
    if (!single) row.append(mk(cancel, "btn sec", () => close(inp ? null : false)));
    row.append(mk(ok, "btn" + (danger ? " dng" : ""), okv));
    box.append(row); ov.append(box); document.body.append(ov);
    function key(e) {
      if (e.key === "Escape") close(inp ? null : false);
      else if (e.key === "Enter" && inp && document.activeElement === inp) { e.preventDefault(); okv(); }
      else if (e.key === "Tab") {
        const f = [...box.querySelectorAll("input,button")], i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    }
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(inp ? null : false); });
    document.addEventListener("keydown", key);
    (inp || row.lastChild).focus();
    if (inp) inp.select();
  });
}
const askText = (title, label, value) => dlg({ title, input: { label, value }, ok: "Salvar" });
const askConfirm = (title, text, ok, danger) => dlg({ title, text, ok, danger });
const notice = (title, text) => dlg({ title, text, single: true });
