"""汇集不同步长和网格重建。把未通过检查的组合留在表中，分开标明。"""
import numpy as np
from pathlib import Path
import csv
from sheet import dot, norm, principal, ensure
from inspect_form import fit, compare, line_error, project
from audit import read, area_bound
from separate import scan
from outline import names


def path(j,m,s,r):
    return 'M%ds%dr%dj%d.npz'%(m,s,r,j)


def one(j,m,s):
    files=[path(j,m,s,r) for r in range(2)]
    p,a,u=read(files[0],j,0)
    q,b,v=read(files[1],j,1)
    for key in ('flat','h','press','rest','T'):
        ensure(np.array_equal(a[key],b[key]),"两条工序的几何必须相同")
    X,Y=a['X'],b['X']
    ensure(len(X)==len(Y)==72*s+1 and u==v==s,"序列长度")
    Q=np.array([compare(j,x,y,p) for x,y in zip(X,Y)])
    peak=np.argmax(Q[:,2])
    for route,d in enumerate([a,b]):
        x=d['X']
        R=d['R']
        bad=[]
        close=0
        lower=1.
        for k,(x0,x1) in enumerate(zip(x,x[1:])):
            lower=min(lower,area_bound(p.T,x0,x1,p.sheet.refA))
            n=len(scan(p.T,x0,x1,gap=.005))
            if n:
                close+=n
                m0=len(scan(p.T,x0,x1))
                if m0:
                    bad.append((k,m0))
        lower=float(lower)
        ensure(lower>0, '三角面退化')
        C=fit(j,x[-1],p.T,p.rim,.25)
        T=fit(j,x[50*s],p.T,p.rim,.25)
        prod=np.load(path(j,34,2,route))
        P=prod['X'][-1]
        r0=np.arange(len(P)-204,len(P))
        img=project(j,x[-1,p.rim])
        deviation=line_error(project(j,P[r0]),img)[0]
        # 仅相同网格的两组可直接比较对应材料点。
        dist=compare(j,x[-1],P,p)[2] if m==34 else ''
        yield [j,names[j],'AB'[route],m,s,len(x),'未排除' if bad else '通过',sum(n for _,n in bad),
               close,lower,(bad[0][0]/s if bad else ''),((bad[-1][0]+1)/s if bad else ''),R[:,1].max(),R[:,2].max(),
               np.rad2deg(R[:,14].max()),R[:,3].sum(),R[:,5].sum(),R[:,7].sum(),R[:,8].sum(),R[:,9].sum(),
               R[-1,10],R[-1,4]+R[-1,6],R[:,11].sum()/R[:,3].sum(),abs(R[:,11]).sum()/R[:,3].sum(),
               abs(R[:,12]).sum(),T[0],T[3],C[0],C[3],deviation,dist,peak/s,Q[peak,2],Q[50*s,3],Q[56*s,3],Q[-1,3],Q[-1,2]]


header="编号 作品 顺序 圈数 每刻步数 帧数 筛查 未排除面段对 净距未排除面段对 面积比下界 首个疑段起点 最后疑段终点 最大迭代 位置残差上界 最大转角度 工具功 面内塑耗 弯曲塑耗 阻尼耗散 隐式惯性损失 末动能 末储能 功差占比 绝对功差之和占比 残差功绝对和 合模口沿误差 合模交并比 末帧口沿误差 末帧交并比 末帧相对主网口沿距离 末帧相对主网形变差 两序形变差峰时 两序形变差峰值 两序合模口沿差 两序撤力口沿差 两序末帧口沿差 两序末帧形变差".split()


def combinations(j):
    return [(34,1),(34,2),(34,4),(26,2),(42,2)]+([(m,2) for m in [28,30,32,38]] if j==1 else [])


def write(file,header,rows):
    def fmt(x):
        return ('%.10g'%x if isinstance(x,float) else x)
    with Path(file).open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(header)
        for x in rows:
            ensure(len(x)==len(header),"列数")
            writer.writerow(list(map(fmt,x)))


def memory_table():
    rows=[]
    for j in range(5):
        for m,b in [(34,1),(34,8),(26,1),(42,1)]:
            if m==26 and j==1:
                continue
            name=('M%ds2control%d.npz'%(m,j) if b==1 else 'M34s2B8-j%d.npz'%j)
            z=np.load(name)
            ensure(z['checks'].shape[0]==(4 if b==1 else 6),"验证数不全")
            if b==1:
                clear=z['checks'][:,2:4].sum()
                residual=z['checks'][:,0].max()
            else:
                clear=z['checks'][:,:2].sum()
                residual=z['checks'][:,3].max()
            ensure(clear==0.,"变参有疑点")
            a=z['diff'][:,-1,:]
            rows.append([j,names[j],m,b,residual,*a[:,2],*a[:,3]])
    write('交换记忆.csv',("编号 作品 圈数 弯曲刚度倍率 最大节点残差 形变差AA-BB 形变差AA-BA 形变差AB-BB 形变差AA-AB 形变差BA-BB "+
                       "口沿差AA-BB 口沿差AA-BA 口沿差AB-BB 口沿差AA-AB 口沿差BA-BB").split(),rows)


def publish():
    rows=[]
    for j in range(5):
        with open('report-%d.csv'%j,encoding='utf-8-sig') as f:
            rows.extend(list(csv.reader(f))[1:])
    write('网格与时间步.csv',header,rows)
    memory_table()


if __name__=="__main__":
    import sys
    if sys.argv[1]=="tables":
        publish()
    else:
        j=int(sys.argv[1])
        rows=[]
        for m,s in combinations(j):
            rows.extend(one(j,m,s))
        write('report-%d.csv'%j,header,rows)
        print(names[j],len(rows),[r[7] for r in rows],flush=True)
