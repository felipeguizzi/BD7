import json
import re
import subprocess
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"

t = (SITE / "index.html").read_text(encoding="utf-8")
for token in ["</", "vturb-smartplayer", "cj-video-local", "hero.mp4",
              "https://doar.larjoanadarc.org", "/_next/", "/_ext/",
              "index.htmlindex.html"]:
    print("%-42r %d" % (token, t.count(token)))

missing = set()
for p in SITE.rglob("*"):
    if not p.is_file() or p.suffix not in (".html", ".css", ".js"):
        continue
    s = p.read_text(encoding="utf-8", errors="ignore")
    pattern = r'["\'(](?:/)?((?:_next|_ext|legacy|assets|_external)/[^"\')\s?#,\\\\]+|icon\.png|apple-icon\.png)'
    for m in re.finditer(pattern, s):
        rel = m.group(1).split("?")[0]
        if not (SITE / rel).exists():
            missing.add(rel)
print("referencias locais quebradas: %d" % len(missing))
for m in sorted(missing)[:20]:
    print("   ", m)

video = SITE / "assets/video/hero.mp4"
ffmpeg = shutil.which("ffmpeg")
if ffmpeg and video.exists():
    ffprobe = Path(ffmpeg).with_name("ffprobe.exe")
    out = subprocess.run([str(ffprobe), "-v", "error", "-show_entries",
                          "format=duration,size,format_name",
                          "-of", "default=nw=1", str(video)],
                         capture_output=True, text=True)
    print("video:", out.stdout.strip().replace("\n", " | "))

# Dados fictícios: nenhum identificador real pode sobrar no site publicado.
REAL_TOKENS = [
    "larjoanadarc", "Joana", "joana", "sosanimalhelp", "sos-joana-darc",
    "daniel", "DANIEL", "63.153.881", "65.975.512", "99686-3049",
    "doarlarjoanadarc@gmail.com", "212 animais", "200+ animais",
]
real_left = {}
for p in SITE.rglob("*"):
    if not p.is_file() or p.suffix.lower() not in (
            ".html", ".css", ".js", ".json", ".txt", ".svg", ".xml"):
        continue
    s = p.read_text(encoding="utf-8", errors="ignore")
    for tok in REAL_TOKENS:
        if tok in s:
            real_left.setdefault(tok, []).append(str(p.relative_to(SITE)))
print("valores reais restantes: %d" % len(real_left))
for tok, files in sorted(real_left.items()):
    print("   ", repr(tok), "->", ", ".join(files[:5]))

db = SITE / "assets/data/banco_ficticio.json"
if db.exists():
    data = json.loads(db.read_text(encoding="utf-8"))
    print("banco ficticio: %d doadores, %d doacoes, total %s"
          % (data["resumo"]["total_doadores"], data["resumo"]["total_doacoes"],
             data["resumo"]["total"]))
else:
    print("banco ficticio: AUSENTE (rode fictionalize.py)")

print("total de arquivos:", len([p for p in SITE.rglob("*") if p.is_file()]))
