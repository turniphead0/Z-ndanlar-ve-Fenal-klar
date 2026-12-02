# 5e hazır yaratıkların kısa alanları (tür, hız, duyular, diller, direnç/bağışıklık/zayıflık, zırh notu, beceriler)
# için İngilizce → Türkçe çeviri. Özgün İngilizce metin "e" alanında saklanır; arayüz İngilizceyken onu gösterir.
# build.py bu modülü kullanır. Eski (yalnızca Türkçe) bir veri dosyasını düzeltmek için:
#   python3 tools/yaratik/ceviri.py web/veri/yaratiklar-5e.json
import json, re, sys

SIZE = {"Tiny": "Minik", "Small": "Küçük", "Medium": "Orta", "Large": "Büyük", "Huge": "Devasa", "Gargantuan": "Muazzam"}
TYPE = {"Aberration": "sapkın", "Beast": "hayvan", "Celestial": "göksel", "Construct": "yapı", "Dragon": "ejder", "Elemental": "elemental", "Fey": "peri",
        "Fiend": "iblis", "Giant": "dev", "Humanoid": "insansı", "Monstrosity": "canavar", "Ooze": "balçık", "Plant": "bitki", "Undead": "ölümsüz", "Swarm": "sürü"}
SUB = {"Any Lineage": "herhangi bir soy", "Demon": "iblis", "Devil": "şeytan", "Angel": "melek", "Animal": "hayvan", "Shapechanger": "şekil değiştiren",
       "Lycanthrope": "likantrop", "Outsider": "dış düzlemli"}
DMG = {"acid": "asit", "bludgeoning": "ezici", "cold": "soğuk", "fire": "ateş", "force": "kuvvet", "lightning": "şimşek", "necrotic": "nekrotik", "piercing": "delici",
       "poison": "zehir", "psychic": "psişik", "radiant": "ışıltı", "slashing": "kesici", "thunder": "gök gürültüsü"}
COND = {"blinded": "kör", "charmed": "büyülenmiş", "deafened": "sağır", "exhaustion": "bitkinlik", "frightened": "korkmuş", "grappled": "tutulmuş",
        "incapacitated": "aciz", "paralyzed": "felçli", "petrified": "taşlaşmış", "poisoned": "zehirlenmiş", "prone": "yere düşmüş", "restrained": "bağlı",
        "stunned": "sersemlemiş", "unconscious": "baygın", "invisible": "görünmez", "bleeding": "kanayan", "confused": "şaşkın", "dazed": "sersem",
        "slowed": "yavaşlamış", "weakened": "zayıflamış"}
LANG = {"Common": "Ortak", "Draconic": "Ejderce", "Orc": "Orkça", "Goblin": "Goblince", "Elvish": "Elfçe", "Dwarvish": "Cücece", "Dwarven": "Cücece", "Giant": "Devce",
        "Abyssal": "Abisal", "Infernal": "İnfernal", "Celestial": "Gökçe", "Primordial": "İlkel dil", "Sylvan": "Silvan", "Undercommon": "Derin Ortak", "Gnomish": "Gnomca",
        "Halfling": "Buçukça", "Deep Speech": "Derin Konuşma", "Void Speech": "Boşluk Dili", "Thieves’ Cant": "Hırsız Argosu", "Druidic": "Druidçe", "Sphinx": "Sfenksçe",
        "Blink Dog": "Işınlanan Köpek dili", "Winter Wolf": "Kış Kurdu dili", "Phase Spider": "Faz Örümceği dili", "Giant Eagle": "Dev Kartal dili", "Giant Elk": "Dev Geyik dili", "Giant Owl": "Dev Baykuş dili", "all": "tüm diller"}
SENSE = {"darkvision": "karanlıkta görüş", "blindsight": "kör görüş", "tremorsense": "titreşim algısı", "truesight": "gerçek görüş", "keensense": "keskin algı",
         "passive Perception": "pasif Algı"}
