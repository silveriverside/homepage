"""固定处理时刻和搜索方法，只将接触势与间距限制撤下。"""
from support import Contact
from solver import Protected,search
from sheet import Sheet,ensure,norm
from dynamics import simulate
from transfer import Driver,basefile
import numpy as np


class Ignore:
    stat=np.zeros(5)
    def add(self,x,g):return 0.
    def safe(self,x,y):return True


class Matched(Sheet):
    def __init__(self,p,mask,keep):
        super().__init__(p.flat,p.T)
        self.mask=mask
        self.keep=keep
        self.k=0
        self.position=p.flat.copy()
        self.c=Contact.at(p) if keep else Ignore()

    def solve(self,x,limit=820,ftol=2.e-13,gtol=4.e-9):
        z,it,res=super().solve(x,limit=limit,ftol=ftol,gtol=gtol)
        if self.mask[self.k]:
            z,it,res,h=search(self,self.c,self.position,origin=self.position,maxit=1400,eps=1.e-7)
        self.position=z
        self.k+=1
        return z,it,res


def execute(r,keep=0):
    m=26;s=2
    p=Driver(m,m).p
    label='AB'[r]
    out=np.load(f"sheet-{m}-{label}-{s}.npz")
    p.sheet=Matched(p,out["H"][:,0].astype(bool),keep)
    X,R,P=simulate(p,r,s)
    if keep:
        ensure(np.max(abs(out['X']-X))<1.e-10,"启用势时无法复现")
        print(label,"复现",np.max(abs(out['X']-X)))
    else:
        delta=norm(np.load(basefile(m,r))['X']-X)
        print(label,"关闭势和约束后对原始轨迹的最大偏差",delta.max(),R[:,2].max(),np.max(norm(out['X']-X)))
        np.savez(f"sham-{m}-{label}-{s}.npz",X=X,R=R,P=P,T=p.T,flat=p.flat,source=m,
                 receiver=m,route=r,steps=s,family="sham")
    ensure(R[:,2].max()<3.e-5,"对照残差")


if __name__=="__main__":
    import sys
    execute(*map(int,sys.argv[1:]))
