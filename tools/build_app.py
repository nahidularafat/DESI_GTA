"""
Builds the Play Store version of the game into app/assets/game/.

The web game (index.html) stays as it is. The app copy:
  - is renamed OPERATION SHONIBAR (no "GTA" trademark),
  - has no real people's names (Dipjol, Mayuri) and no brand names (bKash, Hakimpuri),
  - has no copyrighted song (the disco uses the built-in synth music),
  - opens with its own splash image (assets/app_splash.jpg = 'Operation Soniba.png').

Run:  python tools/build_app.py      (then: cd app && flutter build appbundle)
"""
import pathlib, re, shutil, sys, unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'index.html'
OUT = ROOT / 'app' / 'assets' / 'game'

APP_NAME = 'OPERATION SHONIBAR'
APP_NAME_BN = 'অপারেশন শনিবার'


def variants(t):
    """Bangla য়/ড়/ঢ় can be stored as one code point or as base + nukta: match both."""
    nfc, nfd = unicodedata.normalize('NFC', t), unicodedata.normalize('NFD', t)
    out = {t, nfc, nfd}
    for a, b in (('য়', 'য়'), ('ড়', 'ড়'), ('ঢ়', 'ঢ়')):
        out |= {x.replace(a, b) for x in list(out)} | {x.replace(b, a) for x in list(out)}
    return out


# (old, new, expected minimum count) — every rule must hit, so a silent miss can't slip into the store build
RULES = [
    # --- game name (GTA is a Rockstar trademark) ---
    ("DESI GTA 6 — দেশি জিটিএ ৬", f"{APP_NAME} — {APP_NAME_BN}", 1),
    ("DESI GTA 6 KING", "শনিবারের KING", 2),
    ("DESI GTA 6", APP_NAME, 2),
    ("দেশি জিটিএ ৬", APP_NAME_BN, 1),
    ("দেশি জিটিএ কিং", "শনিবারের কিং", 1),
    ("আসল GTA 5/6 স্টাইল", "হলিউড অ্যাকশন স্টাইল", 1),
    ("অপারেশন শনিবার — GTA 6 স্টোরি", "অপারেশন শনিবার — পুরো স্টোরি", 1),
    # --- real people ---
    ("ডিপজল", "দিলু", 10),
    ("Dipjol", "Dilu", 5),
    ("dipjol", "dilu", 1),
    ("ময়ূরী", "রুমঝুম", 3),
    ("Mayuri", "Rumjhum", 1),
    # --- brands ---
    ("হাকিমপুরী জর্দা", "জাফরানি জর্দা", 1),
    ("বিকাশ এজেন্ট", "ক্যাশ-ইন এজেন্ট", 3),
    ("বিকাশ", "ক্যাশ-ইন", 0),
    ("bKash", "Cash-in", 1),
    # --- the song "Ajj Shonibar" (copyright): no MP3, no lyric lines ---
    ("const STATIC_SONG_URL = 'assets/ajj_shonibar.mp3';", "const STATIC_SONG_URL = '';   // app build: no copyrighted song, the disco uses the synth", 1),
    ("'আজ শনিবার (Ajj Shonibar)'", "'ডিস্কো মিউজিক'", 1),
    ("'আজ শনিবার — Ajj Shonibar'", "'ডিস্কো মিউজিক'", 1),
    (" (অথবা assets/ajj_shonibar.mp3)", "", 1),
    ("আজ শনিবার! নাচবে চলো আজ!", "শনিবারের রাত! চলো সবাই নাচি!", 1),
    ("আজ শনিবার, নাচবে চলো আজ!", "শনিবারের রাত, চলো নাচি!", 1),
    ('🎵 "আজ শনিবার" গান লোড হচ্ছে...', '🎵 ডিস্কো মিউজিক লোড হচ্ছে...', 1),
    # --- poster without the GTA-style logo ---
    ("assets/loading.jpg", "assets/app_splash.jpg", 3),
    # --- phone app: no keyboard keys in the text, point at the touch buttons instead ---
    ('bg-emerald-500/40 rounded text-white mx-1">H</span> চেপে মামার', 'bg-emerald-500/40 rounded text-white mx-1">☕ চা খান</span> বাটনে মামার', 1),
    ('bg-cyan-500/40 rounded text-white mx-1">H</span> চেপে আবুল', 'bg-cyan-500/40 rounded text-white mx-1">🛡️ বর্ম কিনুন</span> বাটনে আবুল', 1),
    ('mx-1">H</span> মালাই চা (৳৪০০)', 'mx-1">☕ চা খান</span> বাটন (৳৪০০)', 1),
    ('mx-1">H</span> সোনালি বর্ম (৳৮০০)', 'mx-1">🛡️ বর্ম কিনুন</span> বাটন (৳৮০০)', 1),
    ('mx-1">E</span> ডাকাতি (', 'mx-1">🎯 মিশন</span> চেপে ধরে রাখুন: ডাকাতি (', 1),
    ('mx-1">E</span> চেপে', 'mx-1">🎯 মিশন</span> বাটন চেপে', 5),
    (' [1-4]', '', 5),
    ('[F] চেপে উঠে পড়ো', '🚗 উঠুন বাটন চেপে উঠে পড়ো', 1),
    (' [F]', ' (🚗 বাটন)', 3),
    ('শপ [B] থেকে', 'শপ 🛒 থেকে', 1),
    ('[E]', '(🎯 মিশন বাটন)', 1),
    ('নাচতে V চাপুন', 'নাচতে 💃 নাচুন বাটন চাপুন', 1),
    ('🎯 মিশন/E', '🎯 মিশন', 1),
    ('data-tap="interact">🎯 E<', 'data-tap="interact">🎯 মিশন<', 1),
    ('🎯 E — ', '🎯 মিশন — ', 0),
    ('মিশন/E', 'মিশন', 0),
    # --- the app speaks through the phone's text-to-speech ---
    ("▶ ট্যাপ করে শুরু করুন", "▶ ট্যাপ করে শুরু করুন (Tap to continue)", 1),
    ("<script src=\"assets/content.js\"", "<script>window.NATIVE_TTS = true; window.IS_APP = true;</script>\n    <script src=\"assets/content.js\"", 1),
]


