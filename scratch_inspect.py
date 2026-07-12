from scrapling.fetchers import Fetcher

def get_clubes(liga_id):
    page = Fetcher.get(f"https://pt-br.soccerwiki.org/league.php?leagueid={liga_id}")
    clubes = {}
    alvo_table = None
    for t in page.css("table"):
        # We look for a row that has 'Clube' and 'Técnico' or 'Estádio'
        first_row = t.css("tr")[0] if t.css("tr") else None
        if first_row:
            row_text = "".join(first_row.css("::text").getall()).lower()
            if "clube" in row_text and ("estádio" in row_text or "estadio" in row_text or "local" in row_text):
                alvo_table = t
                break
                
    if alvo_table:
        for link in alvo_table.css("a[href*='squad.php?clubid=']"):
            href = link.attrib.get("href", "")
            nome = (link.text or "").strip()
            if nome and "clubid=" in href:
                clube_id = href.split("clubid=")[-1].split("&")[0]
                clubes[clube_id] = nome
    return clubes

print("Serie B Brasil:", len(get_clubes(15)))
print("Premier League:", len(get_clubes(28)))
print("Championship:", len(get_clubes(29)))
