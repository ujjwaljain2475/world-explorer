import concurrent.futures as cf, urllib.request, os, sys, time
Z=6
def get(t):
    x,y=t; p=f'dem6/{x}_{y}.png'
    if os.path.exists(p) and os.path.getsize(p)>0: return 0
    for a in range(5):
        try:
            b=urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png',timeout=30).read()
            open(p,'wb').write(b); return 1
        except Exception as e: time.sleep(1+a); err=e
    return str(err)
with cf.ThreadPoolExecutor(48) as ex: r=list(ex.map(get,[(x,y) for x in range(64) for y in range(64)]))
print(sum(1 for i in r if i==1),'fetched', [i for i in r if isinstance(i,str)][:3])
