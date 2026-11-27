/* === Abrir/fechar modal === */
(function(){
  var modal   = document.getElementById('cpDonationModal');
  var overlay = document.getElementById('cpModalOverlay');
  var closeBtn = document.getElementById('cpModalClose');
  if (!modal) return;

  /* Etapas do checkout no Microsoft Clarity (03-inline.js carrega o Clarity).
     Cada etapa vira uma tag da sessão (filtro "Tags personalizadas" nas
     gravações, nos mapas de calor e no painel) e um evento com o mesmo nome
     (filtro "Eventos inteligentes"). Uma chave por etapa, com valor "sim", para
     os filtros combinarem: ex. checkout_fechado = sim e sem doacao_paga = abriu,
     fechou e não pagou. */
  var fechouSemPagar = false;
  function clarityEtapa(nome) {
    try {
      if (typeof window.clarity !== 'function') return;
      window.clarity('set', nome, 'sim');
      window.clarity('event', nome);
    } catch (_) {}
  }
  function clarityTag(chave, valor) {
    try { if (typeof window.clarity === 'function') window.clarity('set', chave, valor); } catch (_) {}
  }

  function openModal(e) {
    modal.classList.add('is-open');
    document.body.classList.add('ln-lock-scroll');
    modal.removeAttribute('aria-hidden');
    if (closeBtn) closeBtn.focus();
    clarityEtapa('checkout_aberto');
    clarityTag('checkout_modo', e && e.detail && e.detail.freq === 'mensal' ? 'mensal' : 'unica');
  }
  function closeModal() {
    if (!modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('ln-lock-scroll');
    modal.setAttribute('aria-hidden','true');
    clarityEtapa('checkout_fechado');
    if (!fechouSemPagar && !modal.__ljPago) { fechouSemPagar = true; clarityEtapa('checkout_fechado_sem_pagar'); }
  }

  // Pix gerado e pagamento confirmado: eventos que o checkout (13-inline.js)
  // já dispara. Os botões "Copiar chave Pix" também usam pixCopy:released,
  // mas sem charge criada (action diferente) - esses não contam como Pix gerado.
  document.addEventListener('pixCopy:released', function(e){
    if (e && e.detail && e.detail.action === 'onz_charge_created') clarityEtapa('pix_gerado');
  });
  document.addEventListener('pixCopy:paid', function(){
    modal.__ljPago = true;
    clarityEtapa('doacao_paga');
  });

  document.addEventListener('cp:openDonation', openModal);
  if (overlay)  overlay.addEventListener('click', closeModal);
  // Cada etapa do modal (valores, dados, Pix, confirmação) tem o próprio X.
  modal.querySelectorAll('[data-modal-close]').forEach(function(btn){
    btn.addEventListener('click', closeModal);
  });
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
  });
})();
