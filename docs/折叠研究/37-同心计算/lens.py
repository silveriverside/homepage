"""Dias 等图 4a 的薄片投影。纵坐标以原文件第四页 789 × 768 的内嵌图片上边缘为起点。"""
from layers import *
from scipy.optimize import least_squares
from camera import coords, visible, holes
import csv

# 每行依次为 x、上下轮廓、内孔上下边、由内到外六道明暗交界。
# 0 只表示未取数。明暗边是否能代表折痕单独核对。
DATA=np.array([
[70,70,144],[80,59,165],[95,55,188],[116,54,212],[140,54,233],[164,54,250],
[188,56,264],[212,59,275],[236,62,286],
[260,64,294,96,147,172,188,213,225,247,258],
[284,68,302,91,160,182,197,221,232,255,266],
[308,70,307,89,168,190,205,227,239,260,272],
[332,72,312,88,175,195,210,232,243,264,277],
[356,74,315,88,180,200,214,235,246,269,280],
[380,75,316,88,182,203,216,237,248,269,283],
[404,76,317,88,184,204,217,237,249,271,284],
[428,76,317,88,184,204,217,237,249,271,284],
[452,75,316,89,182,203,215,236,248,269,283],
[476,74,314,90,180,200,213,234,245,267,280],
[500,73,310,91,176,195,209,230,241,263,277],
[524,71,306,92,170,191,203,225,236,258,272],
[548,69,300,94,161,183,197,218,229,251,265],
[572,66,292,99,148,173,189,210,220,243,257],
[596,63,283],[620,60,273],[644,56,260],[668,54,245],[692,52,228],[716,52,206],[740,51,178],[754,56,155],[764,70,133]
],dtype=object)
REF=np.array([list(row)+[0.]*(11-len(row)) for row in DATA],float)
# 个别交界太淡，不将插值当成读数。
REF[np.isin(REF[:,0],[332,356]),5]=0.
TRAIN=np.arange(len(REF))%2==0
TEST=~TRAIN
MID=REF[:,3]>0
XLO,XHI=62.,771.


def frame(X,v):
    xy=coords(X,v)
    scale=(XHI-XLO)/np.ptp(xy[:,0])
    left=XLO-scale*xy[:,0].min()
    return xy*scale+np.array([left,v[4]]),scale,left


def creases(p,t,x):
    values=[]
    for radius in p.fold:
        v=p.indices[:,radius]
        j=np.column_stack([v,np.roll(v,-1)])
        values.append(visible(t,j,x)[:,1])
    return np.array(values).T


def measure_lens(p,Y,v):
    t,scale,left=frame(Y,v)
    temp=visible(t,np.vstack([p.e,p.boundary]),REF[:,0])
    inside=holes(t,p.T,REF[:,0])
    band=creases(p,t,REF[MID,0])
    fail=np.count_nonzero((inside[:,0]>0)!=MID)
    err=np.abs(temp-REF[:,1:3])
    error=np.abs(inside[MID]-REF[MID,3:5])
    targets=REF[MID,5:]
    res=np.abs(band-targets)
    valid=targets>0.
    return Bag(v=v,scale=scale,left=left,contour=temp,hole=inside,band=band,train=err[TRAIN].mean(),
               test=err[TEST].mean(),peak=err[TEST].max(),inner=error.mean(),innermax=error.max(),
               nhole=fail,crease=res[valid].mean(),bandmax=res[valid].max(),trace=res[2:-2].mean())


def fit(p,X,flip,weak=False):
    Y=X*np.array([1.,1.,flip])
    edges=np.vstack([p.e,p.boundary])
    xx=REF[TRAIN,0]
    def error(v):
        t=frame(Y,v)[0]
        return (visible(t,edges,xx)-REF[TRAIN,1:3]).ravel()
    z=Y[p.indices[:,-1],2]
    yaw=-.5*np.angle(np.fft.rfft(z)[2])
    best=None
    for ang in [yaw,yaw+np.pi,yaw+np.pi*.5,yaw-np.pi*.5]:
        a=least_squares(error,[ang,.205,0.,0. if weak else .07,137.],bounds=(
            [ang-.85,-.2,-.12,0.,40.],[ang+.85,.60,.12,1.e-12 if weak else .28,240.]),max_nfev=65)
        if best is None or a.cost<best.cost:best=a
    d=measure_lens(p,Y,best.x)
    d.flip=flip
    d.loss=best.cost
    return d


def choose(p,X,weak=False):
    return min([fit(p,X,flag,weak) for flag in (1,-1)],key=lambda a:a.loss)

# 另一种机位选择。在训练的外缘之外，同权加入三列折痕。
# 这些列都没有缺失值，其余列和全部内孔仍只在拟合后读取。
MARK=np.isin(REF[:,0],(284.,428.,524.))
XMARK=REF[MARK,0]

