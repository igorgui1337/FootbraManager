"""Teste: renderiza a página do jogador com BROWSER e vê se os atributos
numéricos aparecem depois do JS rodar.

Pré-requisito (uma vez):  scrapling install   (ou: python -m playwright install chromium)
Rode:  python scripts/debug_player_browser.py
Cole a saída inteira de volta pro Claude.
"""

import re

URL = "https://pt-br.soccerwiki.org/player.php?pid=88100"  # Haaland, overall 96

# Tenta o fetcher furtivo (browser real). Nomes variam entre versões do scrapling.
page = None
erro = None
try:
    from scrapling.fetchers import StealthyFetcher
    page = StealthyFetcher.fetch(URL, network_idle=True)
except Exception as e:  # noqa: BLE001
    erro = f"StealthyFetcher: {e}"
    try:
        from scrapling.fetchers import PlayWrightFetcher
        page = PlayWrightFetcher.fetch(URL, network_idle=True)
    except Exception as e2:  # noqa: BLE001
        erro += f" | PlayWrightFetcher: {e2}"

if page is None:
    print("NAO FOI POSSIVEL RENDERIZAR COM BROWSER:")
    print(erro)
    raise SystemExit(1)

html = page.html_content
print("TAMANHO DO HTML RENDERIZADO:", len(html))

LABELS = [
    "Movimentação", "Hab. no ar", "Conclusões", "Velocidade", "Posicionamento",
    "Atividade", "Força", "Escanteios", "Estilo", "Controle",
]

# Mostra a janela após cada rótulo — agora deve ter número se o JS preencheu.
for lab in LABELS:
    i = html.find(lab)
    if i == -1:
        print(f"[{lab}] NAO ENCONTRADO")
        continue
    trecho = re.sub(r"\s+", " ", html[i: i + 300])
    print(f"[{lab}] -> {trecho}")

# Também via CSS: blocos e números dentro.
print("#" * 60)
blocos = page.css("div[class*='col-lg-4']")
print("blocos col-lg-4:", len(blocos))
for b in blocos[:16]:
    txt = " ".join(t.strip() for t in b.css("::text").getall() if t.strip())
    nums = re.findall(r"\b\d{1,3}\b", txt)
    if nums:
        print(f"  txt={txt[:70]!r} nums={nums}")