def build():
    s = SRC.read_text(encoding='utf-8')
    for old, new, need in RULES:
        n = 0
        for v in variants(old):
            n += s.count(v)
            s = s.replace(v, new)
        if n < need:
            sys.exit(f'rule did not match enough ({n} < {need}): {old!r}')
    # leftover "GTA" only in code comments → neutral word
    s = re.sub(r'GTA[ -]?(?:5/6|5|6)?', 'action', s)
    for bad in ('GTA', 'জিটিএ', 'ডিপজল', 'Dipjol', 'ajj_shonibar', 'Ajj Shonibar', 'বিকাশ', 'হাকিমপুরী', 'loading.jpg'):
        if any(v in s for v in variants(bad)):
            sys.exit(f'still contains {bad!r}')
    for v in variants('ময়ূরী'):
        if v in s:
            sys.exit('still contains Mayuri')

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / 'assets').mkdir(parents=True)
    (OUT / 'index.html').write_text(s, encoding='utf-8')
    A = ROOT / 'assets'
    for d in ('lib', 'fonts', 'bb', 'voices'):
        if (A / d).exists():
            shutil.copytree(A / d, OUT / 'assets' / d)
    for f in ('content.js', 'app_splash.jpg'):
        if not (A / f).exists():
            sys.exit(f'missing assets/{f}')
        shutil.copy2(A / f, OUT / 'assets' / f)
    c = (A / 'content.js').read_text(encoding='utf-8')
    for old, new in (('DESI GTA 6', APP_NAME), ('ডিপজল', 'দিলু'), ('dipjol', 'dilu')):
        for v in variants(old):
            c = c.replace(v, new)
    (OUT / 'assets' / 'content.js').write_text(c, encoding='utf-8')
    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print(f'app game built: {OUT}  ({size / 1e6:.1f} MB)')


if __name__ == '__main__':
    build()
