"""第 37 轮。A4 纸环裁片和观察记录。单位为毫米，页面坐标从左上角起。"""
import os
from pathlib import Path
import math
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.units import mm

W,H=A4
FONTS=Path(os.environ.get('FOLD_FONTS','C:/Windows/Fonts'))
for key,file in [('song','simsun.ttc'),('hei','msyh.ttc'),('bold','msyhbd.ttc'),('number','consola.ttf')]:
    pdfmetrics.registerFont(TTFont(key,str(FONTS/file),subfontIndex=0))
c=canvas.Canvas('同心-六圈纸样.pdf',pagesize=A4,pageCompression=1,invariant=1,lang='zh-CN')
c.setTitle('同心  /  六道圆痕与四种手法')
c.setAuthor('折叠研究')
c.setSubject('第 37 轮 · A4 原尺寸裁片与观测记录')
navy='#192F40'
brown='#94374F'
green='#156366'
dim='#465D69'
rule='#B7C6C9'
cut='#182D35'
score='#A13F4E'
gray='#E5EDF1'
white='#FFFFFF'
P=lambda y:H-y*mm


def words(x,y,t,sz=10,face='hei',color=navy,align='left',mx=190):
    w=pdfmetrics.stringWidth(t,face,sz)/mm
    a=x if align=='left' else x-w if align=='right' else x-w/2
    if w>mx+.2 or a<8. or a+w>202. or y>289. or y<8.:
        raise ValueError((x,y,t,w,a,mx))
    c.setFillColor(HexColor(color))
    c.setFont(face,sz)
    c.drawString(a*mm,P(y),t)


def line(x,y,u,v,col=rule,w=.2,dash=()):
    c.saveState()
    c.setStrokeColor(HexColor(col))
    c.setLineWidth(w*mm)
    c.setLineCap(0)
    if dash:c.setDash([d*mm for d in dash])
    c.line(x*mm,P(y),u*mm,P(v))
    c.restoreState()


def fill(x,y,w,h,col):
    c.setFillColor(HexColor(col))
    c.rect(x*mm,P(y+h),w*mm,h*mm,stroke=0,fill=1)


def pos(x,y,r,a):
    a=math.radians(a)
    return (x+r*math.cos(a),y-r*math.sin(a))


def arc(x,y,r,a=0,b=360,col=cut,w=.16,dashed=False):
    n=math.ceil(abs(b-a)/10.)
    angle=math.radians(a)
    step=math.radians(b-a)/n
    k=4.*math.tan(step/4.)/3.
    c.saveState()
    c.setStrokeColor(HexColor(col))
    c.setLineWidth(w*mm)
    c.setLineCap(0)
    if dashed==1:c.setDash([1.5*mm,.95*mm])
    if dashed==2:c.setDash([3.5*mm,.78*mm,.47*mm,.78*mm])
    p=c.beginPath()
    p.moveTo((x+r*math.cos(angle))*mm,P(y-r*math.sin(angle)))
    for i in range(n):
        u=angle+step*i
        v=u+step
        p.curveTo((x+r*(math.cos(u)-k*math.sin(u)))*mm,P(y-r*(math.sin(u)+k*math.cos(u))),
                  (x+r*(math.cos(v)+k*math.sin(v)))*mm,P(y-r*(math.sin(v)-k*math.cos(v))),
                  (x+r*math.cos(v))*mm,P(y-r*math.sin(v)))
    if abs(abs(b-a)-360)<1.e-6:p.close()
    c.drawPath(p,stroke=1,fill=0)
    c.restoreState()


def disk(x,y,r,color):
    c.setFillColor(HexColor(color))
    c.circle(x*mm,P(y),r*mm,stroke=0,fill=1)


def photo(name,x,y,w,h):
    c.drawImage(name+'.jpg',x*mm,P(y+h),w*mm,h*mm,preserveAspectRatio=True,anchor='c')


def start(idx,section,title,sub):
    c.setPageSize(A4)
    c.bookmarkPage('p%d'%idx)
    c.addOutlineEntry(title,'p%d'%idx)
    words(15,15,'折 叠 研 究    /    37     ·     同 心',9,'bold',brown)
    words(195,15,section+'     /     '+str(idx).zfill(2),9,'hei',dim,'right')
    line(15,20,195,20)
    words(15,34,title,24,'song',navy)
    words(15,43,sub,10,'hei',dim,mx=180)


def end(idx,unit=True):
    line(15,273,195,273)
    words(15,282,'同心    /    A4 原尺寸    ·    单面打印' if unit else '同心    /    曲线折纸观察',8.5,'hei',dim)
    words(195,282,f'{idx:02d}  /  10',9,'number',dim,'right')
    c.showPage()


