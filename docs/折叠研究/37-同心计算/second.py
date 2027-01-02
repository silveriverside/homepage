"""先给一个速度增量，在原路径 5.4 处原样接着走。保留全部位置、速度和记忆。"""
from crest import *
from audit import inspect


def go_on(n,h,v2,step=.0075,v1=.7):
    first,d,ph=experiment(n,h,v1,step)
    w,x,y,m,gap=prepare(n,h)
    p=w.p
    name=first+'-again-'+str(round(100000*v2))
    X=d.X[-1].copy()
    V=d.V.copy()
    du=vertical(p,X,initial_phase())*v2
    mem=d.P[-1].ravel().copy()
    cfg=rebuild_plan(d)
    plan=Plan(**dict(cfg.args,source=['restart',first,v2]))
    if Path(name+'.npz').exists():
        e=load(name)
        need(plan.args==json.loads(str(e.meta)))
    else:e=run(plan,name,initial=(X,V+du,mem),verbose=720)
    need(np.array_equal(X,e.X[0]) and np.array_equal(mem,e.P[0].ravel()))
    need(np.max(abs(e.V0-V-du))<2.e-13)
    need(abs(e.M[0,1]-d.M[-1,1])<1.e-10)
    need(abs(e.W).max()==0.)
    check_one(name,plan,e)
    check=inspect(e)
    # 残余速度与新增速度的交叉项也计入瞬时输入。
    extra=dot(V+.5*du,p.moment*du)
    need(abs(e.M[0,2]-d.M[-1,2]-extra)<1.e-10)
    need(abs(e.M[-1,1:3].sum()-d.M[0,1]-d.M[0,2]-extra+
        sum(s.M[:,[9,16,17,18]].sum() for s in [d,e]))<1.e-8)
    z,f=rim(e,p)
    phi=-.5*np.rad2deg(np.unwrap(np.angle(f[:,2]/f[0,2])))
    r0,r1=[align(p,e.X[-1],u)[0] for u in (x,y)]
    dp=np.rad2deg(abs(e.P-m).max())
    print('再推',name,'方向 %.4f 至 %.4f 输入 %.7f 动能 %.3g 起 %.6g 转 %.6g 记忆变化 %.5g'%(
           ph[-1],ph[-1]+phi[-1],extra,e.M[-1,2],r0,r1,dp),flush=True)
    return name,d,e,np.r_[ph,ph[-1]+phi[1:]],extra


if __name__=='__main__':
    n,h=int(sys.argv[1]),int(sys.argv[2])
    for v in map(float,sys.argv[3:]):go_on(n,h,v)
