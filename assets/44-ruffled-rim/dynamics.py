"""同一片料、同一末次压模。A 先分次压褶，B 先起底。所有时刻通过工具弹簧加载。"""
from __future__ import annotations
from pathlib import Path
import numpy as np
from sheet import Sheet, plastic, elastic, norm, dot, principal, ensure
from adjust import Pattern, design, normals, area, smoothstep, settle
from ribs import creases
from outline import project, cameras

period = 72
release = 56
dt0 = .10
rho = .017
drag = .105
max_force = 143.
edge_force = 99.


def prepare(j, m=34, cached=None):
    p = Pattern(j,m)
    if cached and Path(cached).exists():
        d = np.load(cached)
        p.flat, p.target = d['flat'], d['rest']
        p.sheet = Sheet(p.flat, p.T)
        creases(p)
    else:
        design(p)
        creases(p)
        if cached:
            np.savez(cached, flat=p.flat, rest=p.target)
    # 前期沿材料轨迹送入深压模。末次变成较缓的曲面模。
    p.delta = p.heights.sum(0)
    u = p.target + normals(p.target,p.T)*p.delta[:,None]
    p.finish = settle(p,u,p.flat,p.target,K=139.,edge=156.,B=.000038)
    p.loaded = p.finish-p.target
    return p


def schedule(p, t, route):
    """输入 t 的单位为 0.1 模型时。两种顺序都在第 50 刻到达同一终模。"""
    if route not in (0,1):
        raise ValueError("工序号")
    stamp = t-22.*route
    shape = t-22.*(1-route)
    punches = np.array([smoothstep(j*7.,j*7.+5.,stamp)*(1.23-.34*smoothstep(j*7.+5.,j*7.+7.,stamp)) for j in range(3)])
    rise = smoothstep(0.,19.,shape)
    rim = smoothstep(4.,22.,shape)
    finish = smoothstep(44.,50.,t)
    # 先围绕底部弯起。口沿处的波形滞后。压褶方向沿移动中的表面法向。
    r = p.r
    base = p.flat.copy()
    # 光滑起底后收束到同一口模，间隔中不重置任何材料状态。
    smooth = .58*p.core+.42*p.target
    y = base + rise*(smooth-base) + rim*(p.target-smooth)
    n = normals(y,p.T)
    z = y + n*(punches@p.heights)[:,None]
    z = z + finish*(p.finish-z)
    force = max_force + edge_force*smoothstep(.915,1.,r)
    # 全部弹簧同时松开。
    strength = 1.-smoothstep(51.,release,t)
    return z, strength*force, n, np.r_[punches,rise,rim,finish,strength]


def simulate(p, route=0, substeps=1, material=plastic, progress=None, end=period, restart=None):
    q = p.sheet
    q.old.fill(0.)
    q.param[:]=material
    q.cell[:,3] = 3.45
    dt = dt0/substeps
    mass = q.mass
    pos = p.flat.copy()
    vel = np.zeros_like(pos)
    first = 0
    if restart is not None:
        first = int(restart[0]*substeps)
        pos,vel = restart[1].copy(),restart[2].copy()
        q.old[:] = restart[3]
    frames = [pos.copy()]
    records = []
    current = np.zeros(6)
    q.coef[:,0] = mass*(rho+drag*dt)/dt**2
    def mass2(x):
        return np.sum(mass*dot(x,x))
    if restart is not None:
        hold = q.old.copy()
        q.evaluate(pos)
        # 用重启时同一姿态的原记忆计算初始储能，不把重启导致的变化算成外力。
        K,Y,H = material.reshape(2,3).T
        U = .5*K*np.sum(q.base[:,1:2]*((q.state[:,2:4]-hold)**2+H*hold**2),axis=0)
        delta = .5*K*np.sum(q.base[:,1:2]*((q.state[:,2:4]-q.state[:,:2])**2+H*q.state[:,:2]**2),axis=0)
        current[:] = q.terms
        current[[0,2]] += U-delta
    for k in range(first+1,end*substeps+1):
        t = k/substeps
        tool,w,axis,ctrl = schedule(p,t,route)
        guided = .092 + .28*smoothstep(.84,1.,p.r) + .17*smoothstep(44.,50.,t)
        q.coef[:,1] = mass*w*guided
        q.tool[:,:3] = axis
        q.tool[:,3] = mass*w*(1.-guided)
        q.load[:,1] = tool
        q.load[:,0] = pos+dt*vel*(rho/(rho+drag*dt))
        # 初始迭代点随上一步速度前进。隐式 Euler 用全步结果算力。
        z,it,res = q.solve(pos+dt*vel,limit=820,ftol=2.e-13,gtol=4.e-9)
        dp = z-pos
        speed = dp/dt
        dv = speed-vel
        f = q.coef[:,1,None]*(tool-z)
        f += (q.tool[:,3]*dot(tool-z,axis))[:,None]*axis
        work = dot(f,dp).sum()
        dissip_v = dt*drag*mass2(speed)
        dissip_i = .5*rho*mass2(dv)
        kinetic = .5*rho*mass2(speed)
        dke = kinetic-.5*rho*mass2(vel)
        dissip_p = q.terms[1]+q.terms[3]
        de = q.terms[0]+q.terms[2]-current[0]-current[2]
        balance = work-(dke+de+dissip_p+dissip_v+dissip_i)
        residual = dot(q.grad,dp).sum()
        angle = np.abs(q.state[:,3]*q.base[:,2])
        # 近似能量差与求解器残差分开记录。
        records.append([t,it,res,work,*q.terms[:4],dissip_v,dissip_i,kinetic,
                        balance,residual,norm(f).sum(),angle.max(),np.abs(q.state[:,0]).max()])
        current[:] = q.terms
        vel,pos = speed,z
        q.old[:]=q.state[:,:2]
        frames.append(z.copy())
        if progress:
            progress(k,p,z,records[-1],ctrl)
    return np.array(frames),np.array(records),q.old.copy()
