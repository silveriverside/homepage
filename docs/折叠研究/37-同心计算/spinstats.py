"""四向记忆的静力、逐次输入、各项耗散和终态。先重建十段动画，再看时间步、网格和初速度组。"""
from second import *
from spinoff import SPINS,fields_of
from curvature import validate,EXTRA,write


def tests():
    for v in (.4,.7,-.7,1.):yield (72,2,v)
    yield (96,2,.7)
    for v in (.4,.45):yield (72,2,v,.0075,'box','check',.8,10.8)
    for v in (.2,.35,.45,.5,.55,.6,.65,.75,.8,.85,.9):yield (72,2,v)
    yield from series('time')
    yield (96,2,.4)
    yield (144,3,.7)
    yield (144,3,.4)


def runall():
    study('A',.8)
    for v in tests():experiment(*v)
    for v in (.7,-.7,0.,.4):go_on(72,2,v)


def stationary():
    w,x,y,m,gap=prepare(72,2)
    both=start_at('A',.8)
    rows=[]
    for j,X in enumerate((x,y)):
        Y=np.ascontiguousarray(X)
        z=w.eval(Y)
        q=z.q[w.p.crease].reshape(m.shape)
        rows.append([j,w.p.N,z.U,w.angles(z)[5],np.rad2deg(abs(q-m).max()),*align(w.p,X,x),*align(w.p,X,both[j]),*validate(w,Y,z)])
        print('平衡',j,rows[-1][:14],flush=True)
    write('四向平衡','序号 节点数 势能 第六道角 最大弹性偏离 距原态RMS 距原态最大值 另解RMS 另解最大值 '+EXTRA,rows)


def one(name,d,phi,v,first=None,extra=None):
    plan=rebuild_plan(d)
    w,x,y,m,gap=prepare(plan.n,plan.h)
    p=w.p
    if first is None:
        extra=d.M[0,2]
        start=d.M[0,1]
        impulse=d.V0
        X=d.X[0]
    else:
        start=first.M[-1,1:3].sum()
        impulse=d.V0-first.V
        X=first.X[-1]
    L=p.mass@impulse
    J=p.mass@np.cross(X-p.mass@X/p.mass.sum(),impulse)
    need(max(norm(L),norm(J))<1.e-10)
    need(abs(start+extra-d.M[0,1:3].sum())<1.e-9)
    error=inspect(d)
    delta=np.rad2deg(abs(d.P-m))
    dev=np.rad2deg(abs(d.C-d.P))
    f=fields_of(d,p)
    loss=d.M[:,[9,16,17,18]].sum(axis=0)
    defect=start+extra-d.M[-1,1:3].sum()-loss.sum()
    need(abs(defect)<1.e-8)
    a=align(p,d.X[-1],x)[0]
    b=align(p,d.X[-1],y)[0]
    key={v:k for k,v in SPINS.items()}.get(name,'')
    return [key,plan.n,plan.h,plan.step,plan.end,1+int(first is not None),v,norm(L),norm(J),
       start,extra,d.M[-1,1],d.M[-1,2],*loss,defect,*error,phi.min(),phi.max(),phi[-1],f[2].min(),
       dev.max(),delta.max(),(delta.max(axis=0)>1.e-7).sum(),a,b,len(d.M)-1,name]


def motion():
    rows=[]
    for v in tests():
        name,d,phi=experiment(*v)
        rows.append(one(name,d,phi,v[2]))
    for v in (.7,-.7,0.,.4):
        name,d,e,phi,extra=go_on(72,2,v)
        rows.append(one(name,e,phi[len(d.M)-1:],v,d,extra))
    write('分次输入','编号 周向 每带 步长 本段时长 第几次给速 速度增量 平动冲量 角冲量 先前总能 新增动能 末势能 末动能 外部阻尼 屈服耗散 面内阻尼 弯曲阻尼 能量差 速度重算动能差 记忆更新差 工具功差 塑性耗散差 质心偏移 逐步绝对功差和 最小累计角 最大累计角 末累计角 二波最小幅 最大弹性偏离 最大记忆变化 变化折痕数 距原态 距转向态 本段步数 轨迹',rows)
    print('行数',len(rows),'方位',initial_phase())


if __name__=='__main__':
    if 'simulate' in sys.argv:runall()
    stationary()
    motion()
