(function(){
  var items = Array.from(document.querySelectorAll("#faq .ln-faq-item"));
  var DURATION = 300;

  function Accordion(el){
    this.el = el;
    this.summary = el.querySelector("summary");
    this.content = el.querySelector(".ln-faq-answer");
    this.animation = null;
    this.isClosing = false;
    this.isExpanding = false;
    this.summary.addEventListener("click", this.onClick.bind(this));
  }

  Accordion.prototype.onClick = function(e){
    e.preventDefault();
    this.el.style.overflow = "hidden";
    if (this.isClosing || !this.el.open) {
      this.open();
    } else if (this.isExpanding || this.el.open) {
      this.shrink();
    }
  };

  Accordion.prototype.open = function(){
    this.el.style.height = this.el.offsetHeight + "px";
    this.el.open = true;
    var self = this;
    window.requestAnimationFrame(function(){ self.expand(); });

    setTimeout(function(){
      items.forEach(function(other){
        if (other !== self.el && other.open && other.__accordion) {
          other.__accordion.shrink();
        }
      });
    }, 0);
  };

  Accordion.prototype.expand = function(){
    this.isExpanding = true;
    var startHeight = this.el.offsetHeight + "px";
    var endHeight = (this.summary.offsetHeight + this.content.offsetHeight) + "px";
    if (this.animation) this.animation.cancel();
    this.animation = this.el.animate(
      { height: [startHeight, endHeight] },
      { duration: DURATION, easing: "ease-out" }
    );
    var self = this;
    this.animation.onfinish = function(){ self.onAnimationFinish(true); };
    this.animation.oncancel = function(){ self.isExpanding = false; };
  };

  Accordion.prototype.shrink = function(){
    this.el.style.overflow = "hidden";
    this.isClosing = true;
    var startHeight = this.el.offsetHeight + "px";
    var endHeight = this.summary.offsetHeight + "px";
    if (this.animation) this.animation.cancel();
    this.animation = this.el.animate(
      { height: [startHeight, endHeight] },
      { duration: DURATION, easing: "ease-out" }
    );
    var self = this;
    this.animation.onfinish = function(){ self.onAnimationFinish(false); };
    this.animation.oncancel = function(){ self.isClosing = false; };
  };

  Accordion.prototype.onAnimationFinish = function(open){
    this.el.open = open;
    this.animation = null;
    this.isClosing = false;
    this.isExpanding = false;
    this.el.style.height = "";
    this.el.style.overflow = "";
  };

  items.forEach(function(item){
    item.__accordion = new Accordion(item);
  });
})();
