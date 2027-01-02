from library import *

def restore(code):
    text=(Path('edition')/(code+'.js')).read_text(encoding='utf8')
    packet=json.loads(text.split('=',1)[1].strip().rstrip(';'))
    cfg=packet['meta']['cfg']
    p=figure(**cfg)
    X=p.x
    raw=np.frombuffer(zlib.decompress(base64.b64decode(packet['loci'])),dtype='<i4').reshape(5,len(X)).T
    Z=raw.cumsum(axis=0)/packet['scale']
    need(abs(Z-np.column_stack((p.x[:,:2],p.y))).max()<5.01e-9)
    T=np.frombuffer(zlib.decompress(base64.b64decode(packet['edges'])),dtype='<u2')
    active=p.fold|p.core
    need(np.array_equal(T,np.r_[p.tri.ravel(),p.edge.ravel(),p.H[active,:2].ravel()]))
    A=chains(p)
    need(len(A)==p.c.m and len(p.edge)==len(set(p.edge.ravel())))
    print(code,p.c.m,'角度接合',p.c.deviation,'接缝',p.gap,'边长',p.stretch,flush=True)


if __name__=='__main__':
    for j in range(len(picks)):restore('f%02d'%j)
