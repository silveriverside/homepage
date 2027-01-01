# coding: utf-8
"""用折角 1 反构整片与实体，另解带盒约束的最短距离。"""
from math import acos, sin, cos, atan2, radians, sqrt, pi
from pathlib import Path
import csv
import sys
import numpy as np
from scipy.optimize import lsq_linear

here=Path(__file__).resolve().parent
product=np.einsum

def read(key):
    with (here/(key+'.csv')).open(encoding='utf-8') as f:
        rows=list(csv.reader(f))
    return rows[1:]

def write(name,header,rows):
    if '--write' in sys.argv:
        with (here/(name+'.csv')).open('w',encoding='utf-8',newline='') as f:
            csv.writer(f,lineterminator='\n').writerows([header,*rows])
    else:
        old=read(name)
        assert len(rows)==len(old)
        for a,b in zip(rows,old):
            assert len(a)==len(b)
            for u,v in zip(a,b):
                assert str(u)==v or abs(float(u)-float(v))<1e-7

def unit(p):
    return p/np.linalg.norm(p,axis=-1,keepdims=True)

def rot(q1,route=1,is_d=True):
    # e4 绕 e1 转过 −q1。e3 绕 e2 旋转，由 e3·e4=cos(a3) 用两支反余弦定角。
    a,b,d=(1.1,2.,1.9) if is_d else (1.4,1.6,1.9)
    e=2*pi-(a+b+d)
    u=np.array([1.,0.,0.])
    v=np.array([cos(a),sin(a),0.])
    w=np.array([-sin(a),cos(a),0.])
    z=np.array([0.,0.,1.])
    t=np.array([cos(e),-sin(e)*cos(q1),sin(e)*sin(q1)])
    A,B=w@t,z@t
    Q=(cos(d)-cos(b)*(v@t))/(sin(b)*sqrt(A*A+B*B))
    assert abs(Q)<1+1e-10
    direction=(1 if q1>=0 else -1)*(1 if route==1 else -1)
    q2=atan2(B,A)+direction*acos(max(-1,min(1,Q)))
    r=cos(b)*v+sin(b)*(cos(q2)*w+sin(q2)*z)
    assert abs(r@t-cos(d))<1e-12
    return np.array([u,v,r,t])

def boxes(q1,route,is_d,dx,dy,anchor,h,g,side):
    u,v,w,t=rot(q1,route,is_d)
    X=np.array([u if i%2==0 else -w for i in range(len(dx))])
    Y=np.array([v if i%2==0 else -t for i in range(len(dy))])
    x0=np.vstack((np.zeros((1,3)),np.cumsum(X*np.array(dx)[:,None]*25,axis=0)))
    y0=np.vstack((np.zeros((1,3)),np.cumsum(Y*np.array(dy)[:,None]*25,axis=0)))
    j,i=np.indices((len(dy),len(dx))).reshape(2,-1)
    origin=x0[i]+y0[j]-x0[anchor[0]]-y0[anchor[1]]
    rx,ry=X[i],Y[j]
    Z=unit(np.cross(rx,ry))
    fx=np.cross(ry,Z)
    fy=np.cross(Z,rx)
    # 四个退边平面加上、下端盖。反解三个法向建立的坐标系。
    L=np.stack((fx,fy,Z),axis=1)
    lo=np.stack((g*(i>0),g*(j>0),np.full_like(i,.5*h*(side-1),dtype=float)),axis=1)
    hi=np.stack((np.array(dx)[i]*25*product('ij,ij->i',fx,rx)-g*(i<len(dx)-1),
                 np.array(dy)[j]*25*product('ij,ij->i',fy,ry)-g*(j<len(dy)-1),
                 np.full_like(i,.5*h*(side+1),dtype=float)),axis=1)
    assert np.all(hi>lo)
    B=np.linalg.inv(L)
    ctr=origin+product('nij,nj->ni',B,(lo+hi)/2)
    edges=B*((hi-lo)/2)[:,None,:]
    return ctr,edges

def closest(a,b):
    ca,ea=a
    cb,eb=b
    M=np.hstack((ea,-eb))
    r=lsq_linear(M,cb-ca,bounds=(-1.,1.),method='bvls',tol=1e-13,max_iter=240)
    assert r.success or r.optimality<1e-8
    return np.linalg.norm(r.fun)

def distance(A,B,k=0):
    c,e=A
    pair=lambda a:(c[a],e[a])
    return [closest(pair(a),pair(b)) for a,b in B]

def base_shape(k):
    if k<2:
        return [1.]*6,[1.]*6
    y=(0.,.7,.85)[k-2]
    return [.2,1.8,1.8,.2,1.,1.],[1+y,1.,1-y,1.,1.,1.]

def nearest_extra(A):
    # 非共边板对。中心距扣去包围球半径，只有仍可能改写最小值的板对才做约束最小二乘。
    c,e=A
    m=len(c)
    v=np.array([[1.,i,j] for i in (-1.,1.) for j in (-1.,1.)])
    r=np.linalg.norm(product('nki,si->nsk',e,v),axis=-1).max(axis=1)
    a,b=np.triu_indices(m,1)
    keep=(np.abs(a%6-b%6)+np.abs(a//6-b//6)>1)
    a,b=a[keep],b[keep]
    assert len(a)==570
    l=np.linalg.norm(c[a]-c[b],axis=1)-r[a]-r[b]
    order=np.argsort(l)
    closest_d=np.inf
    num=0
    for k in order:
        if l[k]>closest_d:break
        q=(a[k],b[k])
        closest_d=min(closest_d,distance(A,[q])[0])
        num+=1
    return closest_d,num
def main():
    dataset=read('先碰到哪里')
    skipped=read('沿缝错开')
    distinct={int(row[0]):row[-1] for row in skipped}
    parse=lambda txt:[tuple(map(int,p.split('-'))) for p in txt.split()]
    cases=['c 等距','d 等距','移 0','移 0.70','移 0.85']
    summary=[]
    total=0
    for i,row in enumerate(dataset):
        seq=int(row[0])
        k=cases.index(row[1])
        h,g,side=map(float,[row[2],row[4],row[5]])
        route=int(row[6])
        q1=radians(float(row[9]))
        dx,dy=base_shape(k)
        def at(a):
            return boxes(a,route,k!=0,dx,dy,(4,4),h,g,side)
        act=parse(row[-1])
        also=parse(distinct.get(seq,''))
        p=at(q1)
        strike=distance(p,act)
        before=distance(at(q1*.99995),act)
        after=distance(at(q1*1.00005),act)
        missed=distance(p,also)
        assert max(strike)<1e-8 and max(after)<1e-8 and min(before)>1e-8,(seq,max(strike),max(after),min(before))
        assert not also or min(missed)>1e-8,(seq,missed)
        remote,count=nearest_extra(p)
        assert remote>1e-7
        total+=count+len(act)*3+len(also)
        summary.append([seq,len(strike),min(before),max(strike),max(after),len(also),min(missed) if also else '',remote,count])
        if i%360==0:print(i,seq,total,flush=True)
    print('总计',len(dataset),total,'实际接触段',sum(r[1] for r in summary),'无接触段',sum(r[5] for r in summary))
    print('最大接触误差',max(r[3] for r in summary),'最小错位距离',min(r[6] for r in summary if r[5]),'非共边下限',min(r[7] for r in summary))
    write('最短距离复核',['编号','触碰对数','前一帧最小距离毫米','首触最大距离毫米','后一帧最大距离毫米','错开对数','错开处最短距离毫米','非共边最小距离毫米','求距的非共边对数'],summary)

if __name__=='__main__':
    main()