def cal(x,y):
    line(x,y,x+50,y,cut,.22)
    for i in range(51):
        line(x+i,y,x+i,y-(3.7 if i%10==0 else 2.4 if i%5==0 else 1.4),cut,.15)
    words(x+25,y+5.6,'50 mm',9,'number',navy,'center')


def note(x,y,title,body,width=172):
    words(x,y,title,11,'bold',green)
    for j,t in enumerate(body):words(x,y+7+6*j,t,9.6,'hei',dim,mx=width)


def guide():
    start(1,'试折手册','同心   /   六道圆痕','先压哪一圈，已经折过的地方要不要扶住？用四张相同的纸，分别试一遍。')
    photo('plateHero',15,51,180,85.1)
    words(15,143,'模拟薄片   /   同时折六圈，机位参照 Dias 等人论文图 4a。实物张开程度会随纸而变。',8.8,'hei',dim)
    words(15,159,'四张主纸样，只有动手的次序不同。',15.4,'song')
    line(15,167,195,167,rule,.22)
    for j,(num,name,remark) in enumerate([
      ('02','认折向','看山、谷怎样相间。一圈只压出轻痕，慢慢分几遍加深。'),
      ('03 - 06','做四张','内向外、外向内各做一次。再试试每折好一圈就松手。'),
      ('07','换纸带宽度','可选。保持内孔和外径，只把纸分成宽窄不同的带。'),
      ('08 - 09','复看动作','沿半径看折角，沿外边找高点。比较不同拍摄角度。'),
      ('10','记下试验','没有做到的动作也值得记录。试着指出哪一处没按预期走。')]):
        y=178.+12.3*j
        words(15,y,num,9.7,'number',brown)
        words(40,y,name,10.1,'bold')
        words(79,y,remark,9.25,'hei',dim,mx=116)
    line(15,236,195,236)
    note(15,246,'打印前',[
     '只印纸样可选第 3 到 6 页，单面 A4，实际大小或 100%，关闭缩放。量过横竖两条校尺再裁。',
     '纸样采用模型的比例，尺寸由本册选定。没有经过实物试折。建议先用普通薄纸，别拿金属片照做。'])
    end(1)


def key(x,y,k):
    if k==0:line(x,y,x+16,y,cut,.22)
    elif k==1:line(x,y,x+16,y,score,.23,(1.5,.95))
    else:line(x,y,x+16,y,green,.23,(3.5,.78,.47,.78))


def zigzag(x,y,width,height):
    for j in range(7):
        a=x+width*j/7.
        b=x+width*(j+1)/7.
        p=y+height*(j%2)
        q=y+height*((j+1)%2)
        line(a,p,b,q,navy,.58)
    for j in range(1,7):
        a=x+width*j/7.
        b=y+height*(j%2)
        ink=score if j%2 else green
        disk(a,b,1.38,white)
        disk(a,b,1.11,ink)
        words(a,b+(7.4 if j%2 else -4.8),str(j),10,'number',ink,'center')


def process():
    start(2,'压痕顺序','从孔边数，山谷相间','纸样上的编号永远从内往外数。先折哪一道都沿用相同的编号和折向。')
    for i,tx in enumerate(['实线裁开','短虚线  /  谷折','点划线  /  山折']):
        key(15+61*i,55,i)
        words(35+61*i,56.5,tx,9.2,'hei',[navy,brown,green][i])
    fill(15,65,180,47,gray)
    words(20,73,'印刷面向上     /     从侧面看一条半径',9,'hei',dim)
    words(24,92,'孔边',9,'hei',dim)
    words(186,92,'外边',9,'hei',dim,'right')
    zigzag(42,84,126,10)
    words(105,108,'奇数圈向下凹，偶数圈向上隆起。图为折向示意，实际纸带本身也会弯。',8.7,'hei',dim,'center')
    photo('startIn',15,119,88,57.6)
    photo('startOut',107,119,88,57.6)
    words(15,184,'内先    /    正在压第三道',9.5,'bold',green)
    words(107,184,'外先    /    正在压第四道',9.5,'bold',green)
    words(15,192,'上图是数值演示。亮线代表此时正在施力的一圈，其他圈也会跟着动。',9,'hei',dim)
    rows=[
      ('先', '摊平', '从中心留白处进入，剪掉孔内部分。裁好外圈，保留七条相连的纸带。'),
      ('再', '轻轻起折', '沿虚线分短段轻弯，走一遍整圈再加深。可翻到背面，留意原来的山谷方向。'),
      ('后', '让它起伏', '沿周向轮换用力，另一只手托住纸。若开始开裂或压出多余的直折痕，就停下记录。')]
    for j,(num,label,txt) in enumerate(rows):
        y=207+j*21
        words(15,y,num,10,'bold',brown)
        words(28,y,label,10,'bold')
        words(28,y+7.6,txt,9.4,'hei',dim,mx=166)
    end(2,False)


