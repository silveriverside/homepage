import numpy as np, sys
from collections import Counter
from separate import scan
from outline import project
from adjust import strip
from sheet import dot
def mt(a,b,eps=1.e-6):
 # 用三角形的一条开边线段与另一面的开内部求交，给出一组可复查的权重。
 for j in range(3):
    p=a[j]
    u=a[(j+1)%3]-p
    K=np.array([u,b[0]-b[1],b[0]-b[2]]).T
    if abs(np.linalg.det(K))<2e-13:continue
    t,v,w=np.linalg.solve(K,b[0]-p)
    if min(t,1.-t,v,w,1.-v-w)>eps:
        return j,np.r_[t,v,w,1-v-w],p+t*u
def witness(U):
 a,b=U
 x=mt(a,b)
 if x:return (0,)+x
 x=mt(b,a)
 if x:return (1,)+x
def probe(name):
 d=np.load(name)
 j,r,m,sub=d['ctrl'];X,T,flat=d['X'],d['T'],d['flat']
 seen=Counter()
 hits=[]
 test=[]
 for k in np.where(d['scan']>0)[0]:
    out=scan(T,X[k],X[k+1])
    if len(out):test.append(k+1)
    for a,b in out:
        seen[tuple(sorted([int(a),int(b)]))]+=1
        for f in [1.,.5,.25,.75,0.]:
            points=(1.-f)*X[k,T[[a,b]]]+f*X[k+1,T[[a,b]]]
            e=witness(points)
            if e:
                hits.append((k,f,a,b,e))
                break
 label=lambda x:np.round(x,5).tolist()
 print(name,len(test),len(hits),seen.most_common(3))
 if test:print('时段',(min(test)-1)/sub,max(test)/sub)
 if hits:
    k,f,a,b,e=hits[len(hits)//2]
    print('交点时刻',(k+f)/sub,'面',a,b,'线段',e[0],e[1],label(e[2]),'投影',label(project(j,e[3][None])[0]),'材料',label(flat[T[[a,b]]].mean(1)[:,:2]))
for name in sys.argv[1:]:probe(name)
