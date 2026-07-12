"""Diagnóstico 2: mostra o conteúdo de cada <td> das linhas de jogador.

Rode:  python scripts/debug_soccerwiki.py
Cole a saída inteira de volta pro Claude.
"""

from scrapling.fetchers import Fetcher

URL = "https://pt-br.soccerwiki.org/search/player?leagueid=28&offset=0"
page = Fetcher.get(URL)

tabelas = page.css("table")
maior = max(tabelas, key=lambda t: len(t.css("tr")))
linhas = maior.css("tr")
print(f"linhas na maior tabela: {len(linhas)}")


def texto_completo(el):
    """Junta todos os nós de texto do elemento (inclui descendentes)."""
    partes = el.css("::text")
    try:
        vals = partes.getall()  # scrapling/parsel
    except AttributeError:
        vals = [getattr(p, "text", "") for p in partes]
    return " ".join(v.strip() for v in vals if v and v.strip())


# Inspeciona as 2 primeiras linhas de jogador (pula o cabeçalho na [0]).
for idx in (1, 2):
    if idx >= len(linhas):
        break
    row = linhas[idx]
    tds = row.css("td")
    print("=" * 60)
    print(f"LINHA {idx}: {len(tds)} <td>")
    for i, td in enumerate(tds):
        direto = (td.text or "").strip()
        completo = texto_completo(td)
        link_a = td.css("a")
        href = link_a[0].attrib.get("href", "") if link_a else ""
        atext = (link_a[0].text or "").strip() if link_a else ""
        print(f"  td[{i}]: .text={direto!r:20} | full={completo!r:25} "
              f"| a.text={atext!r} | href={href!r}")
