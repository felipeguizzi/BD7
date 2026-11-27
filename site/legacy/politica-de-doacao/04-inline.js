(function () {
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
