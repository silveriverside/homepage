"""第一步软模拟合的算法对照。起点相同，比较原求解、不同无约束搜索与加入局部障碍。"""
import numpy as np
from support import Contact
from sheet import Sheet,ensure,norm
from adjust import Pattern,smoothstep
from separate import scan
from meeting import pairs
from solver import search
from scipy.optimize import minimize
from transfer import source


class Free:
    stat=np.zeros(5)
    def add(self,x,g):return 0.
    def safe(self,x,y):return True


def step(p):
    q=Sheet(p.flat,p.T)
    q.param[:]=[1.,1.e6,0.,.00029,1.e6,0.]
    q.cell[:,3]=.05
    q.load[:,1]=p.mold
    q.coef[:,1]=q.mass*(6.+177.*smoothstep(.90,1.,p.r))
    return q


def compare(m=26,save=False):
    p=Pattern(1,m)
    c=Contact.at(p)
    q=step(p)
    for mode in ["初次放松","无接触换搜索","有接触换搜索","原搜索记忆3","原搜索记忆6","原搜索记忆20","原搜索记忆40"]:
        records=[]
        a=p.mold.copy()
        b=[]
        if mode.endswith("换搜索"):
            test=c if mode.startswith("有") else Free()
            z,it,e,hist=search(q,test,a,maxit=2400,eps=8.e-8)
            b=[np.max(hist[:,3]),np.max(hist[:,4]),np.count_nonzero(hist[:,3]>0)]
        else:
            k=11 if mode=="初次放松" else int(mode[5:])
            def cb(x):
                records.append(x.copy().reshape(-1,3))
            opt=minimize(q.evaluate,a.ravel(),method='L-BFGS-B',jac=True,
                         options=dict(maxiter=470,ftol=2.e-12,gtol=4.e-9,maxls=36,maxcor=k),callback=cb)
            z=opt.x.reshape(-1,3)
            it=opt.nit
            q.evaluate(z)
            e=norm(q.grad).max()
            b=[0.,0.,0]
        f,_=q.evaluate(z)
        hit=pairs(p.T,z)
        if save and mode=="初次放松":
            np.savez(f"fit-{m}.npz",T=p.T,X=np.array([a]+records),flat=p.flat,steps=1)
        yield [m,mode,it,e,f,*q.terms[:4],q.terms[4:].sum(),len(hit),*b]


if __name__=="__main__":
    import sys,csv
    with open("制模对照.csv","w",encoding="utf-8-sig",newline="") as fh:
        w=csv.writer(fh)
        w.writerow(["圈","方法","迭代","残差","总势","面内","伸缩耗散","弯曲","弯曲耗散","工具势","穿插面配对数","接触势峰","接触力峰","记录中接触次数"])
        for m in map(int,sys.argv[1:]):
            for row in compare(m,True):
                w.writerow(row)
                print(row[0],row[1],row[2],np.round(row[3:5],9),row[10],np.round(row[-3:],9),flush=True)
