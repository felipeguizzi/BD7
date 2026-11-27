(function () {
  // Valores definidos em "1.5 - AJUSTAR VALORES.html"
  function applyCPConfig() {
    var config = window.CP_CONFIG || {};
    var pct = config.progressPercent || 0;

    // Textos genéricos por data-attribute
    document.querySelectorAll("[data-cp-raised]").forEach(function(el){ el.textContent = config.raised || ""; });
    document.querySelectorAll("[data-cp-goal]").forEach(function(el){
      // A barra flutuante usa "de R$ X" - usa goalSticky se disponível
      var isSticky = el.closest("#cpStickyBar");
      el.textContent = (isSticky && config.goalSticky) ? config.goalSticky : (config.goal || "");
    });
    document.querySelectorAll("[data-cp-supporters]").forEach(function(el){ el.textContent = config.supporters || ""; });
    document.querySelectorAll("[data-cp-supporters-label]").forEach(function(el){ el.textContent = config.supportersLabel || ""; });
    document.querySelectorAll("[data-cp-progress-label]").forEach(function(el){ el.textContent = config.progressLabel || ""; });

    // Barra flutuante: fill e texto de % (por ID, não têm data-attribute)
    var stickyFill = document.getElementById("cpStickyFill");
    var stickyPct  = document.getElementById("cpStickyPct");
    if (stickyFill) stickyFill.style.width  = pct + "%";
    if (stickyPct)  stickyPct.textContent   = pct + "% da meta";

    // Barra da hero: apenas o data-attribute de preenchimento animado
    // (a animação fica por conta do IntersectionObserver no script da hero)
  }

  window.applyCPConfig = applyCPConfig;
  document.addEventListener("DOMContentLoaded", applyCPConfig);

  window.cpShare = function() {
    var shareData = {
      title: "Lar Estrela do Mar · 186 animais precisam de você",
      text: "Conheça a história da Estrela e ajude essa campanha.",
      url: window.location.href
    };
    if (navigator.share) { navigator.share(shareData).catch(function(){}); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(window.location.href).then(function(){ alert("Link copiado!"); });
    }
  };

  (function () {
    var root = document.getElementById("lnMenuRoot");
    if (!root) return;
    var openBtn  = root.querySelector(".ln-menu-btn");
    var closeBtn = root.querySelector(".ln-menu-close");
    var overlay  = root.querySelector(".ln-menu-overlay");
    var panel    = root.querySelector(".ln-menu-panel");
    var links    = root.querySelectorAll(".ln-menu-links a");

    function openMenu()  { root.classList.add("ln-menu-open"); document.body.classList.add("hu-menu-open"); openBtn.setAttribute("aria-expanded","true");  panel.setAttribute("aria-hidden","false"); }
    function closeMenu() { root.classList.remove("ln-menu-open"); document.body.classList.remove("hu-menu-open"); openBtn.setAttribute("aria-expanded","false"); panel.setAttribute("aria-hidden","true");  }

    openBtn.addEventListener("click", openMenu);
    closeBtn.addEventListener("click", closeMenu);
    overlay.addEventListener("click", closeMenu);
    links.forEach(function(link){ link.addEventListener("click", closeMenu); });
    document.addEventListener("keydown", function(e){ if (e.key === "Escape" && root.classList.contains("ln-menu-open")) closeMenu(); });
  })();
})();
