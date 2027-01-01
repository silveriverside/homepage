"""保持原工序，干预制模、受力或二者。h、width、K 为模型量。"""
from transfer import Driver,source,original_schedule
from sheet import Sheet,ensure,norm
from support import Contact
from solver import Protected,search
from adjust import Pattern,make_blank,smoothstep,normals
from ribs import creases
from dynamics import simulate
import numpy as np
import time


def static(p,c,goal,flat,initial,K=6.,edge=177.,B=.00029):
    q=Sheet(flat,p.T)
    q.param[:]=[1.,1.e6,0.,B,1.e6,0.]
    q.cell[:,3]=.37 if K>20. else .05
    q.load[:,1]=goal
    q.coef[:,1]=q.mass*(K+edge*smoothstep(.90,1.,p.r))
    z,it,res,hist=search(q,c,initial,maxit=2400,eps=8.e-8)
    stats=c.inspect(z)[0]
    print("模",it,res,stats[:4],c.reject,flush=True)
    ensure(res<8.e-6,"制模收敛")
    return z


def refit(p,c,fixed=False):
    x=p.flat.copy()
    z=static(p,c,p.mold,x,p.mold)
    p.flat=source(p.m).flat.copy() if fixed else make_blank(p,z,bias=.36,bound=1.6)
    p.target=static(p,c,p.mold,p.flat,z)
    p.sheet=Sheet(p.flat,p.T)
    creases(p)
    u=p.target+normals(p.target,p.T)*p.heights.sum(0)[:,None]
    p.finish=static(p,c,u,p.flat,p.target,K=139.,edge=156.,B=.000038)
    return p


def experiment(route=0,where="sheet",m=26,s=2,h=.003,width=.006,K=.1,tag="",limit=72,**kw):
    t=time.perf_counter()
    if where not in ("sheet","guide","both","fixed","dual"):raise ValueError("工序")
    p=Pattern(1,m)
    c=Contact.at(p,h,width,K,**kw)
    if where!="sheet":refit(p,c,where in ("fixed","dual"))
    else:p=Driver(m,m).p
    has=where in ("both","sheet","dual")
    if has:
        q=Protected(p,c)
        p.sheet=q
    def monitor(k,p,z,record,ctrl):
        if k%(10*s)==0 or record[2]>2.e-5:
            print(round(time.perf_counter()-t,2),k/s,len(q.history) if has else "",record[1],round(record[2]*1.e6,3),np.round(q.history[-1][4:8],8) if has else "",flush=True)
    X,R,P=simulate(p,route,s,progress=monitor,end=limit)
    out=f"{where}-{m}-{'AB'[route]}-{s}{tag}.npz"
    record={}
    if has:
        H=np.array(q.history)
        # 原计算的能量差未计入新接触势。加入每一增量的储能改变。
        R[:,11]-=np.diff(H[:,4],prepend=0.)
        record=dict(H=H,F=np.array(q.reactions))
    np.savez(out,source=m,receiver=m,route=route,steps=s,X=X,R=R,P=P,T=p.T,
             flat=p.flat,guide=p.target,press=p.finish,fold=p.heights,family=where,
             model=np.array([h,width,K]),pairs=c.pairs,**record)
    print("输出",out,round(time.perf_counter()-t,2),"秒",round(R[:,2].max()*1.e6,3),
          round(100*R[:,11].sum()/R[:,3].sum(),4),q.calls if has else 0,c.reject,c.checks,flush=True)
    ensure(R[:,2].max()<3.e-5,"运动残差")
    return p,X,R


if __name__=="__main__":
    import sys
    a=sys.argv[1:]
    options=list(map(float,a[4:7]))
    experiment(int(a[0]),a[1],int(a[2]),int(a[3]),*options,*a[7:8])
