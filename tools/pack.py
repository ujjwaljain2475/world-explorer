"""Merge 2x2 blocks of 1024px tiles into 2048px files (level 0 stays 1024px). usage: pack.py <in dir> <out dir>"""
import sys, os
from PIL import Image
from multiprocessing import Pool
src, dst = sys.argv[1:3]
def job(a):
    kind, f, X, Y = a; dem = kind == 'dem'; n = 1 if f == 0 else 2
    im = Image.new('RGB', (1024*n, 1024*n), (128, 0, 0) if dem else (10, 28, 58)); some = False
    for i in range(n):
        for j in range(n):
            p = f'{src}/{kind}/{f}-{X*n+i}-{Y*n+j}.webp'
            if os.path.exists(p): im.paste(Image.open(p).convert('RGB'), (i*1024, j*1024)); some = True
    if not some: return 0
    q = f'{dst}/{kind}/{f}-{X}-{Y}.webp'
    im.save(q, lossless=True, quality=50, method=3) if dem else im.save(q, quality=80, method=5)
    return os.path.getsize(q)
if __name__ == '__main__':
    for k in ('img', 'dem'): os.makedirs(f'{dst}/{k}', exist_ok=True)
    jobs = [(k, f, x, y) for f in range(4, -1, -1) for k in ('dem', 'img') for x in range(max(1, 2**(f-1)) if f else 1) for y in range(max(1, 2**(f-1)) if f else 1)]
    with Pool(4) as p: r = p.map(job, jobs, chunksize=1)
    print(sum(1 for v in r if v), 'files', round(sum(r)/1e6, 1), 'MB, largest', round(max(r)/1e6, 2), 'MB')
