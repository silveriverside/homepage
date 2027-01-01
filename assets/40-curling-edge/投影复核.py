"""检查三张预裁样折好后，正投影相对于固定手描多边形的容差。"""
from math import ceil, isqrt
from 连续复核 import (
    ZERO, ONE, PI, A, B, EX, EY, EZ, R, DATA, real, box, norm, unit, plus,
    minus, scale, dot, cross, linear, geometry, require, middle, patch, exact_h, emit
)

TRACE=[[705,299],[763,345],[819,396],[875,453],[910,496],[973,580],[941,600],[899,628],[866,649],[840,660],[823,662],[837,649],[845,636],[851,621],[853,595],[798,596],[746,591],[714,638],[675,680],[634,719],[633,737],[627,743],[568,769],[498,560],[500,552],[514,539],[565,493],[596,463],[642,411],[669,379],[686,346]]
ORIGIN=(657,473)
S=2**24


def view(d):
    g=real(d['g'])
    h=exact_h(g)
    U,V,T=middle(g,h)
    Z=cross(T,U)
    a,b=map(real,(d['tilt'],d['twist']))
    e=unit(tuple(map(real,d['axis']))+(ZERO,))
    f=cross(EZ,e)
    u=linear(e,a.cos(),EZ,a.sin())
    v=linear(e,-a.sin(),EZ,a.cos())
    w=linear(f,b.cos(),v,-b.sin())
    v=scale(linear(v,b.cos(),f,b.sin()),d['flip'])

    def F(i,p):
        return linear(u,dot(U,p),w,(2*i-1)*dot(T,p),v,dot(Z,p))

    for i in [0,1]:
        require(F(i,EZ)[2]>0,'中间平面背向')
        for j in [0,1]:
            for t in range(160):
                n=patch(j,box(t,t+1)/160,g,h)[1]
                require(F(i,n)[2]>0,('中央出现折返',i,j,t,F(i,n)[2]))
    return F,g,h


def turning(F,i,c):
    z=F(i,EZ)[2]
    m=F(i,c['M'])[2]
    v=R.atan2(z,c['sg']*m)*c['R']
    require(0<v<c['L'] and c['L']/c['R']<PI,'切线超界')
    return v

# 整数坐标对应2⁻²⁴像素。用 0.002 像素盖住每一条近似折线的误差。
EPS=S//500


def snap(X):
    q=[]
    for p,o in zip(X[:2],ORIGIN):
        a=round(float(p)*S)
        require(abs(p*S-a)<1,'投影端点舍入')
        q.append(a+o*S)
    return tuple(q)


def chain(P,f,k):
    # 每条原纸直边的弦差由法曲率上界 k 控制。
    out=[]
    for a,b in zip(P,P[1:]):
        delta=minus(b,a)
        z=dot(delta,delta)*k*S/8
        n=max(1,ceil((float(z)/(EPS-3))**.5))
        require(z<(EPS-2)*n*n,'弦误差')
        for i in range(n):
            p=plus(a,scale(delta,R(i)/n))
            out.append(snap(f(p)))
    return out+[snap(f(P[-1]))]


