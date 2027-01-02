"""每组算例由真实保存的时间节点取数。对照时另给工具完全松开后相同的等待时长。"""
from tracks import *
from audit import inspect,energy_columns

def first(mask,t,begin=3.9,after=False):
    ix=np.flatnonzero(mask&(t>=begin-1.e-8))
    if not len(ix):return ''
    return t[ix[0]]


def measures(name,abbrev='',strict=True):
    z=load(name)
    plan=rebuild_plan(z)
    p=plan.P
    J=lambda x:z.index[plan.nearest(x)]
    u,F=rim(z,p)
    E=energy_columns(z)
    if strict and plan.order==3:inspect(z)
    Q=abs(F[:,2:9])
    band=Q.argmax(axis=1)+2
    H=J(plan.off)
    end=J(plan.free+2.40)
    t=z.M[:,0]
    c=np.zeros((len(t),2),dtype=int)-1
    for j in range(H,len(t)):
        _,height=peaks(u[j],0)
        c[j]=len(height),np.sum(height>=.01)
    def time_if_three(threshold):
        return first(threshold,t,plan.off) if band[H]==3 and c[H,1]>=3 else ''
    # 这里的首个交叉时间不等于一直保持。附上之后又回去的节点数。
    when=time_if_three(Q[:,0]>=Q[:,1])
    reappear='' if when=='' else np.sum((t>when)&(Q[:,0]<Q[:,1]))
    value=[abbrev,name,plan.n,plan.h,plan.split,plan.step,plan.method,plan.seq,plan.seed,plan.peak,
           plan.order,plan.tau_s,plan.tau_b,plan.off,plan.free,
           z.A[H,0],z.A[H,-1],z.A[J(plan.free),-1],z.A[end,-1],z.A[-1,-1],
           z.B[-1,-1],z.W.sum(),np.maximum(z.W,0.).sum(),z.M[-1,1],z.M[-1,2],E,
           band[H],band[-1],*Q[H,:2],*Q[-1,:2],*c[H],*c[-1],
           when,reappear,time_if_three(c[:,1]<3),time_if_three(c[:,0]<3),
           len(t)-1,len(t)-len(z.index),z.M[:,3].min(),z.M[:,4].max()]
    print(name,'第六道',round(z.A[-1,-1],3),'二波占先',when,'合峰',value[-5],flush=True)
    return value


def fmt(v):
    return format(v,'.12g') if not isinstance(v,str) else v


def summary(path,pairs,strict=True):
    header='标识 文件 周向分段 每带格数 对角线 步长上限 动作 次序 扰动种子 目标角 积分法 面内时间常数 铰链时间常数 末次卸载开始时刻 工具撤完时刻 卸载前第一道 卸载前第六道 撤完第六道 撤完再等2.40第六道 片尾第六道 片尾第六道记忆角 六圈净功 正功分量和 末势能 末动能 绝对功差和 卸载前主波 片尾主波 卸载前二波 卸载前三波 片尾二波 片尾三波 卸载前峰数 卸载前明显峰数 片尾峰数 片尾明显峰数 二波首次不小于三波 此后三波较强节点数 首次数不到三处明显峰 首次数不到三处峰 接受子步数 回退数 节点最小面积比 节点最大面积比'.split()
    with open(path,'w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(header)
        for k,filename in pairs:
            row=measures(filename,k,strict)
            need(len(row)==len(header))
            w.writerow(map(fmt,row))
            f.flush()


def flows():
    header='标识 时刻 时间 第一道 第二道 第三道 第四道 第五道 第六道 记忆一 记忆二 记忆三 记忆四 记忆五 记忆六 净功一 净功二 净功三 净功四 净功五 净功六 合计净功 正功分量和 外边二波 外边三波 外边高差 外边峰数 明显峰数 动能 势能'.split()
    with open('各圈读数.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(header)
        for key,name in ORIGINAL.items():
           z=load(name)
           plan=rebuild_plan(z)
           u,F=rim(z,plan.P)
           W=z.W.cumsum(axis=0)
           st=[('平展',0.),('中途',1.35),('全折过',plan.ramp),('撤力前',plan.off),('撤完',plan.free),
               ('再等2.40',plan.free+2.4),('片尾',plan.end)]
           if key in ['inner','later']:
                st.extend([('交叉后',4.53),('小峰减弱',4.5675),('查峰',4.5975)])
           for label,t in sorted(st,key=lambda a:a[1]):
              j=z.index[plan.nearest(t)]
              _,p=peaks(u[j],0.)
              row=[key,label,z.M[j,0],*z.A[j],*z.B[j],*W[j],W[j].sum(),np.maximum(z.W[:j+1],0).sum(),
                   *abs(F[j,2:4]),np.ptp(u[j]),len(p),np.sum(p>=.01),z.M[j,2],z.M[j,1]]
              need(len(row)==len(header))
              w.writerow(map(fmt,row))


if __name__=='__main__':
    if len(sys.argv)==1:
        summary('十三条路径.csv',ORIGINAL.items())
        flows()
    else:
        summary(sys.argv[1],[('',name) for name in sys.argv[2:]],False)
