import glob,os,random,numpy as np
from PIL import Image
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
S='.'; O=S+'/ml/br'
def one(d):
    b=os.path.basename(d); raw=glob.glob(d+'/*RAW.jpg')
    if not raw: return None
    m=np.array(Image.open(d+f'/{b}_POTHOLE.png').convert('L'))>100; h,w=m.shape
    m=nd.binary_dilation(m,iterations=3); lab,n=nd.label(m); L=[]
    for s in nd.find_objects(lab):
        y,x=s; bw,bh=x.stop-x.start,y.stop-y.start
        if bw*bh<.0004*w*h: continue
        L.append(f'0 {(x.start+x.stop)/2/w:.4f} {(y.start+y.stop)/2/h:.4f} {bw/w:.4f} {bh/h:.4f}')
    return b,raw[0],L
if __name__=='__main__':
    ds=sorted(glob.glob(S+'/repos/biankatpas*/Dataset/*'))
    with ProcessPoolExecutor(4) as ex: R=[r for r in ex.map(one,ds,chunksize=20) if r]
    pos=[r for r in R if r[2]]; neg=[r for r in R if not r[2]]; random.seed(0); random.shuffle(pos); random.shuffle(neg)
    print('pos',len(pos),'boxes',sum(len(r[2]) for r in pos),'neg',len(neg))
    use=[(r,'val' if i%8==0 else 'train') for i,r in enumerate(pos)]+[(r,'val' if i%8==0 else 'train') for i,r in enumerate(neg[:200])]
    for (b,raw,L),sp in use:
        for k in('images','labels'): os.makedirs(f'{O}/{k}/{sp}',exist_ok=True)
        im=Image.open(raw).convert('RGB'); im.thumbnail((640,640)); im.save(f'{O}/images/{sp}/{b}.jpg',quality=88)
        open(f'{O}/labels/{sp}/{b}.txt','w').write('\n'.join(L))
