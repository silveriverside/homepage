"""逐十度转起始纸形，记忆角保留在原来的 432 条棱上。仅搜索驻点，不解释为真实旋转。"""
from well import *


def zeros(x):
    p=baseplan().P
    w=Well(target(x).m)
    for delta in range(0,p.n,2):
        start=np.ascontiguousarray(rename(p,target(x).x,delta))
        dest=f'rotate-{x}-{delta}.npz'
        try:
            if Path(dest).is_file():
                d=np.load(dest)
                need(np.array_equal(d['start'],start))
                Y,it=d['Y'],int(d['it'])
                a=w.eval(Y)
                need(abs(a.g).max()<5.e-9)
            else:
                Y,a,it=w.newton(start)
                np.savez(dest,start=start,Y=Y,it=it)
            s,_,r,ok=w.eigen(Y,a)
            print(x,delta*5,'能量 %.10f 折角 %.6f 谱 %.5f 正定 %d 步数 %d'%(a.U,w.angles(a)[-1],s[6],ok,it),flush=True)
        except (AssertionError,ArithmeticError,ValueError,RuntimeError,np.linalg.LinAlgError) as err:
            print(x,delta*5,'未收敛',err,flush=True)


if __name__=='__main__':
    for x in sys.argv[1] if len(sys.argv)>1 else 'DACB':zeros(x)
