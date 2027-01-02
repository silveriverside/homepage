"""两种装配对照。角增量另用可控的解析刚体转角测试。"""
from slices import *
from joints import Joint,core,pointers


def compare(idx):
    p,cfg,name=origin(idx)
    a=Action(p)
    d=load_data(p,a,name)
    s=Joint(p,a.step,a.drag,a.keep,a.limit)
    s.tau_s=a.tau
    s.tau_b=a.tau
    s.prepare()
    i,col,row,ptr=s.entries()
    v=[]
    for h in [1,60,105,147,179,203,247,342,360]:
        j=d.index[h]
        u,t=d.M[j-1:j+1,0]
        dt=t-u;s.dt=dt
        f0,f1=a.apply(u),a.apply(t)
        y,x=d.X[j-1],d.X[j]
        mid=y+.5*(x-y)
        s.mem[p.crease,1]=d.P[j-1]
        b=p.elastic(y,f1,False,s.mem)
        last,live=viscous(f0,f1,b.q,2.*p.k0*a.tau/dt)
        dx=x-y
        diag=2./dt**2+a.drag/dt
        first=p.elastic(mid,live,True,s.mem,(dx,x,b.q,*last))
        first.h*=.5
        first.h[:,0]+=p.mass3*diag
        ab,c=full_band(p,first.h,mid,dx,a.tau/dt,first.g)
        sec,w=s.build(mid,dx,x,b,last,live,diag)
        A=ab[i,col]
        u=np.array([abs(first.g-sec.g).max(),abs(first.q-sec.q).max(),abs(first.J-sec.J).max(),
                    abs(c-w),abs(A-sec.h).max(),abs(A-sec.h).max()/abs(A).max()])
        v.append(u)
    M=np.max(v,axis=0)
    print('两法误差上限',idx,M,flush=True)
    need(M[0]<8.e-7 and max(M[1:4])<1.e-11 and M[5]<1.e-8)


def span():
    worst=np.zeros(2)
    for q in [-2.78,-.62,0.,1.705,2.23]:
        for d in (1.e-16,1.e-14,1.e-11,1.e-8,1.e-5,1.e-3,.01,.39):
            for side in [-1.,1.]:
                r=d*side
                a=.002
                v=np.array([np.cos(q),np.sin(q)])
                x=np.array([[0.,0.,0.],[.83,0.,0.],[.11,1.,0.],[.45,-v[0]*a*np.cos(r*.5),v[1]*a*np.cos(r*.5)]])
                dx=np.zeros_like(x)
                dx[-1,1:]=2.*np.sin(r*.5)*a*v[::-1]
                z=core().test_span(*pointers(x,dx))
                worst=np.maximum(worst,[abs(z-r),abs(z/r-1.)])
    print('角增量绝对误差与相对误差上限',worst,flush=True)
    need(worst.max()<1.e-13)


def run(idx,skip=0):
    p,cfg,name=origin(idx)
    p.report()
    a=Action(p)
    label='joint-'+name
    if not Path(label+'.npz').exists():
        runpiece(a,label,verbose=6 if idx==16 else 50,solver=Joint)
    d=load_data(p,a,label)
    if Path(name+'.npz').exists() and not skip:
        y=load_data(p,a,name)
        pos=norm(d.X[d.index]-y.X[y.index])
        ang=np.rad2deg(abs(d.Q[d.index]-y.Q[y.index]))
        work=abs(d.W.cumsum(axis=0)[d.index]-y.W.cumsum(axis=0)[y.index])
        print('轨迹差',idx,'最大位置',pos.max(),'最大角度',ang.max(),'功',work.max(),flush=True)
    examine(p,a,d)
    if idx==16:release(p,cfg,a,d,'d16',label,analysis(p,a,d),dict(gamma=p.piece.c.gamma,originShape=picks[idx]))
    return d

if __name__=='__main__':
    for a in sys.argv[1:]:
        if a=='span':span()
        elif a.startswith('check'):compare(int(a[5:]))
        else:run(int(a))
