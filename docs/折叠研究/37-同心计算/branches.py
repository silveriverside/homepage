"""形成三张表。以刚体配准后的节点距离合并重复驻点，不靠角度或能量相近分组。"""
import math
from comparison import *
from curvature import write
from review import measure


def identify(p,archive,Y):
    d=[align(p,Y,u)[0] for u in archive]
    if min(d,default=math.inf)<1.e-6:
        return int(np.argmin(d))+1
    archive.append(Y)
    return len(archive)


def base():
    rows=[]
    for a in 'ABCD':
        w=Well(target(a).m)
        p=w.p
        seen=[]
        for delta in range(0,p.n,2):
            start=rename(p,target(a).x,delta)
            name=Path(f'rotate-{a}-{delta}.npz')
            if not name.exists():
                print('缺',a,delta)
                rows.append([a,delta*5]+['']*15)
                continue
            d=np.load(name)
            need(np.array_equal(start,d['start']))
            Y=d['Y']
            z=w.eval(Y)
            val,_,defect,ok=w.eigen(Y,z)
            need(abs(z.g).max()<5.e-9 and val[6]>.1 and ok)
            ext=np.rad2deg(abs(z.q[p.crease]-w.mem[p.crease,1]))
            j=identify(p,seen,Y)
            r=align(p,Y,seen[j-1])
            rows.append([a,delta*5,int(d['it']),j,z.U,w.angles(z)[-1],val[6],abs(z.g).max(),
                         ok,ext.max(),int(sum(ext>14)),*r,*align(p,Y,target(a).x),*align(p,Y,start)])
        print('同一份原始记忆',a,'找到',len(seen),'个静力解')
    write('转形搜索','原记忆 纸形转位度数 牛顿步 分组 势能 第六道均角 首个非刚体特征值 余力最大分量 约化正定 最大弹性角 超限段数 同组首例RMS 同组首例最大差 距原始终形RMS 距原始终形最大差 距起点RMS 距起点最大差',rows)


def more():
    rows=[]
    shapes=[]
    for n,h,s,k in cases():
        for a in ['A','D','mix']:
            models={}
            archive=[]
            for x in seek(a):
                key=f'trans-{a}-{x}-{n}-{h}-{s}-{k}'
                if not Path(key+'.npz').is_file():
                    print('缺',key)
                    rows.append([n,h,s,k,a,x]+['']*15)
                    continue
                Y,e,it,w,d=refine(a,x,n,h,s,k)
                p=w.p
                ext=np.rad2deg(abs(e.q[p.crease]-w.mem[p.crease,1]))
                j=identify(p,archive,Y)
                area=measure(p,np.stack([Y,Y]),need_gap=.002)
                need(area[4]==0 and area[-2]>.85)
                r=align(p,Y,archive[j-1])
                rows.append([n,h,s,k,a,x,it,j,e.U,w.angles(e)[-1],abs(e.g).max(),area[4],area[-2],area[-1],
                             *d,*r,p.N,ext.max(),int(sum(ext>14))])
                models[x]=(Y,e,w)
            for i,x in enumerate(seek(a)):
                for u in seek(a)[:i]:
                    if x not in models or u not in models:continue
                    Y,e,w=models[u]
                    y,b,v=models[x]
                    need(np.array_equal(w.mem,v.mem))
                    r=align(w.p,Y,y)
                    diff=e.q[w.p.crease]-b.q[w.p.crease]
                    shapes.append([n,h,s,k,a,u,x,*r,w.angles(e)[-1]-v.angles(b)[-1],
                                    np.rad2deg(abs(diff).max()),e.U-b.U,int(r[0]<1.e-6)])
    write('转网格','周向 每带 对角 传递 记忆 起点 牛顿步 分组 势能 第六道均角 余力最大分量 静态未排除对数 面积比下界 面积比上界 到初值RMS 到初值最大差 同组首例RMS 同组首例最大差 节点数 最大弹性角 超限段数',rows)
    write('转网格对照','周向 每带 对角 传递 记忆 起点一 起点二 位置RMS 位置最大差 第六道角差 局部角最大差 势能差 同一组',shapes)


if __name__=='__main__':
    if len(sys.argv)==1 or 'base' in sys.argv:base()
    if len(sys.argv)==1 or 'more' in sys.argv:more()
