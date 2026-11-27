document.addEventListener("DOMContentLoaded", function () {
    function ocultarRecaptchaBadge() {
        const badge = document.querySelector(".grecaptcha-badge");

        if (badge) {
            badge.style.setProperty("display", "none", "important");
            badge.style.setProperty("opacity", "0", "important");
            badge.style.setProperty("visibility", "hidden", "important");
            badge.style.setProperty("pointer-events", "none", "important");
        }
    }

    ocultarRecaptchaBadge();

    const observer = new MutationObserver(function () {
        ocultarRecaptchaBadge();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
});
