"""Zar Masası'nın kendi yazdığı başlangıç maceraları (CC BY 4.0).

Açık lisanslı ücretsiz bir macerası bulunmayan sistemler için kısa, tek oturumluk Türkçe maceralar.
Her macera web/ext/maceralar/<id>.json olarak yazılır; biçim maceralar.js'nin load() işlevinin beklediği biçimdir.
Karakter ve canavar kartları tools/maceralar/ozgun_taban.json'daki sistem varsayılanlarının üstüne yazılır.

Çalıştırma: python3 tools/maceralar/ozgun.py
"""
import copy, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.dirname(os.path.abspath(__file__))
TABAN = json.load(open(os.path.join(HERE, "ozgun_taban.json"), encoding="utf-8"))
# 5e kartları uygulamanın hazır yaratık kütüphanesinden (Black Flag RD, ORC) HAZIR5E.toCard ile alınmıştır.
KART5E = json.load(open(os.path.join(HERE, "ozgun_5e.json"), encoding="utf-8"))
OUT = os.path.join(ROOT, "web", "ext", "maceralar")
T = 1793000000000
CREDIT = "Zar Masası (özgün macera)"
LIC = "CC BY 4.0"
LIC_URL = "https://creativecommons.org/licenses/by/4.0/"
SRC = "https://github.com/turniphead0/Z-ndanlar-ve-Fenal-klar/tree/main/tools/maceralar"


def merge(base, over):
    out = copy.deepcopy(base)
    for k, v in over.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def coc_char(o):
    """d100 Kozmik Korku araştırmacısı: beceriler ad → değer sözlüğüyle verilir, türetilmiş değerler hesaplanır."""
    sk = o.pop("sk", {})
    c = merge(TABAN["coc7"]["char"], o)
    names = {s["n"] for s in c["skills"]}
    for n in sk:
        assert n in names, "bilinmeyen beceri: " + n
    for s in c["skills"]:
        if s["n"] in sk:
            s["val"] = sk[s["n"]]
        elif s["base"] == "dex2":
            s["val"] = c["ch"]["dex"] // 2
        elif s["n"] == "Ana Dil":
            s["val"] = c["ch"]["edu"]
    ch = c["ch"]
    c["hp"] = c["hpMax"] = (ch["con"] + ch["siz"]) // 10
    c["mp"] = ch["pow"] // 5
    c["san"] = c["sanStart"] = ch["pow"]
    return c


def yze_char(o):
    sk = o.pop("sk", {})
    at = o.pop("at", [3, 3, 3, 3])
    c = merge(TABAN["yze"]["char"], o)
    c["attrs"] = [{"name": a["name"], "max": v, "cur": v} for a, v in zip(c["attrs"], at)]
    names = {s["name"] for s in c["skills"]}
    for n in sk:
        assert n in names, "bilinmeyen beceri: " + n
    for s in c["skills"]:
        s["val"] = sk.get(s["name"], 0)
    return c


def pages_of(a):
    """Senaryo metnini maceranın kendi alanlarından sayfalara dizer: giriş, bölümler, kişiler ve yaratıklar, son."""
    g = a["guide"]
    p1 = [a["title"].upper(), a["tagline"], "",
          f"{a['length']}, {a['players']} için · {a['sysName']}",
          *(a.get("byline") or [f"Yazan: Zar Masası · Lisans: {LIC} ({LIC_URL})",
          "Bu macerayı serbestçe oynayabilir, değiştirebilir ve paylaşabilirsin; kaynağını belirtmen yeterli."]), "",
          "HİKÂYENİN ÖZÜ", g["premise"], "", "KANCA", g["hook"], "", "AKIŞ", g["structure"], "",
          "YÖNETİCİNİN BİLMESİ GEREKENLER"] + ["• " + s for s in g["secrets"]]
    p2 = ["BÖLÜMLER", ""]
    for i, m in enumerate(a["modules"], 1):
        p2 += [f"{i}. {m['title'].upper()}", m["summary"], "Amaç: " + m["goal"]]
        for s in m.get("scenes", []):
            p2.append(f"• {s['title']}: {s['note']}")
        if m.get("clues"):
            p2.append("İpuçları: " + " · ".join(m["clues"]))
        p2.append("")
    p3 = ["KİŞİLER", ""]
    for n in a["npcs"]:
        p3 += [f"{n['name']} ({n['role']})", n["description"], "İstediği: " + n["motivation"]]
        if n.get("secret"):
            p3.append("Sırrı: " + n["secret"])
        p3.append("")
    p3 += ["YARATIKLAR VE TEHDİTLER", ""]
    for m in a["monsters"]:
        p3 += [m["name"] + (" · " + m["meta"] if m.get("meta") else ""), m.get("_text", "") or "", ""]
    p4 = ["OYUNU YÖNETMEK", ""] + ["• " + s for s in g["pacing"]] + ["", "TIKANIRSA"] + ["• " + s for s in g["ifStuck"]] + \
         ["", "SON", g["ending"]]
    if a.get("extraPage"):
        p4 += ["", *a["extraPage"]]
    p5 = ["ATIF VE LİSANS", ""] + a["licensePage"] if a.get("licensePage") else ["ATIF VE LİSANS", "",
          f"{a['title']}, Zar Masası için özgün olarak yazılmıştır ve Creative Commons Atıf 4.0 Uluslararası (CC BY 4.0) lisansıyla yayımlanmıştır: {LIC_URL}",
          "Paylaşırken ya da uyarlarken şöyle atıf yapabilirsin: \"" + a["title"] + ", Zar Masası, CC BY 4.0\".",
          f"Kaynak dosyalar: {SRC}", "",
          a.get("rulesNote", "Kural terimleri uygulamadaki sistemin açık lisanslı kurallarından gelir; ayrıntılar uygulamanın README dosyasındaki lisans tablosunda yazar.")]
    return ["\n".join(x).strip() for x in (p1, p2, p3, p4, p5)]


