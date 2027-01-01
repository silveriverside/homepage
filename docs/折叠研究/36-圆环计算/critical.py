"""从平纸的对称平衡出发，逐段跟踪全波数最低模态。"""
from modes import *
import csv


def evaluate(p,step=.02):
    ring=Orbit(p)
    a=ring.equilibrium(0.)
    left=0.
    s=ring.spectrum(a)
    need(s.first.min()>0.)
    for j in range(1,round(1.70/step)+1):
        right=j*step
        b=ring.equilibrium(right,a.y)
        t=ring.spectrum(b)
        if t.first.min()<0.:
            break
        a,s,left=b,t,right
    else:
        raise ArithmeticError('未找到第一次变号')
    for j in range(19):
        x=.5*(left+right)
        e=ring.equilibrium(x,a.y)
        f=ring.spectrum(e)
        if f.first.min()<0.:
            right,b,t=x,e,f
        else:
            left,a,s=x,e,f
    q=lambda x:np.rad2deg(x.shell.q[p.crease].mean())
    k=int(t.first.argmin())
    # 临界以后稍走一小段以检查斜率符号。近零值单独在完整矩阵上复算。
    above=ring.equilibrium(right+.001,b.y)
    below=ring.equilibrium(left-.001,a.y)
    u=ring.spectrum(above)
    d=ring.spectrum(below)
    v=ring.lift(t,k,.217)
    Av=(p.full(b.shell.h)@v.ravel()).reshape(-1,3)
    residual=norm(Av-p.moment*v*t.first[k]).max()
    diff=np.partition(t.first,1)[1]
    need(s.first.min()>=0. and t.first.min()<0. and
         d.first[k]>0. and u.first[k]<0. and diff>1.e-5,'无法确认单独穿零')
    return [p.n,p.m-1,p.w,p.split,p.S,step,*np.rad2deg([left,right]),q(a),q(b),
            k,s.first.min(),t.first[k],diff,d.first[k],u.first[k],
            b.shell.J.min(),b.shell.J.max(),abs(b.shell.g).max(),residual]


def sweep():
    for nr in (4,6,8):
        for w in (.05,.075,.1,.15,.2):
            n=2*round(1.2*nr/w)
            for split in ('forward','check'):
                yield Ring(n,nr,S=3.e5,w=w,split=split),.02
    for S in (1.e4,3.e4,1.e5,1.e6,3.e6,1.e7):
        for split in ('forward','check'):
            yield Ring(96,4,S=S,split=split),.02
    for cut in ('back','radial'):
        yield Ring(96,4,S=3.e5,split=cut),.02
    for n,nr,w,split in ((72,4,.10,'forward'),(144,4,.07,'check'),(96,4,.10,'check'),(192,8,.1,'forward')):
        yield Ring(n,nr,S=3.e5,w=w,split=split),.005


if __name__=='__main__':
    with open('弹性临界.csv','w',encoding='utf-8-sig',newline='') as f:
        out=csv.writer(f)
        out.writerow('周向分段 径向分段 半宽 剖分 面内系数 初筛步长弧度 自然角下界度 自然角上界度 实折下界度 实折上界度 周向波数 左端特征值 右端特征值 右端次小分块值 略左特征值 略右特征值 面积比最小 面积比最大 全部顶点力残差 模态残差'.split())
        for p,step in sweep():
            line=evaluate(p,step)
            print(*line[:6],*np.round(line[6:11],6),line[-1],flush=True)
            out.writerow([format(d,'.12g') if not isinstance(d,str) else d for d in line])
            f.flush()
