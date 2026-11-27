#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Espelhador completo de https://doar.larjoanadarc.org/
Baixa paginas, imagens, CSS, JS, fontes, scripts externos e o video HLS,
reescreve todos os URLs para caminhos locais e gera o site em ./site
"""
import html
import json
import re
import shutil
import subprocess
import sys
import time
from collections import deque
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit, urlunsplit

import requests
from bs4 import BeautifulSoup

BASE_HOST = "doar.larjoanadarc.org"
BASE = "https://" + BASE_HOST
ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"

SEEDS = [
    BASE + "/",
    BASE + "/politica-de-doacao/",
    BASE + "/politica-de-privacidade/",
    BASE + "/termos-de-uso/",
    "https://cdn.converteai.net/25b0cdcd-2b93-4910-aa45-91b9a6275957/"
    "6a597f3667ddcd4787500914/main.m3u8",
]

# Hosts externos cujos arquivos devem ser baixados. Links para redes sociais,
# Google Maps, WhatsApp e o site principal ficam como links externos.
ASSET_HOSTS = {
    "cdn.converteai.net",
    "scripts.converteai.net",
    "images.converteai.net",
    "static.cloudflareinsights.com",
    "track.lusapayments.com",
    "www.googletagmanager.com",
    "www.google-analytics.com",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
}

TEXT_EXT = {
    ".html", ".htm", ".css", ".js", ".mjs", ".json", ".m3u8",
    ".txt", ".xml", ".svg", ".webmanifest", ".map",
}

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")

session = requests.Session()
session.headers.update({
    "User-Agent": UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,"
              "image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
})

texts = {}          # caminho local -> conteudo textual
raw_map = {}        # string exata encontrada no texto -> caminho local
visited = set()     # URLs canon jah processadas
page_set = set()    # apenas paginas HTML
page_queue = deque()
asset_queue = deque()
errors = []


def log(msg):
    print(msg, flush=True)


def canonical(raw):
    """Converte uma string encontrada em texto numa URL absoluta canonica."""
    s = html.unescape(raw)
    s = s.replace("\\u0026", "&").replace("\\/", "/").replace("&amp;", "&")
    s = s.strip().rstrip("\\").rstrip("`,;")
    if s.startswith("//"):
        s = "https:" + s
    if s.startswith("http://") or s.startswith("https://"):
        return s
    if s.startswith("/"):
        return urljoin(BASE, s)
    return None


def is_page_url(parsed):
    path = unquote(parsed.path)
    if path in ("", "/"):
        return True
    suffix = Path(path).suffix.lower()
    if suffix:
        return False
    return not path.startswith("/_") and not path.startswith("/legacy")


ASSET_PREFIXES = ("/_next/", "/_ext/", "/legacy/", "/assets/",
                  "/icon", "/apple-icon", "/favicon")


def local_for(parsed):
    path = unquote(parsed.path)
    host = parsed.netloc.lower()
    if host == BASE_HOST:
        rel = path.lstrip("/")
    else:
        rel = "_external/" + host + "/" + path.lstrip("/")
    if not rel:
        rel = "index.html"
    if rel.endswith("/"):
        rel += "index.html"
    # pagina sem extensao: sempre vira pasta/index.html (evita conflito
    # entre um arquivo e uma pasta com o mesmo nome)
    if host == BASE_HOST and not Path(rel).suffix and not rel.startswith("_"):
        rel += "/index.html"
    # normaliza barras e remove caracteres invalidos no Windows
    rel = re.sub(r"/+", "/", rel)
    rel = re.sub(r'[<>:"|?*]', "_", rel)
    return rel


def local_for_page(parsed):
    return local_for(parsed)


def looks_like_asset(parsed, host):
    """Filtra strings de JS/CSS que nao sao arquivos reais."""
    path = unquote(parsed.path)
    if not path or path == "/":
        return False
    if Path(path).suffix:
        return True
    if host == BASE_HOST:
        return path.startswith(ASSET_PREFIXES)
    return path.startswith("/api/")


def register(raw, source=None, map_raw=True):
    """Registra um asset encontrado: cria mapeamento e cola na fila."""
    if not raw or len(raw) < 4 or len(raw) > 2000:
        return
    url = canonical(raw)
    if not url:
        return
    parsed = urlsplit(url)
    host = parsed.netloc.lower()
    if parsed.scheme not in ("http", "https"):
        return
    if "${" in url or "{" in parsed.path or url.rstrip().endswith("="):
        return  # template/variavel de JS
    if host != BASE_HOST and host not in ASSET_HOSTS:
        return  # link externo: nao baixar e nao reescrever
    if not looks_like_asset(parsed, host):
        return  # endpoint de analytics, fragmento de JS, etc.
    local = local_for(parsed)
    if map_raw:
        raw_map[raw] = "/" + local.lstrip("/")
    if url not in visited:
        asset_queue.append(url)


def register_page(raw):
    """Registra um link <a href> interno como pagina HTML."""
    if not raw or len(raw) < 4 or raw.startswith(("#", "mailto:", "tel:", "javascript:")):
        return
    url = canonical(raw)
    if not url:
        return
    parsed = urlsplit(url)
    if parsed.netloc.lower() != BASE_HOST:
        return
    path = unquote(parsed.path)
    if Path(path).suffix:
        register(raw)
        return
    if not path.endswith("/"):
        path += "/"
    page_url = urlunsplit(("https", BASE_HOST, path, parsed.query, ""))
    raw_map[raw] = "/" + local_for(urlsplit(page_url)).lstrip("/")
    if page_url not in visited:
        page_queue.append(page_url)


URL_PATTERNS = [
    re.compile(r'https?://[^\s"\'<>`\\)\}\]]+'),
    re.compile(r'(?<![A-Za-z0-9:])//[^\s"\'<>`\\)\}\]]+'),
    re.compile(r'url\(\s*(["\']?)([^"\')\s]+)\1\s*\)'),
    re.compile(r'\\?["\'](/[A-Za-z0-9_~!*\'().;:%?&/+=\-@]+)\\?["\']'),
]


def find_urls(text):
    found = []
    for idx, pat in enumerate(URL_PATTERNS):
        for m in pat.finditer(text):
            # url(...): grupo 2; "/path" entre aspas: grupo 1; demais: grupo 0
            value = m.group(2) if idx == 2 else (m.group(1) if idx == 3 else m.group(0))
            found.append(value)
    return list(dict.fromkeys(found))


def fetch(url):
    last = None
    for attempt in range(3):
        try:
            r = session.get(url, timeout=60, allow_redirects=True)
            if r.status_code == 200:
                return r
            last = "HTTP %s" % r.status_code
        except Exception as e:  # noqa: BLE001
            last = repr(e)
        time.sleep(1 + attempt)
    raise RuntimeError("%s (%s)" % (url, last))


def decode_text(resp):
    """O site responde sem charset na maioria dos assets; força UTF-8."""
    try:
        return resp.content.decode("utf-8")
    except UnicodeDecodeError:
        return resp.text


def looks_like_text(resp, local):
    ct = resp.headers.get("content-type", "").lower()
    return (Path(local).suffix.lower() in TEXT_EXT
            or "text/" in ct or "javascript" in ct or "json" in ct)


def save_binary(local, content):
    dest = SITE / local
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(content)


def process_page(url):
    parsed = urlsplit(url)
    local = local_for(parsed)
    r = fetch(url)
    text = decode_text(r)
    texts[local] = text
    page_set.add(url)
    soup = BeautifulSoup(text, "lxml")
    for a in soup.find_all("a", href=True):
        register_page(a["href"])
    for raw in find_urls(text):
        register(raw, local)


def process_asset(url):
    r = fetch(url)
    local = local_for(urlsplit(url))
    if local in texts or (SITE / local).exists():
        return
    if looks_like_text(r, local):
        text = decode_text(r)
        texts[local] = text
        if local.endswith(".m3u8"):
            # Linhas relativas ja estao corretas no espelho: apenas baixa.
            for line in text.splitlines():
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                child = urljoin(url, line)
                cp = urlsplit(child)
                allowed_hosts = {BASE_HOST} | ASSET_HOSTS
                if cp.netloc.lower() in allowed_hosts and child not in visited:
                    asset_queue.append(child)
        else:
            for raw in find_urls(text):
                register(raw, local)
    else:
        save_binary(local, r.content)


FLIGHT_PATTERN = re.compile(
    r'<script\b[^>]*>(?:(?!</script>).)*?__next_f(?:(?!</script>).)*?</script>', re.S)
flight_blocks = []
REWRITE_RE = None


def stash_flight():
    """Guarda os scripts RSC do Next.js intactos antes de reescrever URLs."""
    flight_blocks.clear()
    for local, text in list(texts.items()):
        if not local.endswith(".html"):
            continue
        def stash(m):
            flight_blocks.append(m.group(0))
            return "@@LJFLIGHT%d@@" % (len(flight_blocks) - 1)
        texts[local] = FLIGHT_PATTERN.sub(stash, text)


def restore_flight(patch=False):
    """Devolve os scripts RSC (opcionalmente trocando o player por vídeo)."""
    escaped = None
    if patch:
        replacement = ('<video class="cj-video-local" controls playsinline '
                       'preload="metadata" poster="/_ext/larjoanadarc.org/'
                       'wp-content/uploads/2026/07/video-poster.webp">'
                       '<source src="/assets/video/hero.mp4" type="video/mp4">'
                       'Seu navegador nao suporta video HTML5.</video>')
        escaped = (replacement.replace("\\", "\\\\").replace('"', '\\"')
                   .replace("<", "\\u003c").replace(">", "\\u003e"))
    for local, text in list(texts.items()):
        if not local.endswith(".html"):
            continue
        for i, block in enumerate(flight_blocks):
            if REWRITE_RE:
                block = REWRITE_RE.sub(lambda m: raw_map[m.group(0)], block)
            if escaped:
                block = re.sub(
                    r'\\u003cvturb-smartplayer\b.*?\\u003c/vturb-smartplayer\\u003e',
                    lambda m: escaped, block, flags=re.S)
            text = text.replace("@@LJFLIGHT%d@@" % i, block)
        texts[local] = text


def rewrite_texts():
    # Remove mapeamentos cujo arquivo nao foi baixado (404/403 etc.).
    for raw, target in list(raw_map.items()):
        rel = target.lstrip("/")
        if rel not in texts and not (SITE / rel).exists():
            del raw_map[raw]
    # una unica passada: alternancia ordenada da maior para a menor evita
    # substituir um caminho dentro de outro (antes acontecia com /politica...)
    ordered = sorted(raw_map, key=len, reverse=True)
    if not ordered:
        return
    global REWRITE_RE
    pattern = re.compile("|".join(re.escape(raw) for raw in ordered))
    REWRITE_RE = pattern
    for local, text in list(texts.items()):
        if local.endswith(".m3u8"):
            continue
        texts[local] = pattern.sub(lambda m: raw_map[m.group(0)], text)


def patch_video():
    poster = "/_ext/larjoanadarc.org/wp-content/uploads/2026/07/video-poster.webp"
    src = "/assets/video/hero.mp4"
    replacement = (
        '<video class="cj-video-local" controls playsinline preload="metadata" '
        'poster="%s"><source src="%s" type="video/mp4">'
        'Seu navegador nao suporta video HTML5.</video>' % (poster, src)
    )
    css = ('<style>.cj-hero-video video{display:block;width:100%;'
           'aspect-ratio:640/500;object-fit:cover;background:#000;'
           'border-radius:8px;}</style>')
    # Mesma substituicao dentro do payload RSC do Next.js (markup escapado),
    # para a hidratacao nao recriar o player externo.
    escaped = (replacement.replace("\\", "\\\\").replace('"', '\\"')
               .replace("<", "\\u003c").replace(">", "\\u003e"))
    count = 0
    for local, text in list(texts.items()):
        if not local.endswith(".html"):
            continue
        new, n = re.subn(r'<vturb-smartplayer\b.*?</vturb-smartplayer>',
                         replacement, text, flags=re.S)
        new, n2 = re.subn(r'\\u003cvturb-smartplayer\b.*?\\u003c/vturb-smartplayer\\u003e',
                          lambda m: escaped, new, flags=re.S)
        # Neutraliza o script que injetava player.js (ele nao tem mais elemento).
        new = re.sub(r's\.src\s*=\s*["\'][^"\']*player\.js["\']',
                     's.src = "data:text/javascript,;"', new)
        if n or n2:
            count += n + n2
            if "</head>" in new:
                new = new.replace("</head>", css + "</head>", 1)
            texts[local] = new
    return count


def strip_next_runtime():
    """Remove só o bootstrap/hidratação do Next.js.

    O HTML já chega pronto do servidor; os chunks de RSC tentam hidratar e
    quebram com as URLs reescritas, substituindo a página por uma tela de erro.
    Os scripts normais da página (menu, modal, Pix) continuam ativos.
    """
    count = 0
    chunk = re.compile(
        r'<script\b[^>]*\bsrc="[^"]*/_next/static/chunks/[^"]*"[^>]*>\s*</script>')
    flight = re.compile(
        r'<script\b[^>]*>(?:(?!</script>).)*?__next_f(?:(?!</script>).)*?</script>',
        re.S)
    for local, text in list(texts.items()):
        if not local.endswith(".html"):
            continue
        new, n1 = chunk.subn("", text)
        new, n2 = flight.subn("", new)
        if n1 or n2:
            count += n1 + n2
            texts[local] = new
    return count


def write_texts():
    for local, text in texts.items():
        dest = SITE / local
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(text.encode("utf-8"))


def convert_video():
    m3u8 = SITE / ("_external/cdn.converteai.net/"
                   "25b0cdcd-2b93-4910-aa45-91b9a6275957/"
                   "6a597f3667ddcd4787500914/main.m3u8")
    out = SITE / "assets/video/hero.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        candidates = list(Path.home().glob(
            "AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg*/ffmpeg-*/bin/ffmpeg.exe"))
        ffmpeg = str(candidates[0]) if candidates else None
    if not ffmpeg or not m3u8.exists():
        errors.append("ffmpeg ou playlist local nao encontrado; video nao convertido")
        return None
    cmd = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
           "-allowed_extensions", "ALL",
           "-i", str(m3u8), "-c", "copy",
           "-bsf:a", "aac_adtstoasc", "-movflags", "+faststart", str(out)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        errors.append("ffmpeg falhou: " + proc.stderr[-1000:])
        return None
    return out


def main():
    if SITE.exists():
        shutil.rmtree(SITE)
    SITE.mkdir(parents=True, exist_ok=True)
    log("[1/6] Coletando paginas e assets...")
    for seed in SEEDS:
        p = urlsplit(seed)
        (page_queue if p.netloc == BASE_HOST else asset_queue).append(seed)

    guard = 0
    while (page_queue or asset_queue) and guard < 4000:
        guard += 1
        if page_queue:
            url = page_queue.popleft()
            if url in visited:
                continue
            visited.add(url)
            try:
                process_page(url)
                log("  pagina: %s" % url)
            except Exception as e:  # noqa: BLE001
                errors.append(str(e))
                log("  ERRO pagina %s: %s" % (url, e))
        else:
            url = asset_queue.popleft()
            if url in visited:
                continue
            visited.add(url)
            try:
                process_asset(url)
                if guard % 20 == 0:
                    log("  assets processados: %d" % len(visited))
            except Exception as e:  # noqa: BLE001
                errors.append(str(e))
                log("  ERRO asset %s: %s" % (url, e))

    log("[2/6] Reescrevendo URLs...")
    stash_flight()
    rewrite_texts()

    log("[3/6] Substituindo player externo por video local...")
    players = 0  # patch_video()  # mantém o player original para não quebrar hidratação
    restore_flight(patch=False)
    runtimes = 0

    log("[4/6] Gravando arquivos...")
    write_texts()

    log("[5/6] Convertendo HLS para MP4...")
    video = convert_video()

    log("[6/6] Gerando relatorio...")
    files = [p for p in SITE.rglob("*") if p.is_file()]
    total = sum(p.stat().st_size for p in files)
    report = {
        "origin": BASE,
        "pages": sorted(page_set),
        "files_downloaded": len(files),
        "total_bytes": total,
        "text_files": len(texts),
        "url_mappings": len(raw_map),
        "players_replaced": players,
        "next_scripts_removed": runtimes,
        "video_mp4": str(video.relative_to(SITE)) if video else None,
        "errors": errors,
    }
    (ROOT / "manifest.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    (ROOT / "raw_map.json").write_text(
        json.dumps(raw_map, ensure_ascii=False, indent=2), encoding="utf-8")

    log("")
    log("CONCLUIDO")
    log("  arquivos: %d" % len(files))
    log("  tamanho: %.2f MB" % (total / 1024 / 1024))
    log("  paginas: %d" % len(report["pages"]))
    log("  players substituidos: %d" % players)
    log("  scripts Next removidos: %d" % runtimes)
    log("  video: %s" % report["video_mp4"])
    if errors:
        log("  erros: %d (veja manifest.json)" % len(errors))


if __name__ == "__main__":
    main()
