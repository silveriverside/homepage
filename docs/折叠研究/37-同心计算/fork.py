"""在同一个不稳定平衡点加相反的微小初速度，直接从鞍点落到两侧。"""
from saddle import *
from audit import inspect


def branch_name(speed,step=.0075,length=16.2):
    return 'fork-%d-%d-%d'%(round(speed*1.e8),round(step*1.e7),round(length*1000))


def base():
    return 'saddle-'+run_name(.435156,length=10.8)


def branch(speed,step=.0075,length=16.2):
    w,x,y,m,gap=prepare(72,2)
    p=w.p
    src=np.load(base()+'.npz')
    Y=src['X']
    need(abs(src['P']-m).max()<1.e-10)
    V=src['V']*speed*np.sqrt(p.mass.sum())
    name=branch_name(speed,step,length)
    plan=Plan(**dict(w.plan.args,method='free',seq='all',peak=0.,hold=0.,rest=length-3.3,
             amp=0.,source=['fork',base(),speed],step=step))
    if Path(name+'.npz').is_file():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:d=run(plan,name,initial=(Y.copy(),V.copy(),m.ravel().copy()),verbose=720)
    check_one(name,plan,d)
    need(norm(p.mass@V)<1.e-10 and norm(p.mass@np.cross(Y,V))<1.e-10)
    need(abs(d.M[0,2]-p.mass.sum()*speed**2/2)<1.e-11)
    need(np.max(abs(d.X[0]-Y))<1.e-8 and abs(d.V0-V).max()<1.e-9)
    need(abs(d.W).max()==0. and abs(d.P[0]-m).max()<1.e-10)
    q=inspect(d)
    phi,s,a,b,c,n=fields_of(d,p)
    r0=align(p,d.X[-1],x)[0]
    r1=align(p,d.X[-1],y)[0]
    print('两侧',speed,'末态间距',r0,r1,'移角',s[-1],'记忆变化',b.max(),'角差',c.max(),'动能',d.M[-1,2],flush=True)
    return name,d,s


if __name__=='__main__':
    for v in map(float,sys.argv[1:]):branch(v)