def use_folds(p,X,d):
    Y=X*np.array([1.,1.,d.flip])
    edges=np.vstack([p.e,p.boundary])
    def error(v):
        t=frame(Y,v)[0]
        y=visible(t,edges,REF[TRAIN,0])-REF[TRAIN,1:3]
        q=creases(p,t,XMARK)-REF[MARK,5:]
        return np.r_[y.ravel(),q.ravel()]
    r=least_squares(error,d.v,bounds=([-np.inf,-.2,-.12,0.,40.],[np.inf,.6,.12,.28,240.]),max_nfev=160)
    y=measure_lens(p,Y,r.x)
    y.flip=d.flip
    y.loss=r.cost
    return y

def band_error(d):
    use=~MARK[MID,None] & (REF[MID,5:]>0.)
    diff=np.abs(d.band-REF[MID,5:])
    return np.mean(diff[use]),np.max(diff[use]),np.count_nonzero(use)

def report(name):
    d=load(name)
    plan=rebuild_plan(d)
    p=plan.P
    j=d.index[plan.nearest(plan.off)]
    X=d.X[j]
    for s in (1,-1):
        before=fit(p,X,s)
        after=use_folds(p,X,before)
        for key,spec in [('外缘',before),('加三列',after)]:
            yield key,spec,plan,j,d

def values(row):
    key,d,p,i,z=row
    return [key,d.flip,float(np.sqrt(2.*d.loss/(32 if key=='外缘' else 50))),d.train,d.test,d.peak,d.inner,d.innermax,d.nhole,d.crease,*band_error(d),
            *np.rad2deg(d.v[:3]),*d.v[3:],d.scale,d.left,
            *z.A[i],z.M[i,3],z.M[i,4]]

def compact(v):
    return format(v,'.12g') if type(v)!=str else v

def summarize(files):
    with open('读图机位.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('文件 拟合方式 翻面参数 拟合RMS 外缘拟合列MAE 外缘留出列MAE 外缘留出最大差 内孔MAE 内孔最大差 内孔判别差列数 全部折痕MAE 折痕另11列MAE 折痕另11列最大差 有效交界数 方位角 仰角 画面转角 透视系数 原点纵坐标 比例 原点横坐标 第一圈 第二圈 第三圈 第四圈 第五圈 第六圈 面积比下限 面积比上限'.split())
        for name in files:
            for row in report(name):
                w.writerow([name,*map(compact,values(row))])
                f.flush()
def entry(name,save):
    pp=[]
    for r in report(name):
        y=values(r)
        print(name,y[0],y[1],np.round(y[2:12],4),flush=True)
        k,d,p,i,z=r
        if k=='加三列':
            pp.append(dict(sign=d.flip,angles=d.v.tolist(),scale=d.scale,origin=d.left,
                           values=list(map(float,y[2:13])),q=z.A[i].round(4).tolist(),area=z.M[i,3:5].tolist()))
    if save:
        payload=dict(name=name,samples=REF.astype(int).tolist(),traces=pp,mark=XMARK.astype(int).tolist())
        Path('viewer').mkdir(exist_ok=True)
        Path('viewer/portrait.js').write_text("'use strict';\nconst Portrait="+json.dumps(payload,separators=(',',':'))+';\n',encoding='utf-8')
        d=load(name)
        p=rebuild_plan(d)
        X=d.X[d.index[p.nearest(p.off)]]
        with open('照片与交界.csv','w',encoding='utf-8-sig',newline='') as f:
            w=csv.writer(f)
            w.writerow('列 参照类型 序号 读数 是否参与调整 对照正面 对照翻面'.split())
            rec=[]
            for r in pp:
                y=measure_lens(p.P,X*[1.,1.,r['sign']],r['angles'])
                a=np.zeros((len(REF),10))
                a[:,0:2]=y.contour
                a[:,2:4]=y.hole
                a[MID,4:]=y.band
                rec.append(a)
            for j,(x,*vals) in enumerate(REF):
                for k,y in enumerate(vals):
                    if y<=0:continue
                    label='外缘' if k<2 else '内孔' if k<4 else '明暗线'
                    active=TRAIN[j] if k<2 else False if k<4 else MARK[j]
                    w.writerow([int(x),label,k+1 if k<2 else k-1 if k<4 else k-3,int(y),'是' if active else '否',
                                *[format(r[j,k],'.12g') for r in rec]])

if __name__=='__main__':
    import sys
    if sys.argv[1]=='table':
        from photos import candidates
        from fine import trial_list
        summarize([k for gen in (candidates(),trial_list()) for k,_ in gen])
    else:
        for name in sys.argv[1:]:
            entry(name,len(sys.argv)==2)