MOVE = {"fly": "uçma", "swim": "yüzme", "climb": "tırmanma", "burrow": "kazma", "hover": "süzülür"}
ARMOR = [("scale mail barding", "pullu at zırhı"), ("natural armor", "doğal zırh"), ("hide armor", "deri zırh"), ("studded leather", "çivili deri"), ("leather armor", "deri zırh"), ("chain shirt", "zincir gömlek"),
         ("chain mail", "zincir zırh"), ("scale mail", "pullu zırh"), ("breastplate", "göğüslük"), ("half plate", "yarım plaka"), ("plate", "plaka zırh"), ("shield", "kalkan"),
         ("armor scraps", "zırh parçaları"), ("barding scraps", "at zırhı parçaları"), ("ring mail", "halkalı zırh"), ("coral armor", "mercan zırh"),
         ("with mage armor", "büyücü zırhıyla"), ("with barkskin", "ağaç kabuğu derisiyle"), ("barding", "at zırhı"), ("in humanoid form", "insansı biçimde")]
FORM = {"bear": "ayı", "boar": "yaban domuzu", "rat": "sıçan", "tiger": "kaplan", "wolf": "kurt", "bat": "yarasa"}
ATK = {"Bite": "Isırık", "Claw": "Pençe", "Claws": "Pençeler", "Tail": "Kuyruk", "Slam": "Çarpma", "Longsword": "Uzun kılıç", "Shortsword": "Kısa kılıç", "Scimitar": "Pala",
       "Shortbow": "Kısa yay", "Longbow": "Uzun yay", "Dagger": "Hançer", "Greataxe": "Büyük balta", "Javelin": "Cirit", "Spear": "Mızrak", "Gore": "Boynuz darbesi",
       "Hooves": "Toynaklar", "Tentacle": "Dokunaç", "Tentacles": "Dokunaçlar", "Sting": "İğne", "Club": "Sopa", "Greatclub": "Büyük sopa", "Mace": "Gürz", "Morningstar": "Topuz",
       "Handaxe": "El baltası", "Battleaxe": "Savaş baltası", "Light Crossbow": "Hafif arbalet", "Heavy Crossbow": "Ağır arbalet", "Rock": "Kaya", "Fist": "Yumruk",
       "Talons": "Pençeler", "Beak": "Gaga", "Tusk": "Diş", "Tusks": "Dişler", "Rapier": "Meç", "Greatsword": "Büyük kılıç", "Warhammer": "Savaş çekici", "Maul": "Balyoz",
       "Glaive": "Teber", "Halberd": "Teber", "Pike": "Kargı", "Trident": "Üç dişli mızrak", "Whip": "Kırbaç", "Sling": "Sapan", "Touch": "Dokunuş", "Pseudopod": "Yalancı ayak",
       "Unarmed Strike": "Silahsız vuruş", "Ram": "Toslama", "Horns": "Boynuzlar", "Quarterstaff": "Asa"}
NUM = {"one": "bir", "two": "iki", "three": "üç", "four": "dört", "five": "beş", "six": "altı"}
N_RE = "(" + "|".join(NUM) + ")"
FOOTER = re.compile(r"\s*Black Flag Roleplaying \d+\b")


def words(s, table):
    keys = sorted(table, key=len, reverse=True)
    return re.sub(r"(?<![\w’])(" + "|".join(re.escape(k) for k in keys) + r")(?![\w’])", lambda m: table[m.group(1)], s)


