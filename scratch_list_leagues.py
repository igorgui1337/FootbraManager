import asyncio
import aiohttp
from bs4 import BeautifulSoup

BASE = "https://pt-br.soccerwiki.org"
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}

async def fetch_league(session, idx):
    url = f"{BASE}/league.php?leagueid={idx}"
    try:
        async with session.get(url, headers=HEADERS) as resp:
            if resp.status == 200:
                html = await resp.text()
                soup = BeautifulSoup(html, 'html.parser')
                title = soup.title.string.strip() if soup.title else ""
                if "Soccer Wiki" in title and "-" in title:
                    name = title.split("-")[0].strip()
                    print(f"{idx}: {name}")
    except:
        pass

async def main():
    async with aiohttp.ClientSession() as session:
        tasks = [fetch_league(session, i) for i in range(1, 150)]
        await asyncio.gather(*tasks)

if __name__ == '__main__':
    asyncio.run(main())
