/* 時間帯の色と、画面を描くシェーダー。色はPVの同じ秒のコマから拾った（sRGB の 0〜255）。
   時間 t は曲の秒。夜（〜40秒）→ 夜明け前（〜66秒）→ 東の空が染まる（〜84秒）→ 日の出（〜107秒）。 */
(function () {
  const AD = window.AD, B = BABYLON;
  /* top/mid/hor＝空（上・中・地平）、cl＝雲の色、fog＝もや、amb＝まわりの明るさ、mist＝低い所の霧、sun＝朝日 */
  const K0 = [
    { t: 0, top: [44, 58, 98], mid: [58, 74, 110], hor: [74, 80, 94], cl: [44, 54, 86], fog: [46, 54, 74], amb: [33, 40, 60], cloud: .25, fd: .00105, mist: .0010, sun: 0, lamp: 1, win: .30, wet: 1 },
    { t: 22, top: [48, 66, 114], mid: [74, 95, 134], hor: [82, 86, 94], cl: [52, 66, 100], fog: [48, 54, 70], amb: [34, 41, 60], cloud: .25, fd: .00095, mist: .0008, sun: 0, lamp: 1, win: .30, wet: 1 },
    { t: 36, top: [56, 68, 116], mid: [84, 92, 134], hor: [100, 94, 108], cl: [58, 66, 102], fog: [58, 58, 76], amb: [42, 45, 64], cloud: .5, fd: .0010, mist: .0010, sun: 0, lamp: .95, win: .24, wet: 1 },
    { t: 47, top: [98, 100, 150], mid: [124, 114, 146], hor: [134, 114, 134], cl: [72, 74, 114], fog: [94, 82, 104], amb: [70, 64, 84], cloud: 1, fd: .0010, mist: .0012, sun: 0, lamp: .7, win: .15, wet: 1 },
    { t: 60, top: [158, 140, 182], mid: [190, 156, 180], hor: [206, 164, 174], cl: [122, 104, 146], fog: [146, 116, 132], amb: [98, 84, 98], cloud: 1, fd: .0011, mist: .0016, sun: 0, lamp: .4, win: .10, wet: .95 },
    { t: 74, top: [206, 176, 186], mid: [222, 186, 180], hor: [226, 186, 166], cl: [178, 146, 158], fog: [200, 162, 156], amb: [122, 102, 106], cloud: .7, fd: .0012, mist: .0022, sun: .15, lamp: .12, win: .06, wet: .9 },
    { t: 85, top: [238, 230, 228], mid: [244, 230, 214], hor: [246, 218, 184], cl: [226, 204, 196], fog: [226, 196, 178], amb: [146, 128, 124], cloud: .4, fd: .0013, mist: .0026, sun: .7, lamp: 0, win: .03, wet: .8 },
    { t: 95, top: [240, 230, 216], mid: [247, 228, 204], hor: [246, 214, 176], cl: [232, 212, 194], fog: [234, 206, 180], amb: [158, 140, 130], cloud: .25, fd: .0014, mist: .0030, sun: 1, lamp: 0, win: .02, wet: .7 },
    { t: 110, top: [246, 222, 196], mid: [249, 218, 184], hor: [248, 210, 174], cl: [238, 208, 182], fog: [240, 212, 186], amb: [170, 150, 134], cloud: .15, fd: .0015, mist: .0032, sun: 1, lamp: 0, win: .015, wet: .62 }
  ];
  const lin = v => Math.pow(v / 255, 2.2);
  const L = AD.look = {}, C3 = ['top', 'mid', 'hor', 'cl', 'fog', 'amb'], F1 = ['cloud', 'fd', 'mist', 'sun', 'lamp', 'win', 'wet'];
  C3.forEach(k => { L[k] = new B.Color3(); });
  AD.LOOK = K0;
  AD.setLook = function (t) {
    const K = AD.stage.look || K0;
    let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++;
    const a = K[i], b = K[i + 1], f = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
    for (const k of C3) L[k].set(...[0, 1, 2].map(j => lin(a[k][j] + (b[k][j] - a[k][j]) * f)));
    for (const k of F1) L[k] = a[k] + (b[k] - a[k]) * f;
    L.sunEl = -.04 + .15 * AD.smooth(...(AD.stage.sun || [76, 98]), t);
  };

  const COMMON = `
precision highp float;
uniform vec3 uTop,uMid,uHor,uCl,uFog,uAmb,uEye,uHeadP,uHeadD;
uniform vec4 uA;   // cloud, fogDensity, mist, sun
uniform vec4 uB;   // lamp, win, wet, sunEl
uniform vec4 uT0,uT1;   // 自分の尾灯の位置（w＝強さ）
uniform vec4 uC;   // clipY, 映り込みの描画中か, 時間, 前照灯
uniform sampler2D uCloudT;
uniform float uSea;   // 1 なら、前と右は海（山を左だけにする）
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 sunDir(){ float a=.02,e=uB.w; return normalize(vec3(sin(a)*cos(e),sin(e),cos(a)*cos(e))); }
float ridge(float a,float s){ return .42+.5*sin(a*3.1+s*2.)*.55+.22*sin(a*7.3+s*5.1)+.10*sin(a*17.+s)+.05*sin(a*41.+s*3.)+.02*sin(a*97.+s); }
vec3 skyBase(vec3 d){
  float e=max(d.y,0.);
  vec3 c=mix(uHor,uMid,smoothstep(0.,.13,e)); c=mix(c,uTop,smoothstep(.10,.42,e));
  float s=max(dot(d,sunDir()),0.);
  c+=vec3(1.,.52,.30)*uA.w*(.26*pow(s,60.)+.12*pow(s,8.));
  return c; }
vec3 sky(vec3 d,float sharp){
  float e=d.y, az=atan(d.x,d.z);
  vec3 c=skyBase(d);
  float cl=texture2D(uCloudT,vec2(az/2.2+.5,clamp(e/.62,0.004,.99))).r*smoothstep(1.1,.85,abs(az));
  c=mix(c,uCl,cl*uA.x*smoothstep(.02,.07,e)*(1.-smoothstep(.35,.6,e)));
  float s=dot(d,sunDir());
  c=mix(c,vec3(1.9,1.55,1.15),uA.w*smoothstep(cos(.0150),cos(.0138),s)*sharp);
  float w=mix(.02,.0012,sharp);
  vec3 dark=uAmb*.55;
  float m1=.022+.052*ridge(az*1.15,1.7), m2=.018+.044*ridge(az*1.7+2.,4.2), m3=.006+.022*ridge(az*2.6+4.,8.3);
  if(uSea>.5){ float k=smoothstep(-.10,-.62,az)*step(-2.6,az); m1=mix(-.03,m1*.62,k); m2=mix(-.03,m2*.5,k); m3=mix(-.03,m3*.4,k); }
  c=mix(c,mix(uFog,skyBase(vec3(d.x,.05,d.z)),.42),smoothstep(w,-w,e-m1)*.92);
  c=mix(c,mix(uFog,dark,.12),smoothstep(w,-w,e-m2)*.9);
  c=mix(c,mix(uFog,dark,.24),smoothstep(w,-w,e-m3)*.9);
  c=mix(c,uFog,smoothstep(.018,-.004,e)*.75);
  return c; }
vec3 fogIt(vec3 c,vec3 p){
  vec3 v=p-uEye; float D=length(v); vec3 d=v/max(D,.01);
  float low=exp(-max(p.y+5.,0.)/11.);
  float f=1.-exp(-D*uA.y-D*uA.z*low);
  float s=max(dot(d,sunDir()),0.);
  vec3 fc=uFog+vec3(1.,.66,.38)*uA.w*.22*pow(s,10.);
  return mix(c,fc,clamp(f,0.,.985)); }
float head(vec3 p,vec3 n){   // 自分の前照灯（すれ違い用。下向き）
  vec3 v=p-uHeadP; float D=length(v); vec3 d=v/max(D,.1);
  float c=dot(d,uHeadD), up=d.y-uHeadD.y;
  return uC.w*(n.y>.8?1.:.35)*smoothstep(.86,.99,c)*smoothstep(.035,-.02,up)*(.25+.75*max(dot(n,-d),0.))*26./(6.+D*D*.022+D*.6); }
`;
  const S = B.Effect.ShadersStore;
  /* ---- 空 ---- */
  S.adSkyVertexShader = `precision highp float; attribute vec3 position; uniform mat4 viewProjection; uniform vec3 uEye; varying vec3 vD;
void main(){ vD=position; vec4 p=viewProjection*vec4(position*60.+uEye,1.); gl_Position=p.xyww; }`;
  S.adSkyFragmentShader = COMMON + `varying vec3 vD; void main(){ gl_FragColor=vec4(sky(normalize(vD),1.),3000.); }`;
  /* ---- 物（車・建物・壁・街灯・木） ---- */
  S.adObjVertexShader = `
precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 acol; attribute vec4 aaux; attribute vec4 tint;
uniform mat4 viewProjection; uniform vec3 uLo,uSz,uEye; uniform float uPack; uniform vec4 uFade,uC,uMin,uLF,uLR; uniform vec2 uPx;   // uMin：灯の中心と種類（1 灯, 2 細い柱）、uPx：1m 先の1画素の幅（画面, 映り込み）、uLF・uLR：車の前と後ろの灯（右がわ）の中心 x,y と半分の大きさ
#include<instancesDeclaration>
varying vec3 vP,vN,vL,vF; varying vec4 vC,vA,vT; varying vec2 vD; varying float vG;
void main(){
  #include<instancesVertex>
  vec3 q=uPack>.5?uLo+position*uSz:position;
  vG=1.;
  // 1画素より小さい灯は、画素の間に落ちて点滅して見える。最低でも約2画素の大きさにして、広げた分だけ暗くする
  if(uMin.w>.5){ vec3 v=(finalWorld*vec4(uMin.xyz,1.)).xyz-uEye; float d=length(v), px=d*(uC.y>.5?uPx.y:uPx.x);
    if(uMin.w<1.5){ vec3 e=q-uMin.xyz, h=abs(e), H=max(h,vec3(px*.6,px,px*.6)); q=uMin.xyz+sign(e)*H; float k=abs(v.y)/max(d,1.); vG=pow((h.x*(h.y+h.z*k))/(H.x*(H.y+H.z*k)),.5); }
    else q+=normal*clamp(px*.55-.06,0.,.30); }
  float kd=floor(aaux.y*255.+.5);
  if(uLF.z>0.&&kd>.5&&kd<2.5){ vec4 L=kd<1.5?uLR:uLF; float px=distance(finalWorld[3].xyz,uEye)*(uC.y>.5?uPx.y:uPx.x)*.75; vec2 k=max(vec2(1.),vec2(px)/L.zw), c=vec2(q.x<0.?-L.x:L.x,L.y);
    q.xy=c+(q.xy-c)*k; if(k.x*k.y>1.) q.z+=q.z<0.?-.06:.06; vG=pow(1./(k.x*k.y),.65); }
  vec4 w=finalWorld*vec4(q,1.); vP=w.xyz; vL=q; vN=mat3(finalWorld)*normal; vF=finalWorld[2].xyz;
  vC=vec4(acol.rgb*acol.rgb,acol.a); vA=aaux; vT=tint; gl_Position=viewProjection*w;
  float D=distance(finalWorld[3].xz,uEye.xz); vD=vec2(smoothstep(uFade.x,uFade.y,D),smoothstep(uFade.z,uFade.w,D)); }`;
  S.adObjFragmentShader = COMMON + `
varying float vG; varying vec3 vP,vN,vL,vF; varying vec4 vC,vA,vT; varying vec2 vD;   // vD：出はじめ・消えおわりの度合い（uFade の距離で、点々にして混ぜる）
uniform float uM;   // 0 コンクリートなど, 1 車, 2 木, 3 建物
uniform vec4 uLR;
uniform vec4 uK;   // x=1 車（vT.a は街灯の当たり方）, y=尾灯の強さ, z=前照灯の強さ, w=1 車内
void main(){
  if(uC.y>.5&&vP.y<uC.x) discard;
  if(vD.x<1.||vD.y>0.){ float n=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(n<1.-vD.x||n>=1.-vD.y) discard; }
  vec3 V=normalize(uEye-vP), N=dot(vN,vN)>1e-5?normalize(vN):vec3(0.,1.,0.); if(dot(N,V)<0.&&uK.x<.5) N=-N;
  float kind=floor(vA.y*255.+.5), gloss=vA.x;
  vec3 al=vC.rgb*mix(vec3(1.),vT.rgb,step(.5,vC.a));
  /* 表面のこまかさ。のっぺりした面が作り物に見えるので、雨だれ・しみ・ざらつきを足す。遠くでは消す（ちらつき防止） */
  float eD=distance(vP,uEye), ao=1.; bool det=uC.y<.5&&uK.w<.5;
  if(det&&uM>1.5&&uM<2.5){
    // 木：葉のすき間を抜いて、三角の板に見えないようにする。幹に近い所と下は暗い
    float nr=smoothstep(150.,60.,eD), leaf=step(vC.r*1.02,vC.g);
    float a=vn(vL.xy*5.2+vL.z*3.1), b=vn(vL.zy*11.+vL.x*7.);
    if(leaf>.5&&a*.55+b*.45<.40*nr) discard;
    // 遠くの軽い形の木も、輪かくをぎざぎざの葉むらにする
    float fr2=smoothstep(140.,190.,eD)*smoothstep(800.,350.,eD), c2=vn(vL.xy*1.5+vL.z*1.1)*.55+vn(vL.zy*3.1+vL.x*2.)*.45;
    if(leaf>.5&&c2<.42*fr2) discard;
    al*=mix(1.,.5+c2,fr2)*mix(1.,.55+.95*b,nr)*(.75+.5*vn(vL.xz*.9+vL.y*.7));
    ao=mix(.45,1.,smoothstep(.2,1.9,length(vL.xz))); }
  else if(det&&uM<1.5&&uM>.5){
    // 車：下まわりの泥はねと、床下の暗がり
    float g=vn(vL.zy*vec2(3.,9.))*.6+vn(vL.xz*7.)*.4, lo=smoothstep(.62,.18,vL.y)*step(kind,.5);
    al=mix(al,vec3(.055,.052,.048),lo*(.25+.55*g)); gloss*=1.-lo*.6; ao=mix(.30,1.,smoothstep(.10,.55,vL.y+max(N.y,0.))); }
  else if(det&&kind<.5){
    vec3 q=uM>2.5?vL:vP; float h=abs(N.z)>abs(N.x)?q.x:q.z, nr=smoothstep(110.,30.,eD), md=smoothstep(420.,160.,eD);
    vec2 w=abs(N.y)>.7?q.xz:vec2(h,q.y);
    float blot=vn(w*vec2(.33,.75))*.6+vn(w*1.7)*.4, run=vn(vec2(h*3.4,q.y*.22+7.))*(1.-abs(N.y)), grain=vn(w*23.);
    al*=1.+md*((blot-.5)*.55-smoothstep(.52,.86,run)*.42)+nr*(grain-.5)*.34;
    if(uM<.5&&gloss<.2&&abs(N.y)<.7){ float j=abs(fract(vP.z/10.)-.5)*10.; al*=mix(1.,.55,smoothstep(.05,.02,5.-j)*md); } }
  float up=.5+.5*N.y;
  vec3 sd=sunDir();
  vec3 lit=uAmb*(.35+.95*up)*1.5+vec3(1.,.62,.36)*uA.w*.55*max(dot(N,sd)*.8+.2,0.);
  float lv=uK.x>.5?vT.a:vA.w*step(1.5,kind)*0.;
  lit+=vec3(1.,.80,.55)*uB.x*lv*(.15+.85*max(N.y,0.));
  lit+=vec3(1.,.93,.80)*head(vP,N);
  if(uK.w>.5) lit=uAmb*1.9*(.55+.75*max(dot(N,normalize(vec3(0.,.55,.8))),0.))+vec3(1.,.62,.36)*uA.w*.10+vec3(1.,.8,.55)*uB.x*lv*.10*(.3+max(N.y,0.));
  lit*=ao;
  if(uM>2.5&&(kind>2.5&&kind<4.5)) al*=.45+1.1*fract(vA.z*17.3+.31);   // 窓ごとに、カーテンや中の暗さがちがう
  vec3 c=al*lit;
  float metal=uK.x>.5?vA.w:0.;
  vec3 R=reflect(-V,N); float fr=pow(1.-max(dot(N,V),0.),4.);
  if(uC.y<.5&&gloss>.25&&uK.w<.5){
    vec3 rs=R.y>0.?skyBase(R):mix(uFog,uAmb,.75)*.5;
    // 車の塗装とガラスには、空だけでなく、両わきの壁と暗い路面が映る（映り込みの境目が、つやに見える）
    if(uK.x>.5){ float wv=(vn(vL.zx*2.3)-.5)*.02; rs=mix(uAmb*.16,uAmb*.42,smoothstep(-.10,-.02,R.y+wv)); rs=mix(rs,skyBase(vec3(R.x,max(R.y,0.),R.z))*1.12,smoothstep(.07,.15,R.y+wv)); }
    float k=gloss*gloss*mix(uK.x>.5?.055:.03,uK.x>.5?.62:.42,fr)*(uK.x>.5?mix(.55,1.,smoothstep(.1,.6,N.y)):1.)+metal*.35;
    c=mix(c,rs*(metal>.5?al*1.4:vec3(1.)),clamp(k,0.,.9));
    // 街灯が車体を流れる光
    if(uK.x>.5) c+=vec3(1.,.82,.58)*uB.x*lv*gloss*pow(max(R.y,0.),14.)*.5;
  }
  // 建物の窓：明かりのない窓にも空が映る
  if(uM>2.5&&det&&kind>2.5&&kind<4.5) c=mix(c,skyBase(vec3(R.x,abs(R.y)+.05,R.z)),.10+.5*fr);
  vec3 em=vec3(0.);
  float rn=fract(vA.z+vT.a*7.31+(uK.x>.5?0.:floor(vP.x*.013)*.37));
  if(kind>.5&&kind<1.5) { em=vec3(1.,.030,.018)*uK.y*vG*step(dot(vF,uEye-vP),0.);
    // 尾灯：電球の所が明るく、まわりは赤いレンズのきざみ
    if(det&&uLR.z>0.){ vec2 b=(abs(vL.xy)-uLR.xy)/uLR.zw; float hot=exp(-dot(b*vec2(1.5,1.1),b*vec2(1.5,1.1))*1.6), nr=smoothstep(45.,14.,eD); vec2 g=abs(fract(vL.xy*vec2(34.,40.))-.5);
      em*=mix(1.,.34+1.15*hot,smoothstep(120.,30.,eD))*mix(1.,.72+.56*smoothstep(.12,.42,max(g.x,g.y)),nr); em+=vec3(.9,.26,.10)*hot*hot*uK.y*.10*step(dot(vF,uEye-vP),0.); } }
  else if(kind<2.5&&kind>1.5) em=vec3(1.,.94,.82)*uK.z*vG*step(0.,dot(vF,uEye-vP));
  else if(kind<3.5&&kind>2.5){ float on=step(rn,uB.y); em=mix(vec3(1.,.66,.32),vec3(.78,.88,1.),step(.72,fract(rn*53.)))*on*(.25+.75*fract(rn*91.))*1.15; }
  else if(kind<4.5&&kind>3.5){ float on=step(rn,uB.y*1.5); em=vec3(.80,.92,1.)*on*(.3+.6*fract(rn*31.))*1.1; }
  else if(kind<5.5&&kind>4.5) em=vec3(1.,.05,.03)*3.*(.5+.5*sin(uC.z*2.1))*step(.04,uB.y);
  else if(kind<6.5&&kind>5.5) em=mix(vec3(1.,.60,.26),vec3(1.,.86,.66),vT.r)*uB.x*5.*vG;
  else if(kind<7.5&&kind>6.5) em=vec3(.72,.86,.80)*.42*smoothstep(.02,.2,uB.y);
  else if(kind>8.5) { float D=distance(vP,uEye); em=al*1.7*uC.w*smoothstep(170.,35.,D)*smoothstep(8.,30.,D); }   // 反射板：前照灯の光を返す
  else if(kind>7.5) em=al*1.1*smoothstep(0.,.5,uB.x+.12);
  if(uC.y>.5&&kind<6.5&&(kind<2.5||kind>5.5)) em*=kind<1.5?2.6:1.5;
  c+=em;
  if(uK.w<.5) c=fogIt(c,vP);
  gl_FragColor=vec4(c,uC.y>.5?1.:(uK.x+uK.w>.5?-eD:eD)); }`;   // 透明度には目からの距離を入れる（動きのぶれに使う。車はマイナス）
  /* ---- 標識（絵） ---- */
  S.adSignVertexShader = `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world,viewProjection; varying vec3 vP; varying vec2 vU;
void main(){ vec4 w=world*vec4(position,1.); vP=w.xyz; vU=uv; gl_Position=viewProjection*w; }`;
  S.adSignFragmentShader = COMMON + `varying vec3 vP; varying vec2 vU; uniform sampler2D uSign;
void main(){ if(uC.y>.5&&vP.y<uC.x) discard; vec2 px=vec2(vU.x,1.-vU.y)*2048.; if(px.y>899.&&px.y<1157.&&px.x<521.&&distance(px,vec2(px.x<260.?128.:392.,1028.))>127.) discard;   // 丸い速度標識
  vec3 a=pow(texture2D(uSign,vU).rgb,vec3(2.2)); vec2 ux=dFdx(vU),uy=dFdy(vU); vec3 T3=dFdx(vP)*uy.y-dFdy(vP)*ux.y, B3=dFdy(vP)*ux.x-dFdx(vP)*uy.x; float dt=ux.x*uy.y-ux.y*uy.x; bool back=dot(cross(T3,B3),uEye-vP)>0.;   // 裏から見たら、字ではなく板の裏
  if(back) a=vec3(.16,.17,.17); vec3 c=a*(uAmb*1.6+vec3(1.,.95,.85)*(.55*uB.x+head(vP,normalize(uEye-vP))*.5)); if(!back&&px.y>1229.&&px.y<1487.&&px.x<1025.) c+=a*2.6;   // 電光の情報板は自分で光る
  gl_FragColor=vec4(fogIt(c,vP),uC.y>.5?1.:distance(vP,uEye)); }`;
  /* ---- 濡れた路面 ---- */
  S.adRoadVertexShader = `precision highp float; attribute vec3 position; attribute vec4 aaux; uniform mat4 viewProjection; varying vec3 vP; varying vec4 vA; varying vec4 vS;
void main(){ vP=position; vA=aaux; gl_Position=viewProjection*vec4(position,1.); vS=gl_Position; }`;
  S.adRoadFragmentShader = COMMON + `
varying vec3 vP; varying vec4 vA; varying vec4 vS;   // vA：道のり, 横, 白線の塗り, 街灯の並び（0 なし 1 両がわ 2 左だけ）
uniform sampler2D uMir; uniform float uTaps; uniform vec4 uCarA[10],uCarB[10];   // 近い車（x, z, 向きの sin・cos／半分の幅, 半分の長さ, 高さ, あるか）
void main(){
  vec3 V=uEye-vP; float D=length(V); V/=D;
  float s=vA.x, lat=vA.y, paint=vA.z;
  // 舗装：骨材のざらつき・わだち・補修のむら
  float far=clamp(1.-D/90.,0.,1.);
  float gr=mix(.5,vn(vec2(s*9.,lat*9.)),far), big=vn(vec2(s*.055,lat*.35)), mid=vn(vec2(s*.33,lat*1.3));
  vec3 al=vec3(.036,.037,.040)*(.70+.5*gr+.4*mid)*(.8+.4*big);
  // 継ぎ目
  float j=abs(fract(s/50.)-.5)*50.; al*=mix(.45,1.,smoothstep(.05,.10,abs(j-24.9)+(1.-far)*.1));
  // タイヤの通る所は、すりへって少し明るく、水がうすい。路肩には砂がたまる
  float trk=exp(-pow((abs(abs(lat)-1.75)-.78)/.24,2.))*step(abs(lat),3.6);
  al*=1.+.22*trk*(.6+.8*mid); al=mix(al,vec3(.05,.046,.038),smoothstep(3.7,4.6,abs(lat))*(.25+.5*mid)*.6);
  if(D<60.) al*=.82+.36*vn(vec2(s*31.,lat*31.));
  if(paint>.5) al=vec3(.56,.55,.52)*(.55+.45*vn(vec2(s*5.,lat*22.)))*(.75+.35*mid);
  float lp=0.;
  if(vA.w>.5){ float a=(fract(s/40.+.5)-.5)*40., b=(fract(s/40.)-.5)*40.; float l=lat;
    lp=exp(-a*a/70.-pow(l+9.2,2.)/34.); if(vA.w<1.5) lp+=exp(-b*b/70.-pow(l-9.2,2.)/34.); else lp=exp(-a*a/80.-pow(l+3.2,2.)/30.); }
  vec3 N=vec3(0.,1.,0.);
  vec3 lit=uAmb*1.35+vec3(1.,.80,.55)*uB.x*lp*2.4+vec3(1.,.62,.36)*uA.w*.16+vec3(1.,.93,.80)*head(vP,N)*2.2;
  // 車の下の影（曇り空の光でも、床下とタイヤのまわりは暗い）
  float sh=1.; if(D<130.) for(int i=0;i<10;i++){ vec4 A=uCarA[i],Q=uCarB[i]; if(Q.w<.5||abs(Q.z-vP.y)>1.5) continue; vec2 e=vP.xz-A.xy; vec2 l=abs(vec2(A.w*e.x-A.z*e.y,A.z*e.x+A.w*e.y))-Q.xy;
    float o=length(max(l+.25,0.)); sh*=1.-.86*exp(-o*o*3.2); }
  vec3 c=al*lit*sh;
  // 水の膜：低い所ほどよく映る。遠くを浅く見るほど映る
  float pud=smoothstep(.28,.72,big*.6+mid*.4);
  float cs=clamp(V.y,0.,1.);
  float F=mix(.13,.82,pow(1.-cs,3.6))*mix(.66,1.,pud)*uB.z*(paint>.5?.86:1.)*(1.-.22*trk);
  vec2 n=(vec2(vn(vec2(s*2.3,lat*5.)),vn(vec2(s*2.3+40.,lat*5.)))-.5)*mix(.035,.012,pud);
  vec3 R=normalize(vec3(-V.x+n.x*1.6,V.y+.012,-V.z));
  vec3 rf=vec3(0.);
  vec3 sb=sky(normalize(vec3(R.x,R.y+.03,R.z)),0.)*.55+skyBase(normalize(vec3(R.x,R.y+.10,R.z)))*.45;
  // 映る物は縦に長くのびる（ざらついた濡れ面）
  vec2 uv=vS.xy/vS.w*.5+.5; vec3 acc=vec3(0.); float wa=0.,ac=0.;
  float jt=h21(gl_FragCoord.xy)-.5, len=mix(.07,.035,pud)*clamp(16./D,.22,1.);
  for(float i=0.;i<12.;i+=1.){ if(i>=uTaps) break;
    float k=(i+.5+jt)/uTaps*2.-1.; float w=exp(-k*k*1.8);
    vec2 q=uv+vec2(n.x*.30+(h11(i+jt*7.)-.5)*.0035,k*len+n.y*.2);
    vec4 m=texture2D(uMir,clamp(q,.002,.998)); acc+=min(m.rgb,vec3(7.))*w; ac+=m.a*w; wa+=w; }
  acc/=wa; ac/=wa;
  rf=sb*(1.-ac)+acc;
  // 自分の尾灯が濡れた路面へ赤くにじむ（画面の外に映る分もふくめて計算で出す）
  vec3 Rv=normalize(vec3(-V.x+n.x*.8,V.y,-V.z));
  for(int i=0;i<2;i++){ vec4 L=i==0?uT0:uT1; vec3 l=L.xyz-vP; float ld=length(l); l/=ld;
    float side=length(cross(normalize(vec3(Rv.x,0.,Rv.z)),normalize(vec3(l.x,0.,l.z)))), ver=Rv.y-l.y;
    float toward=step(0.,dot(l.xz,-V.xz));
    rf+=vec3(1.,.035,.022)*L.w*toward*exp(-side*side*260.-ver*ver*42.)*(.75+.5*pud); }
  c=c*(1.-F*.7)+rf*F*mix(.62,1.,sh);
  gl_FragColor=vec4(fogIt(c,vP),D); }`;
  /* ---- 地面（畑・空き地） ---- */
  S.adGndVertexShader = `precision highp float; attribute vec3 position; uniform mat4 viewProjection; uniform vec3 uEye; varying vec3 vP;
void main(){ vP=vec3(position.x+uEye.x,-5.,position.z+uEye.z); gl_Position=viewProjection*vec4(vP,1.); }`;
  S.adGndFragmentShader = COMMON + `varying vec3 vP;
void main(){ vec2 c0=floor(vP.xz/24.); float k=h21(c0); vec3 a=mix(vec3(.055,.058,.032),vec3(.10,.085,.055),k); a=mix(a,vec3(.10,.10,.10),step(.72,k)); a*=.6+.8*vn(vP.xz*.35);
  vec2 g=abs(fract(vP.xz/vec2(48.,72.))-.5)*vec2(48.,72.); float rd=min(24.-g.x,36.-g.y); a=mix(vec3(.05,.05,.052),a,smoothstep(2.4,2.8,rd));
  // 近くは、草むらと畑のうね
  float D=distance(vP,uEye), nr=smoothstep(160.,40.,D); a*=mix(1.,(.55+.9*vn(vP.xz*2.6))*(.75+.5*vn(vP.xz*9.)),nr); a*=1.-.30*nr*step(k,.5)*step(2.8,rd)*smoothstep(.25,.75,.5+.5*sin((k<.25?vP.x:vP.z)*5.2));
  gl_FragColor=vec4(fogIt(a*uAmb*1.7,vP),distance(vP,uEye)); }`;
  /* ---- 動きのぶれ。カメラのシャッターが開いている間に、景色が流れる分だけのばす。車は自分の車と同じ速さで動くものとして計算する ---- */
  S.adBlurFragmentShader = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler; uniform mat4 uInv,uPrev; uniform vec3 uE,uVel; uniform vec4 uS;   // uS：シャッターの割合, こまかさ, 縦横比, 長さの上限
vec2 vel(float a){ vec4 f=uInv*vec4(vUV*2.-1.,1.,1.); vec3 P=uE+normalize(f.xyz/f.w-uE)*abs(a); if(a<0.) P-=uVel;
  vec4 q=uPrev*vec4(P,1.); if(q.w<.05) return vec2(0.); return (vUV-(q.xy/q.w*.5+.5))*uS.x; }
void main(){ vec4 c=texture2D(textureSampler,vUV); if(uS.y<.5){ gl_FragColor=vec4(c.rgb,1.); return; }
  vec2 v=vel(c.a); float l=length(v*vec2(1.,1./uS.z)); v*=min(1.,uS.w/max(l,1e-5));
  if(l<.0006){ gl_FragColor=vec4(c.rgb,1.); return; }
  float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5; vec3 s=c.rgb; float w=1.;
  for(float i=0.;i<12.;i+=1.){ if(i>=uS.y) break; vec4 t=texture2D(textureSampler,clamp(vUV+v*((i+.5+j)/uS.y-.5),.001,.999)); float k=(t.a<0.)==(c.a<0.)?1.:0.; s+=min(t.rgb,vec3(12.))*k; w+=k; }
  gl_FragColor=vec4(s/w,1.); }`;

  const UN = ['viewProjection', 'world', 'uTop', 'uMid', 'uHor', 'uCl', 'uFog', 'uAmb', 'uEye', 'uHeadP', 'uHeadD', 'uA', 'uB', 'uC', 'uK', 'uT0', 'uT1', 'uLo', 'uSz', 'uPack', 'uTaps', 'uFade', 'uMin', 'uPx', 'uLF', 'uLR', 'uM', 'uCarA', 'uCarB', 'uSea'];
  const mats = AD.mats = [];
  AD.mat = function (name, shader, attrs, samplers) {
    const m = new B.ShaderMaterial(name, AD.scene, { vertex: shader, fragment: shader }, { attributes: attrs, uniforms: UN, samplers: ['uCloudT'].concat(samplers || []) });
    m.backFaceCulling = false; m.setTexture('uCloudT', AD.cloudTex); mats.push(m); return m;
  };
  AD.px = new B.Vector2(.001, .002);
  const vA = new B.Vector4(), vB = new B.Vector4(), vC = new B.Vector4();
  AD.applyLook = function (eye, headP, headD, headK, time) {
    vA.set(L.cloud, L.fd, L.mist, L.sun); vB.set(L.lamp, L.win, L.wet, L.sunEl); vC.set(0, 0, time, headK);
    for (const m of mats) {
      m.setColor3('uTop', L.top); m.setColor3('uMid', L.mid); m.setColor3('uHor', L.hor); m.setColor3('uCl', L.cl); m.setColor3('uFog', L.fog); m.setColor3('uAmb', L.amb);
      m.setVector3('uEye', eye); m.setVector3('uHeadP', headP); m.setVector3('uHeadD', headD); m.setVector4('uA', vA); m.setVector4('uB', vB); m.setVector4('uC', vC); m.setVector2('uPx', AD.px); m.setFloat('uSea', AD.stage.sea ? 1 : 0);
    }
  };
  /* 映り込みを描く間だけ、路面より下を捨てる */
  AD.mirrorPass = function (on, y) { vC.x = y; vC.y = on ? 1 : 0; for (const m of mats) m.setVector4('uC', vC); };
})();
