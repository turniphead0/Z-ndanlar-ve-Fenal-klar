import json, re, sys
sys.path.insert(0, sys.argv[3])
from names import tr_name
from ceviri import turkce, temizle_metin, onar, FOOTER
d=json.load(open(sys.argv[1]))
SIZE={"Tiny":("Minik",1),"Small":("Küçük",1),"Medium":("Orta",1),"Large":("Büyük",2),"Huge":("Devasa",3),"Gargantuan":("Muazzam",4)}
TYPE={"Aberration":"sapkın","Beast":"hayvan","Celestial":"göksel","Construct":"yapı","Dragon":"ejder","Elemental":"elemental","Fey":"peri","Fiend":"iblis","Giant":"dev","Humanoid":"insansı",
 "Monstrosity":"canavar","Ooze":"balçık","Plant":"bitki","Undead":"ölümsüz","Swarm":"sürü"}
SUB={"Any Lineage":"herhangi bir soy","Demon":"iblis","Devil":"şeytan","Angel":"melek","Animal":"hayvan","Shapechanger":"şekil değiştiren","Lycanthrope":"likantrop","Outsider":"dış düzlemli"}
WORDS={"acid":"asit","bludgeoning":"ezici","cold":"soğuk","fire":"ateş","force":"kuvvet","lightning":"şimşek","necrotic":"nekrotik","piercing":"delici","poison":"zehir","psychic":"psişik",
 "radiant":"ışıltı","slashing":"kesici","thunder":"gök gürültüsü","blinded":"kör","charmed":"büyülenmiş","deafened":"sağır","exhaustion":"bitkinlik","frightened":"korkmuş","grappled":"tutulmuş",
 "incapacitated":"aciz","paralyzed":"felçli","petrified":"taşlaşmış","poisoned":"zehirlenmiş","prone":"yere düşmüş","restrained":"bağlı","stunned":"sersemlemiş","unconscious":"baygın",
 "invisible":"görünmez","bleeding":"kanayan","confused":"şaşkın","dazed":"sersem","slowed":"yavaşlamış","weakened":"zayıflamış","nonmagical":"büyüsüz","attacks":"saldırılar","from":"","and":"ve","or":"ya da",
 "darkvision":"karanlıkta görüş","blindsight":"kör görüş","tremorsense":"titreşim algısı","truesight":"gerçek görüş","keensense":"keskin algı","fly":"uçma","swim":"yüzme","climb":"tırmanma","burrow":"kazma","hover":"süzülür",
 "telepathy":"telepati","Common":"Ortak","understands":"anlar","but":"ama","can’t":"","speak":"konuşamaz","any":"herhangi","languages":"dil","it":"","knew":"bildiği","in":"","life":"hayattayken","Draconic":"Ejderce","Orc":"Orkça","Goblin":"Goblince","Elvish":"Elfçe","Dwarvish":"Cücece","Giant":"Devce","Abyssal":"Abisal","Infernal":"İnfernal","Celestial":"Gökçe","Primordial":"İlkel dil","Sylvan":"Silvan","Undercommon":"Derin Ortak","Gnomish":"Gnomca","Halfling":"Buçukça","Deep":"Derin","Speech":"Konuşma"}
def trw(s):
    return re.sub(r"[A-Za-z’']+", lambda m: WORDS.get(m.group(0), m.group(0)), s).replace("  "," ").strip()
ACN={"natural armor":"doğal zırh","hide armor":"deri zırh","leather armor":"deri zırh","studded leather":"çivili deri","chain shirt":"zincir gömlek","chain mail":"zincir zırh","scale mail":"pullu zırh",
 "breastplate":"göğüslük","half plate":"yarım plaka","plate":"plaka zırh","shield":"kalkan","armor scraps":"zırh parçaları","ring mail":"halkalı zırh"}
def acnote(s):
    s=s.strip("() ")
    for k,v in ACN.items(): s=s.replace(k,v)
    return s
SEC={"ACTIONS":"EYLEMLER","BONUS ACTIONS":"BONUS EYLEMLER","REACTIONS":"TEPKİLER","LEGENDARY ACTIONS":"EFSANEVİ EYLEMLER","LAIR ACTIONS":"İN EYLEMLERİ","MYTHIC ACTIONS":"MİTİK EYLEMLER"}
out=[]
HEAD=re.compile(r"^[A-Z][\w’'\-]*( ([A-Z][\w’'\-]*|of|the|and|to|in|a|an|on|with|from|\([^)]*\)))*\.\s")
ATK={"Bite":"Isırık","Claw":"Pençe","Claws":"Pençeler","Tail":"Kuyruk","Slam":"Çarpma","Longsword":"Uzun kılıç","Shortsword":"Kısa kılıç","Scimitar":"Pala","Shortbow":"Kısa yay","Longbow":"Uzun yay",
 "Dagger":"Hançer","Greataxe":"Büyük balta","Javelin":"Cirit","Spear":"Mızrak","Gore":"Boynuz darbesi","Hooves":"Toynaklar","Tentacle":"Dokunaç","Tentacles":"Dokunaçlar","Sting":"İğne","Club":"Sopa",
 "Greatclub":"Büyük sopa","Mace":"Gürz","Morningstar":"Topuz","Handaxe":"El baltası","Battleaxe":"Savaş baltası","Light Crossbow":"Hafif arbalet","Heavy Crossbow":"Ağır arbalet","Rock":"Kaya",
 "Fist":"Yumruk","Talons":"Pençeler","Beak":"Gaga","Tusk":"Diş","Tusks":"Dişler","Rapier":"Meç","Greatsword":"Büyük kılıç","Warhammer":"Savaş çekici","Maul":"Balyoz","Glaive":"Teber","Halberd":"Teber",
 "Pike":"Kargı","Trident":"Üç dişli mızrak","Whip":"Kırbaç","Sling":"Sapan","Touch":"Dokunuş","Pseudopod":"Yalancı ayak","Unarmed Strike":"Silahsız vuruş","Ram":"Toslama","Horns":"Boynuzlar","Quarterstaff":"Asa"}