def meta(st):
    """'Small Beast' / 'Medium Swarm of Tiny Beasts' / 'Large Fiend (Demon)' → Türkçe."""
    sz, _, rest = st.partition(" ")
    sub = re.search(r"\((.+)\)", rest); base = re.sub(r"\(.+\)", "", rest).strip()
    if base.startswith("Swarm of"):
        tp = "sürü (" + " ".join(TYPE.get(w.rstrip("s"), SIZE.get(w, w).lower()) for w in base.split()[2:]) + ")"
    else:
        tp = " ".join(TYPE.get(w, w) for w in base.split())
    if sub: tp += " (" + ", ".join(SUB.get(x.strip(), x.strip()) for x in sub.group(1).split(",")) + ")"
    return f"{SIZE.get(sz, sz)} {tp}"


def speed(s):
    s = re.sub(r"\b(\w+) or hybrid form", lambda m: f"{FORM.get(m.group(1), m.group(1))} ya da karma biçimde", s)
    s = re.sub(r"\b(\w+) form\b", lambda m: f"{FORM.get(m.group(1), m.group(1))} biçiminde", s)
    s = re.sub(r"\b(fly \d+ ft\.) (bat)\b", lambda m: f"{m.group(1)} {FORM['bat']} biçiminde", s)
    if s.count("(") > s.count(")"): s += ")"
    return words(s, MOVE)


def senses(s):
    s = s.replace("(can’t sense beyond this radius)", "(bu menzilin ötesini algılayamaz)").replace("(blind beyond this radius)", "(bu menzilin ötesinde kör)")
    return words(s, SENSE)


def skills(s):
    return s.replace("Perception", "Algı").replace("Stealth", "Gizlilik").replace("without armor", "zırhsız")


def acnote(s):
    m = re.match(r"^\s*in humanoid form, (\d+) \(natural armor\)(?: in (\w+)(?: or hybrid)?(?: form)?)?\s*$", s)
    if m: return f"insansı biçimde; {FORM.get(m.group(2), 'hayvan') if m.group(2) else 'hayvan'} biçiminde {m.group(1)} (doğal zırh)"
    m = re.match(r"^(\d+) (with .+)$", s)
    if m: return f"{dict(ARMOR).get(m.group(2), m.group(2))} {m.group(1)}"
    for k, v in ARMOR: s = re.sub(r"(?<![\w])" + re.escape(k) + r"(?![\w])", v, s)
    return s


def langlist(s):
    parts = [p.strip() for p in re.split(r",\s*(?:and\s+)?|\s+and\s+", s) if p.strip()]
    tr = [LANG.get(p, p) for p in parts]
    return tr[0] if len(tr) == 1 else ", ".join(tr[:-1]) + " ve " + tr[-1]


def lang_item(p):
    p = p.strip()
    m = re.match(r"^telepathy (\d+ ft\.)$", p)
    if m: return "telepati " + m.group(1)
    m = re.match(r"^understands (.+?) but can’t speak(?: them)?$", p)
    if m:
        x = m.group(1)
        if x == "the languages it knew in life": return "hayattayken bildiği dilleri anlar ama konuşamaz"
        if x == "the languages of its creator": return "yaratıcısının dillerini anlar ama konuşamaz"
        if x == "the languages of its creator and the languages of the wearer of its amulet": return "yaratıcısının ve muskasını takanın dillerini anlar ama konuşamaz"
        return langlist(x) + " anlar ama konuşamaz"
    m = re.match(r"^(.+?) \(can’t speak in (\w+) form\)$", p)
    if m: return f"{lang_item(m.group(1))} ({FORM.get(m.group(2), m.group(2))} biçiminde konuşamaz)"
    m = re.match(r"^any " + N_RE + r" languages? \(usually (\w+)\)$", p)
    if m: return f"herhangi {NUM[m.group(1)]} dil (genellikle {LANG.get(m.group(2), m.group(2))})"
    m = re.match(r"^any " + N_RE + r" languages?$", p)
    if m: return f"herhangi {NUM[m.group(1)]} dil"
    m = re.match(r"^plus any " + N_RE + r" languages?$", p)
    if m: return f"ve herhangi {NUM[m.group(1)]} dil"
    m = re.match(r"^(.+?) plus (?:any|up to) " + N_RE + r"(?: other)? languages?$", p)
    if m: return f"{lang_item(m.group(1))} ve en çok {NUM[m.group(2)]} başka dil" if "up to" in p else f"{lang_item(m.group(1))} ve herhangi {NUM[m.group(2)]} dil"
    m = re.match(r"^(\w+) and one other language$", p)
    if m: return f"{LANG.get(m.group(1), m.group(1))} ve bir başka dil"
    if p in ("any languages it knew in life", "the languages it knew in life"): return "hayattayken bildiği diller"
    if p == "any languages the animating spirit knew in life": return "canlandıran ruhun hayattayken bildiği diller"
    if p == "one language known by its creator": return "yaratıcısının bildiği bir dil"
    return LANG.get(p, p)


