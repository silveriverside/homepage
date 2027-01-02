"""取出六视图中可追认的点和轴，用于观察台；不包含参考照片原图。"""
from data_check import *
import sys

def pack():
    source=Path(__file__).resolve().parent
    names=['同步折片','各片独立']
    modes=('round','free','arc','pyramid','cone')
    photoset={}
    for x in 'abcdef':
        a=photos[x]
        photoset[x]={k:a[k] for k in ('ctr','rim','arc','seams')}
    data=dict(pictures=photoset,fits={})
    for mode in modes:
        path=source/(names[int(mode=='free')]+'.csv')
        arr=list(csv.DictReader(path.open(encoding='utf-8-sig')))
        def accept(r):
            return r['模型']==mode and float(r['透视'])==0. and int(r['奇偶'])==0
        rows=[r for r in arr if accept(r) and r['定形图']==CASES]
        check(len(rows)==6)
        cases={}
        for r in rows:
            k=r['检查图']
            angle=[float(r[t]) for t in ['方位','仰角','转角','比例','尖横','尖纵']]
            trial=next(t for t in arr if accept(t) and t['定形图']==CASES.replace(k,'') and t['检查图']==k)
            cases[k]=dict(cam=angle,flip=int(r['本图半转'] or 0),arc=round(float(r['口缘均差']),4),
                          end=round(float(r['端点均差']),4),hold=round(float(trial['口缘均差']),4))
        data['fits'][mode]=dict(views=cases,p=json.loads(rows[0]['全参数']),angle=json.loads(rows[0]['折角']))
    return data


if __name__=='__main__':
    raw=json.dumps(pack(),ensure_ascii=False,separators=(',',':'))
    Path('read.js').write_text("'use strict';\n// 手工读出的原图像素与各观察角度。\nconst CupData="+raw+";\n",encoding='utf-8')
