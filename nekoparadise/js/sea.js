/* ローポリ猫パラダイス — 海と空（自前のシェーダー）
   海：面ごとに光る三角の波。浜からの深さで色とすけ方が変わり、波うちぎわに白い泡が寄せる。深さの式は data.js の NP.coast・NP.H と同じ。 */
(function () {
  const NP = window.NP, B = BABYLON, T = NP.T, S = B.Effect.ShadersStore;

  S.npSkyVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 vP;void main(){vP=position;gl_Position=worldViewProjection*vec4(position,1.0);}';
  S.npSkyFragmentShader = `precision highp float;varying vec3 vP;uniform vec3 sun;uniform vec3 mood;
    void main(){vec3 d=normalize(vP);float h=d.y;
      vec3 c=mix(vec3(.985,.925,.83),vec3(.74,.895,.965),smoothstep(-.02,.16,h));c=mix(c,vec3(.44,.72,.93),smoothstep(.12,.75,h));
      float s=max(dot(d,sun),0.);c+=vec3(1.,.86,.6)*(pow(s,6.)*.16+pow(s,60.)*.25);c=mix(c,vec3(1.,.985,.9),smoothstep(.9975,.9985,s)*(1.-mood.x)*(1.-mood.y));
      if(mood.y>.001){vec3 k=mix(vec3(1.,.74,.50),vec3(.95,.60,.62),smoothstep(-.02,.22,h));k=mix(k,vec3(.42,.46,.76),smoothstep(.15,.8,h));c=mix(c,k,mood.y);}   /* 夕焼け・朝焼け */
      if(mood.x>.001){vec3 k=mix(vec3(.20,.27,.50),vec3(.045,.075,.21),smoothstep(-.02,.55,h));vec3 q=d*62.,i=floor(q);float r=fract(sin(dot(i,vec3(12.99,78.23,37.72)))*43758.55);
        float st=step(.955,r)*smoothstep(.34,.04,length(fract(q)-.5))*(.55+.45*sin(mood.z*2.2+r*900.))*smoothstep(.02,.2,h);k+=vec3(1.,.97,.86)*st*1.1;
        float m=dot(d,normalize(vec3(-.30,.36,-.88)));k+=vec3(.55,.62,.85)*pow(max(m,0.),60.)*.35;k=mix(k,vec3(1.,.97,.86),smoothstep(.9982,.9988,m));c=mix(c,k,mood.x);}             /* 星空と月 */
      gl_FragColor=vec4(c,1.);}`;
  S.npSeaVertexShader = `precision highp float;attribute vec3 position;uniform mat4 viewProjection;uniform float t;varying vec3 vW;
    void main(){vec3 p=position;float r=length(p.xz),k=smoothstep(16.,34.,r)*.9+.25;
      p.y+=k*(.050*sin(p.x*.55+t*1.1)+.045*sin(p.z*.63-t*.9+p.x*.2)+.030*sin((p.x+p.z)*1.15+t*1.7))*(1.-smoothstep(120.,260.,r));vW=p;gl_Position=viewProjection*vec4(p,1.);}`;
  S.npSeaFragmentShader = `precision highp float;varying vec3 vW;uniform vec3 eye,sun,mood;uniform float t;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){
      vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));if(n.y<0.)n=-n;vec3 v=normalize(eye-vW);float r=length(vW.xz),a=atan(vW.z,vW.x);
      float d=r-(20.6+.8*sin(2.*a+1.)+.5*sin(3.*a+2.)+.3*sin(5.*a));
      float dep=max(0.,(d<5.?.05*d*d:1.25+.5*(d-5.))-.8);
      float k=smoothstep(0.,1.,dep/2.6);
      vec3 c=mix(vec3(.60,.93,.88),vec3(.27,.74,.80),smoothstep(0.,.45,k));c=mix(c,vec3(.13,.53,.72),smoothstep(.4,1.,k));c=mix(c,vec3(.10,.44,.66),smoothstep(35.,110.,r));
      float f=dot(n,sun);c*=.80+.32*f+n.x*.55+n.z*.35;                       /* 面ごとの明暗 */
      float fr=pow(1.-max(dot(n,v),0.),4.);c=mix(c,vec3(.80,.925,.97),fr*.55);
      vec3 h=normalize(v+sun);float sp=pow(max(dot(n,h),0.),220.);c+=vec3(1.,.95,.8)*sp*.55;
      float w=ns(vW.xz*1.3+t*.12)*.5+ns(vW.xz*3.1-t*.2)*.25;                  /* 波うちぎわの泡 */
      float e=dep*1.55-w*.55+.10*sin(t*.9+a*6.);float foam=1.-smoothstep(.0,.05,e-.02);
      for(int i=0;i<2;i++){float ph=fract(t*.09+float(i)*.5);float x=dep-(1.-ph)*1.25-w*.35+.18;foam=max(foam,(1.-smoothstep(.03,.075,abs(x)))*smoothstep(0.,.25,ph)*(1.-ph)*.75);}
      float cap=smoothstep(.80,.86,ns(vW.xz*vec2(.22,.5)+vec2(t*.10,t*.05)))*smoothstep(24.,40.,r)*(1.-smoothstep(90.,170.,r));foam=max(foam,cap*.55);
      c=mix(c,vec3(1.,1.,.985),clamp(foam,0.,1.));
      float al=max(mix(.42,.95,smoothstep(.0,1.7,dep)),foam);
      float fog=smoothstep(60.,330.,length(eye-vW));c=mix(c,vec3(.86,.93,.955),fog);c=mix(c,c*vec3(1.05,.80,.74),mood.y);c=mix(c,c*vec3(.20,.28,.52),mood.x);
      gl_FragColor=vec4(c,al);}`;

  NP.sky = function (scene, sun) {
    const m = B.MeshBuilder.CreateSphere('sky', { diameter: 900, segments: 12, sideOrientation: B.Mesh.BACKSIDE }, scene);
    const mt = new B.ShaderMaterial('skym', scene, { vertex: 'npSky', fragment: 'npSky' }, { attributes: ['position'], uniforms: ['worldViewProjection', 'sun', 'mood'] }); NP.skyMat = mt; mt.setVector3('mood', B.Vector3.Zero());
    mt.backFaceCulling = false; mt.disableDepthWrite = true; mt.setVector3('sun', sun); m.material = mt; m.infiniteDistance = true; m.isPickable = false; m.renderingGroupId = 0; m.alphaIndex = -1;
    return m;
  };

  NP.sea = function (scene, sun) {
    /* 輪にならべた三角の網。島の近くは細かく、沖は粗い。三角の並びを少しずらす */
    const P = [], I = [], rings = []; let r = 17, seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    while (r < 520) { rings.push(r); r += r < 34 ? 1.0 : (r < 60 ? 1.9 : r * 0.085); }
    const N = 110;
    rings.forEach((R, i) => { const gap = i ? R - rings[i - 1] : 0.8; for (let j = 0; j < N; j++) { const a = (j + (i % 2) * 0.5 + (rnd() - 0.5) * 0.5) / N * Math.PI * 2, q = R + (rnd() - 0.5) * gap * 0.55; P.push(Math.cos(a) * q, T.SEA_Y, Math.sin(a) * q); } });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < N; j++) {
      const a = i * N + j, b = i * N + (j + 1) % N, c = a + N, d = b + N;
      if (i % 2) I.push(a, b, d, a, d, c); else I.push(a, b, c, b, d, c);
    }
    const m = new B.Mesh('sea', scene); m.setVerticesData('position', P); m.setIndices(I);
    const mt = NP.seaMat = new B.ShaderMaterial('seam', scene, { vertex: 'npSea', fragment: 'npSea' }, { attributes: ['position'], uniforms: ['viewProjection', 't', 'eye', 'sun', 'mood'], needAlphaBlending: true });
    mt.backFaceCulling = false; mt.setVector3('sun', sun); mt.setFloat('t', 0); mt.setVector3('mood', B.Vector3.Zero()); m.material = mt; m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    return m;
  };
})();
