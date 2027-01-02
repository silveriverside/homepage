"""测点、透视和角向分辨率的敏感性。扰动只代表人为选择，不作统计置信区间。"""
from data_check import *
from copy import deepcopy
import sys


def jiggle(original,i):
    # 每个端点两轴各 +/- 1 px。每一整段口沿共用一个偏移，外加逐点的亚像素读数差。
    rng=np.random.default_rng(41053+i)
    def vec(a=1.):return rng.uniform(-a,a,2)
    for key,d in original.items():
        t=photos[key]
        t['ctr']=d['ctr']+vec()
        t['rim']={i:v+vec() for i,v in d['rim'].items()}
        t['arc']={i:(np.array(v)+vec()+rng.uniform(-.35,.35,(len(v),2))).tolist() for i,v in d['arc'].items()}


def tasks():
    for n in [32,64,128,256]:
        for p in [0,1]:yield n,p,0.,-1
    for beta in [0.,.15]:
        for i in range(64):yield 32,0,beta,i


def go(job):
    n,p,beta,i=job
    name=Path(f'jitter-{n}-{p}-{round(100*beta)}-{i}.json')
    if name.exists():return json.loads(name.read_text(encoding='utf-8'))
    old=deepcopy(photos)
    try:
        if i>=0:jiggle(old,i)
        z=fit_model('round',CASES,p,n,beta)
        check(z.status>0)
        model=form('round',z.u,n,True)
        folds=np.rad2deg(model.folds)
    finally:photos.update(old)
    # 对照未改动过的读数。读图误差始终取另一半点。
    m=np.mean([measure(z,key).stats for key in CASES],axis=0)
    row=[n,p,beta,i,*z.u,model.a,model.b,*folds,m[4],m[1],m[6],m[9],z.cost]
    print(i,n,p,beta,z.u.round(4),folds.round(2),round(m[4],3),flush=True)
    name.write_text(json.dumps(row),encoding='utf-8')
    return row


def table():
    rows=[go(job) for job in tasks()]
    head='角向分段 奇偶 透视 扰动编号 轧比 压扁量 壁弯 口缘拱 口缘斜 半角甲 半角乙 折角甲度 折角乙度 口缘均差 端点均差 外包均差 脊线均差 半残差平方和'.split()
    with open('读图扰动.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(head)
        for r in rows:
            check(len(r)==len(head))
            w.writerow([fmt(x) for x in r])
    A=np.array(rows)
    print(np.round(A[A[:,3]<0,4:14],5))
    for beta in [0.,.15]:
        q=A[(A[:,3]>=0)&(A[:,2]==beta)]
        print('透视',beta,len(q),'行的最小、中位和最大值')
        print(np.quantile(q[:,4:14],[0.,.50,1.],axis=0).round(4))


if __name__=='__main__':
    if len(sys.argv)==1:table()
    else:
        for job in list(tasks())[int(sys.argv[1])::int(sys.argv[2])]:go(job)
