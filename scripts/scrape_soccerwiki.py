"""
Scraper do SoccerWiki (pt-br.soccerwiki.org) para ligas, clubes e jogadores.

IMPORTANTE (ponto de partida — leia antes de rodar em escala):
- Os seletores CSS (table tr, td, índices de coluna) são uma HIPÓTESE baseada na
  estrutura observada no navegador. CONFIRA rodando com --debug numa liga só antes
  de escalar. Ajuste os índices em parse_linha_jogador() se as colunas não baterem.
- Comece com uma liga (ex.: `python scripts/scrape_soccerwiki.py --debug`) e valide
  o CSV gerado em sheets/ antes de liberar todas as 6.
- Respeite o servidor: verifique o robots.txt (https://pt-br.soccerwiki.org/robots.txt)
  e os termos de uso antes de rodar em larga escala. Mantenha o time.sleep.

Uso:
    python scripts/scrape_soccerwiki.py            # raspa as 6 ligas-alvo
    python scripts/scrape_soccerwiki.py --debug    # só a 1ª liga-alvo, com logs
"""

import argparse
import csv
import os
import sys
import time
import unicodedata

from scrapling.fetchers import Fetcher

BASE = "https://pt-br.soccerwiki.org"
SHEETS_DIR = "sheets"
PAUSA = 1.0  # segundos entre requisições (seja educado com o servidor)

LIGAS_ALVO = {
    "28": "Premier League",
    "29": "Championship",
    "39": "Bundesliga",
    "40": "2. Bundesliga",
    "89": "La Liga",
    "90": "La Liga 2",
    "51": "Serie A",
    "52": "Serie B",
    "36": "Ligue 1",
    "37": "Ligue 2",
    "14": "Serie A Brasil",
    "15": "Serie B Brasil",
}


os.makedirs(SHEETS_DIR, exist_ok=True)


# Not used anymore since we hardcode IDs
def normalizar(texto):
    pass

def eh_liga_alvo(nome_liga):
    pass


