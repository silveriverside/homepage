"""逐步独立复核撑口和二次干预，另从 JS 导出的全轨迹对齐所有列。"""
from again import *


def bundle():
    for k,kw in experiments():
        d,H=solve(k,kw)
        yield 'd-'+k,d,H
    for name in TOOLS:
        for m in (5000,10000,2500,1250):
            step=m/1.e6
            d,H=history(name,step)
            key=f'{name}-{m}'
            yield 'd-inverse-'+key,d,H
            for p,q in [(0.,0.),(.05,0.),(.14,0.),(-.14,0.),(0.,.2)]:
                d,Z=probe(name,H,step,p,q)
                yield f'again-{key}-{round(p*1000)}-{round(q*1000)}',d,Z


def compare(d,H,filename):
    keys='t q mom e p T U W loss drag impulse wall impact tool'.split()
    A=np.column_stack([getattr(H,k) for k in keys])
    B=np.fromfile(filename,dtype='<f8').reshape(A.shape)
    delta=abs(A-B)
    return np.max(delta),np.max(delta[:,1:3]),np.max(delta[:,5:8])


def quadrature(a,b):
    return np.einsum('ij,ij->i',a,b)


def audit(name,d,H,js=True):
    k=H.q
    e=d.angles(k)
    a=H.mom
    P=H.p
    # 另一套 40 点 Gauss-Legendre 积分，速度用位置的五点实差分，与复步分开。
    check(len(k)==d.steps+1)
    alt=Device(**dict(d.meta,n=40))
    off=.00015
    mass=[]
    for i in range(0,len(k),180):
        q=k[i:i+180]
        speed=[]
        for delta in np.eye(2)*off:
            v=(alt.position(q-delta*2)-8*alt.position(q-delta)+8*alt.position(q+delta)-alt.position(q+2*delta))/(12*off)
            speed.append(v)
        mass.append(np.einsum('anwi,bnwi,w->nab',speed,speed,alt.weight))
    M=np.concatenate(mass)
    v=np.linalg.solve(M,a[...,None])[...,0]
    T=.5*quadrature(a,v)
    massdiff=abs(np.linalg.inv(M)-H.H).max()
    emin=np.linalg.eigvalsh(M).min()
    check(emin>0. and massdiff<1.e-6)
    check(abs(T-H.T).max()<2.e-9 and abs(e-H.e).max()<1.e-11)
    # 由步前后的储能、动能、摩擦样耗散、工具力与位移重算功。
    dq=np.diff(k,axis=0)
    U=.5*((e-P)**2*d.K).sum(axis=1)
    D=((dq/d.step)**2*d.dampers).sum(axis=1)*d.step
    Pd=abs(np.diff(P,axis=0))@(d.K*d.Y)
    gap=k[:,1]+d.lam*k[:,0]
    R=-(H.impulse[1:]*dq[:,0]+H.wall[1:]*np.diff(gap))/d.step
    check(abs(H.wall*gap).max()<1.e-10 and H.wall.min()>=-1.e-10)
    if d.contact and d.wall:check(gap.min()>=-1.e-12)
    state=[d.drive(t) for t in H.t]
    S,B=(np.array(v) for v in zip(*state))
    F=B-k
    Wa=quadrature(dq,(S[:-1]*F[:-1]+S[1:]*F[1:]+(S[:-1]+S[1:])*(F[:-1]+F[1:])))/6
    dr=Wa-D-Pd-R-np.diff(T+U)
    check(np.max(abs(Wa-H.W[1:].sum(axis=1)))<1.e-10)
    check(np.min(H.impulse)>=-1.e-10 and np.max(abs(H.impulse*k[:,0]))<1.e-10)
    check(Pd.min()>=0. and R.min()>=-1.e-11 and np.max(abs(e-P)-d.Y)<2.e-11)
    check(abs(dr).sum()<1.e-7 and abs(H.residual).max()<2.1e-9)
    if d.contact:check(k[:,0].min()>=-1.e-12)
    J=compare(d,H,name+'.raw') if js else (0.,0.,0.)
    if js:check(J[0]<1.e-6,str((name,J)))
    z=H.q[-1]
    metrics=[name,d.step,d.n,d.k,len(k),*k.min(axis=0),*z,*np.rad2deg(e[-1]),*np.rad2deg(P[-1]),Wa.sum(),T[0]+U[0],T[-1],U[-1],D.sum(),Pd.sum(),R.sum(),np.sum(H.impulse>0)*d.step,H.impulse.max()/d.step,np.sum(H.wall>0)*d.step,H.wall.max()/d.step,gap.min(),emin,massdiff,abs(dr).sum(),abs(H.residual).max(),*J]
    return metrics


def report():
    head='计算 步长 积分点 轧比 时刻数 最小开口 最小壁弯 末开口 末壁弯 末甲度 末乙度 末壁弯度 记忆甲度 记忆乙度 记忆壁弯度 工具功 初始机械能 末动能 末储能 速度耗散 塑性耗散 接触耗散 接触时长 峰值步均反力 沿壁接触时长 峰值沿壁约束力 最小壁间隙坐标 质量最小特征值 逆质量复核差 每步功差绝对值之和 步方程最大残差 跨实现最大差 坐标差 广义应变差'.split()
    out=[]
    for key,d,H in bundle():
        row=audit(key,d,H)
        check(len(row)==len(head))
        out.append(row)
        print(key,'时刻',len(H.q),'跨实现',format(row[-3],'.3g'),'功差',format(row[-5],'.3g'),flush=True)
    with open('撑口复核.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(head)
        for r in out:w.writerow([x if isinstance(x,str) else format(x,'.12g') for x in r])
    a=np.array([r[1:] for r in out])
    print(len(out),'条轨迹',int(a[:,3].sum()),'个时刻，质量最小特征值',a[:,-7].min())
    print('最大误差',a[:,-6:].max(axis=0))


if __name__=='__main__':report()
