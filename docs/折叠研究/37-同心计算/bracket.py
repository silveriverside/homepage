"""扫单参数，按末态接近哪个平衡点缩小相邻样本的间隔。不给未试的速度指定归宿。"""
from crest import *


def test(n,h,v,step=.0075,length=10.8):
    name,d,phi=experiment(n,h,v,step,length=length)
    w,x,y,m,gap=prepare(n,h)
    r=np.array([align(w.p,d.X[-1],s)[0] for s in (x,y)])
    need(abs(d.P-m).max()<1.e-10 and abs(d.W).max()==0.)
    print('试探',v,'距离',r.round(7),'止于',phi[-1],'范围',phi.min(),phi.max(),'末动能',d.M[-1,2],flush=True)
    if min(r)>.0005 or d.M[-1,2]>1.e-5:
        if length<16.:return test(n,h,v,step,length=16.2)
        raise ArithmeticError('此步仍不能分出两边')
    return int(np.argmin(r))


def branch(n,h,step=.0075,lo=.4,hi=.5,count=7):
    need(test(n,h,lo,step)==0 and test(n,h,hi,step)==1)
    for _ in range(count):
        # 以 1e-6 为速度最小单位，和文件名保持一致。
        v=round((lo+hi)*.5,6)
        need(lo<v<hi)
        if test(n,h,v,step):hi=v
        else:lo=v
        print('相邻样本',n,h,step,lo,hi,flush=True)
    return lo,hi


if __name__=='__main__':
    n,h=map(int,sys.argv[1:3])
    step,lo,hi=map(float,sys.argv[3:6])
    count=int(sys.argv[6])
    branch(n,h,step,lo,hi,count)
