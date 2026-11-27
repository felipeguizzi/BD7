(function(){
  // Barra de doação e atalho do WhatsApp (app/(home)/_sections/BarraFixa.jsx),
  // com o comportamento da barra do Caio Protetor.
  var stickyBar  = document.getElementById("cjBarra");
  // #cjWa só existe com WhatsApp no painel, e pode aparecer (ou sumir)
  // depois que a página carrega, quando o navegador busca o painel
  // (components/painel/Painel.jsx). Por isso é procurado a cada uso.
  function waFloat() { return document.getElementById("cjWa"); }

  // "Fale Conosco" recolhido para dentro do ícone: aparece junto com o atalho
  // e entra nele depois de RECOLHER_PX de rolagem com o atalho na tela - o
  // balão cobria o texto das seções. Recolhido, fica recolhido.
  var RECOLHER_PX = 80;
  var recolhido = false, yAoAparecer = null;
  function syncRecolhido(wa) { if (wa) wa.classList.toggle("is-recolhido", recolhido); }

  // A barra aparece a partir da segunda dobra, como no site do Caio Protetor.
  function handleScroll() {
    var y = window.scrollY, show = y > 520;
    var wa = waFloat();
    if (stickyBar) stickyBar.classList.toggle("is-visible", show);
    if (wa)        wa.classList.toggle("is-visible", show);
    if (!show) { yAoAparecer = null; }
    else if (!recolhido) {
      if (yAoAparecer === null) yAoAparecer = y;
      else if (Math.abs(y - yAoAparecer) > RECOLHER_PX) recolhido = true;
    }
    syncRecolhido(wa);
  }

  // Altura da barra em `--cj-barra-h`: no celular ela tem duas linhas e no
  // desktop uma, e o atalho do WhatsApp se afasta dela por essa
  // medida. Escondida (display: none) ela mede 0, e aí a última medida fica.
  function measureBar() {
    if (!stickyBar) return;
    var h = stickyBar.offsetHeight;
    if (h > 0) document.documentElement.style.setProperty("--cj-barra-h", h + "px");
  }

  window.addEventListener("scroll", handleScroll, { passive: true });
  handleScroll();
  measureBar();

  if (stickyBar) {
    var obs = new MutationObserver(function(){
      var wa = waFloat();
      if (wa) wa.classList.toggle("is-visible", stickyBar.classList.contains("is-visible"));
      syncRecolhido(wa);
    });
    obs.observe(stickyBar, { attributes: true, attributeFilter: ["class"] });
    if ("ResizeObserver" in window) new ResizeObserver(measureBar).observe(stickyBar);
    else window.addEventListener("resize", measureBar, { passive: true });
  }
})();
