"""从一张平纸开始。给四波初扰动，记录原先的工具和屈服规则能留下多少四向对称性。"""
from crest import *
from audit import inspect


def press(peak,seq='inner',phase=0.,amp=.02,n=72,h=2,step=.0075,method='add',seed=0.):
    s=baseplan()
    plan=Plan(**dict(s.args,n=n,h=h,pattern='4',peak=peak,seq=seq,phase=phase,step=step,amp=amp,method=method,source=['fromflat',seed]))
    p=plan.P
    name=f'start4-{peak}-{seq}-{round(phase*1000)}-{round(amp*10000)}-{n}-{h}-{round(step*1.e6)}-{method}-{round(seed*1.e9)}'
    if Path(name+'.npz').is_file():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:
        x,v,m=init_state(plan)
        v+=guess_velocity(p,'2',seed,.92)
        d=run(plan,name,initial=(x,v,m),verbose=400)
    check_one(name,plan,d)
    inspect(d)
    u,f=rim(d,p)
    mem=d.P[-1]
    Z=np.rad2deg(abs(mem-np.roll(mem,n//4,axis=1)))
    a=abs(f[:,2:6])
    print('折出',name,'外边末波',a[-1].round(5),'记忆',d.B[-1].round(3),
          '四向误差 %.8g'%Z.max(),'二波最大值',a[:,0].max(),flush=True)
    return name,d


def examine(name,d):
    plan=rebuild_plan(d)
    p=plan.P
    w=Well(d.P[-1],plan)
    x=transfer(baseplan().P,p,target('A').x,fields('A',.8))[0]
    samples=[]
    for ref in [x,rename(p,x,p.n//4),d.X[-1]]:
        try:
            y,a,it=w.newton(ref)
            cholesky_banded(restrict(p,a,pins(y)),lower=True,check_finite=False)
            yieldgap=np.rad2deg(abs(a.q[p.crease]-d.P[-1].ravel())).max()
            z=y[p.indices[:,-1],2]
            H=np.fft.rfft(z)*2./p.n
            print('静力',name,len(samples),it,'%.6g %.6g %.5g %.5g %.3g'%(
              a.U,yieldgap,abs(H[2]),abs(H[4]),np.rad2deg(-.5*np.angle(H[2]))),
              '距离',[round(float(align(p,y,u)[0]),6) for u in samples],flush=True)
            samples.append(y)
        except (ArithmeticError,ValueError,np.linalg.LinAlgError) as exc:
            print('未找到',name,exc,flush=True)
    if samples:np.savez('basis-'+name,points=np.stack(samples))


if __name__=='__main__':
    for peak in map(int,sys.argv[1:]):examine(*press(peak))
