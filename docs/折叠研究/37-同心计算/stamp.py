"""从平纸以四波初速起折。以真实卸载后的局部角为准，不投影形状，不修改物料记忆。"""
from fromflat import *


def stamp(peak=54,drag=30.,seq='all',seed=.0001,amp=.08,hold=.3,release=.9,runstep=.3,step=.0075,rest=3.,n=72,h=2,phase=.35,stiff=8.,peaks=None):
    s=baseplan()
    plan=Plan(**dict(s.args,n=n,h=h,pattern='4',peak=peak,seq=seq,phase=phase,step=step,amp=amp,
         source=['stamp',seed],drag=drag,hold=hold,release=release,run=runstep,rest=rest,stiff=stiff,peaks=peaks))
    p=plan.P
    name='stamp-'+seq+'-'+'-'.join(str(round(v*mul)) for v,mul in (
       (peak,100),(drag,100),(seed,1.e9),(amp,1.e4),(hold,1000),(release,1000),(runstep,10000),(step,1.e7),
       (rest,100),(n,1),(h,1),(phase,10000),(stiff,1000)))+('' if peaks is None else '-'+'-'.join(map(str,peaks)))
    if Path(name+'.npz').is_file():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:
        x,v,m=init_state(plan)
        v+=guess_velocity(p,'2',seed,.92)
        d=run(plan,name,initial=(x,v,m),verbose=720)
    check_one(name,plan,d)
    inspect(d)
    u,f=rim(d,p)
    mem=d.P[-1]
    Z=np.rad2deg(abs(mem-np.roll(mem,n//4,axis=1)))
    a=abs(f[:,2:6])
    print('折出',name,'外边末波',a[-1].round(5),'记忆',d.B[-1].round(2),
          '四向误差 %.8g'%Z.max(),'二波最大值',a[:,0].max(),flush=True)
    return name,d


def suite(key):
    if key=='sync':
        for drag in (30,10,4,60):yield dict(drag=drag)
    if key=='edge':
        for drag in (15,40,4):yield dict(drag=drag,seq='inner',amp=.02,seed=.00001)
    if key=='seed':
        for q in (.00001,.0000001,0.,.001):yield dict(drag=15,seed=q)


if __name__=='__main__':
    for k in sys.argv[1:]:
        for kw in suite(k):
            examine(*stamp(**kw))
