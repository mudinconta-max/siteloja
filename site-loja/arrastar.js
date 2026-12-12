/* ============================================================
   ARRASTAR COM O MOUSE (só computador)
   Segure o botão esquerdo do mouse em qualquer parte da página e arraste para cima, para baixo ou para o lado:
   a página (ou a fileira de produtos, a lista, a janela...) rola junto, com uma "deslizadinha" no final, como no celular.
   Não mexe no celular (lá o dedo já faz isso). Não atrapalha campos de digitar, nem as barras de rolagem.
   Se o mouse se mexeu mais que LIMITE pixels, conta como arrastar e o clique é ignorado (não abre produto sem querer).
   Para desligar tudo: apague a linha <script src="arrastar.js"> do index.html e do admin.html.
   ============================================================ */
(function () {
  if (!window.matchMedia || !matchMedia("(hover:hover) and (pointer:fine)").matches) return;
  const LIMITE = 5;           /* pixels que o mouse precisa andar para virar "arrastar" */
  const ATRITO = 0.95;        /* deslizada final: mais perto de 1 desliza mais; mais perto de 0 para rápido */
  const PULA = "input, textarea, select, option, [contenteditable=''], [contenteditable='true'], [data-nodrag]";
  const de = document.documentElement;
  let down = null, arrastando = false, bloqueia = false, raf = 0;
  const vel = { x: 0, y: 0, t: 0 };

  const rolavel = (el, eixo) => {
    const cs = getComputedStyle(el);
    return eixo === "x"
      ? /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1
      : /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
  };
  const acha = (el, eixo) => {
    for (let n = el; n && n !== document.body && n !== de; n = n.parentElement) if (rolavel(n, eixo)) return n;
    return null;
  };
  /* aplica o movimento: lado -> fileira que rola de lado; cima/baixo -> lista que rola ou a página toda */
  const rola = (sx, sy) => {
    if (!down) return;
    if (down.eixo === "x") { if (down.ax) down.ax.scrollLeft += sx; }
    else if (down.ay) down.ay.scrollTop += sy;
    else window.scrollBy(0, sy);
  };
  const paraInercia = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };

  document.addEventListener("mousedown", (e) => {
    paraInercia();
    if (e.button !== 0 || !e.target.closest || e.target.closest(PULA)) return;
    const t = e.target;
    if (e.clientX >= de.clientWidth || e.clientY >= de.clientHeight) return; /* clicou na barra de rolagem da página */
    if (t !== de && t.clientWidth && (e.offsetX > t.clientWidth || e.offsetY > t.clientHeight)) return; /* barra de rolagem de uma caixa */
    down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, ax: acha(t, "x"), ay: acha(t, "y"), eixo: "y" };
    arrastando = false; vel.x = vel.y = 0; vel.t = 0;
  });

  document.addEventListener("mousemove", (e) => {
    if (!down) return;
    if (!(e.buttons & 1)) { fim(); return; } /* soltou o botão fora da janela */
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!arrastando) {
      if (Math.hypot(dx, dy) < LIMITE) return;
      arrastando = true;
      down.eixo = down.ax && Math.abs(dx) > Math.abs(dy) ? "x" : "y"; /* trava no sentido principal, como no celular */
      de.classList.add("arrastando");
    }
    const mx = e.clientX - down.lx, my = e.clientY - down.ly, agora = performance.now(), dt = Math.max(1, agora - (vel.t || agora - 16));
    down.lx = e.clientX; down.ly = e.clientY;
    vel.x = 0.7 * vel.x + 0.3 * (mx / dt); vel.y = 0.7 * vel.y + 0.3 * (my / dt); vel.t = agora;
    rola(-mx, -my);
    e.preventDefault();
  }, { passive: false });

  function fim() {
    if (!down) return;
    const eraArrasto = arrastando, d = down;
    de.classList.remove("arrastando");
    if (eraArrasto) {
      bloqueia = true; setTimeout(() => { bloqueia = false; }, 0); /* o clique que vem logo após soltar é descartado */
      if (performance.now() - vel.t < 80 && (Math.abs(vel.x) > 0.05 || Math.abs(vel.y) > 0.05)) {
        let ult = performance.now();
        const passo = (agora) => {
          const dt = agora - ult; ult = agora;
          down = d; rola(-vel.x * dt, -vel.y * dt); down = null;
          const f = Math.pow(ATRITO, dt / 16); vel.x *= f; vel.y *= f;
          raf = (Math.abs(vel.x) > 0.02 || Math.abs(vel.y) > 0.02) ? requestAnimationFrame(passo) : 0;
        };
        raf = requestAnimationFrame(passo);
      }
    }
    down = null; arrastando = false;
  }
  document.addEventListener("mouseup", fim);
  window.addEventListener("blur", fim);
  window.addEventListener("wheel", paraInercia, { passive: true });
  /* depois de arrastar, não deixa o clique abrir produto/link/botão sem querer */
  window.addEventListener("click", (e) => { if (bloqueia) { e.preventDefault(); e.stopPropagation(); bloqueia = false; } }, true);
  /* sem "fantasma" de imagem/link sendo arrastado e sem selecionar texto enquanto arrasta */
  document.addEventListener("dragstart", (e) => { if (down) e.preventDefault(); });
  document.addEventListener("selectstart", (e) => { if (arrastando) e.preventDefault(); });
})();
