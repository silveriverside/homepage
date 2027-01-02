"""逐步读回角度与能量。精简回放帧时，同时控制节点误差和局部折角误差。"""
from library import *
from spcheck import *

RUNS=['sp0_5_0','sp0_10_1','sp0_13_1','sp0_18_1','sp0_33_0','sp0_42_0','sp0_59_0','sp0_86_0',
      'wide8-0','wide9-0','wide10-0','sp1_12_0','sp1_13_0','wide13-1','wide14-1','wide15-1','wide16-0',
      'sp2_4_0','sp2_11_0','sp2_20_0','sp2_29_0','sp2_34_0','sp2_35_0','sp2_42_0','sp2_45_0']


def origin(id):
    name=RUNS[id]
    if name.startswith('sp'):
        g,i,rank=map(int,name[2:].split('_'))
        need(picks[id]==[g,i])
        _,cfg,_=json.loads(Path('fit-%d-%d.json'%(g,i)).read_text(encoding='utf-8'))[rank]
    else:
        j,rank=map(int,name[4:].split('-'))
        need(j==id)
        _,cfg,_,_=json.loads(Path('wide-%d.json'%j).read_text(encoding='utf-8'))[rank]
    f=figure(**cfg)
    p=Sheet(f)
    return p,cfg,name


def load_data(p,a,name):
    with np.load(name+'.npz') as z:d=Bag(**dict(z))
    need(a.opts==json.loads(str(d.opts)))
    need(np.array_equal(d.X[0],p.x) and abs(d.P[0]).max()==0. and abs(d.Q[0]).max()==0.)
    need(abs(d.M[-1,0]-a.end)<1.e-12 and np.all(np.diff(d.M[:,0])>0.))
    need(np.max(abs(d.M[d.index,0]-np.linspace(0.,a.end,a.N+1)))<1.e-12)
    need(abs(d.M[:,10]).sum()<2.e-6)
    return d


def analysis(p,a,d):
    t=d.M[:,0]
    series=[]
    z0=a.apply(0.)
    q0=0.
    for j,(s,X,m) in enumerate(zip(t,d.X,d.P)):
        z=a.apply(s)
        b=p.piece.angles(X)[p.crease]
        need(abs(b-d.Q[j]).max()<1.e-7)
        if j:
            change=input_areas(p,z0,z,q0,b)
            need(abs(change-d.W[j]).max()<1.e-8)
        z0,q0=z,b
        h=np.rad2deg(abs(b))
        k=np.dot(h,p.Lc)/p.Lc.sum()
        w=np.rad2deg(np.sum(abs(m)*p.Lc)/p.Lc.sum())
        delta=np.rad2deg(abs(b-p.goal))
        rms,mx=match(p,X,p.target)
        series.append([s,k,w,h.max(),np.rad2deg(abs(m)).max(),delta@p.Lc/p.Lc.sum(),rms,mx])
    data=np.column_stack((series,d.M[:,1:5],np.cumsum(d.W.sum(1)),np.cumsum(d.M[:,[9,14,15,16]],axis=0)))
    need(abs(data[:,12]-data[:,8]-data[:,9]-data[:,13:].sum(axis=1)).max()<2.e-6)
    return data


def select(p,d,keep,scale=1.e7,eps=.00018,theta=.085):
    t=d.M[:,0]
    # 坐标量化后再选关键帧。逐求解时刻重建，未达标时在各区间误差最大的地方切开。
    idx=np.array(sorted(set(keep)))
    for it in range(30):
        x=np.rint(d.X[idx]*scale)/scale
        knots=t[idx]
        k=np.minimum(np.maximum(np.searchsorted(knots,t),1),len(knots)-1)
        w=((t-knots[k-1])/(knots[k]-knots[k-1]))[:,None,None]
        y=x[k-1]*(1-w)+x[k]*w
        offset=norm(y-d.X).max(axis=1)
        q=np.array([p.piece.angles(Y)[p.crease] for Y in y])
        diff=np.rad2deg(abs(d.Q-q)).max(axis=1)
        score=np.maximum(diff/theta,offset/eps)
        need(score[idx].max()<1.,'存储精度不够')
        bad=np.flatnonzero(score>=1.)
        if not len(bad):return idx,x,offset.max(),diff.max()
        labels=k[bad]
        cuts=[g[np.argmax(score[g])] for g in np.split(bad,np.flatnonzero(np.diff(labels))+1)]
        idx=np.sort(np.r_[idx,cuts])
    raise ArithmeticError('未通过抽帧')

