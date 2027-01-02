from petal import *
import json


def variants(group):
    if group==0:
        for m in [4,6,8,10,12,16]:
            for b in (46.,55.,68.):
                for hand in (1,-1):
                    for radius in (2.15,3.15,4.95,7.8):
                        yield dict(m=m,b=b,hand=hand,n=20,radius=radius,edges=101,turn=1.33)
    if group==1:
        for m in (4,6,10,14):
            for amp in (.65,1.6,3.,5.,8.):
                for hand in (1,-1):
                    for f in (1.,2.,3.):
                        yield dict(m=m,b=52.,hand=hand,n=24,radius=3.2,edges=101,turn=2.78,amp=amp,freq=f,phase=.13)
    if group==2:
        for m in (4,6,8):
            for hand in (1,-1):
                for power,ratio,dx,dy,edges,turn in (
                    (4.,.76,.31,.04,113,10.),
                    (1.33,.87,-.12,.25,151,-12.),
                    (2.,1.04,.16,-.23,4,43.),
                    (2.,.74,.47,-.3,103,-27.),
                    (2.,1.,0.,0.,3,15.),
                    (2.,1.,-.24,-.13,5,8.),
                    (2.,1.,.31,.05,7,20.),
                    (3.4,.58,-.16,.03,103,8.)
                ):
                    yield dict(m=m,b=53.,hand=hand,n=24,radius=3.4,edges=edges,turn=turn,ratio=ratio,dx=dx,dy=dy,power=power)


def go(group):
    rows=[]
    for i,opt in enumerate(variants(group)):
        try:p=figure(**opt);data=list(map(float,stats(p)))
        except (ValueError,ArithmeticError) as e:
            print(i,'舍去',str(e),flush=True)
            continue
        if data[3] or data[9]>178. or data[8]>1e-5:continue
        print(i,'取',*np.round(data[4:],4),flush=True)
        rows.append([i,opt,data])
    Path('use%d.json'%group).write_text(json.dumps(rows),encoding='utf-8')
    print('总数',group,len(rows),flush=True)


if __name__=='__main__':
    for k in sys.argv[1:]:go(int(k))
