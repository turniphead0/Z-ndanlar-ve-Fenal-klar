# Black Flag Roleplaying Reference Document v0.2 (ORC License) metninden 5e hazır yaratık verisini üretir.
# Kullanım: python3 tools/yaratik/parse.py <bfrd.txt> raw.json && python3 tools/yaratik/build.py raw.json web/veri/yaratiklar-5e.json tools/yaratik
import re, json, sys
L=open(sys.argv[1],encoding="utf-8").read().split("\n")
L=[l.rstrip() for l in L]
mons=[]; i=0
hdr=re.compile(r"^(.+?) CR ([0-9/]+)\s*$")
while i<len(L):
    if L[i].startswith("Armor Class") and i>=2 and hdr.match(L[i-2]):
        name,cr=hdr.match(L[i-2]).groups(); sizetype=L[i-1]
        j=i; block=[]
        while j<len(L):
            if j>i and j+2<len(L) and L[j+2].startswith("Armor Class") and hdr.match(L[j]): break
            block.append(L[j]); j+=1
        mons.append((name.strip(),cr,sizetype.strip(),block)); i=j
    else: i+=1
print(len(mons))
out=[]
for name,cr,st,b in mons:
    # drop page footer lines like "328 Monsters" and empty
    b=[x for x in b if x.strip() and not re.match(r"^\d+ (Monsters|Animals)\s*$",x) and not re.match(r"^(Monsters|Animals) \d+\s*$",x)]
    m={"n":name,"cr":cr,"st":st}
    k=0
    def take(prefix):
        global k
        if k<len(b) and b[k].startswith(prefix):
            v=b[k][len(prefix):].strip(); k+=1; return v
        return ""
    m["ac"]=take("Armor Class"); m["hp"]=take("Hit Points"); m["spd"]=take("Speed")
    misc=[]
    while k<len(b) and not b[k].startswith("STR DEX CON"):
        misc.append(b[k]); k+=1
    m["misc"]=misc
    if k<len(b): k+=1; m["mods"]=b[k] if k<len(b) else ""; k+=1
    m["rest"]=b[k:]
    out.append(m)
json.dump(out,open(sys.argv[2],"w"),ensure_ascii=False,indent=0)