def circle_card(idx,letter,title,intro,order,ruletext,blank=False):
    start(idx,'原尺寸纸样',letter+'   /   '+title,intro)
    x,y=105.,139.
    rr=[42+6*j for j in range(8)] if not blank else [42,49.8,55.26,60.72,66.18,71.64,77.1,84]
    for j,r in enumerate(rr):
        if j==0 or j==7:arc(x,y,r,col=cut,w=.17)
        else:arc(x,y,r,col=score if j%2 else green,w=.16,dashed=1 if j%2 else 2)
    # 全部题签、刻度在裁掉的中心圆内。只让折线留在纸样上。
    words(x,111,'裁掉内孔',8.7,'hei',dim,'center')
    words(x,124,letter,26,'number',brown,'center')
    words(x,132,'孔径 84 mm     外径 168 mm',8.3,'hei',navy,'center')
    line(103,139,107,139,dim,.16)
    line(105,137,105,141,dim,.16)
    cal(80,151)
    line(135,114,135,164,cut,.18)
    for y0 in [114,139,164]:line(133,y0,137,y0,cut,.16)
    words(x,165,'横竖各 50 mm',8.5,'hei',green,'center')
    words(x,172,'A4     /     实际大小',8.4,'hei',dim,'center')
    for j,txt in enumerate(['裁开','奇数圈  /  谷折','偶数圈  /  山折']):
        key(15+j*59,233,j)
        words(35+59*j,234.3,txt,8.85,'hei',[navy,brown,green][j])
    line(15,241,195,241)
    words(15,250,'次序',10,'bold',green)
    words(38,250,order,10.2,'hei',navy)
    words(15,259,'手法',10,'bold',green)
    words(38,259,ruletext,9.15,'hei',dim,mx=157)
    words(15,266,'带宽',9,'bold',green)
    words(38,266,'七条均为 6 mm。' if not blank else '最内带 7.8 mm，中间五带各 5.46 mm，最外带 6.9 mm。只改变分带位置。',8.8,'hei',dim)
    end(idx)


def templates():
    for j,(letter,inside,hold) in enumerate([('A',True,True),('B',False,True),('C',True,False),('D',False,False)]):
        title=('从内往外' if inside else '从外往内')+('，轻扶前一圈' if hold else '，逐圈松手')
        first='从孔边最近的第一道谷折起。' if inside else '从最靠外的第六道山折起。'
        order='1    →    2    →    3    →    4    →    5    →    6' if inside else '6    →    5    →    4    →    3    →    2    →    1'
        text='移动手指时尽量保住已折的形状。最后一圈完成后，松开两手。' if hold else '每圈走完一周先放开，容许刚折过的圈回弹，再移动到下一圈。'
        circle_card(3+j,letter,title,first+'与其他三张用相同纸张。第一次试折先不追求折到大角度。',order,text)
    circle_card(7,'E','换成两边宽一点的纸带','和 A 对照。起点与动作相同，观察第一道、最后一道附近的宽带怎样改变。','1    →    2    →    3    →    4    →    5    →    6','仿照 A，尽量保持已折的形状。这组宽度只用来探索，不代表照片实物的尺寸。',True)


