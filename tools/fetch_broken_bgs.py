import json
import os
import sys
import urllib.parse
import urllib.request
from io import BytesIO

try:
    from PIL import Image
except ImportError:
    print("Pillow not installed")
    sys.exit(1)

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "bg")
HEADERS = {"User-Agent": "EasyFMMStadiumUpdater/1.0 (https://github.com/easyfmm; contact: local)"}

TARGETS = [
    ("알베르카", "Complexo Desportivo FC Alverca"),
    ("로리앙", "Stade du Moustoir"),
    ("고_어헤드_이글스", "De Adelaarshorst"),
    ("비제우", "Estádio Municipal do Fontelo"),
    ("우디네세", "Stadio Friuli"),
    ("헤이렌베인", "Abe Lenstra Stadion"),
    ("가지안테프", "Gaziantep Stadium"),
    ("프라이부르크", "Europa-Park Stadion"),
    ("버밍엄_시티", "St Andrew's (stadium)"),
    ("베네치아", "Stadio Pier Luigi Penzo"),
    ("알_힐랄", "Kingdom Arena"),
    ("광주_FC", "Gwangju Football Stadium"),
    ("르망", "Stade Marie-Marvingt"),
    ("에르주룸스포르", "Kazım Karabekir Stadium"),
    ("카슴파샤", "Recep Tayyip Erdoğan Stadium"),
    ("오세르", "Stade de l'Abbé-Deschamps"),
    ("트루아", "Stade de l'Aube"),
    ("나시오날", "Estádio da Madeira"),
    ("파말리캉", "Estádio Municipal 22 de Junho"),
]


def fetch_json(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_wikipedia_image_url(title):
    params = urllib.parse.urlencode({
        "action": "query",
        "titles": title,
        "prop": "pageimages",
        "piprop": "original|thumbnail",
        "pithumbsize": 1200,
        "redirects": 1,
        "format": "json",
    })
    url = f"https://en.wikipedia.org/w/api.php?{params}"
    data = fetch_json(url)
    pages = data.get("query", {}).get("pages", {})
    for _, page in pages.items():
        orig = page.get("original", {}).get("source")
        thumb = page.get("thumbnail", {}).get("source")
        cand = thumb or orig
        if cand and not cand.lower().endswith(".svg"):
            return cand
    return None


def download_and_save_square_png(img_url, out_path, size=1024):
    req = urllib.request.Request(img_url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read()
    img = Image.open(BytesIO(raw)).convert("RGB")
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side))
    if side != size:
        img = img.resize((size, size), Image.Resampling.LANCZOS)
    img.save(out_path, format="PNG", optimize=True)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    ok = []
    failed = []
    for team_key, wiki_title in TARGETS:
        try:
            img_url = get_wikipedia_image_url(wiki_title)
            if not img_url:
                failed.append((team_key, wiki_title, "no image found"))
                print(f"[MISS] {team_key} ({wiki_title}): no image")
                continue
            out_path = os.path.join(OUT_DIR, f"{team_key}.png")
            download_and_save_square_png(img_url, out_path)
            ok.append((team_key, wiki_title, img_url))
            print(f"[OK]   {team_key} <- {wiki_title}")
        except Exception as e:
            failed.append((team_key, wiki_title, str(e)))
            print(f"[ERR]  {team_key} ({wiki_title}): {e}")
    print(f"\nDone: {len(ok)} succeeded, {len(failed)} failed.")


if __name__ == "__main__":
    main()
