(function(){
  function hideRecaptcha(){var b=document.querySelector('.grecaptcha-badge');if(b){b.style.setProperty('display','none','important');b.style.setProperty('opacity','0','important');b.style.setProperty('visibility','hidden','important');b.style.setProperty('pointer-events','none','important');}}
  document.addEventListener('DOMContentLoaded',function(){hideRecaptcha();new MutationObserver(hideRecaptcha).observe(document.body,{childList:true,subtree:true});});
  hideRecaptcha();
})();
