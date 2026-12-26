"""4K Blue Marble upsampled to 16384px mercator, with land and water colours split along the real coastline from the elevation data."""
import numpy as np, os, math, time
from PIL import Image, ImageFilter
from multiprocessing import Pool
N=16384; S=1024; OUT='bundle/img'
E=np.asarray(Image.open('earth-blue-marble.jpg').convert('RGB')).astype(np.float32); EH,EW=E.shape[:2]
H=np.load('H6.npy',mmap_mode='r')
# land fraction of every 4K source pixel, from the DEM
lat=lambda v: np.degrees(np.arctan(np.sinh(np.pi*(1-2*v))))
def frac():
    la=90-(np.arange(EH)+.5)/EH*180; la=np.clip(la,-85.05,85.05); out=np.zeros((EH,EW),np.float32)
    land=(np.asarray(H)!=0)
    for d in (-.33,0,.33):
        my=np.clip((1-np.arcsinh(np.tan(np.radians(la+d*180/EH)))/np.pi)/2*N,0,N-1).astype(int); out+=land[my].reshape(EH,EW,4).mean(-1)/3
    return out
F=frac(); F[:int((90-84)/180*EH)]=0; F[int((90+60)/180*EH):]=1   # polar ice is left as photographed
def spread(mask): # push pure land (or pure water) colour across the coast
    w=mask.astype(np.float32)[...,None]; c=E*w; out=c.copy(); have=mask.copy()
    for _ in range(7):
        s=sum(np.roll(np.roll(c,i,0),j,1) for i in(-1,0,1) for j in(-1,0,1)); n=sum(np.roll(np.roll(w,i,0),j,1) for i in(-1,0,1) for j in(-1,0,1))
        new=(n[...,0]>0)&~have; out[new]=(s/np.maximum(n,1))[new]; have|=new; c=np.where(have[...,None],out,0); w=have.astype(np.float32)[...,None]
    out[~have]=E[~have]; return Image.fromarray(np.clip(out,0,255).astype(np.uint8))
def job(a):
    x,y=a; L,W=IMS; res=[]
    for im in (L,W):
        t=Image.new('RGB',(S,S))
        for i in range(0,S,64):
            a0,a1=float(lat((y+i/S)/16)),float(lat((y+(i+64)/S)/16)); t.paste(im.resize((S,64),Image.BICUBIC,box=(x*EW/16,(90-a0)/180*EH,(x+1)*EW/16,(90-a1)/180*EH)),(0,i))
        res.append(np.asarray(t).astype(np.float32))
    m=Image.fromarray(((np.asarray(H[y*S:y*S+S,x*S:x*S+S])!=0)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)); m=np.asarray(m).astype(np.float32)[...,None]/255
    la=float(lat((y+.5)/16)); 
    if la<-60: m=m*0+1
    im=Image.fromarray(np.clip(res[0]*m+res[1]*(1-m),0,255).astype(np.uint8)); im.save(f'{OUT}/4-{x}-{y}.webp',quality=78,method=4); return x,y,np.asarray(im.resize((512,512),Image.BOX))
if __name__=='__main__':
    t=time.time(); IMS=(spread(F>.97),spread(F<.03)); print('split',round(time.time()-t,1))
    half=np.zeros((N//2,N//2,3),np.uint8)
    with Pool(4) as p:
        for x,y,h in p.imap_unordered(job,[(x,y) for x in range(16) for y in range(16)],4): half[y*512:y*512+512,x*512:x*512+512]=h
    im=Image.fromarray(half)
    for f in (3,2,1,0):
        n=2**f
        for x in range(n):
            for y in range(n): im.crop((x*S,y*S,x*S+S,y*S+S)).save(f'{OUT}/{f}-{x}-{y}.webp',quality=82,method=4)
        if f: im=im.resize((im.width//2,)*2,Image.BOX)
    fs=[os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)]; print(len(fs),'files',round(sum(fs)/1e6,1),'MB',round(time.time()-t,1),'s')
