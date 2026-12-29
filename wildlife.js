// 大屏独立的花园动画，所有坐标均为 world 画布的逻辑像素。
window.WeddingWildlife = (() => {
  'use strict';
  const random = (a, b) => a + Math.random() * (b - a);
  const direction = () => Math.random() < .5 ? -1 : 1;
  const ramp = x => Math.min(1, Math.max(0, x));
  const {sin, cos, round} = Math;
  const ink = {
    k:'#534039', y:'#ffd478', w:'#fffdf5', l:'#ffc344', d:'#54596b', b:'#b3c9dd', h:'#e0f1ff',
    n:'#3f3741', s:'#636473', a:'#a5a8b1', e:'#e6e1e2', r:'#eb7d8d', p:'#ffbdba',
    q:'#1c151c',
    t:'#4fd4cb', j:'#b5fff0', c:'#ff7365', f:'#ffc4ac'
  };

  // 小图块只绘制一次。逐帧组合翅膀、四肢和表情，整数位移保持像素边缘清晰。
  function tile(...rows){
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(...rows.map(row=>row.length));
    canvas.height=rows.length;
    const g=canvas.getContext('2d');
    rows.forEach((row,y)=>{
      for(let x=0;x<row.length;x++)if(row[x]!=='.'){
        g.fillStyle=ink[row[x]];g.fillRect(x,y,1,1);
      }
    });
    return (ctx,x,y)=>ctx.drawImage(canvas,x,y);
  }

  const wings=['tj','cf','ly'].map(([edge,light])=>{
    const wing = (...rows)=>tile(...rows.map(s=>s.replaceAll('1',edge).replaceAll('2',light)));
    return [
      wing('.dd.....dd.', 'dw1d.d.d1wd', 'd221dkd122d', '.d11dkd11d.', '..d2dkd2d..', '.d11d.d11d.', '..dd...dd..'),
      wing('..dd...dd..','..dwd.dwd..','..d1dkd1d..','...d1k1d...','...d2k2d...','...d1d1d...','....d.d....'),
      wing('....d.d....','....dwd....','....d1d....','....d2d....','....d1d....','.....d.....')
    ];
  });
  function butterfly(ctx,x,y,t,hue=2,alpha=1){
    const flap=cos(t*21+.55*sin(t*6));
    ctx.save();ctx.globalAlpha*=ramp(alpha);
    wings[hue][flap>.12?0:flap<-.65?2:1](ctx,round(x)-5,round(y+flap)-3);
    ctx.restore();
  }

  // 每只蝴蝶独立在花簇间绕飞、悬停，错开时间从花叶后消失。
  const butterflies=[-1,1].map((side,i)=>({side,start:-2-i,duration:10+i*3,phase:random(0,6),hue:i}));
  function meadow(ctx,width,height,time,scale,crowd){
    for(const a of butterflies){
      const age=time-a.start;
      if(age<0)continue;
      if(age>a.duration){
        a.start=time+random(2,7);a.duration=random(8,16);
        a.hue=(a.hue+1)%3;a.phase=random(0,6);
        continue;
      }
      const x=width*(.5+a.side*(.115+.037*cos(age*.81+a.phase))*scale)+3*cos(age*3);
      const y=height*(.69+.16*sin(age*.45+a.phase))+4*cos(age*2+a.phase);
      const alpha=ramp(Math.min(age,a.duration-age)*2)*(crowd>80 ? .86 : 1);
      butterfly(ctx,x,y,time+a.phase,a.hue,alpha);
    }
  }

  const dove=tile(
    '...........ddddd..',
    '..........dwwwwwd.',
    'ddd......dwwwwdwd.',
    'dwwddddddwwwwwwwll',
    '.dhhhwwwwwwwwhhd..',
    '.dhwwwwwwwwhhbd...',
    'dhhbddbhhhbbbd....',
    'ddd...ddddddd.....'
  );
  const rearWing=tile(
    'dddd....',
    '.dbhdd..',
    '..dbhhdd',
    '...dbhhb',
    '....dbhb',
    '.....dbb'
  );
  const flight=[
    tile('dd........','dwd.......','dhwdd.....','.dhwwdd...','..dhwwwdd.','..dhwwwwwd','...dbhhwww','....dbbhhh','.....dbbhh'),
    tile('ddddd......','dwwwwddd...','.dhwwwwwdd.','..dwhhwwwwd','...dbbhhwww','.....ddbhhh'),
    tile('....ddddddd','ddddhhwwwwd','dhhhhhhhwww','.ddddbbbhhh','.....dddd..'),
    tile('.....hhwwwd','....dhhhwbd','...dhhhhbd.','..dhhhbbd..','.dhbbbdd...','.dddd......'),
    tile('.....hhwwwd','....dhhhwwd','...dhhhhwb.','...dhhhbbd.','...dhhbbd..','..dhhbbd...','..dhbbd....','..dbbd.....','..ddd......')
  ];
  let flockAt=-.5, length=7.2, east=1, flockSize=2;
  function doves(ctx,width,height,time){
    const age=time-flockAt;
    if(age<0)return;
    if(age>length+1.1){
      flockAt=time+random(11,24); length=random(7,10);
      east=direction();flockSize=Math.random()<.65?2:1;
      return;
    }
    for(let i=0;i<flockSize;i++){
      const t=age-.68*i, p=t/length;
      if(p<=0 || p>=1)continue;
      // 掠过天空中部，两侧给标题与签到二维码留白。
      const x=width*(.5+east*(p-.5)*.68);
      const y=height*(.188-.041*sin(p*Math.PI)) + i*11+2*sin(t*1.6);
      const flap=cos(t*12+i*.8);
      const frame=sin(t*2+i*.52)<-.78 ? 2 : round((1-flap)*2);
      ctx.save();ctx.globalAlpha=ramp(Math.min(p,1-p)*9);
      ctx.translate(round(x),round(y));ctx.scale(east,1);
      if(frame<=1)rearWing(ctx,-5,frame===0?-7:-5);
      dove(ctx,-9,-4);
      flight[frame](ctx,-9,[-9,-6,-3,0,0][frame]);
      ctx.restore();
    }
  }

  // 白底银灰虎斑起司猫的步态与休息帧，脚掌中心为锚点。
  const face=tile(
    '.nn..........nn.',
    '.nan........nan.',
    '.npannnnnnnnarn.',
    '.nrpanansanaprn.',
    '.nppasnsnsnappn.',
    'nseaaaawwaaaaesn',
    'naawwwwwwwwwwaan',
    'nsewwwwwwwwwwesn',
    'naewwwwwwwwwwean',
    'nppwwwwrrwwwwppn',
    'nsewwwwsswwwwesn',
    '.nwwwsswwsswwwn.',
    '..nwewwwwwwwen..',
    '...nnneeeennn...'
  );
  // 两颗小黑豆，眨眼时收成一条短线。
  const eye=tile('qq','qq');
  const wink=tile('qq');
  const body=tile(
    '..nnnnnnnnn....',
    '.naasansannn...',
    'nasnssanssaan..',
    'nsassanaaaewwn.',
    'naansaeaewwwwn.',
    'nsaeaeewwwwwwn.',
    '.naewwwwwwwwwn.',
    '..nneeewwween..',
    '....nnnnnnnn...'
  );
  const tails=[
    tile('nn....','nsn...','nsn...','nan...','nnn...','.nan..','.nsnn.','..nans','...nna','....nn'),
    tile('..nn..','.nssn.','nsnn..','nan...','nnn...','.nan..','.nsnn.','..nann','...nna','....nn'),
    tile('.nn....','nssn...','nsnn...','nan....','.nnn...','..nan..','...nsnn','....nan','.....nn')
  ];
  const foot=tile('nawn.','nawen','nwwwn','nwwwn','.nnn.');
  const backFoot=tile('nsen.','neen.','neeen','.nnn.');

  // 整数像素拼好一帧再缩放。入场和跳跃过程中不会产生半透明拼缝。
  const cat=document.createElement('canvas');
  cat.width=28;cat.height=22;
  const g=cat.getContext('2d');
  g.translate(14,20);
  function kitten(ctx,x,y,dir,step,time,resting,scale=1){
    if(scale<=0)return;
    const lift=resting?0:round(Math.abs(sin(step)));
    const swing=resting?0:round(1.65*cos(step));
    const bob=lift+(resting && sin(time*2.7)>.5?1:0);
    const beat=round(sin(time*4.5))+1;
    g.clearRect(-14,-20,28,22);
    g.fillStyle='#51372744';g.fillRect(-9,-1,18,2);g.fillRect(-6,1,13,1);
    tails[beat](g,-13,-15+(beat===2?1:0)-lift);
    backFoot(g,-8-swing,-5);backFoot(g,3+swing,-5);
    body(g,-9,-10-lift);
    foot(g,-7+swing,-5-(resting?0:round(Math.max(0,sin(step)))));
    foot(g,1-swing,-5-(resting?0:round(Math.max(0,-sin(step)))));
    face(g,-4,-18-bob);
    const blink=(time+.71)%3.83<.13;
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.translate(round(x),round(y));ctx.scale(dir,1);
    ctx.drawImage(cat,-round(14*scale),-round(20*scale),round(28*scale),round(22*scale));
    // 最后画眼睛，避免缩小精灵时漏掉眨眼的一行像素。
    const eyes=blink?wink:eye;
    const eyeY=round((-11-bob)*scale)+(blink?1:0);
    eyes(ctx,-1,eyeY);
    eyes(ctx,round(8*scale)-1,eyeY);
    ctx.restore();
  }


  // 按场地的相对坐标行走。沿花道溜达，偶尔走到喷泉前的草坪，再从路口返回。
  const route=[
    [.536,.566],[.456,.554],[.514,.73],[.458,.90],[.55,.937],[.502,.75],
    [.49,.53],[.491,.478],[.355,.478],[.485,.478],[.55,.56],[.483,.68],
    [.519,.85],[.47,.78],[.515,.55],[.506,.478],[.655,.48],[.52,.478]
  ];
  let leg=0, progress=0, wait=0, stride=0, faceDir=-1;
  function stroll(ctx,width,height,time,delta,scale,crowd){
    const from=route[leg],to=route[(leg+1)%route.length];
    const dx=(to[0]-from[0])*width*scale,dy=(to[1]-from[1])*height;
    const distance=Math.max(1,Math.hypot(dx,dy));
    const dt=Math.min(.1,Math.max(0,delta));
    const resting=wait>0;
    if(resting)wait-=dt;
    else{
      const speed=21*(.86+.14*cos(progress*Math.PI*2));
      const step=Math.min((1-progress)*distance,speed*dt);
      stride+=step*.55;
      progress+=step/distance;
      faceDir=dx>=0?1:-1;
    }
    const x=(.5+(from[0]-.5)*scale)*width+progress*dx;
    const y=from[1]*height+progress*dy;
    // 以原生像素显示小猫，场上宾客缩小时也相应缩小，保持宠物比例。
    const size=crowd>50 ? .75 : 1;
    kitten(ctx,x,y,faceDir,stride,time,resting,size);
    if(resting && wait>0 && leg%3===1){
      const d=faceDir*(21+sin(time*3)*5)*size;
      butterfly(ctx,x+d,y-(20+3*cos(time*4))*size,time,2,ramp(wait*3));
    }
    if(progress>=.99999){
      leg=(leg+1)%route.length;progress=0;
      wait=[7,9,15,17].includes(leg)?0:random(1.25,3.4);
    }
    return {x,y,size};
  }

  function draw(ctx,width,height,time,delta,venueScale=1,crowd=0){
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    doves(ctx,width,height,time);
    meadow(ctx,width,height,time,venueScale,crowd);
    const area=stroll(ctx,width,height,time,delta,venueScale,crowd);
    ctx.restore();
    return area;
  }
  return {draw};
})();
