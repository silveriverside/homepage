"""不靠取样步长定位首次接触。对点面、边边的四个端点求共面时刻。"""
from itertools import combinations
from pathlib import Path
import numpy as np
from sheet import norm,ensure
from separate import scan
from outline import project
from meeting import proof


def roots4(x,y):
    # 三个差向量都随 t 线性变化。直接展开行列式。
    A=x[1:]-x[0]
    B=y[1:]-y[0]-A
    D=np.zeros(4)
    for i in range(8):
        M=np.where(np.array([i&1,i&2,i&4])[:,None],B,A)
        D[i.bit_count()]+=np.linalg.det(M)
    if max(abs(D))<1.e-16:return
    for t in np.polynomial.polynomial.polyroots(D):
        if abs(t.imag)<1.e-8 and -1.e-10<=t.real<=1.+1.e-10:
            yield float(t.real)


def events(T,x,y,candidates):
    out=[]
    for i,j in candidates:
        a,b=T[i],T[j]
        if set(a)&set(b):continue
        cases=[]
        for v in a:cases.append((1,[v,*b]))
        for v in b:cases.append((1,[v,*a]))
        for u in combinations(a,2):
            for v in combinations(b,2):cases.append((2,[*u,*v]))
        for l,m in cases:
            U=x[m];V=y[m]
            for t in roots4(U,V):
                Y=(1.-t)*U+t*V
                C=Y.T.copy()
                C[:,l:]*=-1
                mat=np.vstack([C,np.r_[np.ones(l),np.zeros(4-l)],np.r_[np.zeros(l),np.ones(4-l)]])
                w=np.linalg.lstsq(mat,[0.,0.,0.,1.,1.],rcond=None)[0]
                if min(w)<-1.e-9:continue
                z=w[:l]@Y[:l]
                if norm(w[l:]@Y[l:]-z)>1.e-9:continue
                out.append((t,(int(i),int(j)),l,[int(t) for t in m],z,w))
    return sorted(out,key=lambda x:x[0])


def examine(file):
    d=np.load(file)
    c=np.load(file.with_name("check-"+file.name))
    Q=c['steps']
    if not len(Q):return []
    X,T=d["X"],d["T"]
    s=int(d['steps'])
    values=[]
    for group,bracket in zip(np.split(Q,np.where(np.diff(Q)>1)[0]+1),c['events']):
        for start,k,b in [(True,group[0],bracket[:2]),(False,group[-1],bracket[2:4])]:
            x,y=X[k:k+2]
            hits=events(T,x,y,scan(T,x,y))
            h=hits[0 if start else -1]
            moment=(k+h[0])/s
            ensure(b[0]-1.e-9<=moment<=b[1]+1.e-9,"二分与三次根不一致 "+str((b,moment)))
            values.append([file.stem,"进入" if start else "离开",moment,b[0],b[1],*h[1],
                           "点面" if h[2]==1 else "边边",*h[3],*h[4],*project(1,h[4][None])[0],*h[5]])
    # 只看区间中点与端点时，可能漏掉短时间内出现又离开的另一个相交对。
    for k,i,j in c['missed']:
        x,y=X[k:k+2]
        candidates=np.array([[i,j]])
        r=[0.]+[h[0] for h in events(T,x,y,candidates)]+[1.]
        found=False
        for l,q in zip(r,r[1:]):
            t=(l+q)*.5
            if next(proof(T,x+t*(y-x),candidates),None):
                found=True;break
        if not found:
            print("单对仍未排除",file,k,i,j,r,flush=True)
    print(file.stem,[(round(x[2],7),list(x[8:12])) for x in values],flush=True)
    return values


if __name__=="__main__":
    import csv
    with open("出入位置.csv","w",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f)
        w.writerow(["计算","事件","时刻","二分下界","二分上界","面1","面2","类型","点1","点2","点3","点4",
            "x","y","z","投影x","投影y","权重1","权重2","权重3","权重4"])
        for c in sorted(Path(".").glob("check-*.npz")):
            w.writerows(examine(c.with_name(c.name[6:])))
