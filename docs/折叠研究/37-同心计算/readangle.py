"""对照各圈均值与沿圆周的变化。所有读数按固定材料编号，转四分之一周时另列重编号一栏。"""
from quarter import *


def rename(p,A,n=18):
    # 环向编号每行固定一根径向线。重新排列时仍用相同的各节点权重。
    ids=np.roll(p.indices,n,axis=0).reshape(-1)
    need(np.array_equal(p.indices.reshape(-1),np.arange(len(A))))
    need(abs(p.mass[ids]-p.mass).max()<1.e-12)
    return A[ids]


def observe(x,op,count):
    name=f'anglefield-{x}-{op}'
    d=load(name)
    plan=rebuild_plan(d)
    p=plan.P
    own=target(x)
    donor=target(OTHER[x])
    m=copy_angle(x,op)
    change=np.sum(.5*plan.keep*p.Lc.reshape(6,p.n)*((own.q0-m)**2-(own.q0-own.m)**2))
    need(abs((d.M[0,1]-own.U)-change)<2.e-10)
    old=d
    defect=0.
    need(np.array_equal(d.X[0],own.x0) and np.max(abs(d.V0))==0.)
    for i in range(count+1):
        if i:
            d=load(name+'+'+str(i))
            need(np.array_equal(d.X[0],old.X[-1]) and np.array_equal(d.V0,old.V))
            need(abs(d.M[0,1:3]-old.M[-1,1:3]).max()<1.e-9)
        need(abs(d.P-m[None]).max()<2.e-11 and abs(d.W).max()==0.)
        defect+=abs(d.M[:,10]).sum()
        need(np.diff(d.M[:,1]+d.M[:,2]).max()<=2.e-8)
        old=d
    t=d.M[-1,0]*(count+1)
    z=d.X[-1]
    see=rename(p,own.x)
    ell=align(p,z,see)[0]
    delta=np.rad2deg(d.C[-1]-np.roll(own.angle,18,axis=1))
    span=np.ptp(d.A[d.M[:,0]>=d.M[-1,0]-1.,5])
    # 原始 x 的末角取清零初速、换回自己记忆后的结果。
    return [x,op,count,t,change,defect,d.M[-1,2],d.A[-1,5],own.q6,donor.q6,span,align(p,z,own.x)[0],
            align(p,z,donor.x)[0],ell,abs(delta).max(),np.rad2deg(np.std(m[5])),np.rad2deg(m[5].mean())]


def cases2():
    for x,op in names():
        end=(5 if x=='B' else 2) if op=='turn' else 0
        for i in range(end+1):yield x,op,i


def save_results():
    head='初态 干预 续算段 演化时长 换入储能差 绝对功差之和 动能 第六道角 本组参照角 另一组参照角 最后一单位角范围 本组位置RMS 另一组位置RMS 本组旋转位置RMS 本组旋转局部角最大差 第六道记忆标准差 第六道记忆均值'.split()
    with open('记忆分解.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(head)
        for case in cases2():
            a=observe(*case)
            need(len(a)==len(head))
            w.writerow([u if isinstance(u,str) else format(u,'.12g') for u in a])
            print(*a[:3],f'动能 {a[6]:.3g} 第六道 {a[7]:.5f} 本组 {a[11]:.6f} 转后 {a[13]:.6f} 折角差 {a[14]:.4f}',flush=True)


if __name__=='__main__':save_results()
