/* KGK people: every person is five photographs taken all round, each with a depth relief. The relief lets the figure turn smoothly to
   any angle, and the head turn on its own, so everybody looks exactly at the person or thing they are busy with. The same relief gives breathing, blinking, nods and talking. */
window.KGKFolk = function (o) {
  'use strict';
  const { THREE, R, U, UN, LITE } = o, S = { ready: false, uOn: { value: 1 } }, TW = 24, base = (n) => n.replace(/[23]$/, ''); S.base = base;
  /* table: one row per person. 0-5 picture rectangles, 6-11 width, height, left edge and depth in metres, 12 hip, shoulder, top, neck, 13 child, moves, pair, seat back, 14-19 eyes, 20-22 mouth, 23 colour detail */
  S.setup = (sheets, rig, relief) => {
    const n = sheets.length, A = new Float32Array(TW * n * 4), put = (r, c, v) => A.set(v, (r * TW + c) * 4);
    sheets.forEach((s, r) => { const g = rig[r], b = base(s.n), kid = /^(boy|girl|kg)/.test(b), pair = /_kid$/.test(b), sit = /_(sit|desk)$/.test(b);
      for (let j = 0; j < 6; j++) { const v = s.v[j] || s.v[1]; put(r, j, [v[0], 1 - v[1], v[2], 1 - v[3]]); put(r, 6 + j, [v[4], v[5], (-.5 - v[6]) * v[4], g.z[j > 4 ? 1 : j]]); }
      put(r, 12, g.j); put(r, 13, [kid ? 1 : 0, 1, pair ? 1 : 0, sit ? .25 : 0]); for (let v = 0; v < 3; v++) { put(r, 14 + v * 2, g.e[v].slice(0, 4)); put(r, 15 + v * 2, g.e[v].slice(4)); put(r, 20 + v, g.m[v]); } });
    const t = S.t = new THREE.DataTexture(A, TW, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; S.A = A; S.n = n; S.names = sheets.map((s) => s.n);
    const q = S.rl = new THREE.Texture(relief); q.flipY = false; q.premultiplyAlpha = false; q.generateMipmaps = false; q.minFilter = q.magFilter = THREE.LinearFilter; q.wrapS = q.wrapT = THREE.ClampToEdgeWrapping; q.needsUpdate = true; S.rs = new THREE.Vector2(relief.naturalWidth || relief.width, relief.naturalHeight || relief.height); S.ready = true;
  };
  S.moves = (f) => { let c = false; S.names.forEach((n, r) => { const i = (r * TW + 13) * 4 + 1, v = f(base(n)) ? 1 : 0; if (S.A[i] !== v) { S.A[i] = v; c = true; } }); if (c) S.t.needsUpdate = true; };
  const HEAD = `uniform highp sampler2D tT; const float PI=3.14159265, Q=.78539816; float wr(float a){ return mod(a+PI,2.*PI)-PI; } vec4 T(int c,int r){ return texelFetch(tT,ivec2(c,r),0); }\n`;
  S.VS = HEAD + `attribute vec4 iP,iR,iG; attribute vec3 iL; uniform float uT,uCut,uPx,uOn; uniform int offA,offR; varying vec2 vM; varying vec3 vL; flat varying vec4 vA,vB,vC,vD,vS,vG,vE,vF;
    float h1(float n){ return fract(sin(n*12.9898+4.1414)*43758.5453); }
    float ns(float t){ float i=floor(t),f=t-i; f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f)*2.-1.; }                 // slow wander
    float gz(float t,float s){ float i=floor(t),f=t-i; return mix(h1(i),h1(i+1.),smoothstep(0.,s,f))*2.-1.; }           // holds a look, then moves on
    vec4 side(float v,float az,bool s,bool kid){ float m=s&&v>.5&&v<3.5?-1.:1.; return vec4(v==1.&&s&&kid?5.:v,m,wr(-m*az-v*Q),1.); }
    void box(float v,bool s,int r,inout vec3 b){ vec4 g=T(6+int(v),r); bool f=s&&v>.5&&v<3.5; b=vec3(min(b.x,f?-g.z-g.x:g.z),max(b.y,f?-g.z:g.z+g.x),max(b.z,g.y)); }
    void pick(float az,float a0,bool kid,int r,out vec4 p,out vec4 q,inout vec3 b){ bool s=a0>0.; float a=abs(a0)/Q, v=min(4.,floor(a+.5)), e=a-v, o=v+sign(e); p=side(v,az,s,kid); q=vec4(0.); if(abs(e)>.41&&o>-.5&&o<4.5){ q=side(o,az,s,kid); q.w=(abs(e)-.41)/.18; p.w=1.-q.w; } float l=min(3.,floor(a)); box(l,s,r,b); box(l+1.,s,r,b); }
    void main(){ int r=int(iR.y+.25)&63; vec4 F=T(13,r), J=T(12,r); vec3 d=cameraPosition-iP.xyz; float hd=max(length(d.xz),.01), az=wr(atan(d.x,d.z)-iR.x), md=floor(iG.z), sd=fract(iG.z)*1.0204, t=uT+sd*211., on=F.y*uOn*(md<5.5?1.:0.), px=J.z*iP.w*uPx/max(length(d),.3);
      float ph=iG.x, ps=iG.y, bl=0., tk=0., ar=0., br=0., sw=0.;
      if(on>.5&&px>60.){ float c=t/(7.+5.*sd), n=fract(c)*(7.+5.*sd); br=sin(t*(1.45+.35*sd)); sw=ns(t*.27); { float P=3.1+2.6*sd, u=t/P, k=floor(u); bl=1.-smoothstep(.05,.13,abs((u-k)*P-(.5+.8*h1(k)))); }
        if(md<.5){ ph+=.035*gz(t/5.3,.12)+.012*ns(t*.7); ps+=.014*ns(t*.5)-(n<.9?.055*sin(PI*n/.9)*sin(PI*n/.9):0.); }                                       // listens, nods now and then
        else if(md<1.5){ float s=smoothstep(.12,.3,abs(ns(t*.31+7.)))*.75+.25; tk=s*smoothstep(-.35,.45,ns(t*5.2)+.35*sin(t*13.)); ph+=iG.w*gz(t/3.7,.2)+.02*ns(t*.8); ps+=.03*ns(t*1.3)*s; ar=s; }      // teaches: looks from child to child
        else if(md<2.5){ float s=smoothstep(-.12,.12,gz(t/4.3,.14)); ph*=s; ps=mix(-.17,ps+.02,s); if(s>.9) tk=smoothstep(.1,.5,ns(t*5.)); }          // eats and chats
        else if(md<3.5){ float k=fract(uT/9.+iG.w), s=smoothstep(0.,.05,k)*(1.-smoothstep(.47,.52,k)); tk=s*smoothstep(-.35,.45,ns(t*5.2)+.35*sin(t*13.)); ph+=.05*gz(t/4.1,.16)*(1.-.5*s); ps+=.02*ns(t)-(s<.1&&n<.9?.05*sin(PI*n/.9)*sin(PI*n/.9):0.); ar=s*.8; }
        else if(md<4.5){ ph+=iG.w*gz(t/5.1,.22); ps+=.02*ns(t*.4); }
        else { ph+=.05*gz(t/3.3,.2); ps+=.03*gz(t/4.9,.2); } }
      if(F.z>.5||px<26.) ph=ps=0.;
      vec3 b=vec3(9.,-9.,0.); vec4 z=vec4(0.); pick(az,wr(az-.14*ph),F.x>.5,r,vA,vB,b); vC=vD=z; bool two=abs(ph)+abs(ps)>.002; if(two) pick(az,wr(az-ph),F.x>.5,r,vC,vD,b);
      if(F.z>.5){ float a=floor(abs(az)/Q+.5); vA=side(a,az,az>0.,false); if(a==3.&&az<0.) vA.x=4.; vA.zw=vec2(0.,1.); vB=z; }
      float hs=J.z-J.y; vS=vec4(float(r),two?J.y+.10*hs:90.,two?J.y+.34*hs:91.,px<60.?0.:px<150.?4.:6.); vG=vec4(ph,ps,J.w,J.y+.05); vE=vec4(bl,tk,ar,br); vF=vec4(iR.zw,sw*.007*on,t);
      vM=vec2(mix(b.x-.03,b.y+.03,position.x+.5),mix(-.01,b.z+.03,position.y)); vL=iL; float el=clamp(atan(d.y-.9,hd)-.45,0.,.75); vec3 rt=vec3(d.z,0.,-d.x)/hd, f=vec3(d.x,0.,d.z)/hd, up=vec3(0.,cos(el),0.)-f*sin(el), p=iP.xyz+(rt*vM.x+up*vM.y)*iP.w;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); float bk=max(0.,-cos(az))*F.w*iP.w; if(bk>0.){ vec4 e=projectionMatrix*viewMatrix*vec4(p+f*min(bk,hd*.4),1.); gl_Position.z=e.z/e.w*gl_Position.w; }      // seen from behind, a seated person is as near as the back, not the feet
      if(iP.y+.4>uCut||(offR==1&&iR.y>63.5)||((r<31)&&((offA>>r)&1)==1)) gl_Position=vec4(2.,2.,2.,1.); }`;
  S.FS = HEAD + `uniform sampler2D map,tR; uniform vec2 uRS; varying vec2 vM; varying vec3 vL; flat varying vec4 vA,vB,vC,vD,vS,vG,vE,vF; uniform float uGainIn,uGain,uMix; uniform vec3 uSky,uLamp,uSunC,sunD,skyD,skyN;
    #define ZR .6
    #define DR .08
    vec2 dX,dY; vec4 J;
    vec4 one(vec4 pc){
      int R=int(vS.x), j=int(pc.x), v=j>4?1:j; float m=pc.y, dl=pc.z, ph=m*vG.x, ps=vG.y, Fn=vG.z, th=float(v)*Q; vec4 g=T(6+v,R), rc=T(j,R); vec2 k=vec2(48./g.x,96./g.y), oA=vec2(float((R%4)*480+v*96),float((R/4)*96)); vec2 q=vec2(m*(vM.x-vF.z*pow(clamp(vM.y/J.z,0.,1.),1.3)),vM.y);
      vec2 P=q; float Y=q.y; int N=int(vS.w); vec3 a=vec3(0.,0.,0.); 
      #define CELL(O,p) textureLod(tR,(O+clamp(vec2((p.x-g.z)*k.x,(g.y-p.y)*k.y),vec2(.5),vec2(47.5,95.5)))/uRS,0.).rgb
      if(N>0){ float w=g.w*1.02*sin(min(abs(dl)+abs(ph),1.2))+abs(Fn*ph)+.02+.25*abs(q.x), lo=q.x-w, hi=q.x+w, gl=-1e-3, gh=1e-3, s0=sin(th+dl);
        for(int i=0;i<N;i++){ float X=i<2?(lo+hi)*.5:lo+(hi-lo)*clamp(gl/(gl-gh),.04,.96); a=CELL(oA,vec2(X,Y)); float tw=ph*(.72*a.z+.28*smoothstep(J.x,J.y,Y)), e=dl+tw, z=(e>0.?a.x:a.y)*2.*ZR-ZR, pp=ps*a.z, se=sin(th+e); float c=X*cos(e)+z*sin(e)+Fn*(s0-se)-pp*(Y-vG.w)*se-q.x;
          if(c<0.){ lo=X; gl=c; } else { hi=X; gh=c; } if(i==1||i==N-2){ vec3 b=CELL(oA+vec2(48.,0.),vec2(X,Y)); Y=q.y-((e>0.?b.x:b.y)*2.*DR-DR)*min(1.,abs(sin(e))/.38268)-pp*(X*sin(th)+z*cos(th)-Fn); } }
        P=vec2(lo+(hi-lo)*clamp(gl/min(gl-gh,-1e-6),0.,1.),Y); }
      if(P.x<g.z-.01||P.x>g.z+g.x+.01||P.y>g.y+.01) return vec4(0.);
      float mo=0.; vec2 p0=P;
      if(vE.w!=0.||vE.x>0.){ P.y-=vE.w*.0032*smoothstep(J.x,J.y,P.y);
        if(vE.z>0.&&N>4){ float w=CELL(oA+vec2(48.,0.),P).z*2.-1.; if(abs(w)>.03){ float s=vF.w, gR=max(w,0.), gL=max(-w,0.); P-=gR*vE.z*vec2((.030*sin(s*2.3)+.012*sin(s*3.9))*sin(th)-.022*sin(s*1.7+1.)*cos(th),.030*sin(s*3.1)+.010); P-=gL*vE.z*vec2(.016*sin(s*2.1+1.)*sin(th)+.012*sin(s*1.6)*cos(th),.018*sin(s*2.9+.8)); } }
        if(v<3&&N>4){ if(vE.x>0.) for(int i=0;i<2;i++){ vec4 e=T(14+v*2+i,R); if(e.z>.004){ float op=max(e.w,.004), u=(P.x-e.x)/(e.z*1.15), s=vE.x*op*.95*sqrt(max(0.,1.-u*u)), A=2.2*op, t=e.y+op*.5-P.y; if(abs(u)<1.&&t>-A&&t<op){ t=t<s?(t+A)*A/(s+A)-A:(t-s)*op/max(op-s,.06*op); P.y=e.y+op*.5-t; } } }
          vec4 l=T(20+v,R); if(vE.y>0.&&l.z>0.){ float t=l.y-P.y, c=l.y-l.w, h=.0075*vE.y*exp(-((P.x-l.x)*(P.x-l.x))/(l.z*l.z*2.9)); P.y+=h*smoothstep(-.0015,.0045,t)*(1.-smoothstep(c,c+.07,t)); mo=vE.y*(1.-smoothstep(.5,1.,length(vec2((P.x-l.x)/(l.z*.62),(t-.003)/.0055)))); } } }
      vec2 u=vec2((P.x-g.z)/g.x,P.y/g.y); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) return vec4(0.); if(j==5) u.x=1.-u.x; vec2 K=vec2((rc.z-rc.x)/g.x,(rc.y-rc.w)/g.y); vec4 c=textureGrad(map,vec2(mix(rc.x,rc.z,u.x),mix(rc.w,rc.y,u.y)),dX*K,dY*K); c.rgb*=1.-.55*mo; return vec4(c.rgb*c.a,c.a); }
    void main(){ J=T(12,int(vS.x)); dX=dFdx(vM); dY=dFdy(vM); vec4 c=vec4(0.); float n=smoothstep(vS.y,vS.z,vM.y); if(n<1.){ c=one(vA)*vA.w; if(vB.w>0.) c+=one(vB)*vB.w; } if(n>0.){ vec4 h=one(vC)*vC.w; if(vD.w>0.) h+=one(vD)*vD.w; c=mix(c,h,n); }
      float a=(c.a-.45)/max(fwidth(c.a),1e-4)+.5; if(a<.06||c.a<.03) discard; vec3 al=pow(c.rgb/c.a,vec3(2.2))*1.12, E=vF.x<-.5?(uSky*vL.r+uLamp*vL.g+uSunC*vL.b)*uGainIn:mix(sunD*.52*vF.x+skyD*(.10+.72*vF.y),skyN*1.3*(.45+.55*vF.y),uMix)*uGain; gl_FragColor=vec4(al*E,clamp(a,0.,1.));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;
  /* the shadow on the ground is the picture the sun sees */
  S.SV = HEAD + `attribute vec4 iP,iR; uniform float uCut; uniform int offR; uniform vec3 uSun; varying vec2 vU; void main(){ int r=int(iR.y+.25)&63; vec4 F=T(13,r); float az=wr(atan(uSun.x,uSun.z)-iR.x); bool s=az>0.; float v=floor(abs(az)/Q+.5); bool fl=s&&v>.5&&v<3.5; int j=v==1.&&s&&F.x>.5?5:int(v); if(F.z>.5&&v==3.&&!s) j=4; vec4 u=T(j,r), g=T(6+(j>4?1:j),r); float X=mix(fl?-g.z-g.x:g.z,fl?-g.z:g.z+g.x,position.x+.5)*iP.w, h=position.y*g.y*iP.w; vec3 q=normalize(vec3(uSun.z,0.,-uSun.x)), p=iP.xyz+q*X-uSun*(h/uSun.y); p.y=iP.y+.014;
      vU=vec2(mix(u.x,u.z,fl&&j!=5?.5-position.x:position.x+.5),mix(u.w,u.y,position.y)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(iP.y+.4>uCut||iR.z<.5||(offR==1&&iR.y>63.5)) gl_Position=vec4(2.,2.,2.,1.); }`;
  S.SF = `uniform sampler2D map; uniform float uMix; varying vec2 vU; void main(){ float a=texture2D(map,vU).a; if(a<.05) discard; gl_FragColor=vec4(0.,0.,0.,a*.62*(1.-uMix)); }`;
  S.uniforms = (map) => ({ map: { value: map }, tT: { value: S.t }, tR: { value: S.rl }, uRS: { value: S.rs }, uT: U.time, uPx: S.uPx, uOn: S.uOn, offA: UN.offA, offR: UN.offR, uSun: U.sun, uGain: U.gain, uMix: U.mix, uCut: UN.uCut, uGainIn: UN.uGainIn, uSky: UN.uSky, uLamp: UN.uLamp, uSunC: UN.uSunC, sunD: { value: new THREE.Vector3(.86, .83, .76) }, skyD: { value: new THREE.Vector3(.30, .35, .42) }, skyN: { value: new THREE.Vector3(.19, .18, .22) } });
  S.uPx = { value: 900 };
  return S;
};
