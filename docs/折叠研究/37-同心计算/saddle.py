"""从换向中途取初值，允许海森矩阵不定，求无工具状态的一阶驻点。"""
from crest import *
from scipy.sparse.linalg import spsolve
from scipy.linalg import cholesky
from spinoff import run_name,fields_of
from curvature import write


def settle(w,x,tol=4.e-9):
    y=x.copy(order='C')
    p=w.p
    ids=pins(y)
    for it in range(40):
        a=w.eval(y)
        g=a.g.ravel().copy()
        if abs(g).max()<tol:return y,a,it
        g[ids]=0.
        M=p.full(restrict(p,a,ids).T.copy())
        dy=spsolve(M,-g).reshape(y.shape)
        need(abs(dy.ravel()[ids]).max()<1.e-11)
        need(abs(dy).max()<.1,'起点较远')
        y+=dy
    raise ArithmeticError('未至驻点')


def index1(w,Y,z):
    p=w.p
    H=p.full(z.h)
    vals,modes,res,ok=w.eigen(Y,z)
    need(vals[0]<-.01 and not ok and max(abs(vals[1:7]))<1.e-6 and vals[7]>.01)
    # 在完整坐标空间提升 1 个负向和 6 个刚体方向。检查剩余空间正定。
    M=np.repeat(p.mass,3)
    L=pose(Y)
    v=modes[:,0].copy()
    v-=L@np.linalg.solve(L.T@(M[:,None]*L),L.T@(M*v))
    v/=np.sqrt(v@(M*v))
    if (np.fft.rfft(v.reshape(Y.shape)[p.indices[:,-1],2])[2]).imag<0.:v=-v
    MM=M[:,None]*np.column_stack((v,L))
    H1=H.toarray()
    H1+=2.*max(-vals[0],1.)*(MM@MM.T)
    R=cholesky(H1,lower=True,overwrite_a=True,check_finite=False)
    # 去刚体后仅提高负方向，同样需要通过。
    ids=pins(Y)
    F=p.full(restrict(p,z,ids).T.copy()).toarray()
    b=M*v;b[ids]=0.
    R2=cholesky(F-2*vals[0]*np.outer(b,b),lower=True,overwrite_a=True,check_finite=False)
    need(abs(z.g).max()<5.e-9)
    a=v.reshape(Y.shape)
    a=a/abs(a).max()
    ups=[]
    for j in (0,7):
        vec=modes[:,j].copy()
        vec=(vec/abs(vec).max()).reshape(Y.shape)
        sec=[]
        for dt in (1.e-3,5.e-4,2.5e-4,1.e-4,5.e-5):
            plus,minus=[w.eval(Y+sign*dt*vec,False) for sign in (1,-1)]
            q=dot((plus.g-minus.g)/(2*dt),vec)/dot(vec,p.moment*vec)
            sec.append([dt,q,plus.U-z.U,minus.U-z.U])
        limit=(4.*sec[4][1]-sec[3][1])/3.
        need(abs(limit-vals[j])<.002)
        need(all(a*vals[j]>0 for a in sec[-1][2:]))
        print('差分',j,vals[j],limit,sec[-1][2:],flush=True)
        ups.extend([limit,*sec[-1][2:]])
    metrics=[abs(z.g).max(),vals[0],abs(vals[1:7]).max(),vals[7],res,min(R.diagonal()),min(R2.diagonal()),*ups]
    return v.reshape(Y.shape),metrics


def near(n=72,h=2,speed=.435156,step=.0075,length=10.8):
    file=run_name(speed,n,h,length,step)
    d=load(file)
    w,x,q,m,gap=prepare(n,h)
    p=w.p
    ang,phi,amp,dmem,elastic,changed=fields_of(d,p)
    need(changed==0)
    ix=np.where((phi>43.)&(phi<47.))[0]
    j=ix[d.M[ix,2].argmin()]
    print('接近',file,j,d.M[j,0],phi[j],d.M[j,1:3],flush=True)
    Y,z,its=settle(w,d.X[j])
    direction,metrics=index1(w,Y,z)
    f=rim(Bag(X=np.stack([x,Y])),p)[1][:,2]
    mid=-.5*np.rad2deg(np.angle(f[1]/f[0]))
    diff=np.rad2deg(abs(z.q[p.crease]-m.ravel())).max()
    r0,r1=align(p,Y,x)[0],align(p,Y,q)[0]
    label='saddle-'+file
    np.savez(label,X=Y,V=direction,P=m)
    print('垭点',mid,'势',z.U,'相对',z.U-w.eval(x,False).U,'最大偏离',diff,'两侧距离',r0,r1,'迭代',its,metrics[:7],flush=True)
    return [label,n,h,step,speed,d.M[j,0],phi[j],d.M[j,2],its,*align(p,Y,d.X[j]),mid,z.U,z.U-w.eval(x,False).U,diff,r0,r1,*metrics]


if __name__=='__main__':near()
