"""换掉其中一种记忆，或两种都换。共同起点取第 50 刻两条历史的平均，速度归零。"""
import numpy as np
from sheet import ensure, norm, principal
from dynamics import simulate
from audit import read, audit_pose, area_bound
from separate import scan
from inspect_form import project
from outline import cameras


def restart(j, files, label):
    p,a,s=read(files[0],j,0)
    q,b,t=read(files[1],j,1)
    for k in ('flat','press','h','rest','T'):
        ensure(np.array_equal(a[k],b[k]),"工序之外的差异 "+k)
    ensure(s==t,"步长不同")
    start=50*s
    x=.5*(a["X"][start]+b["X"][start])
    v=np.zeros_like(x)
    H=np.stack([a["H"],b["H"]])
    poses=[]
    results=[]
    p0=p.sheet
    ranges=[]
    for first,second in [(0,0),(0,1),(1,0),(1,1)]:
        history=np.column_stack([H[first,:,0],H[second,:,1]])
        X,R,P=simulate(p,0,s,restart=(50,x,v,history))
        poses.append(X)
        results.append(R)
        faces=np.array([area_bound(p.T,z,w,p0.refA) for z,w in zip(X,X[1:])])
        tests=np.array([len(scan(p.T,z,w,gap=.005)) for z,w in zip(X,X[1:])])
        zero=sum(len(scan(p.T,z,w)) for z,w,n in zip(X,X[1:],tests) if n)
        L=np.array([principal(z,p.T,p.flat) for z in X])
        ranges.append([np.max(R[:,2]),faces.min(),tests.sum(),zero,L.min(),L.max(),R[:,1].max()])
        ensure(R[:,2].max()<3.e-5 and min(faces)>0. and zero==0,"重启检查")
    X=np.array(poses)
    diff=np.array([audit_pose(p,X[i],X[k]) for i,k in [(0,3),(0,2),(1,3),(0,1),(2,3)]])
    np.savez(label,X=X,R=np.array(results),checks=np.array(ranges),diff=diff)
    print(label,'配准后位置差×1000',np.round(1.e3*diff[:,-1,2],3),
          '平均口沿像素差',np.round(diff[:,-1,3],3),'间距',np.asarray(ranges)[:,2].sum(),flush=True)


if __name__=="__main__":
    import sys
    j=int(sys.argv[1])
    prefix=sys.argv[2]
    restart(j,[prefix+'r%dj%d.npz'%(r,j) for r in (0,1)],prefix+'control%d.npz'%j)
