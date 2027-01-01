"""保持主动接触点在间隙之外的下降法。制模和运动使用同一个局部能量。"""
from __future__ import annotations
import numpy as np
from sheet import Sheet,ensure,norm
from support import Contact


def search(q,c,start,origin=None,maxit=1000,eps=4.e-7):
    """可行点出发，双循环 L-BFGS 加 Armijo 直线搜索。只在接受后更新近似。"""
    x=np.ascontiguousarray(start,dtype=float).reshape(-1,3)
    def value(y):
        f,_=q.evaluate(y)
        g=q.grad
        h=c.add(y,g)
        return h+f,g.ravel().copy()
    def feasible(x,y):
        if origin is not None and not c.safe(origin,y):return False
        return c.safe(x,y) if x is not origin else True
    f,g=value(x)
    ensure(np.isfinite(f),"起点太近")
    if origin is not None:ensure(c.safe(origin,x),"初始预测不可行")
    memory=[]
    hist=[]
    scale=.04
    restarts=0
    for it in range(maxit):
        err=norm(g.reshape(-1,3)).max()
        hist.append([it,f,err,c.stat[0],c.stat[1]])
        if err<eps:break
        direction=-g.copy()
        alpha=[]
        for s,y,rho in reversed(memory):
            coef=rho*np.dot(s,direction)
            direction-=coef*y
            alpha.append(coef)
        direction*=scale
        for (s,y,rho),a in zip(memory,reversed(alpha)):
            direction+=(a-rho*np.dot(y,direction))*s
        product=np.dot(g,direction)
        if product>=0.:
            memory.clear()
            direction=-g*scale
            product=np.dot(g,direction)
        step=1.
        for back in range(33):
            z=x+step*direction.reshape(-1,3)
            f1,g1=value(z)
            if f1<=f+step*1.e-4*product and feasible(x,z):
                break
            step*=.5
        else:
            if restarts<3:
                restarts+=1
                memory.clear()
                continue
            break
        s=(z-x).ravel()
        y=g1-g
        sy=np.dot(s,y)
        if sy>1.e-20:
            scale=np.clip(sy/np.dot(y,y),.00001,5.)
            memory.append((s,y,1./sy))
            if len(memory)>15:memory.pop(0)
        x,g,f=z,g1,f1
    f,g=value(x)
    ensure(np.isfinite(f),"接触能无效")
    return x,it+1,norm(g.reshape(-1,3)).max(),np.array(hist)


class Protected(Sheet):
    def __init__(self,p,c,X0=None,velocity=None):
        super().__init__(p.flat,p.T)
        self.contact=c
        self.position=np.array(p.flat if X0 is None else X0,dtype=float,order='C')
        self.history=[]
        self.reactions=[]
        self.calls=0
        self.saved=[]
        self.initial=self.position.copy()

    def solve(self,x,limit=820,ftol=2.e-13,gtol=4.e-9):
        c=self.contact
        # 候选无接触时，保持原来的计算。可能穿透或有接触势时，由上一时刻重新求解。
        free,it,err=super().solve(x,limit=limit,ftol=ftol,gtol=gtol)
        pressure=c.add(free,np.zeros_like(free))
        forced=not (pressure==0. and c.safe(self.position,free))
        tries=0
        old=self.position
        if forced:
            self.calls+=1
            tries=it
            z,it,err,hist=search(self,c,old,origin=old,maxit=1400,eps=1.0e-7)
            self.saved.append(hist[-1])
        else:z=free
        stats,detail,g=c.inspect(z)
        i=int(stats[4])
        force=-g
        torque=np.cross(z,force).sum(0)
        ensure(np.max(abs(torque))<1.e-12 and np.max(abs(force.sum(0)))<1.e-12,"接触力不平衡")
        ensure(c.safe(old,z),"运动段接触")
        self.history.append([int(forced),it,err,tries,*stats,c.reject,c.checks,
                             *c.pairs[i],*detail[i,2:],(force*(z-old)).sum()])
        self.reactions.append(force)
        self.position=z
        return z,it,err
