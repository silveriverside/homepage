"""和网页实际使用的浏览器解码逐坐标核对。先运行 decode.cjs。"""
from pack import *

if __name__=='__main__':
    total=0
    source=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[3]/'assets/46-folded-annulus'
    for key,name in TRACKS.items():
        row=json.loads((source/(key+'.js')).read_text(encoding='utf-8').partition('=')[2].strip().rstrip(';'))
        f=np.load(name+'.npz')
        X=f['X']
        idx=np.array([int(e[0]) for e in row['rows']])
        Y=np.fromfile(key+'.i32',dtype='<i4').reshape(len(idx),row['n'],3)
        need(np.array_equal(Y,np.rint(X[idx]*row['scale'])),'坐标不同')
        need(np.array_equal(Y,row['scale']*unpack(row['x'],row['n'])),'两种解码不一致')
        total+=Y.size//3
    print('逐点一致',total)
