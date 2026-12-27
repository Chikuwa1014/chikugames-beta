/* 湾岸のPVを描く。`python3 -m http.server 8000` を動かして、still（カットの見本を /tmp/st へ）か render <係の番号> <係の数>（コマを /tmp/fr へ。何人かで分けて同時に動かせる。描けたコマは飛ばす）。
   環境変数：SEED 走りの種（15 は接触なし）、FINE 描く細かさの倍率（1.5）。動画にするのは ffmpeg（24fps、-filter_complex_script dev/pv.filter.txt、曲は /mnt/project-files/music/wangan_sunrise.wav）。 */
const { chromium } = require('playwright'), fs=require('fs');
const [mode,part='0',parts='1']=process.argv.slice(2);const FPS=24,N=24*120;
const W=mode==='still'?960:+process.env.W||1920,H=Math.round(W/2.39/2)*2;
(async()=>{const br=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const pg=await br.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});pg.on('pageerror',e=>console.log('ERR',e.stack));
await pg.addInitScript(()=>{let v;Object.defineProperty(window,'AD',{get(){return v},set(x){v=x;x.stopLoop=true}});let sd=+(new URLSearchParams(location.search).get('seed'))||5;Math.random=()=>(sd=sd*16807%2147483647)/2147483647;});
await pg.goto('http://localhost:8000/akebono-drive/?lang=ja&stage=bay&seed='+(process.env.SEED||15));await pg.waitForFunction(()=>document.querySelector('#start').textContent==='走る',null,{timeout:90000});
const r=await pg.evaluate(()=>{const G=AD.game;let sd=+(new URLSearchParams(location.search).get('seed'));Math.random=()=>(sd=sd*16807%2147483647)/2147483647;AD.begin();AD.audio.stop();
 const L=AD.T.LANES;let lane=0,close=0,ch=0;while(!G.done){const ah=l=>{const a=G.npc.filter(o=>Math.abs(o.d-L[l])<1.5&&o.u>G.u-9).map(o=>o.u-G.u);return a.length?Math.min(...a):999};
  if(G.state==='drive'&&G.t<105&&Math.abs(G.d-L[lane])<.25&&ah(lane)<62&&ah(1-lane)>ah(lane)+14){lane=1-lane;ch++}
  if(G.state==='drive'){const e=L[lane]-G.d,want=Math.max(-1.9,Math.min(1.9,e*1.1));G.lat+=(want-G.lat)*.12;G.lat/=(1-5.5/60);const h=ah(Math.abs(G.d-L[0])<1.75?0:1);if(h<16)G.v=Math.min(G.v,20+h*.3),close++}
  G.step(1/60)}
 AD.playFilm(true);AD.audio.stop();AD.save.busy=true;return{hits:G.hits,near:G.near,ch,close,n:AD.replay.snaps.length,u80:AD.replay.snaps.find(s=>s.t>80).u,shots:AD.replay.SHOTS.map(s=>[s.a,s.b])}});
console.log(JSON.stringify({...r,shots:r.shots.length}));
await pg.evaluate(([w,h,f])=>{AD.exportSize(w*f,h*f)},[W,H,+process.env.FINE||1]);
if(mode==='seed'){await br.close();return}
if(mode==='still'){fs.mkdirSync('/tmp/st',{recursive:true});const L=r.shots.map((s,i)=>[i,s]).filter(([i])=>i%parts==part&&(!process.env.ONLY||process.env.ONLY.split(',').includes(''+i)));
 for(const [i,[a,b]] of L)for(const f of [.12,.85]){const d=await pg.evaluate(([a,b,f])=>{const G=AD.game;G.t=a+.001;AD.frame(.0001);G.t=a+(b-a)*f-2/24;for(let k=0;k<2;k++)AD.frame(1/24);return AD.engine.getRenderingCanvas().toDataURL('image/jpeg',.88)},[a,b,f]);fs.writeFileSync(`/tmp/st/${String(i).padStart(2,0)}_${f}.jpg`,Buffer.from(d.split(',')[1],'base64'))}
}else{fs.mkdirSync('/tmp/fr',{recursive:true});const cuts=r.shots.map(s=>Math.ceil(s[0]*24-1e-6));
 // 24コマずつの組に分け、早い係から取る。カットの頭から数コマ助走して、ぶれと場所をそろえる
 for(let g=+part;g<N/24;g+=+parts){const from=g*24;let need=false;for(let i=from;i<from+24;i++)if(i/24<118.6&&!fs.existsSync(`/tmp/fr/${String(i).padStart(5,0)}.jpg`))need=true;if(!need)continue;const have=i=>fs.existsSync(`/tmp/fr/${String(i).padStart(5,0)}.jpg`);
  await pg.evaluate(([f])=>{const G=AD.game,s=AD.replay.SHOTS.find(x=>f/24<x.b)||AD.replay.SHOTS.at(-1);AD.replay.shot=null;const rs=AD.scene.render;AD.scene.render=()=>{};G.t=Math.max(s.a+.0005,0);AD.frame(.0001);const w=Math.max(s.a+.001,(f-3)/24);G.t=w;AD.frame(.0001);AD.scene.render=rs;if(f/24>s.a+1/24){G.t=(f-2)/24;AD.frame(1/24)}},[from]);
  for(let i=from;i<from+24&&i/24<118.6;i++){const p=`/tmp/fr/${String(i).padStart(5,0)}.jpg`;const keep=have(i);const d=await pg.evaluate(t=>{const G=AD.game;G.t=t-1/24;AD.frame(1/24);const c=window.PC||(window.PC=Object.assign(document.createElement('canvas'),{width:1920,height:1080}));AD.save.compose(c.getContext('2d',{alpha:false}),AD.engine.getRenderingCanvas(),1920,1080,t);return c.toDataURL('image/jpeg',.95)},i/24);if(!keep){fs.writeFileSync(p+'.t',Buffer.from(d.split(',')[1],'base64'));fs.renameSync(p+'.t',p)}}
 }}
await br.close()})()
