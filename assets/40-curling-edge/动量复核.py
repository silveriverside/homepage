"""用广义动量独立积分，直接读取 node 松手复算.cjs --exchange 的参数和待核对结果。
除 Node 外需要 Python 3、NumPy、SciPy。全部算例用 python 动量复核.py。
"""
from pathlib import Path
import json
import subprocess
import sys
import numpy as np
from numpy.polynomial.chebyshev import chebder, chebval
from scipy.integrate import solve_ivp

root=Path(__file__).resolve().parent
bundle=json.loads(subprocess.check_output(['node','松手复算.cjs','--exchange'],cwd=root))
tol=dict(method='DOP853',rtol=5e-11,atol=2e-12)


def fields(model):
    coeff=[]
    for key in ['C','L','R']:
        x=np.array(model[key]).T
        coeff.append(np.hstack([x,chebder(x,scl=2,axis=0).tolist()+[[0.]*x.shape[1]]]))
    K=np.array(model['K'])

    def inertia(z):
        x,y,v,w,t,u=z[:6]
        return np.array([[x,u,t],[u,y,w],[t,w,v]])

    def get(q):
        p,l,r=[chebval(2*t-1,a) for t,a in zip(q,coeff)]
        w=p[1:4]
        dw=p[8:11]
        acc=inertia(l)+inertia(r)
        M=np.diag([p[0]+w@acc@w,l[9],r[9]])
        D=np.zeros((3,3,3))
        D[0,0,0]=p[7]+2*dw@acc@w
        for i,s in enumerate([l,r],1):
            M[i,0]=M[0,i]=s[6:9]@w
            D[0,0,i]=D[0,i,0]=s[6:9]@dw
            D[i,0,0]=w@inertia(s[10:])@w
            D[i,i,i]=s[19]
            D[i,0,i]=D[i,i,0]=s[16:19]@w
        B=np.zeros((5,3))
        B[:3,0]=p[11:14]
        B[3:,1:]=np.eye(2)
        return M,D,np.r_[p[4:7],q[1:]],B

    return K,get


def check(case):
    c=case['c']
    K,get=fields(bundle['model'][case['id']])
    moves=c['T']*np.array(c['times'])
    fade,share,slow,speed=(c[k] for k in ['tau','share','rate','drag'])
    mask=np.arange(case['pin'],3)
    fixed=np.full(3,c['amp'])

    def loads(X,v,m):
        M,D,y,B=X
        f=y-m
        u=B@v
        V=.5*K@((1-share)*y*y+share*f*f)
        Q=speed*v@M@v+K@(share*f*f/fade+slow*u*u)
        H=B.T@(K*(y-share*m+slow*u))+speed*M@v
        return V,Q,H,f/fade

    def hold(t,z):
        a=moves[:,0]
        g=moves[:,1]-a
        u=np.clip((t-a)/g,0,1)
        q=c['amp']*u**3*(10+u*(-15+6*u))
        v=30*c['amp']*u**2*(1-u)**2/g
        V,Q,H,dm=loads(get(q),v,z[:5])
        # 两端动能为零，所以只累积弹力与阻尼所需功。
        return np.r_[dm,Q,H@v]

    grid=sorted(set(moves.flatten())|{0,c['T']})
    z=np.zeros(7)
    for a,b in zip(grid,grid[1:]):
        sol=solve_ivp(hold,(a,b),z,**tol)
        if not sol.success:
            raise ValueError(sol.message)
        z=sol.y[:,-1]
    err0=np.max(abs(z-np.r_[case['m'],case['loss'],case['work']]))

    def free(t,state,detail=False):
        q=fixed.copy()
        n=len(mask)
        q[mask]=state[:n]
        P=state[n:2*n]
        X=get(q)
        M,D=X[:2]
        v=np.zeros(3)
        v[mask]=np.linalg.solve(M[np.ix_(mask,mask)],P)
        V,Q,H,dm=loads(X,v,state[2*n:2*n+5])
        # 在 P 固定时，−∂(PᵀM⁻¹P/2)/∂q = vᵀM'v/2。
        dP=(.5*(v@D@v)-H)[mask]
        if detail:
            return np.r_[q,.5*P@v[mask],V,state[-1]],np.linalg.solve(M[np.ix_(mask,mask)],dP)
        return np.r_[v[mask],dP,dm,Q]

    ref=np.array(case['under'])
    Y=np.r_[fixed[mask],np.zeros(len(mask)),z[:6]]
    t=ref[:,0]
    t[0]=0
    sol=solve_ivp(free,(0,t[-1]),Y,t_eval=t,**tol)
    if not sol.success:
        raise ValueError(sol.message)
    error=abs(np.array([free(s,y,True)[0] for s,y in zip(t,sol.y.T)])-ref[:,1:])
    err1=max(abs(free(0,Y,True)[1]-np.array(case['dv'])[mask]))
    return [err0,err1,error[:,:3].max(),error[:,3:].max()/z[-1]]


def main():
    cases=bundle['cases']
    if '--quick' in sys.argv:
        cases=[t for t in cases if t['id'] in [1,6]]
    table=[]
    for i,case in enumerate(cases):
        table.append(check(case))
        if i%10==9:
            print('已核',i+1,flush=True)
    result=np.max(table,axis=0)
    print('样本数',len(table),'松手前 / 初加速度 / 三项幅度 / 能量相对总功的差异')
    print(result)
    if not np.all(result<[1e-6,1e-4,5e-7,1e-6]):
        raise ValueError('超出数值复查容差')


if __name__=='__main__':
    main()
