# coding: utf-8
"""用折角 1 重建四个不等距退边反例。另算实体与薄片的最短距离。"""
from distance import np,rot,product,unit,read,write,closest,radians

def geometry(i,t,angle):
    u,v,w,o=rot(angle)
    dx=np.full(6,25.)
    if i>=2: dx[2]=1.
    dxp=np.array([u,-w]*3)
    dyp=np.array([v,-o]*3)
    left=np.vstack((np.zeros((1,3)),np.cumsum(dxp*dx[:,None],axis=0)))
    bottom=np.vstack((np.zeros((1,3)),np.cumsum(dyp*25.,axis=0)))
    boxes=[]
    for k in range(72):
        p=k%36
        a,b=p%6,p//6
        origin=left[a]+bottom[b]-left[4]-bottom[4]
        if k>=36:
            h=px=py=0.
        elif i<2:
            h=1.
            px=py=t if p in (15,20) else 2.5
        elif p in (7,15):
            h=t
            px=py=.125
        else:
            h=.1
            px=dx[a]*.25
            py=25*.25
        X,Y=dxp[a],dyp[b]
        n=np.cross(X,Y)
        s=np.linalg.norm(n)
        if i<2 or p in (7,15):
            px/=s
            py/=s
        e=np.array([X,Y,n/s])
        low=np.array([px*(a>0),py*(b>0),-.5*h])
        high=np.array([dx[a]-px*(a<5),25.-py*(b<5),.5*h])
        ctr=origin+((low+high)/2)@e
        width=(high-low)/2
        boxes.append((ctr,e.T*width))
    return boxes

def check(i,t,row):
    film=row[2]=='板与连接片'
    links=[tuple(map(int,q.split('-'))) for q in row[5].split()]
    if film:links=[(a,b+36) for a,b in links]
    q=radians(float(row[6]))
    z=geometry(i,t,q)
    err=max(closest(z[a],z[b]) for a,b in links)
    before=geometry(i,t,q-.000002)
    positive=min(closest(before[a],before[b]) for a,b in links)
    assert err<1e-8 and positive>1e-8,(i,t,err,positive)
    # 在最先发生的那一刻，同时求另一类接触和其他同类板对的最短距离。
    other=1e5
    for a,(ca,ea) in enumerate(z[:36]):
        for b,(cb,eb) in enumerate(z):
            if b<=a or a==b-36 or (a,b) in links or (row[3]=='0' and b>=36):
                continue
            if np.linalg.norm(ca-cb)>other+np.linalg.norm(ea,axis=0).sum()+np.linalg.norm(eb,axis=0).sum():
                continue
            other=min(other,closest(z[a],z[b]))
    assert other>1e-7,(i,t,other)
    return [i,t,row[2],row[3],row[5],row[6],err,positive,other]

def main():
    data=[]
    for row in read('不对称退边'):
        i=int(row[0])
        t=float(row[1]) if row[1] else [.1,.25,5.,4.][i]
        data.append(check(i,t,row))
    print('复核行数',len(data),'最大接触距离',max(q[-3] for q in data),'最小未碰距离',min(q[-1] for q in data))
    write('不对称最短距离',['样本','参数','检查对象','最先','板对或板与连接面','第一折角度','接触点最大距离','提前两微弧度时最小距离','其余板对及有效薄片最小距离'],data)

if __name__=='__main__':
    main()
