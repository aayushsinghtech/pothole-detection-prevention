import json,os,glob,shutil
from PIL import Image
S='.'; keep=json.load(open(S+'/keep.json')); n={'train':0,'test':0}
for k in('train','test'):
    for t in('images','labels'): os.makedirs(f'{S}/ml/ind/{t}/{k}',exist_ok=True)
# 24/51 are the same scene: force both to train
for l in open('lab.txt'):
    i,b=l.strip('\n').split(':'); i=int(i); sp='test' if i%4==2 or i==0 else 'train'
    if i in(24,51): sp='train'
    L=[]
    for q in b.split():
        a,c,d,e=[float(v)/100 for v in q.split(',')]; L.append(f'0 {(a+d)/2:.4f} {(c+e)/2:.4f} {d-a:.4f} {e-c:.4f}')
    n[sp]+=1; im=Image.open(keep[i]).convert('RGB'); W=im
    for r in range(6 if sp=='train' else 1):
        im.save(f'{S}/ml/ind/images/{sp}/i{i}_{r}.jpg',quality=92); open(f'{S}/ml/ind/labels/{sp}/i{i}_{r}.txt','w').write('\n'.join(L))
print(n)
