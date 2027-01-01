/* global Swatch, FiberStudio, FiberDynamics */
(function(root){
'use strict'
let renderer
const S=Swatch,paper='#f6f3ec',ink='#223e38',soft='#736958',accent='#a7442a'
const sans='"Microsoft YaHei UI","PingFang SC",sans-serif'
const serif='"Songti SC","STSong","SimSun",serif'
function render(q){
  const W=2100,H=2020
  const img=document.createElement('canvas'),pen=img.getContext('2d')
  img.width=W;img.height=H
  function rectangle(x,y,w,h,color){
    pen.fillStyle=color;pen.fillRect(x,y,w,h)
  }
  function line(x,y,x1,y1,color='#cac4b7',width=2){
    pen.strokeStyle=color;pen.lineWidth=width
    pen.beginPath();pen.moveTo(x,y);pen.lineTo(x1,y1);pen.stroke()
  }
  function type(str,x,y,pt,color=ink,face=sans,align='left',bold=400,maxWidth=1850){
    pen.textBaseline='middle';pen.textAlign=align;pen.fillStyle=color
    pen.font=bold+' '+pt+'px '+face
    pen.fillText(str,x,y,maxWidth)
  }
  rectangle(0,0,W,H,paper)
  const tone=S.dyes[q.dye][1]
  type('线的走法',96,85,40,ink,serif,'left',700)
  type('小样织图',329,87,30,accent)
  type(S.label(q),1050,86,62,ink,serif,'center',700)
  type(q.cols+' 针  ×  '+q.rows+' 行     '+S.dyes[q.dye][0],1940,87,32,soft,sans,'right')
  pen.beginPath();pen.arc(1980,87,19,0,Math.PI*2);pen.fillStyle=tone;pen.fill()
  line(90,151,2010,151)
  if(!renderer)renderer=new FiberStudio(document.createElement('canvas'),1)
  const st=renderer
  st.use('swatch',new FiberDynamics.Simulation(S.make(q)))
  st.fill=.94
  st.resize(905,643,1)
  for(let side=0;side<2;side++){
    st.yaw=side*Math.PI;st.pitch=0;st.setView();st.render(true)
    const x=112+side*958
    pen.drawImage(st.canvas,x,181,905,643)
    type(side?'B  反面':'A  正面',x+452.5,854,28,soft,sans,'center')
  }
  line(1050,235,1050,796,'#d9d3c6',2);line(90,917,2010,917)
  type('正面织图',105,994,43,ink,serif,'left',700)
  type('按手上的顺序织',1044,994,43,ink,serif,'left',700)
  type('从右下角起',949,996,26,soft,sans,'right')
  type('反面行的针法已换算',1996,996,26,soft,sans,'right')
  const size=Math.min(728/q.cols,602/q.rows/.91,94),rh=size*.91
  const x0=528-q.cols*size*.5,y0=1375-q.rows*rh*.5
  rectangle(x0,y0,size*q.cols,rh*q.rows,'#fffdf8')
  for(let j=0;j<q.rows;j++){
    const y=y0+(q.rows-1-j)*rh
    type(String(j+1),x0+(j%2?-40:q.cols*size+40),y+rh*.50,26,j%2?soft:accent,'Georgia','center')
    for(let i=0;i<q.cols;i++){
      const x=x0+size*i
      if(q.cells[j*q.cols+i]==='P'){
        rectangle(x,y,size,rh,tone)
        line(x+size*.27,y+rh*.5,x+size*.73,y+rh*.5,q.dye>=5?ink:'#fffdf8',4)
      }
    }
  }
  for(let i=0;i<=q.cols;i++)line(x0+i*size,y0,x0+i*size,y0+rh*q.rows,'#bcb5a8',1.8)
  for(let j=0;j<=q.rows;j++)line(x0,y0+j*rh,x0+q.cols*size,y0+j*rh,'#bcb5a8',1.8)
  const spacing=Math.min(80,639/q.rows)
  for(let j=0;j<q.rows;j++){
    const {face,arrow,text}=S.pass(q,j),y=1376+(j-(q.rows-1)*.5)*spacing
    line(1040,y-spacing*.5,2008,y-spacing*.5,'#d9d3c6',1.5)
    type(String(j+1).padStart(2,'0'),1045,y,28,face?accent:soft,'Georgia')
    type((face?'正 ':'反 ')+arrow,1118,y,25,face?accent:soft)
    type(text,1235,y,27,ink,sans,'left',500,760)
    if(j===q.rows-1)line(1040,y+spacing*.5,2008,y+spacing*.5,'#d9d3c6',1.5)
  }
  line(90,1753,2010,1753)
  type('空格为正面下针，横线为正面上针。奇数行向左读，偶数行向右读。',103,1816,30,ink)
  type('逐行织法已计入翻片。仅含等宽花样，另行安排起针、收针与边针。未按实物标定尺寸和用线量。',103,1870,28,soft)
  type('图样码',103,1957,26,accent)
  type(S.encode(q),222,1958,27,soft,'Consolas,monospace')
  type('线的走法   /   KNIT',2001,1958,25,soft,'Georgia,'+serif,'right')
  return img
}
root.SwatchExport={render}
})(globalThis)