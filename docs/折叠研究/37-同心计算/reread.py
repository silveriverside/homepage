"""只用图 4a 的像素找出成对的明暗交界。相机和力学均不再调参。"""
from lens import *
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.signal import find_peaks


def fraction(g,j):
    # 三点抛物线峰值。纵向导数以图片向下为正。
    u,v,w=g[j-1:j+2]
    return j+(.5*(u-w)/(u+w-2*v) if u+w!=2*v else 0.)


def pick(g,threshold):
    lo=145
    y=g[lo:300]
    hit=find_peaks(abs(y),height=threshold,distance=6)[0]+lo
    valid=[]
    for j in range(len(hit)-5):
        y=hit[j:j+6]
        if not np.all(g[y]*(-1.)**np.arange(6)>0):continue
        if not np.all((np.diff(y)>=7)&(np.diff(y)<=30)):continue
        valid.append([fraction(g,k) for k in y])
    if len(valid)==1:return valid[0]


def image_samples(source):
    im=np.array(Image.open(source).convert('RGB'),float)
    need(im.shape==(768,789,3),'取 arXiv 1206.0461 的第 4 页内嵌图 4')
    # 只取图 a 的像素。避免带入 b 的颜色。
    r,g,b=im[:332].transpose(2,0,1)
    # 掠过所有手动标注及其左右三列。列之间同图同光源，不能把这些点当成独立样本。
    xref=REF[:,0]
    cols=[i for i in range(260,573) if np.min(abs(xref-i))>=4]
    for label,signal,blur,threshold in [
        ('色差',.8*g+.2*b-.36*r,1.1,5.),
        ('亮度',.2126*r+.7152*g+.0722*b,1.1,4.),
        ('色差宽',.8*g+.2*b-.36*r,1.6,4.),
        ('色差窄',.8*g+.2*b-.36*r,.8,6.)
    ]:
        grad=gaussian_filter(signal,(blur,1.),order=(1,0))
        rows=[]
        for x in cols:
            row=pick(grad[:,x],threshold)
            if row is not None:rows.append([x,*row])
        yield label,len(cols),np.array(rows)


def main(source,name='fine-1200000-36'):
    rows=list(image_samples(source))
    with open('邻列复读.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('文件 读法 拟合方式 翻面参数 待查列数 唯一六线列数 平均绝对差 中位绝对差 九成绝对差 最大绝对差 第一圈 第二圈 第三圈 第四圈 第五圈 第六圈'.split())
        for k,d,p,i,z in report(name):
            xy=frame(z.X[i]*[1.,1.,d.flip],d.v)[0]
            for label,n,raw in rows:
                if len(raw)==0:
                    print(label,'没有读取成功')
                    w.writerow([name,label,k,d.flip,n,0])
                    continue
                ref=creases(p.P,xy,raw[:,0])
                gap=np.abs(ref-raw[:,1:])
                need(np.all(np.isfinite(gap)))
                row=[name,label,k,d.flip,n,len(raw),gap.mean(),np.median(gap),np.quantile(gap,.9),gap.max(),*gap.mean(axis=0)]
                print(label,k,d.flip,len(raw),n,float(gap.mean()),np.round(gap.mean(axis=0),3))
                w.writerow(map(compact,row))

if __name__=='__main__':main(*sys.argv[1:])