def salvar_csv(nome_arquivo, linhas, cabecalho):
    if not linhas:
        return
    caminho = os.path.join(SHEETS_DIR, nome_arquivo)
    novo = not os.path.exists(caminho)
    with open(caminho, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if novo:
            w.writerow(cabecalho)
        w.writerows(linhas)


def buscar(url, tentativas=3):
    """GET com retry simples."""
    for i in range(tentativas):
        try:
            return Fetcher.get(url)
        except Exception as e:  # noqa: BLE001 — queremos continuar apesar de falhas de rede
            print(f"  ! falha ao buscar {url} ({e}); tentativa {i + 1}/{tentativas}")
            time.sleep(PAUSA * (i + 1))
    return None


def get_ligas():
    """Retorna as ligas alvo usando IDs hardcoded."""
    return list(LIGAS_ALVO.items())


def get_clubes_da_liga(liga_id, liga_nome):
    page = buscar(f"{BASE}/league.php?leagueid={liga_id}")
    if page is None:
        return []
    clubes = {}
    alvo_table = None
    for t in page.css("table"):
        first_row = t.css("tr")[0] if t.css("tr") else None
        if first_row:
            row_text = "".join(first_row.css("::text").getall()).lower()
            if "clube" in row_text and ("estádio" in row_text or "estadio" in row_text or "local" in row_text or "téc" in row_text or "tec" in row_text):
                alvo_table = t
                break

    if alvo_table:
        for link in alvo_table.css("a[href*='squad.php?clubid=']"):
            href = link.attrib.get("href", "")
            nome = (link.text or "").strip()
            if nome and "clubid=" in href:
                clube_id = href.split("clubid=")[-1].split("&")[0]
                clubes[clube_id] = (clube_id, nome, liga_id, liga_nome)
    return list(clubes.values())


def primeiro(node, sel):
    """Primeiro elemento que casa com o seletor, ou None (compat. com Selector)."""
    els = node.css(sel)
    return els[0] if els else None


def texto_no(el):
    """Todo o texto do elemento, incluindo descendentes (<a>, <span>...).

    Necessário porque `.text` do scrapling só pega o texto DIRETO do nó, e
    nome/clube/posição ficam dentro de <a>/<span> nesta tabela.
    """
    if el is None:
        return ""
    partes = el.css("::text")
    try:
        vals = partes.getall()
    except AttributeError:
        vals = [getattr(p, "text", "") for p in partes]
    return " ".join(v.strip() for v in vals if v and v.strip())


def _id_do_href(node, marca):
    """Extrai o id numérico de um href tipo '...pid=88100' / '...clubid=1'."""
    el = primeiro(node, f"a[href*='{marca}=']")
    if not el:
        return ""
    href = el.attrib.get("href", "")
    return href.split(f"{marca}=")[-1].split("&")[0] if f"{marca}=" in href else ""


def parse_linha_jogador(row, liga_nome):
    """Extrai um jogador de uma <tr>.

    Colunas reais (confirmadas no HTML):
        td[0]=Nac  td[1]=foto  td[2]=Jogador  td[3]=Clube
        td[4]=Pos  td[5]=Altura  td[6]=Pé  td[7]=Idade  td[8]=Class
    """
    celulas = row.css("td")
    if len(celulas) < 9:
        return None  # linha de cabeçalho ou vazia

    def celula(i):
        return texto_no(celulas[i]) if len(celulas) > i else ""

    id_jogador = _id_do_href(row, "pid")
    id_clube = _id_do_href(row, "clubid")
    nome_jogador = celula(2)      # td[2] = Jogador (link com texto)
    clube = celula(3)             # td[3] = Clube
    posicao = celula(4)           # td[4] = Pos
    idade = celula(7)             # td[7] = Idade
    avaliacao = celula(8)         # td[8] = Class

    if not nome_jogador:
        return None
    return (
        id_jogador,
        nome_jogador,
        id_clube,
        clube,
        liga_nome,
        posicao,
        idade,
        avaliacao,
    )


def get_jogadores_da_liga(liga_id, liga_nome, debug=False):
    jogadores = []
    offset = 0
    while True:
        url = f"{BASE}/search/player?leagueid={liga_id}&offset={offset}"
        page = buscar(url)
        if page is None:
            break

        linhas = page.css("table tr")
        linhas = linhas[1:] if linhas else []  # pula cabeçalho
        if not linhas:
            break

        antes = len(jogadores)
        for row in linhas:
            item = parse_linha_jogador(row, liga_nome)
            if item:
                jogadores.append(item)

        novos = len(jogadores) - antes
        if debug:
            print(f"    offset={offset}: +{novos} jogadores")

        # A página traz ~15 por vez; quando não vier nenhum jogador novo,
        # passamos do fim da lista -> encerramos.
        if novos == 0:
            break

        offset += 15
        time.sleep(PAUSA)
    return jogadores


def main():
    parser = argparse.ArgumentParser(description="Scraper SoccerWiki (ligas-alvo).")
    parser.add_argument(
        "--debug",
        action="store_true",
        help="Raspa só a primeira liga-alvo e imprime logs de paginação.",
    )
    args = parser.parse_args()

    ligas = get_ligas()
    if not ligas:
        print(
            "Nenhuma liga-alvo encontrada. Confira os seletores em get_ligas() "
            "ou os nomes em LIGAS_ALVO/ALIASES."
        )
        sys.exit(1)

    if args.debug:
        ligas = ligas[:1]
        print(f"[debug] rodando só: {ligas[0][1]} (id={ligas[0][0]})")

    salvar_csv("ligas.csv", ligas, ["id_liga", "nome_liga"])

    for liga_id, liga_nome in ligas:
        clubes = get_clubes_da_liga(liga_id, liga_nome)
        salvar_csv(
            "clubes.csv",
            clubes,
            ["id_clube", "nome_clube", "id_liga", "nome_liga"],
        )

        jogadores = get_jogadores_da_liga(liga_id, liga_nome, debug=args.debug)
        salvar_csv(
            "jogadores.csv",
            jogadores,
            [
                "id_jogador",
                "jogador",
                "id_clube",
                "clube",
                "liga",
                "posicao",
                "idade",
                "avaliacao",
            ],
        )

        print(f"Liga {liga_nome}: {len(clubes)} clubes, {len(jogadores)} jogadores")
        time.sleep(PAUSA)


if __name__ == "__main__":
    main()