def build(a):
    pre = a["id"]
    mods = []
    for i, m in enumerate(a["modules"]):
        mods.append({"id": f"{pre}-md{i}", "title": m["title"], "pages": [2, 2], "summary": m["summary"], "goal": m["goal"],
                     "scenes": [{"title": s["title"], "page": 2, "note": s["note"]} for s in m.get("scenes", [])],
                     "npcs": m.get("npcs", []), "clues": m.get("clues", []), "maps": [], "handouts": m.get("handouts", [])})
    npcs = [{"id": f"{pre}-np{i}", "page": 3, "secret": "", **n} for i, n in enumerate(a["npcs"])]
    hos = [{"id": f"{pre}-ho{i}", "page": 1, **h} for i, h in enumerate(a.get("handouts", []))]
    clues = [{"id": f"{pre}-cl{i}", "text": c, "page": 2} for i, c in enumerate(a.get("clues", []))]
    sysk = a["sys"]
    chars = {}
    for i, c in enumerate(a.get("chars", [])):
        c = copy.deepcopy(c)
        if sysk == "coc7":
            o = coc_char(c)
        elif sysk == "yze":
            o = yze_char(c)
        else:
            o = merge(TABAN[sysk]["char"], c)
        o["id"] = f"{pre}-c{i}"
        o["player"] = "Hazır karakter"
        o["updated"] = T
        chars[o["id"]] = o
    mons = {}
    for i, m in enumerate(a["monsters"]):
        mm = m
        m = {k: v for k, v in m.items() if not k.startswith("_") and k != "lib"}
        o = merge(KART5E[a_lib] if (a_lib := mm.get("lib")) else TABAN[sysk]["monster"], m)
        if mm.get("lib") and m.get("notes"):
            o["notes"] = m["notes"] + "\n" + KART5E[mm["lib"]]["notes"]
        if mm.get("lib") and m.get("hpMax"):
            o["hp"] = m["hpMax"]
        o["id"] = f"{pre}-mo{i}"
        o["updated"] = T
        mons[o["id"]] = o
    notes = {f"{pre}-n0": {"id": f"{pre}-n0", "title": a["playerNote"][0], "cat": "Mekan", "pinned": True, "updated": T, "body": a["playerNote"][1]}}
    prep = "\n".join(f"{i}. {s}" for i, s in enumerate(a["prep"], 1))
    dmn = {f"{pre}-dn0": {"id": f"{pre}-dn0", "title": a["title"] + ": oturum hazırlığı", "pinned": True, "updated": T, "body": prep}}
    doc = {"pages": pages_of(a),
           "scenario": {"guide": a["guide"], "modules": mods, "npcs": npcs, "handouts": hos, "maps": [], "clues": clues},
           "chars": chars, "monsters": mons, "maps": {}, "dmnotes": dmn, "notes": notes}
    with open(os.path.join(OUT, pre + ".json"), "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    return {"id": pre, "sys": sysk, "title": a["title"], "level": a["level"], "players": a["players"], "length": a["length"],
            "summary": a["summary"], "credit": a.get("credit", CREDIT), "license": a.get("license", LIC), "licenseUrl": a.get("licenseUrl", LIC_URL), "source": a.get("source", SRC)}


from ozgun_icerik import MACERALAR  # noqa: E402  (içerik ayrı dosyada)

if __name__ == "__main__":
    # Katalog kayıtları web/ext/maceralar.js içindeki LIST.push'a elle eklenir; burada yazdırılır.
    for c in (build(a) for a in MACERALAR):
        print(json.dumps(c, ensure_ascii=False))
