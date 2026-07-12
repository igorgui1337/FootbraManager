"""Diagnóstico: onde estão os NÚMEROS dos atributos (JS var? endpoint JSON?).

Rode:  python scripts/debug_player.py
Cole a saída inteira de volta pro Claude.
"""

import re
from scrapling.fetchers import Fetcher

URL = "https://pt-br.soccerwiki.org/player.php?pid=88100"  # Haaland, overall 96
page = Fetcher.get(URL)
html = page.html_content

# 1) Dump dos <script> que parecem conter dados (números em array, "chart", etc.)
scripts = re.findall(r"<script[^>]*>(.*?)</script>", html, flags=re.DOTALL)
print(f"total de <script>: {len(scripts)}")
CHAVES = ["Movimenta", "chart", "Chart", "radar", "series", "data:", "dataset",
          "attribute", "atributo", "player", "pid", "rating"]
for idx, s in enumerate(scripts):
    if any(k in s for k in CHAVES):
        compact = re.sub(r"\s+", " ", s).strip()
        # só mostra se tiver vários números (candidato a valores de atributo)
        nums = re.findall(r"\b\d{1,3}\b", compact)
        if len(nums) >= 5:
            print("=" * 70)
            print(f"SCRIPT[{idx}] ({len(compact)} chars, {len(nums)} numeros)")
            print(compact[:1200])

# 2) Procura arrays de números tipo [90,88,85,...]
print("#" * 70)
print("Arrays de numeros no HTML inteiro:")
for arr in re.findall(r"\[\s*(?:\d{1,3}\s*,\s*){4,}\d{1,3}\s*\]", html)[:10]:
    print("  ", arr)

# 3) Procura possiveis endpoints ajax/json com 'attr' ou 'player'
print("#" * 70)
print("URLs/endpoints candidatos:")
for u in list(set(re.findall(r"""['"]([^'"]*(?:ajax|json|attribute|getPlayer|api)[^'"]*)['"]""", html)))[:20]:
    print("  ", u)
