"""Descobre os padrões de URL de escudo (time) e logo (liga) no CDN.

Rode:  python scripts/debug_logos.py
Cole a saída de volta pro Claude.
"""

import re
from scrapling.fetchers import Fetcher

for nome, url in [
    ("LIGA 28", "https://pt-br.soccerwiki.org/league.php?leagueid=28"),
    ("CLUBE 47", "https://pt-br.soccerwiki.org/squad.php?clubid=47"),
]:
    page = Fetcher.get(url)
    html = page.html_content
    print("=" * 60)
    print(nome, url)
    # data-src (lazy-load) e src normais do CDN, deduplicados.
    urls = set()
    urls |= set(re.findall(r'data-src="([^"]*cdn\.soccerwiki\.org[^"]*)"', html))
    urls |= set(re.findall(r'src="([^"]*cdn\.soccerwiki\.org[^"]*)"', html))
    for u in sorted(urls):
        if "spacer" in u:
            continue
        print("  ", u)
