"""Stitch terrarium z6 tiles -> 1024px lossless WebP files (each holds 2x2 512px tiles)."""
import numpy as np, os, io, sys, math
from PIL import Image
N=64*256
H=np.zeros((N,N),np.int16)
for x in range(64):
    for y in range(64):
        a=np.asarray(Image.open(f'dem6/{x}_{y}.png').convert('RGB')).astype(np.float32)
        H[y*256:y*256+256,x*256:x*256+256]=np.round(a[...,0]*256+a[...,1]+a[...,2]/256-32768)
# real land below sea level: keep negatives only inside these boxes (w,s,e,n)
BASINS=[(35.2,30.6,35.8,33.0),(46,36,55,48),(-117.3,35.5,-116.2,37),(88,42,90.5,43.5),(-116.6,32.6,-115,33.9),(39.8,12,42,15),(25.5,28.4,29.5,30.6),(136,-30,138.5,-27.5),(3.3,51,7.3,53.6)]
def px(lon): return int((lon+180)/360*N)
def py(lat): return int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*N)
keep=np.zeros((N,N),bool)
for w,s,e,n in BASINS: keep[py(n):py(s),px(w):px(e)]=True
H[(H<0)&~keep]=0
np.save('H6.npy',H)
def enc(h):
    v=h.astype(np.int32)+32768
    return Image.fromarray(np.stack([v>>8,v&255,np.zeros_like(v)],-1).astype(np.uint8))
def quant(h):
    a=h.astype(np.int32); q=np.where(np.abs(a)<100,2,np.where(np.abs(a)<1000,5,10)); 
    r=(np.round(a/q)*q).astype(np.int32); r[(a!=0)&(r==0)]=np.sign(a[(a!=0)&(r==0)]); return r
out='bundle/dem'; os.makedirs(out,exist_ok=True)
tot=cnt=0; lvl=H
# file zoom f: 2^f x 2^f files of 1024 => f=4 full res
for f in range(4,-1,-1):
    n=2**f; s=0;c=0
    for x in range(n):
        for y in range(n):
            t=lvl[y*1024:y*1024+1024,x*1024:x*1024+1024]
            if not t.any(): continue
            p=f'{out}/{f}-{x}-{y}.webp'; enc(quant(t)).save(p,lossless=True,quality=60,method=4); s+=os.path.getsize(p); c+=1
    print('f',f,c,'files',round(s/1e6,2),'MB',flush=True); tot+=s;cnt+=c
    if f: 
        L=lvl.astype(np.float32); lvl=np.round((L[::2,::2]+L[1::2,::2]+L[::2,1::2]+L[1::2,1::2])/4).astype(np.int16)
print(cnt,tot/1e6)
