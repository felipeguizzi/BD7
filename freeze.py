#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Congela o site como HTML estático, sem hidratação do Next.js.

- A home usa o DOM já renderizado capturado do site original.
- As demais páginas usam o HTML gerado pelo mirror.py.
- Todos os scripts de runtime/analytics são removidos; sobram apenas os
  scripts próprios do site (menu, modal, Pix).
"""
import html as html_lib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
CAPTURED = ROOT / "captured_home.html"

raw_map = json.loads((ROOT / "raw_map.json").read_text(encoding="utf-8"))
ordered = sorted(raw_map, key=len, reverse=True)
URL_RE = re.compile("|".join(re.escape(raw) for raw in ordered)) if ordered else None

SCRIPT_RE = re.compile(r"<script\b[^>]*>.*?</script>", re.S | re.I)
KEEP_SCRIPT_MARKERS = (
    'data-legacy-inline=""',
    "window.__LJ_GOOGLE__",
)
FLIGHT_RE = re.compile(
    r"<script\b[^>]*>(?:(?!</script>).)*?__next_f(?:(?!</script>).)*?</script>", re.S)

PRECONNECT_RE = re.compile(
    r'<link\b[^>]*\brel="(?:preconnect|dns-prefetch)"[^>]*>', re.I)
SCRIPT_PRELOAD_RE = re.compile(
    r'<link\b[^>]*\brel="preload"[^>]*\bas="script"[^>]*>', re.I)
LOADING_ATTR_RE = re.compile(r'\sdata-cp-carregando="[^"]*"')
REVEAL_CLASS_RE = re.compile(r'\bclass="([^"]*\breveal\b[^"]*)"')
PHOTOS_RE = re.compile(r'"photos":\[(.*?)\],"label"', re.S)
SLIDES_OPEN_RE = re.compile(
    r'(<div\b[^>]*\bclass="[^"]*\bcj-slides\b[^"]*"[^>]*>)', re.I)
SLIDE_IMG_RE = re.compile(
    r'<img\b[^>]*\bclass="[^"]*\bcj-slide\b[^"]*"[^>]*>', re.I)
FUNDO_RE = re.compile(
    r'(<div\b[^>]*\bclass="[^"]*\bcj-doar-fundo\b[^"]*"[^>]*>)'
    r'(\s*<img\b[^>]*>)', re.I)

PLAYER_RE = re.compile(r"<vturb-smartplayer\b.*?</vturb-smartplayer>", re.S | re.I)
VIDEO = (
    '<video class="cj-video-local" controls playsinline preload="metadata" '
    'poster="/_ext/larjoanadarc.org/wp-content/uploads/2026/07/video-poster.webp">'
    '<source src="/assets/video/hero.mp4" type="video/mp4">'
    "Seu navegador nao suporta video HTML5.</video>"
)
CSS = (
    "<style>.cj-hero-video video{display:block;width:100%;aspect-ratio:640/500;"
    "object-fit:cover;background:#000;border-radius:8px;}</style>"
)

CARROSSEL_SCRIPT = """<script id="ljCarrossel" data-legacy-inline="">
(function(){
  function init(s){
    var slides=[].slice.call(s.querySelectorAll('img.cj-slide'));
    var dots=[].slice.call(s.querySelectorAll('.cj-slide-pontos button'));
    if(!slides.length) return;
    var i=0;
    function show(n){
      i=(n+slides.length)%slides.length;
      slides.forEach(function(el,k){
        el.classList.toggle('is-atual',k===i);
        el.setAttribute('aria-hidden',k===i?'false':'true');
      });
      dots.forEach(function(d,k){
        d.setAttribute('aria-current',k===i?'true':'false');
        if(d.firstElementChild) d.firstElementChild.classList.toggle('is-ativo',k===i);
      });
    }
    var prev=s.querySelector('.is-prev'), next=s.querySelector('.is-next');
    if(prev) prev.addEventListener('click',function(){show(i-1)});
    if(next) next.addEventListener('click',function(){show(i+1)});
    dots.forEach(function(d,k){d.addEventListener('click',function(){show(k)})});
    show(0);
  }
  [].slice.call(document.querySelectorAll('.cj-slides')).forEach(init);
})();
</script>"""

META_PIXEL = """<script id="ljMetaPixel" data-legacy-inline="">
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '978982984961352');
fbq('track', 'PageView');
</script>
<noscript id="ljMetaPixelNoscript"><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=978982984961352&amp;ev=PageView&amp;noscript=1"></noscript>"""


def inject_meta_pixel(html):
    if 'id="ljMetaPixel"' in html:
        return html
    if "</body>" in html:
        return html.replace("</body>", META_PIXEL + "</body>", 1)
    return html + META_PIXEL


def mark_reveals(html):
    """Sem o runtime do Next.js, reveal nunca recebe data-visible="true".

    Marca todos os blocos como visíveis para que historia, custos, dividendas,
    passos, fotos e demais secoes aparecam no HTML estatico.
    """
    return REVEAL_CLASS_RE.sub(
        lambda m: 'class="%s" data-visible="true"' % m.group(1), html)


