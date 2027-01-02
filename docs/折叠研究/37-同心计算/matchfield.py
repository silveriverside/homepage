"""相同塑性角场，换初始姿态的对照。先做严格网格重标号，再单独旋转记忆，另做半步长。"""
from readangle import rename
from quarter import *


def design():
    for mode in ['both','half','minus','mid']:
        for x in 'BCAD':yield mode,x


def trial(mode,x,run_if_missing=True):
    name=f'matched-{mode}-{x}'
    ref=baseplan()
    delta={'both':18,'half':18,'minus':-18,'mid':10}[mode]
    p=ref.P
    ids=np.roll(p.indices,delta,axis=0).ravel()
    # 偶数格旋转才保持棋盘状网格。用循环置换定向到最小编号在前。
    def faces(f):
        return {tuple(np.roll(row,-np.argmin(row))) for row in f}
    need(faces(p.T)==faces(ids[p.T]))
    refx=target(x)
    M=np.roll(refx.m,delta,axis=1)
    both=mode=='both'
    X=rename(p,refx.x0,delta) if both else refx.x0.copy()
    V=np.zeros_like(X)
    step=ref.step*(.5 if mode=='half' else 1.)
    rest=2.10 if both else 12.90
    kw=dict(ref.args,method='free',limit=720.,amp=0.,peak=0.,
            source=[x,mode],hold=0.,rest=rest,seq='all',step=step)
    plan=Plan(**kw)
    if Path(name+'.npz').exists():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:
        need(run_if_missing)
        d=run(plan,name,initial=(X.copy(),V,M.reshape(-1).copy()),verbose=720)
    check_one(name,plan,d)
    need(np.array_equal(d.X[0],X) and abs(d.W).max()==0.)
    need(abs(d.P-M[None]).max()<2.e-11 and abs(d.V0).max()==0.)
    s=d.M[:,1]+d.M[:,2]
    need(np.diff(s).max()<2.e-8)
    shift=rename(p,refx.x,delta)
    if both:
        tx=load(f'after-{x}-{x}')
        peak=0.
        need(np.array_equal(d.index,tx.index))
        for i,j in zip(d.index,tx.index):
            peak=max(peak,abs(d.X[i]-tx.X[j,ids]).max())
        print('严格重编号',x,'最大坐标误差',peak,flush=True)
    else:peak=''
    shape=align(p,d.X[-1],shift)
    before=align(p,d.X[-1],refx.x)
    print(name,'动能',d.M[-1,2],'同向',before[0],'转后',shape[0],flush=True)
    return [mode,x,delta*360/p.n,step,d.M[-1,0],s[0],s[-1],d.M[-1,2],d.A[-1,5],refx.q6,
            *before,*shape,peak,abs(d.M[:,10]).sum(),np.ptp(d.A[d.M[:,0]>=plan.end-1.,5])]


def table():
    head='动作 起点 转度 时间步 时长 起始机械能 末机械能 末动能 第六道角 参照第六道角 本组位置RMS 本组位置最大差 转后位置RMS 转后位置最大差 同步重编号最大误差 累计逐步绝对功差 最后一单位角范围'.split()
    with open('记忆转位检查.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(head)
        for mode,x in design():
            r=trial(mode,x,False)
            need(len(r)==len(head))
            w.writerow([v if isinstance(v,str) else format(v,'.12g') for v in r])


if __name__=='__main__':
    if 'table' in sys.argv:table()
    else:
        step=int(sys.argv[2]) if len(sys.argv)>2 else 1
        start=int(sys.argv[1]) if len(sys.argv)>1 else 0
        for mode,x in list(design())[start::step]:trial(mode,x)
