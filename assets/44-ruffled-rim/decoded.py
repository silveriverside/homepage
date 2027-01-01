"""将网页 30 条真实解压结果与双精度记录逐坐标比较。"""
import subprocess
from pathlib import Path
import numpy as np
from sheet import ensure, norm
from outline import names, project


def verify(folder):
    for j in range(5):
        pre=Path(folder)
        tracks=[np.load(pre/('M34s2r%dj%d.npz'%(r,j)))['X'] for r in (0,1)]
        tracks+=list(np.load(pre/('M34s2control%d.npz'%j))['X'])
        data=subprocess.run(['node',str(Path(__file__).with_name('decode.cjs')),str(j)],
                            check=True,capture_output=True)
        r=np.frombuffer(data.stdout,dtype='<f4')
        ideal=np.concatenate(tracks,axis=0).reshape(-1,3)
        out=r.reshape(-1,3)
        ensure(np.all(out==np.rint(ideal*131072.)/131072.),"坐标解码偏差")
        delta=norm(ideal-out)
        px=norm(project(j,out)-project(j,ideal))
        print(names[j],len(out),'点，最大坐标差 %.8f，最大投影差 %.6f px'%(delta.max(),px.max()))


if __name__=='__main__':
    import sys
    verify(sys.argv[1])
