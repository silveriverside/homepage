"""等距构形库。为网页压入展开坐标、折好坐标、拓扑与折线。"""
from fitmesh import *
import zlib,base64,csv

def dump(a):
    return base64.b64encode(zlib.compress(a.tobytes(),9)).decode('ascii')


def mesh(x,t,edge,crease,y,scale=1.e8):
    # 每行存一个材料点。先写展平的二维坐标，再写目标空间坐标。
    X=np.column_stack((x[:,:2],y))
    raw=np.rint(X*scale).astype('<i4')
    u=raw/scale
    need(np.max(abs(X-u))<5.01e-1/scale and len(X)<65536)
    e=np.concatenate((t.ravel(),edge.ravel(),crease.ravel()))
    need(e.min()>=0 and e.max()<len(X))
    packet=dict(vertices=len(x),faces=len(t),rim=len(edge),crease=len(crease),scale=scale,
        loci=dump(np.diff(raw,axis=0,prepend=np.zeros_like(raw[:1])).T.astype('<i4')),
        edges=dump(e.astype('<u2')))
    return packet,u[:,:2],u[:,2:]


def output(k,meta,block):
    dest=Path('edition')
    dest.mkdir(exist_ok=True)
    js='globalThis.fold_'+k+'='+json.dumps(dict(meta=meta,**block),separators=(',',':'),ensure_ascii=False)+';\n'
    (dest/(k+'.js')).write_bytes(js.encode('utf8'))
    return len(js.encode('utf8'))


def shape(g,i):
    base=show(g,i)
    target=52 if base['m']<=6 else 36 if base['m']<=10 else 28
    if g==1:target+=16
    edges=base['edges'] if base['edges']<=12 else 197
    for h in [0,1,-1,2,-2,3,-3,6,-6]:
        cfg=dict(base,n=target+h,edges=edges)
        try:
            p=figure(**cfg)
            r=list(map(float,stats(p)))
            paths=chains(p)
            need(len(paths)==p.c.m and not r[3] and r[8]<.00001 and r[9]<179.)
            need(p.stretch<1e-10 and p.gap<1e-10 and abs(p.miss)<1.e-10)
            active=p.fold|p.core
            e=p.H[active,:2]
            plan,flat,Y=mesh(p.x,p.tri,p.edge,e,p.y)
            a,b,c=flat[p.tri].transpose(1,0,2)
            ratio=cross2(b-a,c-a)*.5/p.area
            ang=p.angles(Y)
            crease=np.rad2deg(abs(p.angles()-ang))[active].max()
            u,v=np.concatenate((p.H[:,:2],p.edge)).T
            spread=np.max(abs(norm(Y[u]-Y[v])-norm(flat[u]-flat[v])))
            need(np.max(abs(ratio-1.))<.015 and crease<.09 and spread<4.e-8)
            need(not len(scan(p.tri,Y,gap=.000009,limit=1000000)))
            values=[len(Y),len(p.tri),len(e),p.c.gamma,r[4],p.gap,p.stretch,p.miss,r[8],r[6],r[7],r[9],r[-1],spread,crease,ratio.min(),ratio.max()]
            return cfg,plan,list(map(float,values))
        except (ValueError,ArithmeticError) as exc:
            print('换段数',g,i,h,str(exc),flush=True)
    raise ArithmeticError('无合格离散')


def collect(k):
    g,i=picks[k]
    code='f%02d'%k
    cfg,plan,row=shape(g,i)
    weight=output(code,dict(kind='exact',gamma=row[3],cfg=cfg,origin=[g,i],lo=row[9],hi=row[10]),plan)
    print(code,g,i,weight,'节点',row[0],'误差',*np.round(row[-4:],9),flush=True)
    return [code,g,i,cfg['m'],cfg['n'],cfg['edges'],weight,*row]


if __name__=='__main__':
    data=[]
    for j in range(len(picks)):
        try:data.append(collect(j))
        except ArithmeticError:print('暂缺',j,flush=True)
    with open('构形复查.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('网页 组 组内编号 角数 分段 外边段数 字节 点 面 折痕段 首转角 反射次数 接缝误差 边长误差 面积差 母线接头角差 外折最小角 外折最大角 全体最大角 最小质量 量化边差 量化折角差 量化面积下界 量化面积上界'.split())
        w.writerows(data)
    print('收录',len(data),flush=True)
