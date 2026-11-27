// Cópia do public/legacy/home/17-inline.js só para o doar.larestreladomar.org: o
// mesmo IC ao Nest, com o clique do Google Ads (window.ljCliqueGoogle(), de
// public/legacy/doar/google.js) no payload. O doe.* segue com o da home.
// Mudou algo no 17 da home? Replique aqui.
(function () {
    if (window.__GIVE_IC_NEST_INIT__) return;
    window.__GIVE_IC_NEST_INIT__ = true;

    // Rota do Nest que grava o InitiateCheckout. IP, país, CEP, cidade e estado
    // saem do geo por IP buscado aqui no navegador (ver fetchGeoMeta); o Nest só
    // tira IP/país dos headers quando não vêm no payload (src/common/request-meta.ts).
    // O site é estático: não existe mais a rota /wp-json/track/v1/forms-back que
    // fazia esse enriquecimento no servidor.
    const URL_IC_NEST = '/_external/track.lusapayments.com/api/ic/estrela-do-mar';

    function getCookie(name) {
      const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]+)'));
      return match ? decodeURIComponent(match[1]) : null;
    }

    function getStoredLeadId() {
      try {
        return localStorage.getItem('pix_lead_id') || getCookie('pix_lead_id') || null;
      } catch (_) {
        return getCookie('pix_lead_id') || null;
      }
    }

    function getUrlParam(name) {
      try {
        const url = new URL(window.location.href);
        return url.searchParams.get(name) || null;
      } catch (_) {
        return null;
      }
    }

    function parseUtmsFromQueryString() {
      try {
        const search = new URL(location.href).searchParams;
        const hash = String(location.hash || '');
        const hashQuery = hash.indexOf('?') >= 0 ? new URLSearchParams(hash.slice(hash.indexOf('?') + 1)) : null;
        const pick = (k) => search.get(k) || (hashQuery && hashQuery.get(k)) || null;
        return {
          utm_source:   pick('utm_source'),
          utm_medium:   pick('utm_medium'),
          utm_campaign: pick('utm_campaign'),
          utm_term:     pick('utm_term'),
          utm_content:  pick('utm_content')
        };
      } catch (_) {
        return {};
      }
    }

    // ===== Geo (zip/city/state) p/ o CAPI - mesma lógica do sosaOrg.html =====
    // Normalização no formato esperado pelo Meta/Facebook (ct/st/zp).
    function safeString(value) {
      if (value === null || value === undefined) return null;
      const str = String(value).trim();
      return str ? str : null;
    }

    function normalizeCountry(value) {
      const c = safeString(value);
      return c && /^[A-Za-z]{2}$/.test(c) ? c.toUpperCase() : null;
    }

    function normalizeIp(value) {
      const ip = safeString(value);
      return ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
    }

    function normalizeZipForMeta(value) {
      const zip = safeString(value);
      // Meta exige zp sem espaços/pontuação (ex.: "11700-290" -> "11700290").
      return zip ? zip.toLowerCase().replace(/[^a-z0-9]/g, '') : null;
    }

    function normalizeCityForMeta(value) {
      const city = safeString(value);
      return city
        ? city
          .toLowerCase()
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .replace(/[^a-z0-9]/g, '')
        : null;
    }

    function normalizeStateForMeta(value) {
      const state = safeString(value);
      if (!state) return null;

      const normalized = state
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z]/g, '');

      if (normalized.length === 2) return normalized;
      return state.toLowerCase().slice(0, 2);
    }

    function readGeoCache() {
      try {
        const raw = sessionStorage.getItem('codex_ip_geo_meta_v3');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed;
      } catch (_) {
        return null;
      }
    }

    function writeGeoCache(geo) {
      try {
        sessionStorage.setItem('codex_ip_geo_meta_v3', JSON.stringify(geo));
      } catch (_) {}
    }

    let geoMetaPromise = null;

    async function fetchJson(url) {
      const controller = new AbortController();
      const timer = setTimeout(function () { controller.abort(); }, 3000);
      try {
        const res = await fetch(url, { signal: controller.signal });
        return res.ok ? await res.json() : null;
      } finally {
        clearTimeout(timer);
      }
    }

    // Geo por IP direto do navegador, nos provedores que detectam sozinhos o IP
    // de quem chama (ipapi.co e, se falhar, ipwho.is) - o mesmo arranjo do
    // doe.redeamigoanimal.org (src/lib/payments/tracking.ts), que também é
    // estático. Cache por sessão: o retry e um segundo IC não consultam de novo.
    async function fetchGeoMeta() {
      const cached = readGeoCache();
      if (cached) return cached;

      const providers = [
        async function () {
          const j = await fetchJson('https://ipapi.co/json/');
          if (!j || j.error) return null;
          return { ip: j.ip, country: j.country_code, zip: j.postal, city: j.city, state: j.region_code };
        },
        async function () {
          const j = await fetchJson('https://ipwho.is/');
          if (!j || j.success === false) return null;
          return { ip: j.ip, country: j.country_code, zip: j.postal, city: j.city, state: j.region_code || j.region };
        },
      ];

      for (const provider of providers) {
        try {
          const raw = await provider();
          if (!raw) continue;
          const geo = {
            ip: normalizeIp(raw.ip),
            country: normalizeCountry(raw.country),
            zip: normalizeZipForMeta(raw.zip),
            city: normalizeCityForMeta(raw.city),
            state: normalizeStateForMeta(raw.state),
          };
          writeGeoCache(geo);
          return geo;
        } catch (_) {
          // tenta o próximo provedor
        }
      }
      return null;
    }

    function ensureGeoMetaReady() {
      if (!geoMetaPromise) {
        geoMetaPromise = fetchGeoMeta().catch(function () {
          return readGeoCache();
        });
      }
      return geoMetaPromise;
    }

    // Resolve o fbc (mesma lógica do sosaOrg.html): detail.fbc -> cookie _fbc ->
    // monta a partir do fbclid (detail ou URL) no formato fb.1.<ts>.<fbclid>.
    function resolveFbc(detail) {
      if (detail && detail.fbc) {
        return detail.fbc;
      }

      const cookieFbc = getCookie('_fbc');
      if (cookieFbc) {
        return cookieFbc;
      }

      const fbclid = (detail && detail.fbclid) || getUrlParam('fbclid');
      if (!fbclid) {
        return null;
      }

      return 'fb.1.' + String(Math.floor(Date.now() / 1000)) + '.' + fbclid;
    }

    // Payload enxuto - as colunas do ic/cp-caio-protetor. `campaign` é mantido só
    // para conferência no webhook.
    async function buildLeadPayload(detail) {
      const amount = Number(detail && detail.amount);
      const amountCents = Number.isFinite(amount) ? Math.round(amount * 100) : null;
      const anonymousName = Number.isFinite(amount) ? 'anonymous ' + Math.round(amount) : 'anonymous';

      // O formulário envia o nome completo no campo `name`. Quebramos em
      // first/last; se vier vazio ou "Anônimo", mantém o fallback anônimo.
      const rawName  = (detail && detail.name) ? String(detail.name).trim() : '';
      const isAnon   = !rawName || /^an[oô]nimo$/i.test(rawName);
      const nameParts = isAnon ? [] : rawName.split(/\s+/).filter(Boolean);
      const firstFromName = nameParts[0] || null;
      const lastFromName  = nameParts.length > 1 ? nameParts.slice(1).join(' ') : null;
      const fbp = (detail && detail.fbp) || getCookie('_fbp') || null;
      const resolvedLeadId = (detail && (detail.lead_id || detail.integration_id))
        ? (detail.lead_id || detail.integration_id)
        : getStoredLeadId();
      const utms = parseUtmsFromQueryString();

      // zip/city/state p/ o CAPI: geo por IP do navegador (ver fetchGeoMeta); sem
      // ele, vale o que vier no detail.
      const geoLookup = await ensureGeoMetaReady();
      let zip = (geoLookup && geoLookup.zip)
        || normalizeZipForMeta(detail && (detail.zip || detail.zip_code || detail.postal_code));
      let city = (geoLookup && geoLookup.city)
        || normalizeCityForMeta(detail && detail.city);
      let state = (geoLookup && geoLookup.state)
        || normalizeStateForMeta(detail && detail.state);

      return {
        event:        (detail && detail.event_name) || 'InitiateCheckout',
        campaign:     (detail && detail.campaign)   || null,
        first_name:   (detail && detail.first_name) || firstFromName || anonymousName,
        last_name:    (detail && detail.last_name)  || lastFromName  || anonymousName,
        email:        (detail && detail.email) || null,
        phone:        (detail && detail.phone) || null,
        amount:       Number.isFinite(amount) ? amount : null,
        amount_cents: amountCents,
        currency:     (detail && detail.currency) || 'BRL',
        gateway:      (detail && detail.gateway)  || 'infopago_pix',
        event_time:   (detail && detail.event_time) || Date.now(),
        lead_id:      resolvedLeadId,
        page_url:     (detail && detail.page_url) || window.location.href,
        user_agent:   (detail && detail.user_agent) || navigator.userAgent,
        fbc:          resolveFbc(detail),
        fbp:          fbp,
        fbclid:       (detail && detail.fbclid) || getUrlParam('fbclid') || null,
        utm_source:   (detail && detail.utm_source)   || utms.utm_source   || null,
        utm_medium:   (detail && detail.utm_medium)   || utms.utm_medium   || null,
        utm_campaign: (detail && detail.utm_campaign) || utms.utm_campaign || null,
        utm_term:     (detail && detail.utm_term)     || utms.utm_term     || null,
        utm_content:  (detail && detail.utm_content)  || utms.utm_content  || null,
        redirect:     (detail && detail.redirect) || null,
        // País e IP: do geo do navegador. O Nest só tenta tirar dos headers
        // quando eles não vêm; sem geo, BR, como no doe.redeamigoanimal.org.
        country:      (geoLookup && geoLookup.country) || (detail && detail.country) || 'BR',
        IP:           (geoLookup && geoLookup.ip) || null,
        zip:          zip   || null,
        city:         city  || null,
        state:        state || null,
        // viewToken da LusaPlayer (a v2 do doar): com ele, o Nest manda a doação
        // paga para o player (POST /api/conversions), que acha o player, a
        // variante do teste A/B e a UTM pela view. Sem LusaPlayer na página
        // (o doar raiz, com a VTurb), null.
        vdl_view_token: (detail && detail.vdl_view_token) || viewTokenDoPlayer(),
        // Google Ads (conversão offline no Nest): último clique em anúncio
        // (gclid/gbraid/wbraid, 90 dias) e o momento dele (click_at, ms).
        ...(typeof window.ljCliqueGoogle === 'function' ? window.ljCliqueGoogle() : {})
      };
    }

    // O player grava o token em sessionStorage.vdl_view_token quando registra a
    // view (e em window.VDL_VIEW). Sessão bloqueada ou view ainda não feita:
    // null, e a doação segue normal, só não conta como conversão do vídeo.
    function viewTokenDoPlayer() {
      try {
        return window.sessionStorage.getItem('vdl_view_token')
          || (window.VDL_VIEW && window.VDL_VIEW.viewToken)
          || null;
      } catch (e) {
        return (window.VDL_VIEW && window.VDL_VIEW.viewToken) || null;
      }
    }

    // Envia o payload para a rota de IC do Nest.
    async function sendToIcNest(payload) {
      try {
        const res = await fetch(URL_IC_NEST, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true'
          },
          body: JSON.stringify(payload),
          keepalive: true
        });
        const text = await res.text();
        try { console.log('[ic][nest]', res.status, text); } catch (_) {}
      } catch (err) {
        try { console.log('[ic][nest][erro]', err); } catch (_) {}
      }
    }

    async function handleTrackingEvent(event) {
      const detail = event.detail || {};
      const eventName = detail && detail.event_name ? String(detail.event_name) : 'InitiateCheckout';

      if (eventName !== 'InitiateCheckout') {
        try { console.log('[ic] evento ignorado:', eventName); } catch (_) {}
        return;
      }

      await sendToIcNest(await buildLeadPayload(detail));
    }

    // Busca o geo já no carregamento, para o IC não esperar por ele no clique.
    ensureGeoMetaReady();

    // A gravação de cada lead fica em window.__icNestPending para a doação
    // mensal (13-inline.js) esperar por ela: o mandato do Pix Automático só
    // pode ser amarrado a um lead que já esteja no Nest.
    window.__icNestPending = window.__icNestPending || {};
    document.addEventListener('codex:fake-donate-click', function (event) {
      const pending = handleTrackingEvent(event).catch(function () {});
      const detail = event.detail || {};
      const leadId = detail.lead_id || detail.integration_id;
      if (leadId) window.__icNestPending[leadId] = pending;
    });

    // Captura eventos vindos do iframe via postMessage (cross-frame)
    window.addEventListener('message', function(ev) {
      if (!ev.data || ev.data.type !== 'codex:fake-donate-click') return;
      handleTrackingEvent({ detail: ev.data.detail || {} });
    });
  })();
