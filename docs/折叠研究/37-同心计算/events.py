from layers import *
from scipy.signal import find_peaks

def rim(d,p):
    v=d.X[:,p.indices[:,-1],:]
    v=v-v.mean(axis=1,keepdims=True)
    n=np.linalg.eigh(np.swapaxes(v,1,2)@v)[1][:,:,0]
    n*=np.where(n[:,2:]<0.,-1.,1.)
    z=inner(v,n[:,None,:])
    return z,np.fft.rfft(z,axis=1)*(2./p.n)

def peaks(z,cut):
    n=len(z)
    a,q=find_peaks(np.tile(z,3),prominence=cut)
    k=(a>=n)&(a<2*n)
    return a[k]-n,q['prominences'][k]

if __name__=='__main__':
    for name in sys.argv[1:]:
        d=load(name)
        plan=rebuild_plan(d)
        p=plan.P
        z,F=rim(d,p)
        print(name)
        for cut in (.0,.001,.005,.01,.02):
            counts=np.array([len(peaks(row,cut)[0]) for row in z])
            y=np.where((counts[:-1]!=counts[1:])&(d.M[1:,0]>3.9))[0]+1
            print(cut,[(round(float(d.M[k,0]),6),int(counts[k])) for k in y][:12])
        for t in [3.9,4.5,4.53,4.6,4.65,4.8,6.9]:
            j=d.index[plan.nearest(t)]
            a,dz=peaks(z[j],0)
            print(round(d.M[j,0],5),a.tolist(),z[j,a].round(4),dz.round(4),abs(F[j,2:4]).round(4))