def projected(d):
    star,_,_,wings=geometry(d)
    F,g,h=view(d)

    def inner(p):
        x,y=p
        if abs(y)<R('1e-25'):
            # 只用于第一点 A（有理数的 0）。
            require(y.is_zero() and x>0,'无法判定所属半片')
            return F(0,scale(patch(0,ONE,g,h)[0],x))
        i=0 if y>0 else 1
        s=R.atan2(abs(y),x)
        r=norm(p)
        if s<A:
            u=scale(patch(0,1-s/A,g,h)[0],r)
        elif s>PI-B:
            u=scale(patch(1,1-(PI-s)/B,g,h)[0],r)
        else:
            require(A<s<PI-B,'扇区分段')
            u=(x,abs(y),ZERO)
        return F(i,u)

    def central(P):
        for a,b in zip(P,P[1:]):
            e=unit(plus(a,b))
            require(dot(a,e)>40 and dot(b,e)>40,'角点邻域')
        require(h/B<g/A,'扇区曲率次序')
        return chain(P,inner,g/A/40)

    outline=[tuple(map(real,p)) for p in d['points']]
    main=[]
    rear=[]
    start=0
    for i,c in enumerate(wings):
        def roll(p):
            u,v=p
            L,r=c['L'],c['R']
            require(v>L or v<L,'圆弧与切向延伸')
            z=v if v<L else L
            t=z/r
            x=c['d']+r*t.sin()+(v-z)*t.cos()
            y=c['sg']*(r*(1-t.cos())+(v-z)*t.sin())
            return F(i,linear(c['T'],u,c['M'],x,EZ,y))

        stop=turning(F,i,c)
        cuts=[]
        P=c['coords']
        for j,(a,b) in enumerate(zip(P,P[1:])):
            require(a[1]>stop or a[1]<stop,'切点恰在纸角')
            if (a[1]>stop)!=(b[1]>stop):
                u=a[0]+(b[0]-a[0])*(stop-a[1])/(b[1]-a[1])
                cuts.append((j,(u,stop)))
        require(len(cuts)==2 and P[0][1]<stop and P[-1][1]<stop,'切点计数')
        (a,p),(b,q)=cuts
        k=1/c['R']
        main+=central(outline[start:c['start']+1])[:-1]
        main+=chain(P[:a+1]+[p],roll,k)
        main+=chain([q]+P[b+1:],roll,k)[:-1]
        rear.append(chain([p]+P[a+1:b+1]+[q],roll,k))
        start=c['end']
    main+=central(outline[start:]+outline[:1])[:-1]
    return [main]+rear


