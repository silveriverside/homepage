"""无中途改写的双程。先压折、等候，再对带余速的同一张纸加一次竖向速度。"""
from direct import *
from made import KEYS
from curvature import write


def initial(n,h,dt):
    return dict(n=n,h=h,step=dt,peak=42,drag=40,seq='inner',amp=.02,seed=.00001)


def scenarios():
    yield [(72,2,.0075),[(v,5.4) for v in [0.,.1,.15,.2,.25,.30,.35,.4,.45,.5,.55,.6,.7,.75,.9,-.55]]+[(.375,10.8)]]
    yield [(96,2,.0075),[(v,5.4) for v in [.25,.55,.7]]]
    yield [(72,2,.00375),[(v,5.4) for v in [.25,.55,.7]]]
    yield [(96,3,.0075),[(v,5.4) for v in [.25,.55,.7]]]


def study(long=False):
    cases=list(scenarios())
    if long:
        cases[-1][1].extend([(.25,32.4),(.55,16.2)])
        cases.append([(144,3,.0075),[(v,5.4) for v in [.25,.55,.7]]])
    starts,ends,angles,states=[],[],[],[]
    ids={v:k for k,v in KEYS.items()}
    used=set()
    for arg,tests in cases:
        cfg=initial(*arg)
        origin,x,v,m,refs,f,d=formed(**cfg)
        plan=rebuild_plan(d)
        p=plan.P
        dt=plan.step
        k=ids.get(origin,'')
        used.add(k)
        V=guess_velocity(p,'2',.00001,.92)
        Y,V0,P=init_state(plan)
        need(np.array_equal(x,d.X[-1]) and np.array_equal(m,d.P[-1]))
        need(np.array_equal(Y,d.X[0]) and np.max(abs(d.V0-V-V0))<1.e-12)
        need(abs(P).max()==abs(d.P[0]).max()==0. and abs(d.X[0,:,2]).max()==0.)
        lose=d.M[:,[9,16,17,18]].sum(axis=0)
        defect=d.M[0,2]+d.W.sum()-d.M[-1,1:3].sum()-lose.sum()
        need(abs(defect)<2.e-7)
        same=np.rad2deg(abs(m-np.roll(m,p.n//4,axis=1))).max()
        starts.append([k,*arg,p.N,d.M[0,2],d.W.sum(),np.maximum(0.,d.W).sum(),d.M[-1,1],d.M[-1,2],
             *lose,defect,abs(d.M[:,10]).sum(),same,-.5*np.rad2deg(f),len(refs),origin])
        for time in [0.,.3,.6,.9,1.2,1.5,1.8,2.1,2.55,3.,3.6,4.2,5.4,6.]:
            j=np.argmin(abs(d.M[:,0]-time))
            need(abs(d.M[j,0]-time)<1.e-10)
            angles.append([*arg,time,*d.A[j],*d.B[j],d.M[j,1],d.M[j,2]])
        w=Well(m,plan)
        for i,y in enumerate(refs):
            z=w.eval(y)
            L=cholesky_banded(restrict(p,z,pins(y)),lower=True,check_finite=False)
            radius=np.rad2deg(abs(z.q[p.crease]-m.ravel())).max()
            s,F=rim(Bag(X=np.stack((x,y))),p)
            phase=-.5*np.rad2deg(np.angle(F[1,2]/F[0,2]))
            states.append([*arg,i,z.U,abs(z.g).max(),radius,min(L[0]),*align(p,x,y),phase])
        for speed,t in tests:
            label,e,phi,extra=change(speed,t=t,kind='vertical',**cfg)
            tag=ids.get(label,'')
            used.add(tag)
            corr=e.V0-v
            impulse=p.mass@corr
            torque=p.mass@np.cross(x,corr)
            need(norm(impulse)<5.e-10 and norm(torque)<5.e-10)
            q0=abs(e.Q[0]-d.Q[-1]).max() if hasattr(e,'Q') else abs(e.C[0]-d.C[-1]).max()
            need(q0<1.e-11)
            angle_change=np.rad2deg(abs(e.P-m))
            deviation=np.rad2deg(abs(e.C-e.P))
            count=(np.max(angle_change,axis=0)>1.e-7).sum()
            rest=[align(p,e.X[-1],y)[0] for y in refs]
            loss=e.M[:,[9,16,17,18]].sum(axis=0)
            err=d.M[-1,1:3].sum()+extra-e.M[-1,1:3].sum()-loss.sum()
            need(abs(err)<2.e-7)
            ends.append([tag,*arg,speed,t,extra,norm(impulse),norm(torque),q0,
               phi.min(),phi.max(),phi[-1],angle_change.max(),count,deviation.max(),e.M[-1,1],e.M[-1,2],
               *loss,err,err+defect,abs(e.M[:,10]).sum(),*(rest+[float('nan')]*2)[:2],label])
    need(set(ids.values()).issubset(used))
    suffix='加密' if long else ''
    write('压折起步'+suffix,'编号 周向 每带 时间步 节点 起始动能 工具净功 正功总和 末势能 末动能 环境阻尼 塑性耗散 面内阻尼 弯曲阻尼 功差 逐步绝对功差和 四向差 二波位置 驻点数 文件',starts)
    write('起步折角'+suffix,'周向 每带 时间步 时刻 实1 实2 实3 实4 实5 实6 永久1 永久2 永久3 永久4 永久5 永久6 势能 动能',angles)
    write('压后平衡'+suffix,'周向 每带 时间步 编号 势能 最大残差 最大弹性角差 最小主元 距再推起点 最大距离 二波差',states)
    write('平纸再推'+suffix,'编号 周向 每带 时间步 增速 区间长度 新增动能 冲量 角冲量 接点折角差 最小转角 最大转角 末转角 记忆最大变化 改写段数 最大弹性偏离 末势能 末动能 环境阻尼 塑性耗散 面内阻尼 弯曲阻尼 功差 全程能量差 逐步绝对功差和 距原位 距另一驻点 文件',ends)
    print('统计',len(starts),len(ends),len(states),flush=True)


if __name__=='__main__':study('long' in sys.argv)
