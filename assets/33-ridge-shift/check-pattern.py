# coding: utf-8
from pathlib import Path
from pypdf import PdfReader
from statistics import mean
import subprocess, json
from tempfile import TemporaryDirectory
from shutil import copyfile
import sys, math
sys.stdout.reconfigure(encoding='utf-8')
# 校核独立的 A4 成品。按 254 dpi 渲染，每毫米 10 像素。
root=Path(__file__).resolve().parent
temp=TemporaryDirectory()
top=Path(temp.name)
copyfile(root/'纸脊换向-整片纸样.pdf',top/'disk.pdf')
subprocess.run(['pdftoppm','-r','254','disk.pdf','disk254'],cwd=top,check=True)
r=PdfReader(top/'disk.pdf')
assert len(r.pages)==7
src="""
const {sheet,controlSheet,solve,points,actual}=require('./fold.js');
const arr=[2,2,3,0,3,3,3].map((id,k)=>{
 const m=k===3?4:6;
 const s=k>=4?controlSheet([0,.70,.85][k-4]):sheet({id,m,n:m});
 const b=solve(s).branches[k===1?1:0],p=points(s,b.at(0));
 const len=k===3?36:25;
 const coord=(i,j)=>{
    const a=p[j*(m+1)+i],x=a[0]-(p[0][0]+p.at(-1)[0])*.5,y=a[1]-(p[0][1]+p.at(-1)[1])*.5;
    return [105+len*x,138-len*y];
 };
 const g=b.at((k===0||k===3)?-.27:.27),rows=[];
 for(let i=0;i<=m;i++)for(let j=0;j<=m;j++)for(let v of [0,1]){
    if(v&&j===m||!v&&i===m)continue;
    const a=v?i:j;
    let sign=0;
    if(a!==0&&a!==m){
       const slot=actual(s,i,j,!!v);
       sign=Math.sign(g.q[slot.t])*slot.sign;
    }
    rows.push([coord(i,j),coord(i+1-v,j+v),sign]);
 }
 return {rows,corner:coord(4,4),opp:coord(Math.min(m,5),Math.min(m,5))};
});
process.stdout.write(JSON.stringify(arr));"""
samples=json.loads(subprocess.check_output(['node','-e',src],cwd=root).decode('utf8'))
smark=[]
total=0
for i,page in enumerate(r.pages):
    p=i+1
    t=page.extract_text()
    assert '纸脊换向' in t and '20 mm' in t and '印刷面朝上' in t
    path=top/f'disk254-{p}.ppm'
    with path.open('rb') as f:
        assert f.readline().strip()==b'P6'
        w,h=map(int,f.readline().split())
        assert 2100<=w<=2101 and 2970<=h<=2971
        assert int(f.readline())==255
        data=f.read()
    def pixel(x,y):
        k=(y*w+x)*3
        return data[k],data[k+1],data[k+2]
    def dark(x,y):return max(pixel(x,y))<120
    def nearx(x,y):
        a=[i for i in range(x-5,x+6) if sum(dark(i,j) for j in range(y-8,y+9))>14]
        return mean(a)
    def neary(x,y):
        a=[i for i in range(y-5,y+6) if sum(dark(j,i) for j in range(x-8,x+9))>14]
        return mean(a)
    width=(nearx(1950,2865)-nearx(1750,2865))/10
    assert abs(width-20)<=.1
    smark.append(width)
    cfg=samples[i]
    assert len(cfg['rows'])==(40 if p==4 else 84)
    good=[]
    gap=[]
    lengths=[]
    for a,b,sign in cfg['rows']:
        dx=(b[0]-a[0])*10
        dy=(b[1]-a[1])*10
        d=math.hypot(dx,dy)
        active=[]
        missed=[]
        for step in range(4,math.floor(d)-4):
            x=int(a[0]*10+dx*step/d)
            y=int(a[1]*10+dy*step/d)
            if sign>0 and any(abs(step%31.5-v)<2.3 for v in (0,20,31.5)):
                continue
            def ok(j,k):
                r,g,b=pixel(j,k)
                if sign==0:
                    return max(r,g,b)<125 and abs(r-b)<40
                return r-b>55 if sign>0 else b-r>51
            mark=any(ok(j,k) for j in range(x-1,x+2) for k in range(y-1,y+2))
            if sign>0 and step%31.5>20:
                missed.append(not mark)
            else:
                active.append(mark)
        assert mean(active)>.989,(p,a,b,sign,len(active),mean(active))
        if sign>0:
            assert missed and mean(missed)>.94,(p,a,b,missed)
            gap.extend(missed)
        lengths.append(d/10)
        good.extend(active)
    if p>=5:
        x,y=[int(5*(a+b)) for a,b in zip(cfg['corner'],cfg['opp'])]
        assert dark(x,y)
        if p==5: fixed=x,y
        assert fixed==(x,y)
    print('纸样',p,'标尺',width,'缝和边',len(lengths),'最短线段',round(min(lengths),3),'标线、空白符合率',round(mean(good),5),round(mean(gap),5))
    total+=len(good)+len(gap)
print('合计',total,'次线型取样，7 张 A4、固定格、20 mm 标尺、边界和逐条折线的山谷方向均通过。')
temp.cleanup()
