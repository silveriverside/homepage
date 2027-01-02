"""按照片分组。重新选取几何参数、遮挡方向和每张图的机位。仅使用端点对准留出图片。"""
from casual import *
from collections import defaultdict


def generate(kind,train=CASES,parity=0,beta=0.,n=32):
    if kind=='free':
        arr=combinations(train,parity=parity,perspective=beta)
        return arr[0],arr[1].cost,len(arr)
    f=fit_model(kind,train,parity,n,beta)
    return f,None,1


def make_row(z,key,second=None,runs=1):
    err=measure(z,key)
    a=z.poses[key]
    m=np.r_[np.rad2deg(a[:3]),a[3:]]
    t=surface(z.u,z.n,True) if z.kind=='free' else form(z.kind,z.u,z.n,True)
    return [z.kind,z.train,key,int(key in z.train),z.parity,z.n,z.perspective,z.cost,'' if second is None else second,runs,
            z.u[0],json.dumps(z.u.tolist(),separators=(',',':')),getattr(z,'label',''),getattr(z,'turn',{}).get(key,''),
            z.status,z.opt,*m,*err.stats,json.dumps(np.rad2deg(t.folds).tolist(),separators=(',',':'))]


HEAD='模型 定形图 检查图 参与定形 奇偶 角向分段 透视 半残差平方和 次选代价 对应法 轧比 全参数 训练半转码 本图半转 迭代状态 梯度余量 方位 仰角 转角 比例 尖横 尖纵 端点数 端点均差 端点最大差 口缘点数 口缘均差 口缘最大差 外包均差 外包最大差 脊线数 脊线均差 脊线最大差 折角'.split()
def fmt(q):
    return format(q,'.12g') if isinstance(q,(float,np.floating)) else q


def design(three=False):
    for kind in (['free'] if three else ['pyramid','cone','arc','lip','round','edge']):
        for train in [TRAIN,CASES]+[CASES.replace(q,'') for q in CASES]:
            yield (kind,train,0,0.)
        for parity,beta in [(1,0.),(0,.15)]:
            yield kind,CASES,parity,beta


def compare(three=False):
    dest='各片独立.csv' if three else '同步折片.csv'
    with open(dest,'w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(HEAD)
        for kind,train,parity,beta in design(three):
            z,nextcost,runs=generate(kind,train,parity,beta)
            print(train,kind,parity,beta,round(z.cost,4),z.u.round(3),flush=True)
            check(z.status>0,'迭代未收敛')
            for i in CASES:
                row=make_row(z,i,nextcost,runs)
                check(len(row)==len(HEAD))
                w.writerow([fmt(q) for q in row])
            f.flush()


def summarize():
    for name in ('同步折片','各片独立'):
        src=Path(name+'.csv')
        if not src.is_file():continue
        rows=list(csv.DictReader(src.open(encoding='utf-8-sig')))
        for key in dict.fromkeys(q['模型'] for q in rows):
            print(key,end=' ')
            for n in (2,5,6):
                run=[q for q in rows if len(q['定形图'])==n and q['模型']==key and int(q['参与定形'])==int(n==6) and not float(q['透视']) and not int(q['奇偶'])]
                if len(run)!=(4 if n==2 else 6):continue
                met=np.array([[float(q[i]) for i in ('端点均差','口缘均差','外包均差','脊线均差')] for q in run])
                s=np.array([float(q['轧比']) for q in run])
                print(n,met.mean(0).round(3),np.round([s.min(),s.max()],2),end=' ')
            print()


if __name__=='__main__':
    if 'read' in sys.argv:summarize()
    else:compare('free' in sys.argv)
