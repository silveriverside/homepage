from petal import *
import json
from collections import defaultdict


def chains(p,trace=False):
    vertices=set(p.H[p.core,:2].ravel())
    ix=defaultdict(list)
    for j in np.flatnonzero(p.fold):
        a,b=p.H[j,:2]
        ix[a].append((b,j))
        ix[b].append((a,j))
    if trace:print('顶点',len(p.x),vertices,'连接',[len(ix[v]) for v in vertices],np.bincount(list(map(len,ix.values()))))
    paths=[]
    for first in sorted(vertices):
        cur=first;line=[cur];angles=[]
        while True:
            use=ix[cur] if len(line)==1 else [e for e in ix[cur] if e[0]!=line[-2]]
            if not len(use):break
            need(len(use)==1)
            cur,k=use[0]
            need(cur not in line)
            line.append(cur);angles.append(k)
        need(len(line)>1 and cur in p.edge)
        paths.append((np.array(line),np.array(angles)))
    need(sum(len(a) for _,a in paths)==p.fold.sum())
    return paths


def show(g,i):
    q=json.loads(Path('use%d.json'%g).read_text('utf-8'))
    return next(opts for j,opts,_ in q if i==j)


if __name__=='__main__':
    import json
    for g,i in [(0,5),(0,115),(1,45),(1,83),(2,11),(2,35)]:
        p=figure(**show(g,i))
        try:cc=chains(p,True)
        except ArithmeticError as e:print('不中',g,i,e);continue
        q=np.rad2deg(p.angles())
        for u,k in cc[:1]:
            print(g,i,'长度',norm(np.diff(p.x[u],axis=0)).sum(),'边界',p.x[u[-1]],'角',q[k][::max(1,len(k)//9)].round(2),flush=True)
