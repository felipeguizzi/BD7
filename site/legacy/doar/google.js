// Google do doar.larestreladomar.org (só o doar.* carrega este arquivo:
// app/(doar)/subdominio/doar/blocos/campanha-doar.jsx). O doe.* segue com a
// Meta, sem mudança.
//
// Mesmas regras do hub de rastreio do doe.caioprotetor.org
// (src/components/tracking/20-pixel.tsx), na parte do Google:
//
//   dataLayer    Sempre. begin_checkout (Pix gerado) e purchase (Pix pago),
//                com ecommerce.{value,currency,items}. Sem GTM o array só
//                acumula - custa nada e deixa o gestor entrar depois.
//   GTM          Se houver GTM_ID (blocos/config.js). A tag e a conversão do
//                Google Ads ficam no container, lendo o dataLayer.
//   Google Ads   gtag.js com GOOGLE_ADS_ID só quando NÃO há GTM (com os dois
//   (gtag)       contaria dobrado). Com os rótulos, o begin_checkout e o
//                purchase também disparam a `conversion` (send_to
//                AW-.../rótulo), com valor e txid.
//
// O valor do begin_checkout (ecommerce.value e a conversion) vai limitado a
// tetoCents, o teto do IC do Caio.
//
// Os downloads (gtm.js / gtag.js) só depois do `load`, para não disputar a
// primeira pintura (PageSpeed); as filas nascem na hora.
//
// Clique do anúncio: gclid/gbraid/wbraid da URL guardados por 90 dias (a janela
// do Google; o último clique ganha). Sem eles na URL, valem os cookies da tag
// do Google (_gcl_aw, _gcl_gb). O IC (legacy/doar/17-inline.js) chama
// window.ljCliqueGoogle() e manda o clique ao Nest, que sobe a doação paga ao
// Google Ads mesmo se a pessoa fechar a página antes da confirmação. Mesmo
// formato do Caio (src/lib/rastreio.ts).
//
// window.doacaoValor / window.doacaoTxid: as variáveis que a tag de conversão
// do container do Caio lê. Aqui não há /obrigado (a confirmação aparece no
// próprio modal), então elas são gravadas no pagamento, antes do purchase.
//
// Configuração em window.__LJ_GOOGLE__ = { gtm, ads, rotuloDoacao,
// rotuloCheckout, tetoCents }, escrita no
// <head> pelo app/(doar)/layout.jsx a partir de blocos/config.js.
(function () {
  if (window.__LJ_GOOGLE_INIT__) return;
  window.__LJ_GOOGLE_INIT__ = true;

  var cfg = window.__LJ_GOOGLE__ || {};

  // ── clique do anúncio ─────────────────────────────────────────────────────
  var CHAVE = 'sos_clique_google_v1';
  var NOVENTA_DIAS_MS = 90 * 24 * 60 * 60 * 1000;

  function cliqueDaUrl() {
    try {
      var q = new URL(location.href).searchParams;
      var clique = { em: Date.now() };
      ['gclid', 'gbraid', 'wbraid'].forEach(function (k) {
        var v = (q.get(k) || '').trim();
        if (v) clique[k] = v.slice(0, 255);
      });
      return clique.gclid || clique.gbraid || clique.wbraid ? clique : null;
    } catch (_) {
      return null;
    }
  }

  // "GCL.<segundos>.<id>"; vale o mais recente dos dois.
  function cliqueDosCookies() {
    function ler(nome) {
      var m = document.cookie.match(new RegExp('(?:^|; )' + nome + '=([^;]*)'));
      if (!m) return null;
      var partes = decodeURIComponent(m[1]).split('.');
      var segundos = Number(partes[1]);
      var id = partes.slice(2).join('.');
      return id && isFinite(segundos) ? { id: id, em: segundos * 1000 } : null;
    }
    var aw = ler('_gcl_aw');
    var gb = ler('_gcl_gb');
    if (aw && (!gb || aw.em >= gb.em)) return { gclid: aw.id.slice(0, 255), em: aw.em };
    if (gb) return { gbraid: gb.id.slice(0, 255), em: gb.em };
    return null;
  }

  function valido(c) {
    return !!(c && (c.gclid || c.gbraid || c.wbraid) && Date.now() - c.em <= NOVENTA_DIAS_MS);
  }

  var daUrl = cliqueDaUrl();
  if (daUrl) {
    try { localStorage.setItem(CHAVE, JSON.stringify(daUrl)); } catch (_) {}
  }

  function lerClique() {
    var url = cliqueDaUrl();
    if (url) return url;
    try {
      var guardado = JSON.parse(localStorage.getItem(CHAVE) || 'null');
      if (valido(guardado)) return guardado;
    } catch (_) {}
    var cookie = cliqueDosCookies();
    return valido(cookie) ? cookie : null;
  }

  // Campos que o IC leva ao Nest (os mesmos do cp-caio-protetor).
  window.ljCliqueGoogle = function () {
    var c = lerClique();
    return {
      gclid: (c && c.gclid) || null,
      gbraid: (c && c.gbraid) || null,
      wbraid: (c && c.wbraid) || null,
      click_at: c ? c.em : null,
      email_informado: false,
    };
  };

  // ── destinos ──────────────────────────────────────────────────────────────
  var gtm = cfg.gtm || '';
  var ads = gtm ? '' : cfg.ads || '';

  window.dataLayer = window.dataLayer || [];
  if (gtm) window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  if (ads) {
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', ads);
  }

  function inserir(src) {
    var s = document.createElement('script');
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  }
  function inserirTerceiros() {
    if (gtm) inserir('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(gtm));
    if (ads) inserir('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ads));
  }
  if (gtm || ads) {
    // Dentro da fila do LegacyScripts o readyState é simulado ("loading"): vale
    // o primeiro `load`, o do navegador ou o que a fila dispara ao terminar.
    var depoisDoLoad = function () { setTimeout(inserirTerceiros, 1500); };
    if (document.readyState === 'complete') depoisDoLoad();
    else window.addEventListener('load', depoisDoLoad, { once: true });
  }

  // ── eventos ───────────────────────────────────────────────────────────────
  // O detail do checkout (legacy/home/13-inline.js, buildPayload) traz nome e
  // telefone: nada disso vai ao dataLayer.
  var SEM_PII = ['name', 'first_name', 'second_name', 'last_name', 'email', 'phone', 'cpf', 'document'];

  function camada(evento, dados) {
    var o = { event: evento };
    for (var k in dados) o[k] = dados[k];
    if (o.ecommerce) window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push(o);
  }

  function itemGa4(cents, nome, mensal) {
    return {
      item_id: mensal ? 'doacao_mensal' : 'doacao_unica',
      item_name: nome,
      item_category: mensal ? 'mensal' : 'unica',
      price: Number(((cents || 0) / 100).toFixed(2)),
      quantity: 1,
    };
  }

  function ehMensal(d) {
    return String(d.gateway || '').indexOf('recurring') >= 0;
  }

  // begin_checkout: o Pix foi gerado. Um por event_id. Os botões "Copiar chave
  // Pix" também disparam pixCopy:released, sem cobrança (action diferente).
  var enviados = {};
  document.addEventListener('pixCopy:released', function (e) {
    var d = (e && e.detail) || {};
    if (d.action !== 'onz_charge_created') return;
    var eventId = String(d.event_id || '');
    if (eventId && enviados[eventId]) return;
    if (eventId) enviados[eventId] = true;

    var limpo = {};
    for (var k in d) if (SEM_PII.indexOf(k) < 0) limpo[k] = d[k];
    // Valor limitado ao teto (blocos/config.js): é o ecommerce.value que a
    // conversão do GTM lê, e a do gtag direto usa o mesmo.
    var cents = Math.min(Number(d.amount_cents || 0), Number(cfg.tetoCents) || Infinity);
    var mensal = ehMensal(d);
    var clique = window.ljCliqueGoogle();
    limpo.gclid = clique.gclid;
    limpo.event_name = 'InitiateCheckout';
    limpo.freq = mensal ? 'mensal' : 'unica';
    limpo.ecommerce = {
      currency: 'BRL',
      value: Number((cents / 100).toFixed(2)),
      items: [itemGa4(cents, String(d.product_name || 'Doação'), mensal)],
    };
    camada('begin_checkout', limpo);

    // Conversão "Início de checkout" no Google Ads. Com GTM, quem dispara é a
    // tag do container, lendo o begin_checkout acima.
    if (ads && cfg.rotuloCheckout && window.gtag) {
      gtag('event', 'conversion', {
        send_to: ads + '/' + cfg.rotuloCheckout,
        value: Number((cents / 100).toFixed(2)),
        currency: 'BRL',
        transaction_id: String(d.txid || d.charge_id || ''),
      });
    }
  });

  // purchase: o gateway confirmou. O mesmo txid não conta duas vezes na sessão
  // (e o Google também deduplica pelo transaction_id).
  document.addEventListener('pixCopy:paid', function (e) {
    var d = (e && e.detail) || {};
    var txid = String(d.txid || d.charge_id || d.lead_id || '');
    var chave = 'lj_purchase_' + txid;
    try {
      if (txid && sessionStorage.getItem(chave)) return;
      if (txid) sessionStorage.setItem(chave, '1');
    } catch (_) {}

    var cents = Number(d.amount_cents || 0);
    var value = Number((cents / 100).toFixed(2));
    var mensal = ehMensal(d);
    window.doacaoValor = value;
    window.doacaoTxid = txid;

    camada('purchase', {
      freq: mensal ? 'mensal' : 'unica',
      lead_id: d.lead_id || null,
      ecommerce: {
        transaction_id: txid,
        currency: 'BRL',
        value: value,
        items: [itemGa4(cents, String(d.product_name || 'Doação'), mensal)],
      },
    });

    // Google Ads só conta uma ação de conversão pelo nome fixo `conversion` com
    // o send_to da ação. Com GTM, quem dispara é a tag do container.
    if (ads && cfg.rotuloDoacao && window.gtag) {
      gtag('event', 'conversion', {
        send_to: ads + '/' + cfg.rotuloDoacao,
        value: value,
        currency: 'BRL',
        transaction_id: txid,
      });
    }
  });
})();
