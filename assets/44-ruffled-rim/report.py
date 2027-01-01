import numpy as np
import sys
from audit import *
from sheet import ensure
import time
j=int(sys.argv[1])
prefix=sys.argv[2]
t0=time.perf_counter()
table={}
frames=[]
records=[]
for r in range(2):
    p,d,s=read(prefix+'r%dj%d.npz'%(r,j),j,r)
    X,R=d['X'],d['R']
    frames.append(X)
    attributes,check=audit(p,d,r,s)
    f=np.array([fit(j,X[k*s],p.T,p.rim,.25) for k in (50,56,72)])
    g=np.array([fit(j,X[k*s],p.T,p.rim,.5) for k in (50,56,72)])
    data=stats(p,X,R,s)
    for k,x in dict(attr=attributes,check=check,score=f,step=g,info=data).items():
        table[k+str(r)]=x
    records.append(check)
pose=audit_pose(p,*frames)
table["pair"]=pose
np.savez(prefix+'measure%d.npz'%j,**table)
print(j,round(time.perf_counter()-t0,1),'秒',np.round(pose[[50*s,-1],3],4),
      '差异,面积,间距,能差',np.array(records).max(0),flush=True)
