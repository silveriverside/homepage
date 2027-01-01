"""只放大弯曲通道的 K，沿用共同软模。存比较值和原始轨迹，力学权重独立于材质菜单。"""
import sys
import numpy as np
from sheet import norm, plastic, ensure
from separate import scan
from audit import read, area_bound, audit_pose
from dynamics import simulate
from inspect_form import fit


def vary(j,prefix,factor):
    p,a,s=read(prefix+'r0j%d.npz'%j,j,0)
    mat=plastic.copy()
    mat[3]*=factor
    H=[]
    X0=[]
    checks=[]
    scores=[]
    def record(k,p,x,info,ctrl):
        if k==50*s:
            H.append(p.sheet.old.copy())
    def trial(route,start=None):
        X,R,_=simulate(p,route,s,material=mat,progress=record,restart=start)
        C=[len(scan(p.T,x,y,gap=.005)) for x,y in zip(X,X[1:])]
        zero=sum(len(scan(p.T,x,y)) for x,y,n in zip(X,X[1:],C) if n)
        amin=min(area_bound(p.T,x,y,p.sheet.refA) for x,y in zip(X,X[1:]))
        checks.append([zero,sum(C),amin,R[:,2].max(),R[:,1].max(),R[:,14].max()])
        ensure(zero==0 and amin>0 and R[:,2].max()<3.e-5, "变参复核未通过 "+str(checks[-1]))
        return X
    for route in (0,1):
        x=trial(route)
        X0.append(x)
        scores.append(fit(j,x[-1],p.T,p.rim,.25))
    same=.5*(X0[0][50*s]+X0[1][50*s])
    poses=[]
    for a,b in ((0,0),(0,1),(1,0),(1,1)):
        P=np.column_stack([H[a][:,0],H[b][:,1]])
        poses.append(trial(0,(50,same,np.zeros_like(same),P)))
    diff=np.array([audit_pose(p,poses[i],poses[k]) for i,k in [(0,3),(0,2),(1,3),(0,1),(2,3)]])
    name=prefix+'B%d-j%d.npz'%(int(factor),j)
    np.savez(name,X=np.array(X0),scores=scores,control=np.array(poses),mat=mat,diff=diff,
             pair=audit_pose(p,*X0),checks=checks)
    print(name,'三维差×1000',np.round(1.e3*diff[:,-1,2],3),'口沿',np.round(diff[:,-1,3],3),
          '条件',np.max(checks,0)[[0,1,3,4]],flush=True)


if __name__=="__main__":
    vary(int(sys.argv[1]),sys.argv[2],int(sys.argv[3]))
