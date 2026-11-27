#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Troca os dados reais do espelho por valores fictícios (mesmo formato).

Executar DEPOIS de mirror.py + freeze.py:

    python mirror.py
    python freeze.py
    python fictionalize.py
    python verify.py

O DOM capturado (captured_home.html) NÃO é alterado: ele precisa continuar
com as URLs originais para que freeze.py consiga reescrevê-las. A troca é
feita no HTML/JS/CSS final já gerado em site/.
"""
import csv
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"

# ---------------------------------------------------------------------------
# Valores reais -> fictícios. A ordem na aplicação é por tamanho (decrescente),
# então expressões mais específicas sempre ganham das genéricas.
# ---------------------------------------------------------------------------
REPLACEMENTS = {
    # entidade / domínios / slugs / identificadores
    "larjoanadarc": "larestreladomar",
    "sosanimalhelp": "redeamigoanimal",
    "sos-animal-help": "rede-amigo-animal",
    "sos_animal_help": "rede_amigo_animal",
    "sos-joana-darc": "estrela-do-mar",
    "sos_joana_darc": "estrela_do_mar",
    "ic_sos_joana_darc": "ic_estrela_do_mar",
    "wh_sos_joana_darc": "wh_estrela_do_mar",
    "LAR_JOANA_DARC": "LAR_ESTRELA_DO_MAR",
    "SOS_JOANA_DARC": "ESTRELA_DO_MAR",
    "SOSJOA": "ESTMAR",
    "joana-darc": "estrela-do-mar",
    "joana_darc": "estrela_do_mar",
    "Lar Joana Darc": "Lar Estrela do Mar",
    "SOS Joana Darc": "SOS Estrela do Mar",
    "SOS JOANA DARC": "SOS ESTRELA DO MAR",
    "SOS Animal Help": "Rede Amigo Animal",
    "Joana Darc": "Estrela do Mar",
    "Joana": "Estrela",
    "joana": "estrela",
    "daniel": "luiza",
    "Daniel": "Luiza",
    "DANIEL": "LUIZA",

    # contato / documentos
    "63.153.881/0001-09": "11.222.333/0001-81",
    "65.975.512/0001-19": "44.555.666/0001-81",
    "(19) 99686-3049": "(31) 98877-6655",
    "5519996863049": "5531988776655",
    "19996863049": "31988776655",
    "doarlarjoanadarc@gmail.com": "doarlarestreladomar@gmail.com",
    "support@redeamigoanimal.org": "contato@redeamigoanimal.org",
    "support@sosanimalhelp.org": "contato@redeamigoanimal.org",
    "Rua Alto do Tanque, 1925": "Rua das Acácias, 1234",
    "Rua+Alto+do+Tanque,+1925": "Rua+das+Acacias,+1234",
    "Vila Iris": "Bairro Novo Horizonte",
    "Vila+Iris": "Bairro+Novo+Horizonte",
    "33040-210": "33040-999",

    # widget / token do plugin de doações verificadas
    "Z2pOMm9TZ3k2MjJRYnRpQTpzb3MtYW5pbWFsLWhlbHA=":
        "YWJjMTIzRVNUUkVMQURPTUFSeHl6Nzg5",
    "qWzuCr": "ABC123",

    # números da campanha (somente em texto: nunca mexer em U+2122, IDs de
    # módulos 32120, Math.PI/180, etc.)
    "212 animais": "186 animais",
    "212 vidas": "186 vidas",
    "200+ animais": "180+ animais",
}

# Apenas estes valores podem entrar em nomes de arquivos/pastas. Números da
# campanha e documentos ficam de fora para não tocar em nomes de assets.
PATH_REPLACEMENTS = {
    k: v for k, v in REPLACEMENTS.items()
    if k in {
        "larjoanadarc", "sosanimalhelp", "sos-animal-help", "sos_animal_help",
        "sos-joana-darc", "sos_joana_darc", "ic_sos_joana_darc",
        "wh_sos_joana_darc", "LAR_JOANA_DARC", "SOS_JOANA_DARC", "SOSJOA",
        "joana-darc", "joana_darc", "Lar Joana Darc", "SOS Joana Darc",
        "SOS JOANA DARC", "SOS Animal Help", "Joana Darc", "Joana", "joana",
        "daniel", "Daniel", "DANIEL",
    }
}

TEXT_SUFFIXES = {
    ".html", ".htm", ".css", ".js", ".mjs", ".json", ".m3u8", ".txt",
    ".xml", ".svg", ".webmanifest", ".map",
}


def compile_replacements(mapping):
    ordered = sorted(mapping, key=len, reverse=True)
    if not ordered:
        return None
    pattern = re.compile("|".join(re.escape(k) for k in ordered))
    return pattern, mapping


def apply(text, compiled):
    if not compiled:
        return text, 0
    pattern, mapping = compiled
    return pattern.subn(lambda m: mapping[m.group(0)], text)


def rename_paths(compiled):
    """Renomeia arquivos/pastas cujos nomes continham dados reais."""
    renamed = 0
    for root, dirs, files in os.walk(SITE, topdown=False):
        for name in files + dirs:
            new_name, n = apply(name, compiled)
            if not n or new_name == name:
                continue
            src = Path(root) / name
            dst = Path(root) / new_name
            if dst.exists():
                print("  ignorado (destino existe):", src.relative_to(SITE))
                continue
            src.rename(dst)
            renamed += 1
            print("  renomeado:", src.relative_to(SITE), "->", new_name)
    return renamed


# ---------------------------------------------------------------------------
# Banco fictício
# ---------------------------------------------------------------------------
DOADORES = [
    ("D001", "Ana Paula Ribeiro", "Belo Horizonte", "MG", "única"),
    ("D002", "Bruno Theodoro Lima", "Santa Luzia", "MG", "mensal"),
    ("D003", "Camila Ferreira Souza", "Contagem", "MG", "única"),
    ("D004", "Diego Almeida Costa", "São Paulo", "SP", "mensal"),
    ("D005", "Elisa Martins Gomes", "Juiz de Fora", "MG", "única"),
    ("D006", "Felipe Andrade Nunes", "Rio de Janeiro", "RJ", "única"),
    ("D007", "Gabriela Rocha Moraes", "Vespasiano", "MG", "mensal"),
    ("D008", "Helena Barbosa Dias", "Curitiba", "PR", "única"),
    ("D009", "Igor Cavalcanti Melo", "Recife", "PE", "mensal"),
    ("D010", "Juliana Prado Reis", "Betim", "MG", "única"),
    ("D011", "Marcelo Faria Cardoso", "Campinas", "SP", "única"),
    ("D012", "Renata Queiroz Aguiar", "Santa Luzia", "MG", "mensal"),
]

DOACOES = [
    ("DO001", "D001", 3000, "única", "PIX", "2026-07-03T09:14:00-03:00", "Concluída"),
    ("DO002", "D002", 5000, "mensal", "PIX", "2026-07-05T18:42:00-03:00", "Concluída"),
    ("DO003", "D003", 2000, "única", "PIX", "2026-07-08T11:07:00-03:00", "Concluída"),
    ("DO004", "D004", 10000, "mensal", "PIX", "2026-07-11T20:31:00-03:00", "Concluída"),
    ("DO005", "D005", 4999, "única", "PIX", "2026-07-14T14:55:00-03:00", "Concluída"),
    ("DO006", "D006", 15000, "única", "PIX", "2026-07-17T08:23:00-03:00", "Concluída"),
    ("DO007", "D007", 3000, "mensal", "PIX", "2026-07-19T16:10:00-03:00", "Concluída"),
    ("DO008", "D008", 8000, "única", "PIX", "2026-07-22T10:04:00-03:00", "Concluída"),
    ("DO009", "D009", 5000, "mensal", "PIX", "2026-07-24T19:38:00-03:00", "Concluída"),
    ("DO010", "D010", 2500, "única", "PIX", "2026-07-27T12:47:00-03:00", "Concluída"),
    ("DO011", "D011", 12000, "única", "PIX", "2026-07-29T07:59:00-03:00", "Concluída"),
    ("DO012", "D012", 3000, "mensal", "PIX", "2026-08-01T17:26:00-03:00", "Concluída"),
    ("DO013", "D002", 5000, "mensal", "PIX", "2026-08-05T18:42:00-03:00", "Concluída"),
    ("DO014", "D001", 5000, "única", "PIX", "2026-08-09T13:18:00-03:00", "Concluída"),
    ("DO015", "D004", 10000, "mensal", "PIX", "2026-08-11T20:31:00-03:00", "Concluída"),
    ("DO016", "D003", 3500, "única", "PIX", "2026-08-14T09:52:00-03:00", "Concluída"),
    ("DO017", "D007", 3000, "mensal", "PIX", "2026-08-19T16:10:00-03:00", "Concluída"),
    ("DO018", "D005", 7500, "única", "PIX", "2026-08-21T15:05:00-03:00", "Concluída"),
    ("DO019", "D009", 5000, "mensal", "PIX", "2026-08-24T19:38:00-03:00", "Concluída"),
    ("DO020", "D012", 3000, "mensal", "PIX", "2026-09-01T17:26:00-03:00", "Concluída"),
]

POR_ID = {d[0]: d for d in DOADORES}


def brl(cents):
    return "R$ %s" % ("{:,.2f}".format(cents / 100).replace(",", "@")
                      .replace(".", ",").replace("@", "."))


def build_database():
    doadores = [
        {"id": i, "nome": n, "cidade": c, "uf": u, "frequencia": f}
        for i, n, c, u, f in DOADORES
    ]
    doacoes = []
    for id_, did, cents, freq, metodo, data, status in DOACOES:
        d = POR_ID[did]
        doacoes.append({
            "id": id_,
            "doador_id": did,
            "doador": d[1],
            "cidade": d[2],
            "uf": d[3],
            "valor_centavos": cents,
            "valor": brl(cents),
            "frequencia": freq,
            "metodo": metodo,
            "status": status,
            "data": data,
        })
    total = sum(x["valor_centavos"] for x in doacoes)
    return {
        "_aviso": "Todos os dados abaixo são fictícios, criados para demonstração local.",
        "entidade": {
            "nome_fantasia": "Lar Estrela do Mar",
            "razao_social": "SOS Estrela do Mar",
            "cnpj": "11.222.333/0001-81",
            "mantenedora": "Rede Amigo Animal",
            "cnpj_mantenedora": "44.555.666/0001-81",
            "email": "contato@redeamigoanimal.org",
            "chave_pix": "doarlarestreladomar@gmail.com",
            "telefone": "(31) 98877-6655",
            "endereco": {
                "logradouro": "Rua das Acácias, 1234",
                "bairro": "Bairro Novo Horizonte",
                "cidade": "Santa Luzia",
                "uf": "MG",
                "cep": "33040-999",
            },
        },
        "campanha": {
            "nome": "Lar Estrela do Mar",
            "animais_atendidos": 186,
            "animais_dependentes": 180,
            "moeda": "BRL",
            "meta_centavos": 50000000,
        },
        "pagamentos": {
            "gateway_unico": "infopago",
            "gateway_mensal": "infopago",
            "perfis": {
                "infopago": "rede-amigo-animal-estrela-do-mar",
                "woovi": "rede_amigo_animal",
                "ipag": "rede_amigo_animal",
            },
            "campanha_slug": "estrela-do-mar",
            "funil": "luiza",
        },
        "doadores": doadores,
        "doacoes": doacoes,
        "resumo": {
            "total_doadores": len(doadores),
            "total_doacoes": len(doacoes),
            "total_centavos": total,
            "total": brl(total),
        },
    }


JS = r"""(function () {
  var box = document.getElementById('ljDoadoresFicticios');
  if (!box) return;
  fetch('/assets/data/banco_ficticio.json')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      var itens = d.doacoes.slice(-5).reverse().map(function (x) {
        return '<li><strong>' + x.doador + '</strong> doou ' + x.valor +
               ' <span>· ' + x.cidade + '/' + x.uf + '</span></li>';
      }).join('');
      box.innerHTML = '<h2>Doações recentes</h2><p class="lj-aviso">Dados fictícios para demonstração</p>' +
                      '<ul>' + itens + '</ul>' +
                      '<p class="lj-total">Total fictício: ' + d.resumo.total +
                      ' · ' + d.resumo.total_doadores + ' doadores</p>';
    })
    .catch(function () {});
})();
"""

WIDGET_HTML = (
    '<section id="ljDoadoresFicticios" class="lj-doadores-ficticios" '
    'aria-label="Doações recentes (dados fictícios)"></section>'
)
WIDGET_CSS = (
    '<style>.lj-doadores-ficticios{max-width:960px;margin:24px auto;padding:18px 20px;'
    'border:1px solid #e3e3e3;border-radius:12px;background:#fffdf9;font-size:14px;'
    'color:#333}.lj-doadores-ficticios h2{margin:0 0 4px;font-size:18px;}'
    '.lj-doadores-ficticios .lj-aviso{margin:0 0 10px;color:#8a6d3b;font-size:12px;}'
    '.lj-doadores-ficticios ul{margin:0;padding-left:18px;line-height:1.7;}'
    '.lj-doadores-ficticios ul span{color:#777;}'
    '.lj-doadores-ficticios .lj-total{margin:10px 0 0;font-weight:700;}</style>'
)
WIDGET_SCRIPT = (
    '<script data-legacy-inline="" defer="" '
    'src="/assets/js/doacoes-ficticias.js"></script>'
)
WIDGET_SCRIPT_TOKEN = "doacoes-ficticias.js"


def main():
    if not SITE.exists():
        raise SystemExit("Pasta site/ não encontrada. Rode mirror.py e freeze.py antes.")

    compiled = compile_replacements(REPLACEMENTS)
    path_compiled = compile_replacements(PATH_REPLACEMENTS)
    total = 0

    for path in sorted(SITE.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in TEXT_SUFFIXES:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            text = path.read_text(encoding="utf-8", errors="ignore")
        new, n = apply(text, compiled)
        if new != text:
            path.write_text(new, encoding="utf-8")
        total += n
        if n:
            print("%-62s %4d trocas" % (path.relative_to(SITE), n))

    print("\nrenomeando arquivos/pastas com dados reais:")
    print("  renomeados:", rename_paths(path_compiled))

    data = build_database()
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    data_dir = SITE / "assets/data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "banco_ficticio.json").write_text(payload, encoding="utf-8")
    (ROOT / "banco_ficticio.json").write_text(payload, encoding="utf-8")

    with (data_dir / "banco_ficticio.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "doador_id", "doador", "cidade", "uf", "valor_centavos",
                    "valor", "frequencia", "metodo", "status", "data"])
        for x in data["doacoes"]:
            w.writerow([x["id"], x["doador_id"], x["doador"], x["cidade"], x["uf"],
                        x["valor_centavos"], x["valor"], x["frequencia"], x["metodo"],
                        x["status"], x["data"]])

    js_dir = SITE / "assets/js"
    js_dir.mkdir(parents=True, exist_ok=True)
    (js_dir / "doacoes-ficticias.js").write_text(JS, encoding="utf-8")

    for path in sorted(SITE.rglob("index.html")):
        text = path.read_text(encoding="utf-8")
        if "</body>" not in text:
            continue
        new = text
        if 'id="ljDoadoresFicticios"' not in new:
            new = new.replace("</body>", WIDGET_CSS + WIDGET_HTML + "</body>", 1)
        if WIDGET_SCRIPT_TOKEN not in new:
            new = new.replace("</body>", WIDGET_SCRIPT + "</body>", 1)
        if new != text:
            path.write_text(new, encoding="utf-8")
            print("widget fictício ajustado:", path.relative_to(SITE))

    print("\nCONCLUIDO")
    print("  trocas de valores:", total)
    print("  doadores fictícios:", len(data["doadores"]))
    print("  doações fictícias:", len(data["doacoes"]))
    print("  total fictício:", data["resumo"]["total"])
    print("  banco: site/assets/data/banco_ficticio.json, .csv e banco_ficticio.json (raiz)")


if __name__ == "__main__":
    main()
