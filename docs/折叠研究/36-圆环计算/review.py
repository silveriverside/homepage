"""检查原始网格与呈现网格。每两帧间的路径取节点直线。"""
from workstep import *
from separate import scan
import csv


def measure(p,X,need_gap=None,stop=False):
    gap=(.001 if p.gap else 1.e-9) if need_gap is None else need_gap
    first=last=-1
    count=failed=0
    example=(-1,-1)
    L=1.e10
    U=0.
    # 两个端点的叉积与两条边变化量的叉积给出整段二次面积向量。
    # 取每一段起点单位法线投影为下界，用三项控制向量的最大长度为上界。
    for k,(a,b) in enumerate(zip(X,X[1:])):
        AB=a[p.T]
        BC=b[p.T]
        u,v=AB[:,1]-AB[:,0],AB[:,2]-AB[:,0]
        s,t=BC[:,1]-BC[:,0],BC[:,2]-BC[:,0]
        P=np.cross(u,v)
        Q=.5*(np.cross(u,t)+np.cross(s,v))
        R=np.cross(s,t)
        N=unit(P)
        ref=p.ref[:,0]*2.
        L=min(L,(np.minimum(np.minimum(inner(N,P),inner(N,Q)),inner(N,R))/ref).min())
        U=max(U,(np.maximum(np.maximum(norm(P),norm(Q)),norm(R))/ref).max())
        pairs=scan(p.T,a,b,gap=gap,cuts=12)
        if len(pairs):
            if first<0:first=k;example=pairs[0]
            last=k
            failed+=1
            count+=len(pairs)
            if stop:break
    return [gap,first,last,failed,count,*example,L,U]


def check(file,gap=None,stop=False):
    with np.load(file+'.npz') as d:
        p=rebuild(d['meta'])
        X=d['X']
        dt=json.loads(str(d['meta']))['dt']
    result=[file,len(X)-1,dt,*measure(p,X,gap,stop)]
    print(*result,flush=True)
    return result


def table(files,name):
    with open(name+'.csv','w',encoding='utf-8-sig',newline='') as f:
        out=csv.writer(f)
        out.writerow('轨迹 段数 时间步 检查间隙 首段编号 末段编号 未排除段数 未排除对段数 首面甲 首面乙 面积比下界 面积比上界'.split())
        for k in files:
            d=check(k,1.e-9 if k.startswith('free-') else None)
            out.writerow([format(x,'.12g') if not isinstance(x,str) else x for x in d])
            f.flush()


if __name__=='__main__':
    import sys
    table(sys.argv[2:],sys.argv[1])