class Curve:
    def __init__(self,P):
        # 只为提速。跨行的线段按 y 从小到大存，并保存原方向。
        self.rows=[[] for _ in range(1045)]
        self.edges=[]
        for a,b in zip(P,P[1:]+P[:1]):
            sgn=1
            if b[1]<a[1]:
                a,b=b,a
                sgn=-1
            x,y=a
            u,v=b
            if a==b:
                continue
            seg=(x,y,u,v,u-x,v-y,sgn)
            self.edges.append(seg)
            require(224*S+EPS<x<1248*S-EPS and 20*S+EPS<y<1044*S-EPS,'外包框')
            for r in range(y//S,v//S+1):
                self.rows[r].append(seg)

    def winding(self,i,j):
        n=0
        for x,y,u,v,dx,dy,sgn in self.rows[j//S]:
            if y<=j<v and dy*(i-x)<dx*(j-y):
                n+=sgn
        return n

    def near(self,i,j,r):
        # 判断到闭线段集合的欧氏距离 ≤ r。内部投影用叉积的平方比较。
        d=r*r
        left,right,top,bottom=i-r,i+r,j-r,j+r
        if r>24*S:
            candidates=(self.edges,)
        else:
            candidates=self.rows[max(0,top//S):bottom//S+1]
        for row in candidates:
            for x,y,u,v,dx,dy,_ in row:
                if y>bottom or v<top or (x<left and u<left) or (x>right and u>right):
                    continue
                h=dx*(i-x)+dy*(j-y)
                l=dx*dx+dy*dy
                if h<=0:
                    if (i-x)**2+(j-y)**2<=d:
                        return True
                elif h>=l:
                    if (i-u)**2+(j-v)**2<=d:
                        return True
                elif (dx*(j-y)-dy*(i-x))**2<=d*l:
                    return True
        return False


def proof(P,H,lo):
    shape=Curve([(x*S,y*S) for x,y in TRACE])
    contours=[Curve(p) for p in P]
    h=H*S//1000
    # 找到一个实在的纸点作为下界，每个取样端点离真值 < 2/S。
    a,b=next((x,y) for C in P for x,y in C if shape.winding(x,y)==0
             and not shape.near(x,y,lo*S//1000+3))
    groups=[0,0,0]
    depth=0

    def walk(x,y,w,level):
        nonlocal depth
        depth=max(level,depth)
        r=isqrt(2*w*w)+1
        if r<=h and shape.near(x,y,h-r):
            groups[0]+=1
            return
        if r<=h or not shape.near(x,y,r-h):
            inside=bool(shape.winding(x,y))
            f=lambda c: bool(c.winding(x,y))==inside and not c.near(x,y,r+EPS)
            if (any if inside else all)(f(c) for c in contours):
                groups[1 if inside else 2]+=1
                return
        require(w%2==0 and level<26,('未分辨',x/S,y/S,level))
        u=w//2
        for i in [x-u,x+u]:
            for j in [y-u,y+u]:
                walk(i,j,u,level+1)

    walk(736*S,532*S,512*S,0)
    return [sum(map(len,P)),*groups,depth,lo/1000,H/1000,f'{a/S:.6f}',f'{b/S:.6f}']



MARKS=[(566,613),(939,567)]


def contains(P,u,v):
    w=0
    for (x,y),(p,q) in zip(P,P[1:]+P[:1]):
        require((y<v or y>v) and (q<v or q>v),'射线穿顶点')
        if (y<v)!=(q<v):
            r=x+(v-y)*(p-x)/(q-y)
            require(r<u or r>u,'点在边上')
            if r>u:
                w+=1 if y<q else -1
    return abs(w)==1


def nearest(x):
    k=round(float(x)*1000)
    require(abs(x*1000-k)<R('.5'),'小数点后三位不唯一')
    return f'{k/1000:.3f}'


def inspect(d,loops):
    # 从一条固定视线与无限长圆柱的交点反解，再验证材料域。
    F,_,_=view(d)
    C=[Curve(p) for p in loops]
    result=[]
    for i,c in enumerate(geometry(d)[3]):
        x,y=MARKS[i]
        count=[]
        for s in C:
            require(not s.near(S*x,S*y,EPS),'太靠近轮廓')
            count.append(abs(s.winding(S*x,S*y)))
        require(count==[1,1-i,i],('层数',count))
        T,M,N=F(i,c['T']),F(i,c['M']),F(i,EZ)
        r,s=c['R'],c['sg']
        axis=linear(M,c['d'],N,r*s)
        p=minus((R(x-ORIGIN[0]),R(y-ORIGIN[1]),ZERO),axis)
        a=M[2]**2+N[2]**2
        b=M[2]*dot(p,M)+N[2]*dot(p,N)
        f=dot(p,M)**2+dot(p,N)**2-r*r
        disc=b*b-a*f
        require(a>0 and disc>0,'二次方程')
        stop=turning(F,i,c)
        for j,k in enumerate((1,-1)):
            z=(-b+k*disc.sqrt())/a
            point=plus(p,scale(EZ,z))
            u=dot(point,T)
            t=R.atan2(dot(point,M),-s*dot(point,N))
            v=r*t
            require(0<v<c['L'] and contains(c['coords'],u,v),'落点必须在卷面上')
            require((stop-v)*-s*k>0,'卷面朝向不符')
            raw=linear(c['T'],u,c['M'],c['d']+v)
            result.append([d['name'],x,y,['近','远'][j],'正' if v<stop else '背',
                           nearest(z),nearest(u),nearest(v),nearest(raw[0]),nearest(raw[1]*(1-2*i))])
    return result


if __name__=='__main__':
    rows=[['试件','弦段数','整格在容差内','有纸','无纸','最大深度','所需容差严格大于_像素',
           '保证足够的容差_像素','反例纸点横坐标_约','反例纸点纵坐标_约']]
    paired=[['试件','画面横坐标','画面纵坐标','先后','朝向','朝镜头深度','卷轴向u','离起线v','纸上x','纸上y']]
    for d,H,lo in zip(DATA[:3],[2360,3420,3420],[2350,3400,3400]):
        loops=projected(d)
        paired.extend(inspect(d,loops))
        row=[d['name'],*proof(loops,H,lo)]
        rows.append(row)
        print(*row,flush=True)
    emit('投影复核.csv',rows)
    emit('两处遮挡.csv',paired)