def languages(s):
    if s.strip() in ("", "—"): return s
    # "understands A, B, and C but can’t speak": virgüller tek bir öğenin içinde kalır.
    out, buf = [], ""
    for p in re.split(r",\s*", s):
        buf = buf + ", " + p if buf else p
        if buf.startswith("understands") and "can’t speak" not in buf: continue
        out.append(lang_item(buf)); buf = ""
    if buf: out.append(lang_item(buf))
    return "".join((" " if x.startswith("ve ") else ", ") + x if i else x for i, x in enumerate(out))


def defense(s):
    """Direnç/bağışıklık/zayıflık: 'acid; bludgeoning, piercing, and slashing from nonmagical attacks | charmed | Undead Resilience'."""
    segs = []
    for seg in s.split(" | "):
        seg = seg.strip().rstrip(".")
        parts = []
        for g in seg.split("; "):
            m = re.match(r"^(.+?)(?: damage)? from (nonmagical|magical) attacks$", g)
            if m:
                parts.append(f"{'büyüsüz' if m.group(2) == 'nonmagical' else 'büyülü'} saldırılardan {words(m.group(1), DMG).replace(', and ', ' ve ').replace(' and ', ' ve ')}")
            else:
                parts.append(words(g, {**DMG, **COND}).replace(", and ", " ve ").replace(" and ", " ve "))
        segs.append("; ".join(parts))
    return " | ".join(segs)


def turkce(o):
    """o["e"] (özgün İngilizce alanlar) → Türkçe alanlar."""
    e = o["e"]
    o["meta"] = meta(e["type"]); o["speed"] = speed(e["speed"]); o["senses"] = senses(e["senses"]); o["languages"] = languages(e["languages"])
    o["res"] = defense(e["res"]); o["immun"] = defense(e["immun"]); o["vuln"] = defense(e["vuln"]); o["skills"] = skills(e["skills"]); o["acNote"] = acnote(e["acNote"])
    for a, n in zip(o["attacks"], e["attacks"]): a["name"] = ATK.get(n, n)
    return o


def temizle_metin(t):
    t = FOOTER.sub("", t)
    # İçi boş bölüm başlıkları ("EYLEMLER" ardından hemen başka başlık) atılır.
    t = re.sub(r"\n?[A-ZÇĞİÖŞÜ ]{6,}\n(?=\n[A-ZÇĞİÖŞÜ ]{6,}\n|\s*$)", "", t)
    return t.strip()


