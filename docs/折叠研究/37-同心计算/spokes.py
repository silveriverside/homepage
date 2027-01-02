"""让每四分之一圈的记忆重复，尝试在同一弹性区间容纳两个互换的方向。"""
from curvature import *


def fields(a,scale,sym='four'):
    m=target(a).m.copy()
    if sym=='four':
        group=sum(np.roll(m,i*18,axis=1) for i in range(4))/4
    elif sym=='pair':
        group=.5*(m+np.roll(m,18,axis=1))
    elif sym=='flat':
        group=m.mean(axis=1,keepdims=True)+0*m
    else:raise ValueError(sym)
    return scale*group


def seek(a,t,sym,base,delta):
    ref=target(base).x.copy()
    return Well(fields(a,t,sym)),rename(baseplan().P,ref,delta)


def study(a,t,sym='four',base='A'):
    m=fields(a,t,sym)
    w=Well(m)
    results=[]
    for delta in [0,18]:
        w,x=seek(a,t,sym,base,delta)
        name=f'sym-{a}-{sym}-{round(t*1000)}-{base}-{delta}'
        try:
            if Path(name+'.npz').exists():
                y=np.load(name+'.npz')['Y'];q=w.eval(y);it=-1
            else:
                y,q,it=w.newton(x)
                np.savez(name,Y=y)
            z=np.rad2deg(abs(q.q[w.p.crease]-m.ravel()))
            cholesky_banded(restrict(w.p,q,pins(y)),lower=True,check_finite=False)
            results.append((y,q))
            print(a,t,sym,base,delta,'%.5f %.4f %.4f'%(q.U,w.angles(q)[5],z.max()),'超',sum(z>14.),'步',it,flush=True)
        except (ValueError,ArithmeticError,np.linalg.LinAlgError) as e:
            print(a,t,sym,base,delta,'失败',e,flush=True)
    if len(results)==2:
        print('对齐',a,t,sym,'%.5f'%align(w.p,results[0][0],results[1][0])[0],flush=True)


if __name__=='__main__':
    for a in 'ADC':
        for scale in [1.,.9,.8,.7,.6]:
            study(a,scale)
