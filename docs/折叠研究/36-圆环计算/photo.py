"""使用已记录的轮廓读数。原始图像只用于可选的第二遍读图。"""
from camera import *
from witness import report
from pathlib import Path
import argparse
from seam import Seam


def trials():
    for n in (96,144):
        for peak in (72,82,92):
            for gap in (None,1.6):
                name=f"proto{n}-{'open' if gap else 'full'}-{peak}"
                yield name,n,160,peak,gap
    for peak in (74,76,78,80):
        yield 'lens-'+str(peak),144,320,peak,None


def second_reading(src,p,X,params):
    from PIL import Image
    A=np.asarray(Image.open(src).convert("RGB"),dtype=float)
    need(A.shape[:2]==(666,1005),'只对图一指定的裁片读数')
    columns=np.array([x for x in range(145,870,20) if x not in REF[:,0]])
    proj=pixels(X*np.array([1,1,params.flip]),params.angles)[0]
    pred=visible(proj,np.vstack([p.e,p.boundary]),columns)
    hp=holes(proj,p.T,columns)
    out=[]
    for T in (-16,-17,-18):
        read=[]
        for x in columns:
            pix=A[3:370,x-1:x+2].mean(axis=1)
            keep=(pix[:,0]-pix[:,2]>T)&(pix[:,0]>93.)
            bounds=np.flatnonzero(np.diff(np.r_[False,keep,False].astype(int)))+3
            runs=np.array([(a,b) for a,b in bounds.reshape(-1,2) if b-a>4])
            need(len(runs)>0,'整列拒绝')
            l,r=runs[0,0],runs[-1,1]
            gaps=runs[1:,0]-runs[:-1,1]
            u=v=0
            if len(gaps) and gaps.max()>4:
                j=gaps.argmax()
                u,v=runs[j,1],runs[j+1,0]
            read.append([x,l,r,u,v])
        b=np.array(read)
        valid=(hp[:,0]>0.)&(b[:,3]>0.)
        stats=abs(pred-b[:,1:3])
        inside=abs(hp[valid]-b[valid,3:])
        print('另读',T,len(read),stats.mean(),stats.max(),valid.sum(),inside.mean(),
              np.sum((hp[:,0]>0.)!=(b[:,3]>0.)),flush=True)
        for j,r in enumerate(read):
            out.append([T,*r,*pred[j],*hp[j]])
    report('另读轮廓','颜色阈值 横坐标 参考上 参考下 孔上 孔下 计算上 计算下 计算孔上 计算孔下',out)


def write_calibration(image=None):
    scores=[]
    best=None
    for name,n,rate,peak,gap in trials():
        if gap:continue
        d=np.load(name+'.npz')
        i=round(3.25*rate)
        X=d['X'][i]
        p=rebuild(d['meta'])
        for flat in (False,True):
            for flip in (-1,1):
                res=fit(p,X,flip,flat)
                scores.append([name,n,rate,peak,d['M'][i,1],'正交' if flat else '弱透视',flip,
                              res.train,res.test,res.peak,res.hole,res.used,res.matched,
                              *np.rad2deg(res.angles[:3]),*res.angles[3:],res.u,res.scale])
                if best is None or res.train<best[0].train:
                    best=(res,name,p,X)
        print('完成',name,'当前以训练误差最小',best[1],best[0].train,flush=True)
    report('候选机位','轨迹 周向数 每单位时间步数 工具角 实际折角 投影 翻面 拟合外缘MAE 留出外缘MAE 留出最大列均差 内孔MAE 双方有孔列数 有孔判断一致列数 水平角 俯角 滚转角 透视系数 纵平移 横平移 像素每半径',scores)
    res,name,p,X=best
    report('照片读数','横坐标 观测上 观测下 观测孔上 观测孔下 外边用途 计算上 计算下 计算孔上 计算孔下',
           ([*r,'拟合' if TRAIN[i] else '留出',*res.pred[i],*res.inside[i]] for i,r in enumerate(REF)))
    if image:second_reading(image,p,X,res)
    print('选用',name,res.flip,*np.rad2deg(res.angles[:3]),*res.angles[3:],res.u,res.scale)


if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('--resume',action='store_true')
    a.add_argument('--image')
    c=a.parse_args()
    for name,n,rate,peak,gap in trials():
        if c.resume and Path(name+'.npz').is_file():continue
        p=Ring(n,4,S=3.e5,w=.07,split='check',gap=gap)
        touch=Seam(p,span=.29) if gap else None
        solve(p,name,order=2,dt=1./rate,ramp=2.4,hold=.85,release=.5,rest=1.25,peak=peak,contact=touch)
    write_calibration(c.image)