def deltas(Y,order):
    for _ in range(order):
        Y=np.diff(Y,axis=0,prepend=np.zeros_like(Y[:1]))
    return Y


def compress(Y,order=2):
    # 按时间编码一阶、二阶或三阶差分。分低位、高位字节平面压缩。
    q=deltas(Y,order)
    need(abs(q).max()<2**31)
    raw=((q<<1)^(q>>63)).astype('<u4').view('u1').reshape(len(Y),-1,4)
    return dump(raw.transpose(2,0,1).copy())


def release(p,cfg,a,d,code,source,series,meta,save=True):
    t=series[:,0]
    keep=set(range(0,len(t),11))
    keep.add(len(t)-1)
    keep.update(np.flatnonzero(d.M[:,8]>0))
    keep.update(np.abs(t-u).argmin() for u in [a.rise,a.off,a.free,a.end])
    keep.update(np.argmax(series,axis=0))
    keep.update(np.argmin(series,axis=0))
    scale=1.e7
    idx,Y,err,hinge=select(p,d,keep,scale)
    sample=np.rint(Y*scale).astype('i8')
    motion,order=min([(compress(sample,k),k) for k in [2,3]],key=lambda w:len(w[0]))
    e=p.H[p.crease,:2]
    packet,_,y=mesh(p.x,p.T,p.piece.edge,e,p.target)
    packet.update(frames=idx.tolist(),mscale=scale,order=order,motion=motion,
                   times=t.tolist(),table=dump(series[:,1:].astype('<f8')),
                   goal=dump(p.goal.astype('<f8')))
    before,after=[measure(p,z,need_gap=.0005,stop=False) for z in (d.X,Y)]
    for test in [before,after]:
        need(test[3]==test[4]==0,'间隙存疑')
        need(test[-2]>.65 and test[-1]<1.35,'面积存疑')
    j,k,l=[np.argmin(abs(t-q)) for q in (a.off,a.free,a.end)]
    need(abs(a.apply(t[k])[0][p.crease]).max()<1.e-10)
    details=dict(kind='motion',cfg=cfg,solver=a.opts,origin=source,**meta)
    info=[code,source,len(d.X),len(idx),len(p.x),len(p.T),len(p.crease),float(err),float(hinge),*map(float,before[-2:]),*map(float,after[-2:]),
           float(abs(d.M[:,10]).sum()),float(series[-1,12]),float(series[-1,9]),float(series[:,3].max())]
    # 指标与定位在页面中使用同一个模型时钟。
    for i in [j,k,l]:info.extend(map(float,series[i,[1,2,5,6,7]]))
    details.update(offset=info[7],angular=info[8],limits=info[11:13])
    if save:
        data=output(code,details,packet)
        info.append(data)
        Path('take-'+code+'.json').write_text(json.dumps(info,ensure_ascii=False),encoding='utf8')
    print('入选',code,source,'节点',len(p.x),'帧',len(idx),'误差',round(err,7),round(hinge,5),'字节',info[-1],flush=True)
    return info


def collect_run(j):
    p,cfg,name=origin(j)
    a=Action(p)
    d=load_data(p,a,name)
    series=analysis(p,a,d)
    c=p.piece.c
    return release(p,cfg,a,d,'d%02d'%j,name,series,dict(gamma=c.gamma,originShape=picks[j]))


def collect_table(keys,dest='回放复查.csv'):
    with open(dest,'w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('页面 源文件 求解帧数 保留帧数 点 面 折段 最大位置差 最大局部角差 原面积下界 原面积上界 播放面积下界 播放面积上界 绝对功差和 工具净功 末动能 峰值折角 保持实角 保持永久角 保持角误差 保持均方根 保持最远 撤掉实角 撤掉永久角 撤掉角误差 撤掉均方根 撤掉最远 末实角 末永久角 末角误差 末均方根 末最远 字节'.split())
        for k in keys:
            row=json.loads(Path('take-'+k+'.json').read_text(encoding='utf8'))
            w.writerow([format(x,'.12g') if isinstance(x,float) else x for x in row])


if __name__=='__main__':
    for k in sys.argv[1:] or list(range(len(RUNS)))+['summary']:
        if k=='summary':collect_table(['d%02d'%j for j in range(len(RUNS))])
        else:collect_run(int(k))
