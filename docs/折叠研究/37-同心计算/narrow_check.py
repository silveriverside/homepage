"""把带宽试读中拟合残差最低的三个候选带到较细的网格。"""
from widths import *
from batch import RATES

def cases():
    for l,r in [(1.3,1.15),(1.15,1.15),(1.,1.15)]:
        name,a=specimen(l,r,n=144)
        yield name,dict(a,rest=2.4)
    for n,h in [(144,2),(144,3),(192,2)]:
        for l,r in [(1.,1.),(1.30,1.15)]:
            name,a=specimen(l,r,n=n)
            yield 'fine-'+str(h)+'-'+name,dict(a,h=h,order=3,step=.0075,**RATES)

if __name__=='__main__':
    z=list(cases())
    part=int(sys.argv[1]) if len(sys.argv)>1 else 0
    stride=int(sys.argv[2]) if len(sys.argv)>2 else 1
    batch(z,part=part,stride=stride,resume=True,verbose=240)
    if stride==1:
        ranking(['fine-1200000-36']+[name for name,_ in z],'细分带宽.csv')
