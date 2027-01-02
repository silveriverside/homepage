"""由平纸开始的完整过程。成形工具卸去后保留所有位置、速度和塑性角，再加一组速度。"""
from stamp import *


@lru_cache(maxsize=4)
def formed(peak=48,drag=12,step=.0075,seed=.0001,seq='all',amp=.08,n=72,h=2):
    origin,d=stamp(peak=peak,drag=drag,step=step,seed=seed,seq=seq,amp=amp,n=n,h=h)
    p=rebuild_plan(d).P
    z,F=rim(d,p)
    X=d.X[-1].copy()
    V=d.V.copy()
    M=d.P[-1].copy()
    if not Path('basis-'+origin+'.npz').exists():examine(origin,d)
    Y=np.load('basis-'+origin+'.npz')['points']
    refs=[]
    w=Well(M,rebuild_plan(d))
    for a in Y:
        q=w.eval(np.ascontiguousarray(a))
        if abs(q.g).max()>1.e-8:continue
        if abs(q.q[p.crease]-M.ravel()).max()>np.deg2rad(14.):continue
        if not any(align(p,a,u)[0]<1.e-6 for u in refs):refs.append(a)
    refs=sorted(refs,key=lambda a:align(p,a,X)[0])
    print('平衡点数',len(refs),'外边初相',np.angle(F[-1,2]),'初始动能',d.M[-1,2],flush=True)
    return origin,X,V,M,refs,float(np.angle(F[-1,2])),d


def change(speed,rate=3.,peak=48,drag=12,step=.0075,seed=.0001,shift=0.,kind='vertical',t=5.4,restep=None,seq='all',amp=.08,n=72,h=2):
    origin,x,v,m,refs,phase,d=formed(peak,drag,step,seed,seq,amp,n,h)
    seg=step if restep is None else restep
    label='born-'+origin+'-'+str(round(rate*1000))+'-'+str(round(speed*1.e6))+'-'+str(round(shift*1.e5))+'-'+kind+'-'+str(round(t*1.e3))+'-'+str(round(seg*1.e7))
    cfg=rebuild_plan(d)
    p=cfg.P
    setup=Plan(**dict(cfg.args,method='free',seq='all',peak=0.,hold=0.,rest=t-(cfg.run*6+cfg.release),drag=rate,
         amp=0.,source=['born',origin,speed,kind,shift],step=seg))
    f=phase-np.pi/2+shift
    if kind=='vertical':dv=vertical(p,x,f)*speed
    elif kind=='mode':
        w=Well(m,cfg)
        y=np.ascontiguousarray(refs[0])
        spec,dirs,err,ok=w.eigen(y,w.eval(y))
        need(ok and spec[6]>.01)
        d0=dirs[:,6].reshape(x.shape)
        # 把模态与当前纸片的朝向对齐，再去掉脉冲的平移和转动。
        z=x-p.mass@x/p.mass.sum()
        H=(y-p.mass@y/p.mass.sum()).T@(p.moment*z)
        a,_,b=np.linalg.svd(H)
        a[:,-1]*=np.linalg.det(a@b)
        d0=d0@(a@b)
        t0=pose(x)
        at=t0.T*np.repeat(p.mass,3)
        v0=d0.ravel()-t0@np.linalg.solve(at@t0,at@d0.ravel())
        base=v0.reshape(x.shape)
        power=np.sqrt(dot(base,p.moment*base)/p.mass.sum())
        amp0=dot(base,p.moment*vertical(p,x,f))
        dv=base*(1 if amp0>0. else -1)*speed/power
        print('模态',spec[6:8],amp0,flush=True)
    else:raise ValueError(kind)
    if Path(label+'.npz').exists():
        e=load(label)
        need(setup.args==json.loads(str(e.meta)))
    else:
        e=run(setup,label,initial=(x.copy(),v+dv,m.ravel().copy()),verbose=720)
    check_one(label,setup,e)
    inspect(e)
    need(np.array_equal(e.X[0],x) and np.array_equal(e.P[0],m))
    need(np.max(abs(e.V0-v-dv))<1e-12 and abs(e.W).max()==0.)
    extra=dot(v+dv*.5,p.moment*dv)
    need(abs(e.M[0,2]-d.M[-1,2]-extra)<1.e-11)
    z,F=rim(e,p)
    phi=-.5*np.rad2deg(np.unwrap(np.angle(F[:,2]/F[0,2])))
    dp=np.rad2deg(abs(e.P-m).max())
    radius=np.rad2deg(abs(e.C-m).max())
    dis=np.array([align(p,e.X[-1],a)[0] for a in refs])
    print('试推',speed,kind,rate,'末角 %.3f 范围 %.2f %.2f 改写 %.6g 原角差 %.6g 残余 %.4g'%(
        phi[-1],phi.min(),phi.max(),dp,radius,e.M[-1,2]),'距离',dis.round(6),flush=True)
    return label,e,phi,extra


if __name__=='__main__':
    for v in map(float,sys.argv[1:]):change(v)
