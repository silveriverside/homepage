"""把相邻母线间的转向角做成平滑脉冲。母线本身的夹角保持不变。"""
from cone import *
from separate import scan


class Wave(Fan):
    def __init__(self,*args,amplitude=.0,freq=1.,phase=0.,**kw):
        self.modulation=(amplitude,freq,phase)
        self.zero=None
        super().__init__(*args,**kw)

    def model(self):
        amp,freq,origin=self.modulation
        epsilon=np.arctan(np.cos(np.deg2rad(self.half))*np.tan(.5*self.dphi))
        v=np.array([0.,1.,0.])
        w=np.array([0.,0.,1.])
        u=E.copy()
        a,b=np.cos(self.dt),np.sin(self.dt)
        points=[u.copy()]
        for j in range(self.count):
            strength=1.+amp*np.cos(2*np.pi*(j/self.count*freq+origin))
            c=epsilon*strength*(2. if j else 1.)
            v,w=v*np.cos(c)+w*np.sin(c),-v*np.sin(c)+w*np.cos(c)
            u,v=u*a+v*b,v*a-u*b
            points.append(u)
        return np.array(points)

    def fan(self,gamma):
        if self.zero is None:self.zero=self.model()
        q=np.deg2rad(gamma)
        c,s=np.cos(q),np.sin(q)
        G=self.zero@np.array([[1.,0.,0.],[0.,c,s],[0.,-s,c]])
        normal=unit(self.Q.T@G[-1]-E)
        N0=unit(np.cross(G[0],G[1]))
        N1=unit(np.cross(G[-2],G[-1]))
        a=self.Q@reflection(normal)@N0
        mismatch=norm(a-N1)
        slope=np.arctan2(np.dot(G[-1],np.cross(N1,a)),np.dot(N1,a))
        return Bag(g=G,normal=normal,err=mismatch,slope=slope)


def figure(m=4,b=60.,hand=1,n=28,radius=2.7,ratio=1.,dx=0.,dy=0.,power=2.,edges=137,turn=0.,amp=0.,freq=1.,phase=0.):
    c=Wave(m,b,n,hand,amplitude=amp,freq=freq,phase=phase)
    P=outline(1.,ratio,dx,dy,power,turn,edges)
    size=c.r*radius
    p=Piece(c,P*size)
    p.x/=size
    p.y/=size
    p.P/=size
    p.gap/=size
    p.area/=size**2
    p.miss/=size**2
    p.stretch/=size
    return p


def stats(p):
    phi=np.rad2deg(p.angles())
    sym=abs(phi[p.fold])
    axis=np.ptp(p.y,axis=0)
    cut=scan(p.tri,p.y,gap=.00001,limit=1000000)
    q=p.c.gamma
    a,b,c=p.x[p.tri].transpose(1,0,2)
    R=np.stack([norm(a-b),norm(a-c),norm(b-c)],axis=-1)
    return [len(p.x),len(p.tri),len(p.edge),len(cut),p.group[:,2].max(),q,sym.min(),sym.max(),
        np.max(abs(phi[p.seams])),np.max(abs(phi)),*axis,np.min(p.area*4*np.sqrt(3.)/np.sum(R*R,axis=1))]


def test():
    for args in [(4,56.,24,1),(6,39.,15,-1),(12,31.,19,1)]:
        u=Fan(*args)
        c=Wave(*args)
        print('同解',args,abs(u.gamma-c.gamma),abs(u.g-c.g).max(),flush=True)
        need(abs(u.g-c.g).max()<1.e-12)
    for m,b in [(4,52.),(6,38.),(8,30.),(12,22.)]:
        for side in (1,-1):
            for f in (0.,.85,2.,4.,7.,-3.):
                try:
                    p=figure(m=m,b=b,hand=side,amp=f,freq=1.5,phase=.22,n=24)
                    r=stats(p)
                    print('试样',m,b,side,f,*np.round(r,3),flush=True)
                except (ValueError,ArithmeticError) as e:print('未用',m,b,side,f,e,flush=True)


if __name__=='__main__':test()
