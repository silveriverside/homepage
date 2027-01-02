"""把交换瞬间的储能差单列。另用带质量的刚体配准，按原材料点一一对应比较终态。"""
from after import *
from functools import lru_cache


def align(p,a,b):
    w=p.mass/p.mass.sum()
    a=a-w@a
    b=b-w@b
    u,_,v=np.linalg.svd(a.T@(w[:,None]*b))
    D=np.diag([1.,1.,np.sign(np.linalg.det(u@v))])
    R=u@D@v
    need(np.linalg.norm(R.T@R-np.eye(3))<2.e-12 and abs(np.linalg.det(R)-1)<2.e-12)
    r=norm(a@R-b)
    return np.sqrt(w@(r*r)),r.max()


@lru_cache(maxsize=None)
def target(x):
    a=load(f'after-{x}-{x}')
    q=load(SOURCES[x])
    need(abs(a.X[0]-q.X[-1]).max()<1.e-12)
    return Bag(x=a.X[-1].copy(),angle=a.C[-1].copy(),m=a.P[-1].copy(),flat=q.X[0].copy(),q0=a.C[0].copy(),
               x0=a.X[0].copy(),U=a.M[0,1],K=q.M[-1,2],q6=a.A[-1,5])


def compare(x,y):
    name='after-'+x+'-'+y
    d=load(name)
    plan=rebuild_plan(d)
    p=plan.P
    expected=target(x)
    other=None if y=='wipe' else target(x if y=='continue' else y)
    Q=expected.q0
    S=expected.m
    R=other.m if other else np.zeros_like(S)
    need(abs(d.P[0]-R).max()<1.e-11 and abs(d.X[0]-expected.x0).max()<1.e-10)
    change=np.sum(.5*plan.keep*p.Lc.reshape(6,p.n)*((Q-R)**2-(Q-S)**2))
    dU=d.M[0,1]-expected.U
    dK=d.M[0,2]-expected.K
    error=abs(dU-change)
    need(error<2.e-10)
    ref=other.x if other else expected.flat
    refC=other.angle if other else np.zeros_like(Q)
    refA=other.q6 if other else 0.
    delta=np.rad2deg(d.C[-1]-refC)
    md=(d.M[:,1]+d.M[:,2])
    need(abs(d.W).max()==0.)
    need(np.diff(md).max()<=2.e-8)
    after=np.flatnonzero(d.M[:,0]>=4.4)
    span=np.ptp(d.A[after,5])
    shape=align(p,d.X[-1],ref)
    before=align(p,d.X[0],ref)
    result=[name,x,y,dU,dK,dU+dK,error,md[0]-md[-1],d.A[0,5],
            d.A[:,5].min(),d.A[:,5].max(),d.A[-1,5],refA,abs(d.A[-1,5]-refA),span,
            *before,*shape,np.sqrt(np.mean(delta**2)),abs(delta).max()]
    print(name,'更换储能',round(dU,5),'第六道角差',round(result[13],6),'按点比较',round(before[0],6),round(shape[0],6),
          '局部折角最大差',round(result[-1],5))
    return result


def save():
    f0='算例 起始形状 记忆来源 换入储能差 初速度清除动能差 合计起始能量差 储能复算偏差 无工具段耗散 初态第六道角 最低第六道角 最高第六道角 末态第六道角 参照第六道角 第六道角差 最后一时间单位角度范围 初始位置RMS 初始位置最大差 终局位置RMS 终局位置最大差 终局局部角RMS 终局局部角最大差'.split()
    with open('交换形状复核.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(f0)
        for x,y in cases():
            row=compare(x,y)
            need(len(row)==len(f0))
            w.writerow([v if isinstance(v,str) else format(v,'.12g') for v in row])

if __name__=='__main__':save()
