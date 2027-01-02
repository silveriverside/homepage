"""在静平衡点施加一次初速度，此后撤力。原有塑性角更新机制始终开启。"""
from spokes import *
from functools import lru_cache


@lru_cache(maxsize=4)
def start_at(a,t):
    w=Well(fields(a,t))
    p=w.p
    y0,y1=[np.load(f'sym-{a}-four-{round(t*1000)}-A-{j}.npz')['Y'] for j in [0,18]]
    z=w.eval(y0)
    value,mode,_,ok=w.eigen(y0,z)
    need(ok and value[6]>.1 and max(abs(z.q[p.crease]-w.mem[p.crease,1]))<np.deg2rad(w.plan.limit))
    # 单位均方根速度，先把低阶模态的符号固定下来，再取相同空间相位的高度波。
    v=mode[:,6].reshape(y0.shape)
    h=np.fft.rfft(v[p.indices[:,-1],2])[2]
    v=v*(1 if h.imag>=0 else -1)
    phase=np.angle(np.fft.rfft(v[p.indices[:,-1],2])[2])
    b=np.zeros_like(y0)
    b[:,2]=np.repeat(np.cos(2*p.a+phase),p.m)
    g=pose(y0)
    cols=[]
    for speed in [v,b]:
        # 在初始纸形上移除总动量与刚体角动量。
        r=speed.ravel()
        a3=g.T*np.repeat(p.mass,3)[None,:]
        r=r-g@np.linalg.solve(a3@g,a3@r)
        need(np.max(abs(a3@r))<1.e-11)
        r=r.reshape(y0.shape)
        cols.append(r/np.sqrt(dot(r,p.moment*r)/p.mass.sum()))
    return y0,y1,w,cols


def attempt(v,kind=0,a='A',t=.8,step=.0075,length=5.4):
    name=f'push-{a}-{round(1000*t)}-{kind}-{round(100000*v)}-{round(step*1.e6)}-{round(length*100)}'
    y0,y1,w,speed=start_at(a,t)
    p=w.p
    s=baseplan()
    mem=fields(a,t)
    plan=Plan(**dict(s.args,method='free',seq='all',peak=0.,hold=0.,rest=length-3.3,
        amp=0.,source=[a,t,kind,v,'push'],step=step))
    if Path(name+'.npz').is_file():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:
        d=run(plan,name,initial=(y0.copy(),speed[kind]*v,mem.ravel().copy()),verbose=1440)
    check_one(name,plan,d)
    need(np.array_equal(d.X[0],y0) and abs(d.V0-speed[kind]*v).max()<1.e-9)
    need(abs(d.W).max()==0.)
    need(abs(d.M[0,2]-.5*p.mass.sum()*v*v)<1.e-10)
    r0,r1=[align(p,d.X[-1],y)[0] for y in [y0,y1]]
    m=np.rad2deg(abs(d.P-d.P[0]).max())
    e=np.rad2deg(abs(d.C-d.P).max())
    print('结束',name,'距两态 %.7f %.7f 动能 %.3g 最大角差 %.3f 记忆变化 %.4f 耗散 %.5f'%(r0,r1,d.M[-1,2],e,m,d.M[:,16].sum()),flush=True)
    return d


if __name__=='__main__':
    kind=int(sys.argv[1]) if len(sys.argv)>1 else 0
    for v in [float(x) for x in sys.argv[2:]] or [.7,1.,1.4,.4]:attempt(v,kind)
