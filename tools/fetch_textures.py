"""Fetch CC0 PBR scans from Poly Haven and pack them into the two atlas inputs
used by src/materials/Atlas.js:  <i>_a.jpg = albedo*AO, <i>_n.jpg = (nx, ny, roughness)."""
import json, urllib.request, sys, os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageChops
import numpy as np
RAW, OUT = sys.argv[1], sys.argv[2]
LAYERS = ["concrete_floor_damaged_01","concrete_floor_worn_001","cracked_concrete_wall","damaged_plaster",
 "castle_brick_02_red","metal_plate_02","rust_coarse_01","rusty_metal_04","gravel_floor_02",
 "weathered_brown_planks","brown_leather","brown_mud_leaves_01","concrete_moss","old_planks_02","large_sandstone_blocks","rocky_gravel"]
UA = {"User-Agent":"three-scene-asset-fetch/1.0"}
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=50).read()
def one(a):
    f = json.loads(get(f"https://api.polyhaven.com/files/{a}"))
    out = {}
    for key, names in dict(d=["Diffuse","diff","Color"], n=["nor_gl"], r=["Rough","rough"], o=["AO","ao"]).items():
        for nm in names:
            if nm in f:
                url = f[nm]["1k"]["jpg"]["url"]; p = f"{RAW}/{a}_{key}.jpg"
                if not os.path.exists(p): open(p,"wb").write(get(url))
                out[key] = p; break
    return a, out
res = dict(ThreadPoolExecutor(8).map(one, LAYERS))
S=1024
for i,a in enumerate(LAYERS):
    r=res[a]; op=lambda k,m: np.asarray(Image.open(r[k]).convert(m).resize((S,S),Image.LANCZOS)).astype(np.float32)
    d=op("d","RGB"); ao=op("o","L")[...,None]/255 if "o" in r else 1.0
    Image.fromarray(np.clip(d*(0.35+0.65*ao)**0.6,0,255).astype(np.uint8)).save(f"{OUT}/{i:02d}_a.jpg",quality=90)
    n=op("n","RGB"); ro=op("r","L") if "r" in r else np.full((S,S),200,np.float32)
    Image.fromarray(np.dstack([n[...,0],n[...,1],ro]).astype(np.uint8)).save(f"{OUT}/{i:02d}_n.jpg",quality=92,subsampling=0)
    print(i,a,sorted(r), d.reshape(-1,3).mean(0).round())
json.dump(LAYERS,open(f"{OUT}/layers.json","w"))
