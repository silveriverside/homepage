"""在每带三格的慢运动上寻找附近的平衡。坐标沿用同一次压折。"""
from doublepass import *
from saddle import settle


def probe(n=144,h=3,v=.55,T=5.4):
    cfg=initial(n,h,.0075)
    name,x,vel,m,refs,f,d=formed(**cfg)
    label,e,phi,extra=change(v,t=T,kind='vertical',**cfg)
    plan=rebuild_plan(d)
    p=plan.P
    w=Well(m,plan)
    need(abs(e.P-m).max()==0.)
    print('取样',n,h,phi[-1],e.M[-1,:3],flush=True)
    new=[]
    for i,y in enumerate([*refs,e.X[-1]]):
        if i>=len(refs):
            try:y,b,N=settle(w,y,tol=5.e-9)
            except (ArithmeticError,np.linalg.LinAlgError) as exc:
                print('无邻点',exc,flush=True);continue
            print('迭代',N,flush=True)
        b=w.eval(np.ascontiguousarray(y))
        values,vs,err,ok=w.eigen(y,b)
        F=rim(Bag(X=np.stack([x,y])),p)[1][:,2]
        phase=-.5*np.rad2deg(np.angle(F[1]/F[0]))
        dev=np.rad2deg(abs(b.q[p.crease]-m.ravel())).max()
        dist=align(p,y,e.X[-1])[0]
        rest=[align(p,y,q)[0] for q in refs]
        vals=[*values[:8]]
        print(i,'静力',phase,'弹角',dev,'势能',b.U,'距末态',dist,'谱',np.round(vals,7),'正定',ok,'余量',err,flush=True)
        new.append([n,h,v,T,i,phase,dev,b.U,dist,*rest,abs(b.g).max(),ok,err,*vals])
        if i>=len(refs):np.savez('local-'+label,Y=y,vals=values,V=vs[:,0].reshape(y.shape))
    return new

if __name__=='__main__':
    rows=probe()
    rows+=probe(96,3,.25,32.4)
    write('慢速末态','周向 每带 增速 推后时长 编号 二波角 最大弹性角差 势能 距末态 距原稳态 距第二稳态 残差 正定 谱残差 e0 e1 e2 e3 e4 e5 e6 e7',rows)