# ---------- eski veri dosyası: Türkçe alanlardan özgün İngilizceyi geri kur ----------
R_WORDS = {"asit": "acid", "ezici": "bludgeoning", "soğuk": "cold", "ateş": "fire", "kuvvet": "force", "şimşek": "lightning", "nekrotik": "necrotic", "delici": "piercing",
           "zehirlenmiş": "poisoned", "zehir": "poison", "psişik": "psychic", "ışıltı": "radiant", "kesici": "slashing", "gök gürültüsü": "thunder", **{v: k for k, v in COND.items()},
           "büyüsüz": "nonmagical", "saldırılar": "attacks", "ve": "and", "ya da": "or", "karanlıkta görüş": "darkvision", "kör görüş": "blindsight", "titreşim algısı": "tremorsense",
           "gerçek görüş": "truesight", "keskin algı": "keensense", "uçma": "fly", "yüzme": "swim", "tırmanma": "climb", "kazma": "burrow", "süzülür": "hover", "telepati": "telepathy",
           "Ortak": "Common", "Ejderce": "Draconic", "Orkça": "Orc", "Goblince": "Goblin", "Elfçe": "Elvish", "Cücece": "Dwarvish", "Devce": "Giant", "Abisal": "Abyssal",
           "İnfernal": "Infernal", "Gökçe": "Celestial", "İlkel dil": "Primordial", "Derin Ortak": "Undercommon", "Gnomca": "Gnomish", "Buçukça": "Halfling", "Derin Konuşma": "Deep Speech",
           "Void Konuşma": "Void Speech", "herhangi": "any", "dil": "languages"}
R_ARMOR = {"doğal zırh": "natural armor", "deri zırh": "leather armor", "çivili deri": "studded leather", "zincir gömlek": "chain shirt", "zincir zırh": "chain mail",
           "pullu zırh": "scale mail", "göğüslük": "breastplate", "yarım plaka": "half plate", "plaka zırh": "plate", "kalkan": "shield", "zırh parçaları": "armor scraps",
           "halkalı zırh": "ring mail"}
R_SIZE = {v: k for k, v in SIZE.items()}; R_TYPE = {v: k for k, v in TYPE.items()}; R_SUB = {v: k for k, v in SUB.items()}; R_ATK = {}
for k, v in ATK.items(): R_ATK.setdefault(v, k)
R_ATK["Pençeler"] = "Claws"; R_ATK["Teber"] = "Glaive"


def geri_meta(s):
    sz, _, rest = s.partition(" ")
    sub = re.search(r"\((.+)\)", rest); base = re.sub(r"\(.+\)", "", rest).strip()
    if base == "sürü":
        inner = sub.group(1).split(); return f"{R_SIZE[sz]} Swarm of {R_SIZE[inner[0].capitalize()]} {R_TYPE[inner[1]]}s"
    out = f"{R_SIZE[sz]} {R_TYPE.get(base, base)}"
    if sub: out += " (" + ", ".join(R_SUB.get(x.strip(), x.strip()) for x in sub.group(1).split(",")) + ")"
    return out


def geri(s):
    s = FOOTER.sub("", s)
    s = s.replace("anlar the dil bildiği hayattayken ama konuşamaz", "understands the languages it knew in life but can’t speak")
    s = s.replace("herhangi dil bildiği hayattayken", "any languages it knew in life")
    s = s.replace("anlar the dil of its creator ama konuşamaz", "understands the languages of its creator but can’t speak")
    s = s.replace("the dil bildiği hayattayken", "the languages it knew in life").replace("bildiği hayattayken", "knew in life")
    s = re.sub(r"\( konuşamaz (\w+) form\)", r"(can’t speak in \1 form)", s)
    s = s.replace("( sense beyond", "(can’t sense beyond").replace("passive Perception", "passive Perception")
    s = s.replace("damage büyüsüz saldırılar", "damage from nonmagical attacks").replace("büyüsüz saldırılar", "from nonmagical attacks")
    s = s.replace("damage magical saldırılar", "damage from magical attacks")
    s = re.sub(r"\banlar\b", "understands", s); s = re.sub(r"\bama konuşamaz\b", "but can’t speak", s)
    s = words(s, R_WORDS)
    return s.replace("Celestial Resilience", "Celestial Resilience").strip()


def geri_ac(s):
    s = s.replace("in humanoid form, 11 (doğal zırh", "in humanoid form, 11 (natural armor) in bear") if s.endswith("(doğal zırh") else s
    return words(s, R_ARMOR)