def measure():
    start(8,'看一条半径','纸上有折痕，带内也在弯','选外圈一个位置，拍照前用铅笔做小记号。近处拍侧面，远一点再拍整张。')
    photo('outline',15,51,89,71.4)
    words(111,60,'侧面怎样读',12,'bold',green)
    phrases=['白线跟着同一条纸上的半径。','下方只把这些点投到过两端的竖直面。','两条纸带的明暗，可以提示折痕的位置。','若投影里看不清两侧角度，就写“遮挡”。','折角指两侧方向改变了多少。','摊平记作 0°，直角记作 90°。']
    for i,row in enumerate(phrases):words(111,71+8.2*i,row,9.2,'hei',dim,mx=83.)
    line(15,132,195,132)
    note(15,143,'把下面的角度当作侧视图的参照',[
      '以灰色虚线为原来方向，青色实线指向折过的一边。量小段的方向，别拿整条纸带的斜度作数。',
      '相机的光轴尽量顺着折痕的局部切向。视角斜了会缩短一边，记录时写明是照片估计。'])
    for j,a in enumerate([15,30,45,60,75,90]):
        x=43+60*(j%3)
        y=193+47*(j//3)
        line(x-21,y,x,y,navy,.54)
        line(x,y,x+22,y,dim,.22,(1.45,.88))
        line(x,y,*pos(x,y,22,a),green,.54)
        arc(x,y,10,0.,a,col=brown,w=.22)
        disk(x,y,.65,navy)
        words(x,y+9,str(a)+'°',12,'hei',brown,'center')
    words(15,265,'手工测到的是一小段的近似角度。网页里的第六道折角取整圈均值。请分栏记录。',9,'hei',dim)
    end(8,False)


def observe():
    start(9,'沿外缘看','小峰是消失了，还是被前面挡住了？','在小峰旁做个很轻的标记。保持手的动作近似不变，换个角度，再看一次。')
    photo('front3',15,51,88,65.7)
    photo('front2',107,51,88,65.7)
    words(15,124,'模型 t = 4.53     /     还有三处高点',9.2,'bold',green)
    words(107,124,'模型 t = 4.68     /     余下两处高点',9.2,'bold',green)
    note(15,137,'上方曲线从哪里来',[
       '把外边沿原纸的方位摊开，量它离最佳拟合平面的高度。二波与三波表示一周重复两次和三次的成分。',
       '左图二波已略强，第三处峰还在。处理的是网格数据，图中的 t 没有换算成秒。'])
    line(15,160,195,160)
    note(15,172,'手里的纸要怎样比较',[
       '先看正上方，再把视角降到纸边。最好连续拍下动作，把手移开时、转动纸片时和落桌时分开记。',
       '每次找同一处标记。一次投影只能说明那一面看见了几个峰，不确定的位置可以画虚线。'])
    note(15,200,'在哪儿松手',[
       'A 和 B 尽量保住已折的形状。C 和 D 各自放开一圈再换到下一圈。纸打开得太多时也记录下来。',
       '手指只能扶住局部。模型里整圈都有连续的转动弹簧，两者的力、时间与支撑方式不同。'])
    line(15,222,195,222)
    words(15,233,'继续读',11,'bold',brown)
    words(15,242,'原始照片   /   Dias 等，Geometric Mechanics of Curved Crease Origami，图 4a。',9,'hei',dim)
    words(15,250,'https://arxiv.org/pdf/1206.0461#page=4',9,'number',green)
    c.linkURL('https://arxiv.org/pdf/1206.0461#page=4',(15*mm,P(252),106*mm,P(245)),relative=0,thickness=0)
    words(15,261,'其余图为本研究的三维模拟。手工步骤借鉴 Joyce Aysta 与 Henry de Valence 的公开记录。',8.8,'hei',dim)
    end(9,False)


def log():
    start(10,'实验记录','把第一次起伏和最后留下的形状分开记','同一种纸尽量从同一批次裁取，记录纸纹与厚度。如果已经折过，写下重复次数。')
    def row(x,y,label,to):
        words(x,y,label,9.5,'hei',dim)
        w=pdfmetrics.stringWidth(label,'hei',9.5)/mm
        line(x+w+3,y+.6,to,y+.6)
    for j,(a,b) in enumerate([('日期与试折人','纸名与厚度'),('纸纹与印刷面','手的支撑位置'),('横尺实长','竖尺实长')]):
        row(15,56+11*j,a,101);row(109,56+11*j,b,195)
    words(15,92,'第一轮     /     从同一处看外边',11.2,'bold',green)
    cols=[15,34,61,88,116,146,173,195]
    fill(15,98,180,12,gray)
    for a,b,t in zip(cols,cols[1:],['编号','初起位置','按住峰数','松后峰数','第六道估角','测量时刻','照片号']):
        words(.5*(a+b),105.5,t,8.85,'hei',navy,'center')
    for j,t in enumerate('ABCDE'):
        words(24.5,119+j*14,t,10,'number',brown,'center')
    for x in cols:line(x,98,x,180)
    for y in [98,110,124,138,152,166,180]:line(15,y,195,y)
    words(15,187,'时刻以手完全离开为零，单位为秒。记下角度估计的位置与朝向。看不清时填问号。',8.65,'hei',dim)
    for j,(a,b) in enumerate([('最先回弹的是哪一道','哪一次与预想不同'),('没有扶住的位置','纸上何处有余折或开裂')]):
        row(15,199+11*j,a,101);row(109,199+11*j,b,195)
    words(15,223,'画一条经过小峰的侧视线',10.6,'bold',green)
    words(195,223,'标注编号、视线与松手时间。',8.9,'hei',dim,'right')
    for y in (230,266):line(15,y,195,y)
    for x in (15,195):line(x,230,x,266)
    end(10,False)


guide()
process()
templates()
measure()
observe()
log()
c.save()
print(Path(c._filename).resolve())
