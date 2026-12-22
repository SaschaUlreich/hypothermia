// Records the tutorial clips (tut/*.mp4) from the running game.
// Usage: npx http-server -p 8123 -s -c-1 .   then   node tools/tutclips.js [id ...]
// Needs playwright, Chrome at /usr/bin/google-chrome (or CHROME env) and ffmpeg.
const {chromium}=require('playwright');const fs=require('fs');const {execSync}=require('child_process');
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const URL=process.env.TUT_URL||'http://localhost:8123/index.html',OUT='tut',TMP='/tmp/tutcap';
const CW=200,CH=112; // Ausschnitt in Spielpixeln, aufgenommen bei 2x
// Jede Szene: setup laeuft im Spiel, acts sind Tasten zu Zeitpunkten (ms), dur in ms, follow = 'p' | 'veh' | 'ui'
const SCENES={
  move:{dur:3200,setup:()=>{p.x=78;},acts:[[0,'down','KeyD'],[1100,'down','Space'],[1250,'up','Space'],[2700,'up','KeyD']]},
  veh:{dur:3200,setup:()=>{veh.fuel=40;p.x=veh.x+4;p.face=1;},acts:[[400,'down','KeyF'],[1100,'up','KeyF']]},
  bench:{dur:3600,follow:'ui',setup:()=>{p.x=veh.x-28;give('metal',4);give('fiber',4);give('wood',6);},acts:[[300,'press','KeyF'],[1500,'press','ArrowDown'],[2400,'press','ArrowDown']]},
  tree:{dur:3400,setup:()=>{p.x=412;p.face=1;give('crowbar',1);setSel(0);},acts:[[300,'press','KeyJ'],[900,'press','KeyJ'],[1500,'press','KeyJ'],[2100,'press','KeyJ'],[2700,'press','KeyJ']]},
  cave:{dur:3200,setup:()=>{p.x=1128;p.face=1;},acts:[[400,'down','KeyS'],[1000,'up','KeyS'],[1300,'down','KeyD'],[2600,'up','KeyD']]},
  climb:{dur:3400,setup:()=>{p.x=1282;p.y=lowY(1282);p.face=1;give('lantern',1,300);setSel(0);},acts:[[300,'down','KeyD'],[500,'down','Space'],[1200,'up','KeyD'],[1200,'down','KeyW'],[3000,'up','KeyW'],[3000,'up','Space']]},
  fight:{dur:3800,setup:()=>{p.x=600;p.face=1;give('crowbar',1);setSel(0);pushEnemy('w',664,GROUND);},acts:[[1300,'press','KeyJ'],[1700,'press','KeyJ'],[2100,'press','KeyJ'],[2700,'press','KeyK']]},
  sleep:{dur:4400,setup:()=>{for(let t=.4;t<.8;t+=.005){T.tod=t;if(nightAmt()>=.6)break;}p.x=900;p.face=1;give('tent',1);give('lantern',1,300);setSel(0);},acts:[[300,'down','KeyF'],[1000,'up','KeyF'],[1300,'press','Digit2'],[1900,'press','KeyF']]},
  cp:{dur:4200,follow:'veh',setup:()=>{veh.fuel=40;veh.fire=true;veh.x=CPS[0].x-150;p.x=veh.x+4;p.face=1;},acts:[[300,'press','KeyC']]},
};
(async()=>{
  const ids=process.argv.slice(2).length?process.argv.slice(2):Object.keys(SCENES);
  const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const pg=await b.newPage({viewport:{width:920,height:520}});pg.on('pageerror',e=>console.log('PAGEERR',e.message));
  await pg.goto(URL);await sl(800);
  for(const id of ids){const sc=SCENES[id];const dir=TMP+'/'+id;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
    await pg.evaluate(()=>{startMode('game',7,true);T.tod=.3;TUT=false;});await sl(400);
    await pg.evaluate(sc.setup);await sl(250);
    await pg.evaluate(([w,h])=>{window.__cc=null;window.__oc=document.createElement('canvas');window.__oc.width=w*2;window.__oc.height=h*2;},[CW,CH]);
    const t0=Date.now(),acts=sc.acts.slice();const frames=[];let n=0;
    while(true){const t=Date.now()-t0;
      while(acts.length&&acts[0][0]<=t){const a=acts.shift();if(a[1]==='press')await pg.keyboard.press(a[2]);else if(a[1]==='down')await pg.keyboard.down(a[2]);else await pg.keyboard.up(a[2]);}
      if(t>sc.dur)break;
      const f=dir+'/f'+String(n).padStart(4,'0')+'.png';
      if(sc.follow==='ui'){const r=await pg.evaluate(()=>{const e=document.getElementById('inv'),q=e.getBoundingClientRect();if(e.hidden||e.children.length<2)return {w:0};const c=e.children[1].getBoundingClientRect();return {x:q.left,y:q.top,w:c.right-q.left,h:q.height};});
        if(r.w>50)await pg.screenshot({path:f,clip:{x:Math.max(0,r.x-6),y:Math.max(0,r.y-6),width:r.w+12,height:r.h+12}});else{await sl(40);continue;}}
      else{const d=await pg.evaluate(([w,h,fo])=>{const sx=cv.width/W,tx=(fo==='veh'?veh.x+44:p.x)-camX,ty=(fo==='veh'?GROUND-20:p.y-10)-camY;
          if(!window.__cc)window.__cc={x:tx,y:ty};const c=window.__cc;c.x+=(tx-c.x)*.18;c.y+=(ty-c.y)*.18;
          const x0=Math.round(Math.max(0,Math.min(W-w,c.x-w/2))*sx),y0=Math.round(Math.max(0,Math.min(H-h,c.y-h/2))*sx);
          const g=window.__oc.getContext('2d');g.imageSmoothingEnabled=false;g.clearRect(0,0,w*2,h*2);g.drawImage(cv,x0,y0,w*sx,h*sx,0,0,w*2,h*2);return window.__oc.toDataURL('image/png');},[CW,CH,sc.follow||'p']);
        fs.writeFileSync(f,Buffer.from(d.slice(22),'base64'));}
      frames.push([f,Date.now()-t0]);n++;}
    for(const k of ['KeyD','KeyS','KeyW','Space','KeyF'])await pg.keyboard.up(k);
    // Liste mit echten Abstaenden, dann 20 fps konstant
    let lst='';for(let i=0;i<frames.length;i++){const d=((i+1<frames.length?frames[i+1][1]:frames[i][1]+50)-frames[i][1])/1000;lst+="file '"+frames[i][0]+"'\nduration "+d.toFixed(3)+"\n";}
    fs.writeFileSync(dir+'/list.txt',lst);
    execSync(`ffmpeg -y -loglevel error -f concat -safe 0 -i ${dir}/list.txt -vf "fps=20,scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -pix_fmt yuv420p -crf 17 -preset slow -movflags +faststart ${OUT}/${id}.mp4`);
    console.log(id,frames.length,'frames',fs.statSync(OUT+'/'+id+'.mp4').size,'bytes');}
  await b.close();
})();