def geri_skills(s): return s.replace("Algı", "Perception").replace("Gizlilik", "Stealth").replace("zırhsız", "without armor")


SAHUAGIN_TRAITS = """Blood Frenzy. The sahuagin has advantage on melee attack rolls against any creature that doesn’t have all its HP.
Limited Amphibiousness. The sahuagin can breathe air and water, but it needs to be submerged at least once every 4 hours to avoid suffocating.
Shark Telepathy. The sahuagin can magically command any shark within 120 feet of it, using a limited telepathy.

EYLEMLER
Multiattack. The sahuagin makes one Bite attack and one Claws or Trident attack.
Trident. Melee or Ranged Weapon Attack: +3 to hit, reach 5 ft. or range 20/60 ft., one target. Hit: 3 (1d6) piercing damage, or 4 (1d8) piercing damage if used with two hands to make a melee attack. If the target is wielding a weapon or shield, it must succeed on a DC 11 DEX save or drop the weapon or shield (the sahuagin’s choice if the target is wielding both).

TEPKİLER
Circling Sharks. If the sahuagin ends its turn within 10 feet of at least two other friendly sahuagin or sharks, the sahuagin can snap its teeth at one creature within 15 feet of it that it can see and that can see or hear it. The target must succeed on a DC 11 WIS save or be frightened until the end of its next turn."""


# Kaynak metinde zırh satırı iki satıra taştığı için bu üç likantropun can puanı ve hızı okunamamıştı.
# Hız aynı ailedeki diğerleriyle aynı biçimde yazıldı; can puanı tehlike derecesine göre tahmindir ve kartta belirtilir.
ONARIM = {"Werebear": (114, "30 ft. (40 ft., climb 30 ft. bear form)"), "Wereboar": (95, "30 ft. (40 ft. boar form)"), "Werewolf": (76, "30 ft. (40 ft. wolf form)")}


def onar(o):
    """Kaynak metinden yanlış okunan birkaç yaratığı düzeltir (build.py de çağırır)."""
    e = o.get("e")
    if o["en"] in ONARIM and o["hp"] == 1:
        o["hp"], sp = ONARIM[o["en"]]; o["tahmin"] = "hp"
        if e: e["speed"] = sp
        else: o["speed"] = sp
    if o["en"] == "Sahuagin" and not o["traits"].strip():
        o["ab"] = {"str": 10, "dex": 10, "con": 12, "int": 12, "wis": 12, "cha": 8}; o["traits"] = SAHUAGIN_TRAITS
        o["attacks"] = [{"name": "Isırık", "bonus": "+3", "dmg": "1d6", "type": "delici"}, {"name": "Pençeler", "bonus": "+3", "dmg": "2d4", "type": "kesici"},
                        {"name": "Üç dişli mızrak", "bonus": "+3", "dmg": "1d6", "type": "delici"}]
        if e: e["languages"] = "Sahuagin"; e["attacks"] = ["Bite", "Claws", "Trident"]
        else: o["languages"] = "Sahuagin"
    return o


def eski_dosyayi_duzelt(o):
    onar(o)
    if "e" not in o:
        o["e"] = {"type": geri_meta(o["meta"]), "speed": geri(o["speed"]), "senses": geri(o["senses"]), "languages": geri(o["languages"]),
                  "res": geri(o["res"]), "immun": geri(o["immun"]), "vuln": geri(o["vuln"]), "skills": geri_skills(o["skills"]), "acNote": geri_ac(o["acNote"]),
                  "attacks": [R_ATK.get(a["name"], a["name"]) for a in o["attacks"]]}
    o["traits"] = temizle_metin(o["traits"])
    return turkce(o)


if __name__ == "__main__":
    p = sys.argv[1]; d = json.load(open(p, encoding="utf-8"))
    d = [eski_dosyayi_duzelt(o) for o in d]
    json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(len(d), "yaratık düzeltildi")