for m in d:
    en=m["n"]; tr=tr_name(en)
    st=m["st"]; sz=st.split()[0]; rest=st[len(sz):].strip()
    sub=re.search(r"\((.+)\)",rest); base=re.sub(r"\(.+\)","",rest).strip()
    if base.startswith("Swarm of"):
        tp="sürü ("+" ".join(TYPE.get(w.rstrip("s"),SIZE.get(w,(w,))[0].lower() if w in SIZE else w) for w in base.split()[2:])+")"
    else: tp=" ".join(TYPE.get(w,w) for w in base.split())
    if sub: tp+=" ("+", ".join(SUB.get(x.strip(),x.strip()) for x in sub.group(1).split(","))+")"
    meta=f"{SIZE.get(sz,(sz,1))[0]} {tp}"
    acm=re.match(r"(\d+)\s*(.*)",m["ac"]); ac=int(acm.group(1)) if acm else 10; acn=acnote(acm.group(2)) if acm else ""
    hpm=re.match(r"(\d+)",m["hp"]); hp=int(hpm.group(1)) if hpm else 1
    spd=trw(m["spd"])
    # misc
    fields={"Perception":"","Resistant":"","Immune":"","Vulnerable":"","Senses":"","Languages":""}; last=None
    for line in m["misc"]:
        key=next((k for k in fields if line.startswith(k+" ") or line==k),None)
        if key: last=key; fields[key]=line[len(key):].strip()
        elif last: fields[last]+=" "+line.strip()
    perc=fields["Perception"]
    perc=re.sub(r"^(\d+)",r"Perception \1",perc); perc=perc.replace(" Stealth "," · Stealth ")
    mods=m.get("mods","").replace("−","-").replace("–","-").split()
    if len(mods)!=6: mods=["+0"]*6
    ab=dict(zip(["str","dex","con","int","wis","cha"],[max(1,10+2*int(x)) for x in mods]))
    # paragraphs
    paras=[]; sec=None; stop=False
    for line in m["rest"]:
        s=line.strip()
        if s in SEC: sec=s; paras.append(("H",SEC[s])); continue
        if re.fullmatch(r"[A-Z0-9’'\-, ]{4,}",s) and s not in SEC: break  # next family heading / lore
        if HEAD.match(s+" ") or not paras or paras[-1][0]=="H":
            paras.append(("P",s,sec))
        else:
            prev=paras[-1]; paras[-1]=("P",(prev[1][:-1] if prev[1].endswith("-") else prev[1]+" ")+s,prev[2])
    attacks=[]; text=[]
    for p in paras:
        if p[0]=="H": text.append("\n"+p[1]); continue
        s=p[1]
        am=re.match(r"^(.+?)\.\s+(Melee|Ranged|Melee or Ranged) (Weapon|Spell) Attack:\s*([+\-−]\d+) to hit.*?Hit:\s*\d+\s*\(([\dd +\-−]+)\)\s*([a-z]+) damage",s)
        if am and p[2]=="ACTIONS":
            attacks.append({"en":am.group(1),"name":ATK.get(am.group(1),am.group(1)),"bonus":am.group(4).replace("−","-"),"dmg":am.group(5).replace(" ","").replace("−","-"),"type":WORDS.get(am.group(6),am.group(6))})
            extra=s[am.end():].strip(" .")
            if len(extra)>3: text.append(s)
            continue
        text.append(s)
    clean=lambda x: FOOTER.sub("",x).strip()
    e={"type":st,"speed":clean(m["spd"]),"senses":clean(fields["Senses"]),"languages":clean(fields["Languages"]),"res":clean(fields["Resistant"]),"immun":clean(fields["Immune"]),
       "vuln":clean(fields["Vulnerable"]),"skills":perc,"acNote":acm.group(2).strip("() ") if acm else "","attacks":[a.pop("en") for a in attacks]}
    out.append(turkce(onar({"n":tr,"en":en,"cr":m["cr"],"size":SIZE.get(sz,(sz,1))[1],"ac":ac,"hp":hp,"ab":ab,"attacks":attacks,"traits":temizle_metin("\n".join(text)),"e":e})))
json.dump(out,open(sys.argv[2],"w"),ensure_ascii=False,separators=(",",":"))
print(len(out), sum(len(o["attacks"]) for o in out))
