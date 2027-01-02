"""Node 用网页上的实际解压代码逐帧取数后，回读所有坐标和读数。"""
from tracks import *
from transplant import TESTS
from fieldview import DSET
from spinoff import SPINS
from divide import PATHS
from made import KEYS
maps={**ORIGINAL,**TESTS,**DSET,**SPINS,**PATHS,**KEYS}

for key in sys.argv[1:] or ORIGINAL:
    d=load(maps[key])
    p=rebuild_plan(d).P
    t=d.M[:,0]
    x=np.fromfile(key+'-locations.bin',dtype='<f4').reshape(d.X.shape)
    y=np.fromfile(key+'-metrics.bin',dtype='<f8').reshape(len(t),25)
    u,F=rim(d,p)
    q=table(d,p,u,F)
    a=abs(y-q).max()
    b=norm(x-d.X).max()
    z=abs(y[:,0]-q[:,0]).max()
    need(a<5.1e-7 and z<5.1e-10 and b<1.46e-4)
    print(key,len(t),p.N,a,b,z)
