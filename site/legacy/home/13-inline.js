/* === Formulário Infopago Pix - Lar Estrela do Mar v4 === */
(function () {
  if (window.__DONATION_CP_V4__) return;
  window.__DONATION_CP_V4__ = true;

  // Gateway do Pix avulso: escolhido no painel (pixSingleProvider e, vazio, webhookProvider;
  // a mesma ordem do package que cobra - ver lib/painel-normaliza.js)
  // e publicado, com o do Pix recorrente, em window.__LJ_PAINEL__ por components/painel/Painel.jsx (valor
  // do build, trocado pelo do painel assim que o navegador o busca). Sem o dado,
  // ou com valor desconhecido, fica no InfoPago da Estrela, como sempre foi.
  // ATENÇÃO: InfoPago cobra na conta da Estrela (profile rede-amigo-animal-estrela-do-mar);
  // Woovi e iPag cobram na conta Rede Amigo Animal (profile rede_amigo_animal), o
  // mesmo arranjo do doe.caioprotetor.org. Trocar o gateway no painel troca a
  // conta que recebe. O gateway é lido na primeira vez que a página precisa
  // dele e fica fixo dali em diante, então o status é sempre consultado no
  // mesmo gateway que criou a cobrança.
  const GATEWAYS = {
    infopago: { charge: 'https://lusapayments.com/api/onz/infopago/rede-amigo-animal-estrela-do-mar/charge', label: 'infopago_pix' },
    woovi:    { charge: 'https://lusapayments.com/api/woovi/rede_amigo_animal/charge', label: 'woovi_pix' },
    ipag:     { charge: 'https://lusapayments.com/api/ipag/rede_amigo_animal/charge', label: 'ipag_pix' },
  };
  let paymentGateway = null;
  function gateway() {
    if (!paymentGateway) {
      const cfg = window.__LJ_PAINEL__;
      paymentGateway = cfg && Object.prototype.hasOwnProperty.call(GATEWAYS, cfg.gateway) ? cfg.gateway : 'infopago';
    }
    return GATEWAYS[paymentGateway];
  }
  // A mensal segue o Pix recorrente do painel, separado do avulso: vai para a Woovi
  // só quando ele está em Woovi; InfoPago segue na recorrência InfoPago da Estrela,
  // como antes. O iPag é só Pix avulso. A mensal nunca troca de gateway.
  let paymentGatewayMensal = null;
  function gatewayMensalId() {
    if (!paymentGatewayMensal) {
      const cfg = window.__LJ_PAINEL__;
      paymentGatewayMensal = cfg && cfg.gatewayMensal === 'woovi' ? 'woovi' : 'infopago';
    }
    return paymentGatewayMensal;
  }
  function mensalViaWoovi() { return state.mensal && gatewayMensalId() === 'woovi'; }
  const CHECKOUT_KEY          = 'initiate_checkout_session';
  const CHECKOUT_EVENT_ID_KEY = 'codex_event_id';
  const LEAD_ID_KEY           = 'pix_lead_id';
  // A /mensal declara <meta name="lj:funil" content="luiza"> (cobra e rastreia
  // no "Sucesso do cliente") e <meta name="lj:somente-mensal">: todo botão abre
  // só a doação mensal. O gateway do package já vem certo da ponte
  // (lib/payments/ponte.js); aqui trocam o funil e o marcador dos eventos.
  const metaLj = (n) => { const m=document.querySelector('meta[name="lj:'+n+'"]'); return m?m.getAttribute('content'):null; };
  const FUNIL_LUIZA          = metaLj('funil') === 'luiza';
  const SOMENTE_MENSAL        = metaLj('somente-mensal') === '1';
  const CAMPAIGN              = FUNIL_LUIZA ? 'luiza' : 'estrela-do-mar';
  const TXID_FLOW_MARKER      = FUNIL_LUIZA ? 'LUIZA' : 'ESTMAR';
  const FORM_CURRENCY         = 'BRL';
  const DONATION_FLOW         = FUNIL_LUIZA ? 'luiza_pix_modal_mensal' : 'caio_pix_modal';
  const PRODUCT_NAME          = 'Doacao Lar Estrela do Mar';
  const PRODUCT_DESCRIPTION   = 'Doacao via Pix Lar Estrela do Mar';
  // Em localhost o mínimo cai para R$ 0,01 (avulsa e mensal), para testar o
  // checkout sem doar R$ 10. No domínio público continua R$ 10.
  const EM_LOCALHOST          = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const MIN_CENTS             = EM_LOCALHOST ? 1 : 1000;
  const MAX_CENTS             = 500000;
  const MAX_MSG               = 'Para doações acima de R$ 5.000 fale conosco no WhatsApp.';
  // Derivada do MIN_CENTS pra mensagem e validação nunca divergirem.
  // O texto é o do Caio Protetor (17-modal-doacao.tsx).
  function minMsg() { return 'O valor mínimo para '+(state.mensal?'doação mensal':'doação')+' é '+displayBRL(MIN_CENTS)+'.'; }
  const TIP_CENTS             = 499;
  const OBRIGADO_DELAY_MS     = 2500;
  const QR_LIB_SRC            = 'https://cdn.jsdelivr.net/gh/davidshimjs/qrcodejs/qrcode.min.js';

  /* === Doação mensal - Pix Automático ===
     Um QR só cobra a 1ª parcela agora e cria o mandato que autoriza o banco a
     debitar os próximos meses. A cobrança, o bind e o status saem pelo package
     (lib/payments/gateway.js: o profile da mensal do InfoPago é outro, com _, e
     a Woovi exige CEP e número). Aqui ficam só os rótulos e a tela. */
  const REC_PRODUCT_NAME      = 'Doacao mensal Lar Estrela do Mar';
  // O Nest reconhece a recorrência pelo sufixo "_recurring" do gateway.
  const REC_GATEWAY_LABEL     = 'infopago_pix_recurring';
  const REC_GATEWAY_LABEL_WOOVI = 'woovi_pix_recurring';
  const REC_IC_WAIT_MS        = 8000;

  /* --- State & helpers --- */
  const state = { mensal:false, step:'step1', method:'pix', leadId:null, checkoutEventId:null, statusCheckReference:'', pixHasCopied:false, pixReleasedAt:null, pixCopiedAt:null, __chargeReqId:null, chargeData:null, __pollTimer:null, __pollTimeout:null };
  const $     = (s) => document.querySelector(s);

  /* BRL helpers */
  function fmtThousands(n) { const p=[]; while(n.length>3){p.unshift(n.slice(-3));n=n.slice(0,-3);} if(n.length)p.unshift(n); return p.join('.'); }
  function finalize(s) { if(!s)return'0,00'; const raw=String(s).replace(/\./g,'').replace(',','.'); const n=parseFloat(raw)||0; return n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
  function fmtBRL(str) {
    if(str==null)return''; let s=String(str).trim().replace(/[^\d,]/g,''); if(!s)return'';
    if(s.includes(',')){let[i,d='']= s.split(','); i=i.replace(/\D+/g,'')||'0'; d=d.replace(/\D+/g,'').slice(0,2); return fmtThousands(i)+(d?','+d:',');}
    return fmtThousands(s.replace(/\D+/g,'')||'0');
  }
  function toCents(s) { if(!s)return 0; const n=String(s).replace(/\./g,'').replace(',','.'); const v=Math.round(parseFloat(n||'0')*100); return isNaN(v)?0:v; }
  function displayBRL(c) { return 'R$ '+(((c||0)/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})); }
  // `R$ 30`, sem os centavos quando eles são zero - o formatBRLCurto do Caio.
  function curtoBRL(c) { c=c||0; return 'R$ '+((c/100).toLocaleString('pt-BR',{minimumFractionDigits:c%100===0?0:2,maximumFractionDigits:2})); }

  /* Errors */
  function setErr(iSel,eSel,msg) {
    const inp=$(iSel),box=$(eSel); if(!box||!inp)return; inp.classList.remove('invalid');
    if(msg){box.textContent=msg;box.classList.add('show');box.style.display='block';inp.classList.add('invalid');}
    else{box.textContent='';box.classList.remove('show');box.style.display='none';}
  }

  /* Session / Lead / EventId */
  function ensureSession() { try{let id=localStorage.getItem(CHECKOUT_KEY);if(!id){id='sess_'+Date.now()+'_'+Math.random().toString(36).slice(2,8);localStorage.setItem(CHECKOUT_KEY,id);}return id;}catch(_){return 'sess_'+Date.now()+'_'+Math.random().toString(36).slice(2,8);} }
  function genLead()              { return 'lead_'+Date.now()+'_'+Math.random().toString(36).slice(2,10); }
  function buildCheckoutEventId(seed) { return 'ic_'+String(seed||ensureSession()).replace(/[^A-Za-z0-9_-]/g,''); }
  function buildTxid(seed) {
    let b=String(seed||'').replace(/[^A-Za-z0-9]/g,'');
    let t=(b+'LUSA'+TXID_FLOW_MARKER).replace(/[^A-Za-z0-9]/g,'');
    while(t.length<26)t+=('LUSA'+TXID_FLOW_MARKER+Date.now()+Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9]/g,'');
    return t.slice(0,35);
  }
  function saveLead(id)  { try{localStorage.setItem(LEAD_ID_KEY,id);}catch(_){} }
  function readLead()    { try{return localStorage.getItem(LEAD_ID_KEY)||null;}catch(_){return null;} }
  function persistEventId(id) {
    if(!id)return;
    try{localStorage.setItem(CHECKOUT_EVENT_ID_KEY,id);localStorage.setItem('fb_event_id',id);}catch(_){}
    try{const mx=60*60*24*30;document.cookie=`${CHECKOUT_EVENT_ID_KEY}=${encodeURIComponent(id)}; path=/; max-age=${mx}; SameSite=Lax`;document.cookie=`fb_event_id=${encodeURIComponent(id)}; path=/; max-age=${mx}; SameSite=Lax`;}catch(_){}
  }
  function readEventId() { try{return localStorage.getItem(CHECKOUT_EVENT_ID_KEY)||localStorage.getItem('fb_event_id')||null;}catch(_){return null;} }

  /* Donor helpers */
  function getName()  { return ($('#donor-name')?.value||'').trim(); }
  function getPhone() { return ($('#donor-phone')?.value||'').trim(); }
  // Vale também na mensal: marcada, a taxa entra em toda cobrança, todo mês.
  function getTip()   { const cb=document.getElementById('tip-toggle'); return cb&&cb.checked?TIP_CENTS:0; }
  function isAnon()   { return !state.mensal&&!!document.getElementById('anon-toggle')?.checked; }

  /* CPF - só a doação mensal usa. Vai só para a cobrança: nunca entra em
     buildPayload(), que é espalhado para pixel, planilha e CRM. */
  function getCpf()   { return ($('#donor-cpf')?.value||'').replace(/\D+/g,''); }
  // Endereço só da mensal pela Woovi (o package exige CEP e número nela).
  function getCep()    { return ($('#donor-cep')?.value||'').replace(/\D+/g,'').slice(0,8); }
  function getNumero() { return ($('#donor-numero')?.value||'').trim(); }
  function maskCpf(v) {
    const d=String(v||'').replace(/\D+/g,'').slice(0,11);
    if(d.length>9)return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{0,2})$/,'$1.$2.$3-$4');
    if(d.length>6)return d.replace(/^(\d{3})(\d{3})(\d{0,3})$/,'$1.$2.$3');
    if(d.length>3)return d.replace(/^(\d{3})(\d{0,3})$/,'$1.$2');
    return d;
  }
  function isValidCpf(v) {
    const d=String(v||'').replace(/\D+/g,'');
    if(d.length!==11||/^(\d)\1{10}$/.test(d))return false;
    const dv=(n)=>{ let s=0; for(let i=0;i<n;i++)s+=Number(d[i])*(n+1-i); const r=(s*10)%11; return r===10?0:r; };
    return dv(9)===Number(d[9])&&dv(10)===Number(d[10]);
  }

  /* Data da primeira parcela automática, em Y-m-d: um mês à frente, nunca hoje
     (o QR de hoje já é a parcela deste mês). O dia é fixado no último válido do
     mês alvo: somar um mês a 31/01 na marra cairia em março e pularia fevereiro. */
  function recurrenceStart(hoje) {
    hoje=hoje||new Date();
    const alvo=new Date(hoje.getFullYear(),hoje.getMonth()+1,1);
    const ultimo=new Date(alvo.getFullYear(),alvo.getMonth()+1,0).getDate();
    alvo.setDate(Math.min(hoje.getDate(),ultimo));
    return alvo;
  }
  function recurrenceStartLabel() { return recurrenceStart().toLocaleDateString('pt-BR',{day:'2-digit',month:'long'}); }
  function fillMensalTexts(cents) {
    // Na Woovi a data das próximas cobranças é dela (dayGenerateCharge 28 na
    // Jornada 3): não prometemos um dia.
    const quando=mensalViaWoovi()?'nos próximos meses':'a partir de '+recurrenceStartLabel();
    document.querySelectorAll('#donation .js-rec-data').forEach(el=>{el.textContent=quando;});
    document.querySelectorAll('#donation .js-rec-valor').forEach(el=>{el.textContent=curtoBRL(cents);});
  }
  function cleanPhone(raw) { let d=String(raw||'').replace(/\D+/g,''); if(!d)return''; if(d.length>11&&d.startsWith('55'))d=d.slice(2); if(d.length>11)d=d.slice(-11); return d; }
  function anonEmail() { return `doadoranonimo${String(Date.now()).slice(-5)}@gmail.com`; }
  function splitName(full) {
    const n=String(full||'').trim().replace(/\s+/g,' '); if(!n)return{first_name:'Anônimo',last_name:'Anônimo'};
    const p=n.split(' '); return{first_name:p.shift()||n,last_name:p.length?p.join(' '):n};
  }
  function getUrlParam(k) { try{return new URL(window.location.href).searchParams.get(k)||null;}catch(_){return null;} }

  /* Pixel form sync */
  function syncPixelFormState() {
    const root=document.getElementById('pix-form'); if(!root)return;
    root.setAttribute('data-currency',FORM_CURRENCY);
    const amtInp=$('#donation-amount'), fmt=amtInp?finalize(amtInp.value||''):'0,00';
    const cents=toCents(fmt)+getTip(), v=Number(((cents/100)||0).toFixed(2));
    root.setAttribute('data-amount',Number.isFinite(v)&&v>0?v.toFixed(2):'');
  }

  /* Payload rico (igual ao NEST) */
  function buildPayload() {
    const amtInp=$('#donation-amount');
    const baseFmt=amtInp?finalize(amtInp.value||''):'0,00';
    const base=toCents(baseFmt),tip=getTip(),total=base+tip;
    const totalV=Number(((total/100)||0).toFixed(2));
    const totalS=totalV.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
    const name=isAnon()?'Anônimo':getName();
    const nameParts=splitName(name);
    const phone=cleanPhone(getPhone()), lead=state.leadId||readLead();
    const eventId=state.checkoutEventId||readEventId()||buildCheckoutEventId(lead||ensureSession());
    return {
      custom_id:ensureSession(), event_id:eventId, checkout_event_id:eventId,
      lead_id:lead, integration_id:lead, txid:buildTxid(lead),
      campaign:CAMPAIGN, donation_flow:DONATION_FLOW,
      name, first_name:nameParts.first_name, last_name:nameParts.last_name,
      amount:totalV, currency:FORM_CURRENCY,
      amount_cents:total, amount_brl:totalS,
      donation_cents:base, donation_brl:baseFmt,
      tip_cents:tip, tip_enabled:tip>0,
      email:anonEmail(), phone:phone?`55${phone}`:'', method:state.method,
      // Mensal: sempre a recorrência do InfoPago da Estrela. Única: o gateway do painel.
      gateway:state.mensal?(mensalViaWoovi()?REC_GATEWAY_LABEL_WOOVI:REC_GATEWAY_LABEL):gateway().label,
      product_name:state.mensal?REC_PRODUCT_NAME:PRODUCT_NAME, product_description:PRODUCT_DESCRIPTION,
      lookup_field:'lead_id', lookup_value:lead, reconciliation_mode:'lead_id',
      event_time:Math.floor(Date.now()/1000),
      page_url:window.location.href, page_title:document.title||null,
      referrer:document.referrer||null, user_agent:navigator.userAgent,
      country:'BR',
      utm_source:getUrlParam('utm_source'), utm_medium:getUrlParam('utm_medium'),
      utm_campaign:getUrlParam('utm_campaign'), utm_term:getUrlParam('utm_term'),
      utm_content:getUrlParam('utm_content'), fbclid:getUrlParam('fbclid')
    };
  }

  function fire(name,extra) {
    try{document.dispatchEvent(new CustomEvent(name,{detail:Object.assign({},buildPayload(),extra||{})}));}catch(_){}
  }

  /* --- Step navigation --- */
  // `data-etapa` no #cpDonationModal troca o cartão e o fundo (Section13.jsx):
  // a tela de valores é um modal, e dados/Pix/confirmação são o checkout - como
  // no Caio, onde cada um entra com a própria animação.
  function show(id) {
    const anterior=state.step;
    ['step1','step2','stepPix','stepThanks'].forEach(s=>{ const el=document.getElementById(s); if(el)el.classList.add('hidden'); });
    document.getElementById(id).classList.remove('hidden');
    state.step=id;
    const modal=document.getElementById('cpDonationModal');
    if(modal)modal.setAttribute('data-etapa',id);
    if((anterior==='step1')!==(id==='step1')){
      const box=modal&&modal.querySelector('.cp-modal-box');
      if(box){ box.style.animation='none'; void box.offsetWidth; box.style.animation=''; }
    }
    // O campo do nome já vem focado, como o `data-autofocus` do checkout do Caio.
    if(id==='step2')setTimeout(()=>{ const n=document.getElementById('donor-name'); if(n&&!n.disabled)n.focus(); },0);
  }
  function showThanks(cents) {
    document.querySelectorAll('#donation .js-pago-total').forEach(el=>{el.textContent=curtoBRL(cents);});
    show('stepThanks');
  }

  /* --- Doação única × mensal --- */
  // Quem pede o modo é o botão que abriu o modal (`freq` em cp:openDonation,
  // ver DoarButton em components/campanha/Botoes.jsx). Trocar de modo recomeça
  // o fluxo: a grade de valores, os campos e a rota da cobrança são outros.
  // `somente`: quem abriu foi um botão de doação mensal - a tela mostra só a
  // faixa "Doação Mensal", sem a aba da única (o `somenteMensal` do Caio).
  function syncAbas() {
    document.querySelectorAll('#donation .cpv-aba[data-freq]').forEach(b=>{
      b.setAttribute('aria-selected',String((b.dataset.freq==='mensal')===state.mensal));
    });
  }
  function setMode(mensal, somente) {
    mensal=!!mensal;
    const root=document.getElementById('donation');
    if(root){ root.classList.toggle('is-somente-mensal',!!somente&&mensal); root.classList.toggle('is-woovi',gatewayMensalId()==='woovi'); }
    if(state.mensal===mensal){ syncAbas(); return; }
    state.mensal=mensal;
    if(root){ root.classList.toggle('is-mensal',mensal); root.classList.toggle('is-woovi',gatewayMensalId()==='woovi'); }
    setErr('#donor-cep','#err-cep','');
    resetPix(); state.leadId=null; state.checkoutEventId=null;
    const amt=$('#donation-amount'); if(amt)amt.value='';
    setErr('#donation-amount','#err-amount',''); setErr('#donor-name','#err-name',''); setErr('#donor-cpf','#err-cpf','');
    const nEl=document.getElementById('donor-name'), aEl=document.getElementById('anon-toggle'), tEl=document.getElementById('tip-toggle');
    if(aEl)aEl.checked=false; if(tEl)tEl.checked=true;
    if(nEl){ if(nEl.value==='Anônimo')nEl.value=''; nEl.disabled=false; }
    syncAbas(); syncValor();
    show('step1');
  }
  // Na /mensal (SOMENTE_MENSAL) todo gatilho abre só a mensal, venha de onde vier.
  document.addEventListener('cp:openDonation',(e)=>{ const m=SOMENTE_MENSAL||!!(e&&e.detail&&e.detail.freq==='mensal'); setMode(m,m); });
  // Depois do script inteiro: setMode usa constantes declaradas mais abaixo.
  if(SOMENTE_MENSAL)setTimeout(()=>setMode(true,true),0);

  // As abas "Doação Única / Mensal": trocar de aba mantém o valor escrito no
  // campo, como no Caio - só a grade e o mínimo mudam.
  document.querySelectorAll('#donation .cpv-aba[data-freq]').forEach(b=>{
    b.addEventListener('click',()=>{
      const m=b.dataset.freq==='mensal'; if(state.mensal===m)return;
      if(SOMENTE_MENSAL&&!m)return;
      const amt=$('#donation-amount'), v=amt?amt.value:'';
      setMode(m,false);
      if(amt)amt.value=v;
      syncValor();
    });
  });

  document.querySelectorAll('.back-arrow').forEach(b=>{
    b.addEventListener('click',()=>{
      const w=b.dataset.back;
      if(w==='1') show('step1');
      else if(w==='2'){ show('step2'); updateSummary(); resetPix(); }
    });
  });

  /* --- Donation summary --- */
  function updateSummary() {
    const el=document.getElementById('donationSummaryValue'); if(!el)return;
    el.textContent=displayBRL(buildPayload().amount_cents);
  }
  const tipEl=document.getElementById('tip-toggle'); if(tipEl)tipEl.addEventListener('change',updateSummary);

  /* --- Phone mask (o maskPhoneBR do Caio) --- */
  const phoneInp=document.getElementById('donor-phone');
  if(phoneInp){
    phoneInp.addEventListener('input',function(e){
      const d=e.target.value.replace(/\D/g,'').slice(0,11);
      let v=d;
      if(d.length>10)     v=`(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;
      else if(d.length>6) v=`(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
      else if(d.length>2) v=`(${d.slice(0,2)}) ${d.slice(2)}`;
      e.target.value=v;
      setErr('#donor-phone','#err-phone','');
    });
  }
  // WhatsApp é opcional: vazio vale; preenchido, DDD + 8 ou 9 dígitos.
  function isValidPhone(v) { const n=String(v||'').replace(/\D/g,'').length; return n===0||n===10||n===11; }

  // Enter num campo da etapa de dados gera o Pix, como num formulário.
  document.querySelectorAll('#step2 input').forEach(inp=>{
    inp.addEventListener('keydown',(e)=>{ if(e.key==='Enter'){ e.preventDefault(); document.getElementById('donationPix')?.click(); } });
  });

  /* --- CPF mask (doação mensal) --- */
  const cpfInp=document.getElementById('donor-cpf');
  if(cpfInp){
    cpfInp.addEventListener('input',(e)=>{ e.target.value=maskCpf(e.target.value); setErr('#donor-cpf','#err-cpf',''); });
  }
  const cepInp=document.getElementById('donor-cep');
  if(cepInp){
    cepInp.addEventListener('input',(e)=>{
      const d=e.target.value.replace(/\D+/g,'').slice(0,8);
      e.target.value=d.length>5?d.slice(0,5)+'-'+d.slice(5):d;
      setErr('#donor-cep','#err-cep','');
    });
  }

  /* --- Anon toggle --- */
  const anonEl=document.getElementById('anon-toggle');
  const nameEl=document.getElementById('donor-name');
  if(anonEl&&nameEl){
    anonEl.addEventListener('change',()=>{
      if(anonEl.checked){nameEl.value='Anônimo';nameEl.disabled=true;setErr('#donor-name','#err-name','');}
      else{if(nameEl.value==='Anônimo')nameEl.value='';nameEl.disabled=false;nameEl.focus();}
    });
    nameEl.addEventListener('input',()=>setErr('#donor-name','#err-name',''));
  }

  /* --- Amount input ---
     Como no Caio: o campo é o valor. Clicar num cartão escreve no campo,
     digitar no campo acende o cartão de mesmo valor, e o "Continuar" só fica
     ativo com algum valor escrito. O mínimo aparece ao sair do campo ou ao
     tentar seguir - não a cada tecla. */
  const amtInp=$('#donation-amount');
  const goStep2=document.getElementById('btn-go-step2');
  function syncValor() {
    const c=toCents(amtInp?amtInp.value:'');
    document.querySelectorAll('.amount-options button').forEach(b=>{
      b.classList.toggle('active',c>0&&Math.round(Number(b.dataset.amount||'0')*100)===c);
    });
    if(goStep2)goStep2.disabled=c<=0;
  }
  if(amtInp){
    amtInp.addEventListener('input',(e)=>{
      const el=e.target; const before=el.value; const caret=el.selectionStart;
      const fmt=fmtBRL(before).slice(0,12); const diff=fmt.length-before.length;
      el.value=fmt; try{el.setSelectionRange(caret+diff,caret+diff);}catch(_){}
      setErr('#donation-amount','#err-amount','');
      syncValor();
    });
    amtInp.addEventListener('blur',(e)=>{
      const c=toCents(e.target.value);
      if(c>0&&c<MIN_CENTS)setErr('#donation-amount','#err-amount',minMsg());
    });
  }

  document.querySelectorAll('.amount-options button').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const v=Number(btn.dataset.amount||'0');
      if(amtInp)amtInp.value=fmtBRL(String(v));
      setErr('#donation-amount','#err-amount','');
      syncValor();
    });
  });

  if(goStep2){
    goStep2.addEventListener('click',()=>{
      const c=toCents(amtInp?amtInp.value:'');
      if(c<=0)return;
      if(c<MIN_CENTS){setErr('#donation-amount','#err-amount',minMsg());return;}
      if(c>MAX_CENTS){setErr('#donation-amount','#err-amount',MAX_MSG);return;}
      show('step2'); updateSummary();
    });
  }
  syncValor();

  /* --- Pix QR Code UI --- */
  /* Falha na cobrança: o motivo, "tentar de novo" e a chave Pix fixa no lugar
     dos cartões do QR (#pixErroBox em Section13.jsx). Antes o título continuava
     "Pix gerado com sucesso!" e o erro aparecia pequeno embaixo do QR vazio. */
  function showChargeError(msg) {
    const step=document.getElementById('stepPix'), box=document.getElementById('pixErroMsg');
    setPixLoad(false,'');
    if(box)box.textContent=msg;
    if(step){step.classList.remove('is-gerando');step.classList.add('is-erro');}
    setPixTitle('Algo deu errado');
  }
  function setPixTitle(txt) { const t=document.getElementById('pixTitleText'); if(t)t.textContent=txt; }

  /* O rótulo do "Copiar código Pix" mora num span: o botão também leva os
     ícones de copiar e de copiado (Section13.jsx). */
  function setCopyLabel(txt) { const l=document.querySelector('#copyPixCodeBtn .ck-copiar__rotulo'); if(l)l.textContent=txt; }

  /* Valor doado, taxa e total no topo da etapa do Pix (o ResumoValores do Caio):
     sem taxa é uma linha só. */
  function fillResumo(p) {
    const r=document.getElementById('pixResumo'); if(!r)return;
    const set=(id,v)=>{ const el=document.getElementById(id); if(el)el.textContent=v; };
    set('pixResumoDoado',curtoBRL(p.donation_cents)); set('pixResumoTaxa',curtoBRL(p.tip_cents)); set('pixResumoTotal',curtoBRL(p.amount_cents));
    r.classList.toggle('tem-taxa',(p.tip_cents||0)>0);
    const ex=document.getElementById('pixTaxaExplica'), aj=document.getElementById('pixTaxaAjuda');
    if(ex)ex.classList.add('hidden'); if(aj)aj.setAttribute('aria-expanded','false');
  }
  const taxaAjuda=document.getElementById('pixTaxaAjuda');
  if(taxaAjuda){
    taxaAjuda.addEventListener('click',()=>{
      const ex=document.getElementById('pixTaxaExplica'); if(!ex)return;
      const abrir=ex.classList.contains('hidden');
      ex.classList.toggle('hidden',!abrir); taxaAjuda.setAttribute('aria-expanded',String(abrir));
    });
  }

  function ensureQrLib() {
    return new Promise((resolve,reject)=>{
      if(window.QRCode)return resolve();
      if(!document.querySelector('script[data-pix-qrlib]')){
        const s=document.createElement('script'); s.src=QR_LIB_SRC; s.async=true; s.setAttribute('data-pix-qrlib','1'); document.head.appendChild(s);
      }
      const t=Date.now();
      (function tick(){if(window.QRCode)return resolve(); if(Date.now()-t>8000)return reject(new Error('qr lib timeout')); setTimeout(tick,60);})();
    });
  }

  function renderQr(text, imgEl, reqId) {
    ensureQrLib().then(()=>{
      if(state.__chargeReqId!==reqId)return;
      const h=document.createElement('div'); h.style.display='none'; document.body.appendChild(h);
      try{new window.QRCode(h,{text,width:200,height:200,correctLevel:window.QRCode.CorrectLevel.M});}
      catch(_){try{document.body.removeChild(h);}catch(_e){} setPixLoad(false,'Não foi possível gerar o QR Code.');return;}
      const t=Date.now();
      (function grab(){
        if(state.__chargeReqId!==reqId){try{document.body.removeChild(h);}catch(_e){}return;}
        const cv=h.querySelector('canvas'), im=h.querySelector('img');
        let url=null;
        if(cv){try{url=cv.toDataURL('image/png');}catch(_e){}}
        if(!url&&im&&im.src)url=im.src;
        if(url){
          try{document.body.removeChild(h);}catch(_e){}
          imgEl.onload=()=>{if(state.__chargeReqId!==reqId)return;setPixLoad(false,'');imgEl.classList.remove('hidden');};
          imgEl.onerror=()=>{if(state.__chargeReqId!==reqId)return;setPixLoad(false,'Não foi possível exibir o QR Code.');imgEl.classList.add('hidden');};
          imgEl.src=url; return;
        }
        if(Date.now()-t>5000){try{document.body.removeChild(h);}catch(_e){}setPixLoad(false,'Não foi possível gerar o QR Code.');return;}
        setTimeout(grab,40);
      })();
    }).catch(()=>{ if(state.__chargeReqId!==reqId)return; setPixLoad(false,'Não foi possível carregar o gerador de QR Code.'); });
  }

  function resetPix() {
    const qr=document.getElementById('pixQRCodeImage'), txt=document.getElementById('pixCopyCode'),
          fb=document.getElementById('copyPixFeedback'), st=document.getElementById('pixStatusMsg'),
          loader=document.getElementById('pixQrLoader'), copyBtn=document.getElementById('copyPixCodeBtn'),
          preview=document.getElementById('pixCodePreview');
    if(qr){qr.src='';qr.classList.add('hidden');}
    if(loader)loader.classList.add('hidden');
    if(txt)txt.value='';
    if(fb){fb.textContent='';fb.classList.add('hidden');}
    if(st)st.textContent='';
    if(preview){preview.textContent='';preview.removeAttribute('title');}
    if(copyBtn){copyBtn.disabled=true;copyBtn.classList.remove('is-copiado');}
    setCopyLabel('Copiar código Pix');
    state.chargeData=null; state.pixHasCopied=false; state.pixCopiedAt=null; state.statusCheckReference='';
    const step=document.getElementById('stepPix'); if(step)step.classList.remove('is-erro','is-gerando');
    stopPoll();
  }

  function setPixLoad(loading, msg) {
    const loader=document.getElementById('pixQrLoader'), qr=document.getElementById('pixQRCodeImage'), st=document.getElementById('pixStatusMsg');
    if(st)st.textContent=msg||'';
    if(loading){if(loader)loader.classList.remove('hidden');if(qr){qr.src='';qr.classList.add('hidden');}}
    else{if(loader)loader.classList.add('hidden');}
  }

  function stopPoll() {
    if(state.__pollTimer){clearTimeout(state.__pollTimer);state.__pollTimer=null;}
    if(state.__pollTimeout){clearTimeout(state.__pollTimeout);state.__pollTimeout=null;}
    // Avulso pelo package: cancela a cobrança/acompanhamento em andamento.
    if(state.__abort){try{state.__abort.abort();}catch(_){} state.__abort=null;}
  }

  /* --- InitiateCheckout antes da cobrança --- */
  // O 17-inline.js guarda em window.__icNestPending a gravação do
  // InitiateCheckout de cada lead. Com teto: o QR não fica preso nela.
  async function waitInitiateCheckout(lead) {
    const p=window.__icNestPending&&window.__icNestPending[lead]; if(!p)return;
    try{ await Promise.race([p,new Promise(r=>setTimeout(r,REC_IC_WAIT_MS))]); }catch(_){}
  }

  /* --- Pix pelo package (@lscodesector/lusa-gateway) ---
     O package cobra e acompanha o pagamento. A configuração (URLs, contas,
     ordem) mora em lib/payments/gateway.js; a ponte, em lib/payments/ponte.js,
     instalada pelo LegacyScripts antes deste script.
     - Avulso: failover só em recusa definitiva (`ambiguous:false`), com o MESMO
       lead_id; 409, 429, 5xx e rede não trocam de gateway.
     - Mensal (Pix Automático): o gateway da mensal no painel (InfoPago ou
       Woovi), sem failover (trocar criaria um 2º mandato). No InfoPago o
       package amarra o mandato ao lead (bind, com novas tentativas): sem ele o
       2º mês nunca é cobrado. O CPF vai só na cobrança, nunca nos eventos. */
  function esperarPonteLusa() {
    if(window.lusaGateway)return Promise.resolve(window.lusaGateway);
    return new Promise(r=>window.addEventListener('lusa:pronto',()=>r(window.lusaGateway),{once:true}));
  }
  function fraseDoErro(erro) {
    let msg;
    switch(erro&&erro.tipo){
      // A Lusa limita cobranças por hora por IP; em rede de celular muita gente sai pelo mesmo IP.
      case 'limite_tentativas': msg='Muitas tentativas de gerar Pix nesta conexão em pouco tempo. Aguarde alguns minutos e tente de novo, ou doe agora pela chave Pix abaixo.'; break;
      case 'rede': msg='Falha na conexão. Confira a internet e tente de novo, ou doe pela chave Pix abaixo.'; break;
      default: msg='O sistema de pagamento não respondeu como esperado. Tente de novo ou doe pela chave Pix abaixo.';
    }
    // Em localhost mostra o tipo e o motivo, para diagnosticar teste. Doador nunca vê isto.
    if(EM_LOCALHOST&&erro)msg+=' [teste: '+erro.tipo+(erro.detalhe?' / '+erro.detalhe:'')+(erro.mensagemLusa?' / '+erro.mensagemLusa:'')+']';
    return msg;
  }
  async function criarPeloPackage(base, reqId, mensal) {
    const qrImg=document.getElementById('pixQRCodeImage');
    const txtArea=document.getElementById('pixCopyCode');
    const copyBtn=document.getElementById('copyPixCodeBtn');
    const stepPix=document.getElementById('stepPix');
    const controle=new AbortController(); state.__abort=controle;
    const falhaRede='Falha na conexão. Confira a internet e tente de novo, ou doe pela chave Pix abaixo.';
    try{
      const ponte=await esperarPonteLusa();
      // ⚠️ ORDEM: o InitiateCheckout chega ao painel antes da cobrança. Na mensal,
      // sem o lead no painel o bind falha e o 2º mês nunca é cobrado; no avulso,
      // um IC que chega depois regrava o gateway do lead e desfaz o failover.
      await waitInitiateCheckout(base.lead_id);
      if(state.__chargeReqId!==reqId)return;
      let pix;
      try{
        pix=mensal
          ? await ponte.lusa.criarPixMensal({
              valorCentavos:base.amount_cents||0, leadId:base.lead_id,
              nome:base.name||'', telefone:base.phone||'', email:base.email||'',
              cpf:getCpf(), cep:getCep(), numero:getNumero()
            },{signal:controle.signal})
          : await ponte.lusa.criarPix({
              valorCentavos:base.amount_cents||0, leadId:base.lead_id,
              nome:base.name||'', telefone:base.phone||'', email:base.email||'',
              anonimo:isAnon()
            },{signal:controle.signal});
      }catch(erro){
        if(state.__chargeReqId!==reqId)return;
        const ehLusa=ponte.ehErroLusa(erro);
        if(ehLusa&&erro.tipo==='cancelado')return;
        if(!ehLusa)console.error(erro); else console.warn('[lusa-gateway]',erro.tipo,erro.status||'',erro.detalhe||'');
        showChargeError(ehLusa?fraseDoErro(erro):falhaRede);
        return;
      }
      if(state.__chargeReqId!==reqId)return;
      // Quem de fato cobrou (pode não ser o do painel, se houve failover) vira o
      // gateway da página: é o rótulo que os eventos levam.
      if(mensal)paymentGatewayMensal=pix.gateway==='woovi'?'woovi':'infopago';
      else if(Object.prototype.hasOwnProperty.call(GATEWAYS,pix.gateway))paymentGateway=pix.gateway;
      const txid=ponte.txidDoLead(base.lead_id);
      state.chargeData={txid:txid, charge_id:txid, value_cents:base.amount_cents||0, gateway:pix.gateway};
      if(stepPix)stepPix.classList.remove('is-gerando');
      setPixTitle('Pix gerado com sucesso!');
      // Validade pelo que o package diz (1 h no iPag, 24 h nos outros).
      const validade=document.getElementById('pixValidade');
      if(validade){
        const h=pix.expiraEm?Math.round((Date.parse(pix.expiraEm)-Date.now())/3600000):24;
        validade.textContent=(Number.isFinite(h)&&h>=1?h:1)+'h';
      }
      const txt=pix.codigo||null, img=pix.imagem||null;
      if(txt&&txtArea)txtArea.value=txt;
      if(txt&&copyBtn){copyBtn.disabled=false;setCopyLabel('Copiar código Pix');}
      const prev=document.getElementById('pixCodePreview'); if(txt&&prev){prev.textContent=txt;prev.setAttribute('title',txt);}
      if(img&&qrImg){
        qrImg.onload=()=>{if(state.__chargeReqId!==reqId)return;setPixLoad(false,'');qrImg.classList.remove('hidden');};
        qrImg.onerror=()=>{if(state.__chargeReqId!==reqId)return;setPixLoad(false,'Não foi possível carregar o QR Code.');qrImg.classList.add('hidden');};
        qrImg.src=img;
      } else if(txt&&qrImg){renderQr(txt,qrImg,reqId);}
      else{setPixLoad(false,'QR Code não retornou do servidor. Tente novamente.');}
      state.statusCheckReference=txid;
      fire('pixCopy:released',{action:'onz_charge_created',charge_id:txid,status_check_reference:txid});
      // O package consulta o status por 15 min; nunca rejeita.
      const fim=pix.pago?{pago:true}:await ponte.lusa.acompanharPagamento(pix.consulta,{signal:controle.signal});
      if(state.__chargeReqId!==reqId||!fim.pago)return;
      fire('pixCopy:paid',{action:'onz_charge_paid',charge_id:txid,status_check_reference:txid});
      showThanks(base.amount_cents||0);
      // Única: depois de um respiro na confirmação, a /obrigado (como o
      // doe.caioprotetor.org), que pede a doação mensal. A mensal termina aqui.
      if(!mensal)setTimeout(()=>{ window.location.href='/obrigado/'; },OBRIGADO_DELAY_MS);
    }catch(e){
      if(state.__chargeReqId!==reqId)return;
      console.error(e); showChargeError(falhaRede);
    }finally{
      if(state.__abort===controle)state.__abort=null;
    }
  }

  /* --- Submit charge --- */
  async function createCharge() {
    resetPix(); show('stepPix');
    const stepPix=document.getElementById('stepPix');
    // Até a cobrança voltar, a etapa mostra só a espera (o StepGerando do Caio).
    if(stepPix)stepPix.classList.add('is-gerando');
    const base=buildPayload();
    fillResumo(base);
    setPixLoad(true,'');
    setPixTitle('Gerando seu Pix');
    const reqId=Date.now(); state.__chargeReqId=reqId;
    if(state.mensal)fillMensalTexts(base.amount_cents||0);
    await criarPeloPackage(base,reqId,state.mensal);
  }

  /* --- Erro na cobrança: tentar de novo / copiar a chave fixa --- */
  const retryBtn=document.getElementById('pixErroRetry');
  if(retryBtn)retryBtn.addEventListener('click',()=>{createCharge();});
  const keyBtn=document.getElementById('pixErroCopy');
  if(keyBtn){
    keyBtn.addEventListener('click',async()=>{
      const key=(document.getElementById('pixErroKey')?.textContent||'').trim(); if(!key)return;
      try{
        await navigator.clipboard.writeText(key);
        keyBtn.textContent='Chave copiada! Cole no app do seu banco';
        // Mesmo evento dos botões "Copiar chave Pix" da página (InitiateCheckout no pixel).
        document.dispatchEvent(new CustomEvent('pixCopy:released',{detail:{amount_cents:0,pix_key:key,charge_id:null}}));
      }catch(_){keyBtn.textContent='Selecione a chave acima e copie';}
      setTimeout(()=>{keyBtn.textContent='Copiar chave Pix';},3500);
    });
  }

  /* --- Botão PIX --- */
  document.querySelectorAll('.btn-doar').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      if(btn.id!=='donationPix')return;
      // Os textos de erro são os do checkout do Caio.
      if(state.mensal){
        // Mensal: nome e CPF obrigatórios - o banco exige devedor identificado.
        if(!getName()){setErr('#donor-name','#err-name','Diga como podemos te chamar - o seu banco pede o nome para autorizar a doação mensal.');document.getElementById('donor-name')?.focus();return;}
      } else if(!getName()&&!isAnon()){setErr('#donor-name','#err-name','Diga como podemos te chamar - ou marque “Quero doar anonimamente”.');document.getElementById('donor-name')?.focus();return;}
      if(!isValidPhone(getPhone())){setErr('#donor-phone','#err-phone','Confira o número: faltam dígitos.');document.getElementById('donor-phone')?.focus();return;}
      if(state.mensal&&!isValidCpf(getCpf())){setErr('#donor-cpf','#err-cpf','Confira o CPF: os dígitos não conferem.');document.getElementById('donor-cpf')?.focus();return;}
      if(mensalViaWoovi()&&getCep().length!==8){setErr('#donor-cep','#err-cep','Confira o CEP: faltam dígitos.');document.getElementById('donor-cep')?.focus();return;}
      const lid=genLead(); state.leadId=lid; saveLead(lid);
      state.checkoutEventId=buildCheckoutEventId(lid); persistEventId(state.checkoutEventId);
      state.pixReleasedAt=Date.now();
      syncPixelFormState();
      fire('codex:fake-donate-click',{event_name:'InitiateCheckout',action:'method_selected',event_id:state.checkoutEventId,checkout_event_id:state.checkoutEventId});
      await createCharge();
    });
  });

  /* --- Copiar código --- */
  const copyBtn=document.getElementById('copyPixCodeBtn');
  if(copyBtn){
    copyBtn.addEventListener('click',async()=>{
      const txtArea=document.getElementById('pixCopyCode');
      if(!txtArea||!txtArea.value)return;
      let copiou=false;
      try{
        if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(txtArea.value);copiou=true;}
      }catch(_){}
      if(!copiou){
        // Sem a API (http, navegador antigo): o caminho do execCommand, como no Caio.
        const t=document.createElement('textarea'); t.value=txtArea.value; t.setAttribute('readonly','');
        t.style.cssText='position:fixed;top:0;opacity:0'; document.body.appendChild(t);
        t.select(); t.setSelectionRange(0,t.value.length);
        try{copiou=document.execCommand('copy');}catch(_){}
        t.remove();
      }
      if(!copiou){setCopyLabel('Selecione e copie o código');return;}
      state.pixHasCopied=true; state.pixCopiedAt=Date.now();
      // "Código copiado!" no próprio botão, e volta ao normal em 3 s.
      copyBtn.classList.add('is-copiado'); setCopyLabel('Código copiado!');
      clearTimeout(copyBtn.__volta);
      copyBtn.__volta=setTimeout(()=>{copyBtn.classList.remove('is-copiado');setCopyLabel('Copiar código Pix');},3000);
      fire('pixCopy:copied',{action:'onz_qr_code_copied',charge_id:state.chargeData?.charge_id||null});
    });
  }

  /* --- Caixa pix copia e cola --- */
  const pixBox=document.getElementById('pixCopiaBox');
  if(pixBox&&copyBtn){
    const doCopy=()=>{if(!copyBtn.disabled)copyBtn.click();};
    pixBox.addEventListener('click',doCopy);
    pixBox.addEventListener('keydown',(e)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();doCopy();}});
  }

  /* --- Nova doação --- */
  const btnNew=document.getElementById('btn-new-donation');
  if(btnNew){
    btnNew.addEventListener('click',()=>{
      resetPix(); state.leadId=null; state.checkoutEventId=null;
      try{localStorage.removeItem(LEAD_ID_KEY);localStorage.removeItem(CHECKOUT_EVENT_ID_KEY);}catch(_){}
      if(amtInp)amtInp.value='';
      document.querySelectorAll('.amount-options button').forEach(b=>b.classList.remove('active'));
      setErr('#donation-amount','#err-amount','');
      const nEl=document.getElementById('donor-name'), phEl=document.getElementById('donor-phone'),
            aEl=document.getElementById('anon-toggle'), tEl=document.getElementById('tip-toggle');
      if(nEl){nEl.value='';nEl.disabled=false;} if(phEl)phEl.value='';
      if(aEl)aEl.checked=false; if(tEl)tEl.checked=true;
      if(cpfInp)cpfInp.value='';
      setErr('#donor-name','#err-name',''); setErr('#donor-cpf','#err-cpf',''); setErr('#donor-phone','#err-phone','');
      syncValor();
      show('step1');
    });
  }

  window.getPixCopyPayload=buildPayload;
})();
