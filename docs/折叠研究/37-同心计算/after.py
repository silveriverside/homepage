"""在同一网格上继续松弛，或单独替换塑性角。替换是反事实数值检查。"""
from batch import *
from audit import inspect
import csv
from events import rim

SOURCES={'A':'mid-72-2-inner','B':'mid-72-2-outer','C':'tools-pass-inner','D':'tools-pass-outer'}

def cases():
    for x in SOURCES:
        yield x,'continue'
    for x in SOURCES:
        yield x,x
    for x,y in ['AB','BA','CD','DC','AC','CA','BD','DB']:yield x,y
    for x in SOURCES:yield x,'wipe'


def task(x,y):
    name='after-'+x+'-'+y
    left=load(SOURCES[x])
    plan=rebuild_plan(left)
    active=y=='continue'
    # 这一段始终完全无工具，无额外初速扰动。
    kw=dict(plan.args,method='free',limit=14. if active else 720.,amp=0.,peak=0.,
            source=[x,y],hold=0.,rest=2.10,seq='all')
    p=Plan(**kw)
    need(abs(p.end-5.4)<1.e-8)
    X=left.X[-1].copy()
    V=left.V.copy() if active else np.zeros_like(X)
    if active:P=left.P[-1]
    elif y=='wipe':P=np.zeros_like(left.P[-1])
    else:
        d=load(SOURCES[y])
        other=rebuild_plan(d)
        need(np.array_equal(p.P.T,other.P.T) and np.allclose(p.P.x,other.P.x))
        P=d.P[-1].copy()
    if Path(name+'.npz').exists():
        a=load(name)
        need(p.args==json.loads(str(a.meta)))
    else:a=run(p,name,initial=(X,V,P.reshape(-1)),verbose=360)
    check_one(name,p,a)
    need(np.array_equal(a.X[0],X) and np.array_equal(a.V0,V))
    need(abs(a.P[0]-P).max()<1.e-11 and abs(a.W).max()==0.)
    if not active:need(abs(a.P-P[None]).max()<1.e-11)
    if active:need(abs(a.M[0,1:3]-left.M[-1,1:3]).max()<1.e-9)
    print('再检',name,inspect(a),flush=True)


def table():
    headers='路径 初态坐标 记忆源 初态六圈平均角 初态第六道 初态势能 初态动能 末态势能 末态动能 末态第六道 末态二波 末态三波 逐步绝对功差 末时段角度区间'.split()
    rows=[]
    for x,y in cases():
        name='after-'+x+'-'+y
        d=load(name)
        p=rebuild_plan(d)
        z,f=rim(d,p.P)
        rows.append([name,x,y,d.A[0].mean(),d.A[0,5],*d.M[0,1:3],*d.M[-1,1:3],d.A[-1,5],*abs(f[-1,2:4]),
                     np.sum(abs(d.M[:,10])),np.ptp(d.A[d.M[:,0]>=4.4,5])])
    with open('交换记忆.csv','w',encoding='utf-8-sig',newline='') as f:
        wr=csv.writer(f)
        wr.writerow(headers)
        for r in rows:wr.writerow([v if isinstance(v,str) else format(v,'.12g') for v in r])

if __name__=='__main__':
    if 'table' in sys.argv:table()
    else:
        part=int(sys.argv[1]) if len(sys.argv)>1 else 0
        stride=int(sys.argv[2]) if len(sys.argv)>2 else 1
        for x,y in list(cases())[part::stride]:task(x,y)
