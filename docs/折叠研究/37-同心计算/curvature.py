"""两条动态解互相复核。另用静力法查余力、有限差分与局部曲率。"""
from well import *
from sectorcheck import review
import math

def write(file,title,rows):
    with open(file+'.csv','w',encoding='utf-8-sig',newline='') as out:
        w=csv.writer(out)
        names=title.split()
        w.writerow(names)
        for r in rows:
            need(len(r)==len(names))
            w.writerow([v if isinstance(v,str) else format(v,'.12g') for v in r])


def validate(w,Y,z):
    p=w.p
    H=p.full(z.h)
    r=pose(Y)
    # 六个刚体位移对形状势能二阶型的残差。
    raw=np.max(abs(H@r))
    # 检查两个方向。节点独立小扰动和第一支非刚体低阶模态。
    val,vec,defect,ok=w.eigen(Y,z)
    need(ok and min(val[6:])>.1 and max(abs(val[:6]))<2.e-6)
    need(abs(z.g).max()<5.e-9 and raw<3.e-8)
    checks=[]
    for v in [np.random.default_rng(37).standard_normal(Y.size),vec[:,6]]:
        a=v/np.max(abs(v))
        b=a.reshape(Y.shape)
        rate=H@a
        def centered(h):
            q,r=(w.eval(Y+sign*h*b,False) for sign in [1.,-1.])
            return (q.g.ravel()-r.g.ravel())/(2*h)
        # 用两档步长消去 h² 项，另查方向二次型的比值。
        r1=centered(2.e-3)
        r2=centered(1.e-3)
        approx=(4*r2-r1)/3
        err=np.linalg.norm(approx-rate)/np.linalg.norm(rate)
        bend=(a@approx)/(a@rate)
        checks.extend([err,bend])
    need(checks[0]<1.e-7 and abs(checks[1]-1.)<1.e-7)
    need(checks[2]<.0001 and abs(checks[3]-1.)<1.e-7)
    # 小形变的势能增量应为正。局部曲率按实际二阶导读，不从播放频率反推。
    a=vec[:,6].reshape(Y.shape)
    b=a/np.max(abs(a))
    e=[w.eval(Y+sign*1.e-4*b,False).U-z.U for sign in (1,-1)]
    need(min(e)>0.)
    # 裁去六个约束坐标时保留坐标的二阶型与原二阶型一致。
    ids=pins(Y)
    c=np.random.default_rng(2027).normal(size=Y.size)
    c[ids]=0.
    H0=p.full(restrict(p,z,ids).T.copy())
    need(abs((H-H0)@c)[np.delete(np.arange(Y.size),ids)].max()<1.e-10)
    return [abs(z.g).max(),raw,float(abs(val[:6]).max()),val[6],val[7],defect,
            float(np.linalg.cond(r[ids])),ok,*checks,*e]

EXTRA='余力最大分量 刚体余量 刚体特征值绝对上界 首个非刚体特征值 第二个非刚体特征值 特征式残差 规范条件数 约化正定 随机向差分误差 随机向二次型比 低模态差分误差 低模态二次型比 正向微扰增能 反向微扰增能'


def main():
    w=Well(copy_angle('C','detail'))
    p=w.p
    log=[]
    rows=[]
    checkpoints=[]
    for x,h in pairs():
        name=key(x,h)
        d=settle(x,h,False)
        step=rebuild_plan(d).step
        X=d.X[0].copy()
        sol=np.load('well-'+x+'.npz')['Y']
        eq=w.eval(sol)
        checks=validate(w,sol,eq)
        curr=target(x)
        E=np.sum(.5*w.plan.keep*p.Lc.reshape(6,p.n)*((curr.q0-d.P[0])**2-(curr.q0-curr.m)**2))
        need(abs(E-(d.M[0,1]-curr.U))<1.e-10)
        end=align(p,sol,d.X[-1])
        e=review(name,True)
        peak=abs(d.M[:,10]).sum()
        need(e[6]==0 and e[-2]>.97 and peak<5.e-9)
        print(name,'距静力解',end,'检验',checks,flush=True)
        rows.append([x,step,d.M[-1,0],w.angles(eq)[-1],d.A[-1,5],eq.U,d.M[-1,1],d.M[-1,2],
                     *end,len(d.X)-1,peak,E,e[6],e[-2],e[-1],*checks])
        for t in [0.,.075,.15,.35,.45,1.2,1.8,5.4,10.8,16.2,21.6,27.,32.4]:
            j=abs(d.M[:,0]-t).argmin()
            q=-np.rad2deg(d.C[j,5])
            checkpoints.append([x,step,d.M[j,0],d.A[j,5],q[32],q.min(),q.max(),*align(p,sol,d.X[j]),d.M[j,1],d.M[j,2]])
        log.append(sol.copy())
    need(np.array_equal(log[0],log[2]) and np.array_equal(log[1],log[3]))
    print('两个静力解的间距',align(p,*log[:2]))
    write('同忆长时','起点 时间步 时长 静力第六道 动态第六道 静力势能 动态末势能 动态末动能 到静力解RMS 到静力解最大差 线段数 绝对功差和 交换注入能 残留对数 面积比下界 面积比上界 '+EXTRA,rows)
    write('同忆抽时','起点 时间步 实际取时 整圈均角 第33段 全圈最小 全圈最大 到静力解RMS 到静力解最大差 势能 动能',checkpoints)


if __name__=='__main__':main()
