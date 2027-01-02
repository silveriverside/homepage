"""两种六臂曲折卸力后的形状。改变折线分段、时间步、屈服角与弹性系数。"""
from slices import *

def prep(j,id):
    p,cfg,name=origin(j)
    kw={}
    if id==1:kw.update(step=.005)
    if id==2:cfg.update(n=22,edges=60,turn=2.98)
    if id==3:cfg.update(n=28,edges=72,turn=1.63)
    if id==4:kw.update(keep=8.)
    if id==5:kw.update(keep=16.)
    if id==6:kw.update(limit=5.)
    if id==7:kw.update(limit=55.)
    if id==8:kw.update(out=1.2)
    if id==9:kw.update(stiff=80.)
    if id==10:kw.update(keep=4.)
    if id==11:kw.update(keep=6.)
    if id>0:name='return%d-%d'%(j,id)
    p=Sheet(figure(**cfg))
    p.report()
    a=Action(p,**kw)
    return p,a,cfg,name


def compare(j,id,save=False):
    p,a,cfg,name=prep(j,id)
    print(name,cfg,a.opts,flush=True)
    if not Path(name+'.npz').exists():runpiece(a,name,verbose=180)
    d=load_data(p,a,name)
    series=analysis(p,a,d)
    Y=p.target
    E=p.elastic(Y,p.zero,False)
    print('目标能量',E.U,E.E,flush=True)
    v=measure(p,d.X,need_gap=.0005,stop=False)
    need(v[3]==v[4]==0,'间隙存疑')
    data=[name,cfg['n'],cfg['edges'],len(Y),a.step,a.keep,a.limit,a.stiff,a.out,E.U,*map(float,v[-2:]),abs(d.M[:,10]).sum()]
    for t in [a.off,a.free,a.end]:
        k=np.argmin(abs(d.M[:,0]-t));row=series[k]
        data.extend(row[[1,2,3,4,6,8,9,12,14]])
        print('时刻',t,'实角和记忆',row[1:5].round(4),'偏差',round(row[6],6),'功和能量',row[[12,8,9,14]].round(6),flush=True)
    if save:
        release(p,cfg,a,d,'r%d_%d'%(j,id),name,series,dict(gamma=p.piece.c.gamma,originShape=picks[j]))
    Path('row-'+name+'.json').write_text(json.dumps(data,default=float),encoding='utf8')


if __name__=='__main__':
    for s in sys.argv[1:]:
        try:compare(*map(int,s.split(',')))
        except (ArithmeticError,ValueError,np.linalg.LinAlgError) as err:print(s,'中断',err,flush=True)
