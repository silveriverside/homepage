"""解除记忆锁定。先在固定位置投影回原来的弹性区间，再从静止自由演化。"""
from curvature import *
from adapt import source


def experiments():
    for a,x in [('mix','C'),('mix','D'),('A',18),('D',18),('A',0),('D',0),('D',6)]:
        for h in [False,True]:yield a,x,h


def trial(a,x,half,reuse=True):
    src,m=source(a,x)
    name=f'unlock-{a}-{x}-'+('half' if half else 'full')
    factor=.5 if half else 1.
    ref=baseplan()
    p=ref.P
    w=Well(m)
    old=w.eval(src,False)
    q=old.q[p.crease].reshape(m.shape)
    ext=q-m
    cap=np.deg2rad(ref.limit)
    updated=q-np.clip(ext,-cap,cap)
    ids=abs(ext)>cap
    E=.5*ref.keep*np.sum(p.Lc.reshape(m.shape)*(ext**2-(q-updated)**2))
    start=Well(updated).eval(src,False)
    need(abs(old.U-start.U-E)<1.e-10 and E>=-1.e-10)
    plan=Plan(**dict(ref.args,method='free',hold=0.,rest=2.10,seq='all',amp=0.,peak=0.,
                     step=ref.step*factor,source=[a,x,'unlock']))
    if Path(name+'.npz').is_file():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:
        need(reuse)
        d=run(plan,name,initial=(src.copy(),np.zeros_like(src),updated.ravel().copy()),verbose=720)
    check_one(name,plan,d)
    need(np.array_equal(d.X[0],src) and abs(d.P[0]-updated).max()<1.e-12)
    need(abs(d.W).max()==0. and abs(d.V0).max()==0.)
    need(abs(d.C-d.P).max()<cap+1.e-10 and abs(start.U-d.M[0,1])<1.e-10)
    v=review(name,True)
    need(v[6]==0)
    # 第 19 列（从 0 起）只是弯曲阻尼里折痕所占的部分。
    dissipated=d.M[:,[9,16,17,18]].sum()
    need(abs(d.M[0,1]-d.M[-1,1:3].sum()-dissipated)<1.e-8)
    dyn=abs(d.P-updated).max()*180/np.pi
    diff=align(p,d.X[-1],src)
    print(name,'超限',ids.sum(),'第六道',d.A[0,5],d.A[-1,5],'位移',diff,'动能',d.M[-1,2],flush=True)
    return [a,x,plan.step,np.rad2deg(abs(ext).max()),ids.sum(),np.rad2deg(abs(updated-m).max()),
            E,dyn,d.A[0,5],d.A[-1,5],*diff,d.M[-1,2],d.M[:,16].sum(),d.M[:,9].sum(),d.M[:,17:19].sum(),abs(d.M[:,10]).sum(),
            len(d.X)-1,v[6],v[-2],v[-1]]


def make_table():
    rows=[trial(a,x,h,False) for a,x,h in experiments()]
    write('还原屈服','记忆 起步 步长 释放前最大角差 初始超限段 初始投影最大改角 投影扣除势能 后续记忆最大变化 起始均角 末均角 位置RMS 位置最大差 末动能 后续塑性耗散 速度阻尼 内部阻尼 绝对功差和 步数 待查对数 最小面积比 最大面积比',rows)


if __name__=='__main__':
    if 'table' in sys.argv:make_table()
    else:
        start,stride=map(int,sys.argv[1:3]) if len(sys.argv)>2 else (0,1)
        for a,x,h in list(experiments())[start::stride]:trial(a,x,h)