def load_photo_sets():
    """Lê os conjuntos de fotos injetados pelo React via Flight."""
    flight = SITE / "index.txt"
    if not flight.exists():
        return []
    text = flight.read_text(encoding="utf-8", errors="ignore")
    sets = []
    seen = set()
    for match in PHOTOS_RE.finditer(text):
        try:
            photos = json.loads("[" + match.group(1) + "]")
        except (ValueError, TypeError):
            continue
        if not isinstance(photos, list) or not photos:
            continue
        first = str(photos[0].get("src", ""))
        if not first or first in seen:
            continue
        seen.add(first)
        sets.append(photos)
    return sets


def photo_tags(photos):
    tags = []
    for index, photo in enumerate(photos):
        src = html_lib.escape(str(photo.get("src", "")), quote=True)
        alt = html_lib.escape(str(photo.get("alt", "")), quote=True)
        width = html_lib.escape(str(photo.get("width", "")), quote=True)
        height = html_lib.escape(str(photo.get("height", "")), quote=True)
        classes = "cj-slide is-atual" if index == 0 else "cj-slide"
        hidden = "" if index == 0 else ' aria-hidden="true"'
        loading = "eager" if index == 0 else "lazy"
        tags.append(
            '<img alt="%s" width="%s" height="%s" draggable="false"'
            ' decoding="async" loading="%s"%s class="%s" src="%s"'
            ' style="object-position: center 50%%;">'
            % (alt, width, height, loading, hidden, classes, src))
    return "".join(tags)


def restore_dynamic_images(html):
    """Reincorpora imagens que o React injetava só após a hidratação."""
    if not SLIDES_OPEN_RE.search(html):
        return re.sub(r'<script id="ljCarrossel".*?</script>', "", html,
                      flags=re.S)
    sets = load_photo_sets()
    if not sets:
        return html

    # O DOM capturado já trazia algumas fotos injetadas pelo React.
    # Remove para não duplicar as versões completas dos conjuntos.
    html = SLIDE_IMG_RE.sub("", html)

    fallback = max(sets, key=len)
    state = {"index": 0}

    def insert_photos(match):
        index = state["index"]
        state["index"] += 1
        photos = sets[index] if index < len(sets) else fallback
        return match.group(1) + photo_tags(photos)

    html = SLIDES_OPEN_RE.sub(insert_photos, html)

    fundo = html_lib.escape(str(fallback[0].get("src", "")), quote=True)
    html = FUNDO_RE.sub(
        lambda m: m.group(1) + '<img alt="" loading="eager" decoding="async" src="%s">' % fundo,
        html, count=1)

    if "</body>" in html and 'id="ljCarrossel"' not in html:
        html = html.replace("</body>", CARROSSEL_SCRIPT + "</body>", 1)
    return html


def clean_scripts(html):
    removed = []

    def repl(m):
        block = m.group(0)
        if any(mark in block for mark in KEEP_SCRIPT_MARKERS):
            return block
        removed.append(block[:120])
        return ""

    html = FLIGHT_RE.sub("", html)
    return SCRIPT_RE.sub(repl, html), removed


def freeze(html):
    html, removed = clean_scripts(html)
    if URL_RE:
        html = URL_RE.sub(lambda m: raw_map[m.group(0)], html)
    html, players = PLAYER_RE.subn(VIDEO, html)
    html = PRECONNECT_RE.sub("", html)
    html = SCRIPT_PRELOAD_RE.sub("", html)
    html = LOADING_ATTR_RE.sub("", html, count=1)
    html = html.replace('loading="lazy"', 'loading="eager"')
    if players and "</head>" in html:
        html = html.replace("</head>", CSS + "</head>", 1)
    # Remove atributo de foco do Next.js (se houver)
    html = html.replace(' data-nextjs-scroll-focus-boundary=""', "")
    html = mark_reveals(html)
    html = restore_dynamic_images(html)
    html = inject_meta_pixel(html)
    return html, removed, players


def main():
    if not CAPTURED.exists():
        raise SystemExit("DOM capturado não encontrado: %s" % CAPTURED)

    targets = []
    home = CAPTURED.read_text(encoding="utf-8")
    targets.append(("index.html", home))

    for path in sorted(SITE.rglob("index.html")):
        rel = path.relative_to(SITE).as_posix()
        if rel == "index.html":
            continue
        targets.append((rel, path.read_text(encoding="utf-8")))

    total_removed = 0
    total_players = 0
    for rel, html in targets:
        new_html, removed, players = freeze(html)
        dest = SITE / rel
        dest.write_text(new_html, encoding="utf-8")
        total_removed += len(removed)
        total_players += players
        print("%-34s %7d -> %7d bytes | scripts -%d | player %d"
              % (rel, len(html.encode("utf-8")), len(new_html.encode("utf-8")),
                 len(removed), players))

    print("\nCONCLUIDO")
    print("  paginas:", len(targets))
    print("  scripts removidos:", total_removed)
    print("  players substituidos:", total_players)


if __name__ == "__main__":
    main()
