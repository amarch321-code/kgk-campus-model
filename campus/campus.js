/* KGK campus: loads the baked campus (geometry, light maps, plants, sky) and draws it with light computed in Blender Cycles.
   Every surface carries two light bakes, day and evening; uMix fades between them. */
window.KGKCampus = function (o) {
  'use strict';
  const { THREE, LITE, MAXANI, scene, renderer, partGroup, gnd, env, STYLE } = o, DIR = 'campus/';
  const U = { mix: { value: 0 }, gain: { value: 1 }, time: { value: 0 }, wind: { value: 0 }, cloud: { value: 0 }, pool: { value: 0 }, sun: { value: new THREE.Vector3(-.562, .742, .365).normalize() }, sunE: { value: new THREE.Vector3(-.923, .182, .34).normalize() }, env: { value: 0 }, hole: { on: { value: 0 }, tex: { value: null }, a: { value: [] }, b: { value: [] }, g: { value: new THREE.Vector2() } } };
  for (let i = 0; i < 24; i++) { U.hole.a.value.push(new THREE.Vector3(0, 1e6, 0)); U.hole.b.value.push(new THREE.Vector3(0, 1e6, 0)); }
  const C = { U, plants: [], ready: false, progress: () => {} };
  const V3 = (a) => new THREE.Vector3(...a);

  const CL = { k: { value: 0 }, a: { value: null }, b: { value: null } };
  /* ---- textures ---- */
  const cache = {}, waits = []; let nT = 0, nD = 0;
  function tex(name, { srgb = false, repeat = true, mip = true } = {}) {
    const k = name + srgb + repeat; if (cache[k]) return cache[k];
    const t = cache[k] = new THREE.Texture(); t.encoding = srgb ? THREE.sRGBEncoding : THREE.LinearEncoding; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = mip ? Math.min(MAXANI, LITE ? 4 : 12) : 1; if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    nT++; waits.push(new Promise((res) => { const i = new Image(); i.decoding = 'async'; i.onload = () => { t.image = i; t.needsUpdate = true; nD++; C.progress(nD, nT); res(true); }; i.onerror = () => { nD++; console.warn('missing texture', name); res(false); }; i.src = DIR + name; }));
    return t;
  }
  const W = (n) => n.replace(/\.(jpg|png)$/, '.webp'), M_ = LITE ? '_m.webp' : '.webp';

  /* ---- film response: AgX, the same view transform Blender used for the stills ---- */
  C.toneChunk = `
  vec3 agxC(vec3 x){ vec3 x2=x*x, x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232; }
  vec3 CustomToneMapping(vec3 c){
    const mat3 I=mat3(vec3(.856627153315983,.137318972929847,.11189821299995),vec3(.0951212405381588,.761241990602591,.0767994186031903),vec3(.0482516061458583,.101439036467562,.811302368396859));
    const mat3 O=mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826),vec3(-.11060664309660323,1.157823702216272,-.11060664309660294),vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
    const mat3 T2=mat3(vec3(.6274,.0691,.0164),vec3(.3293,.9195,.0880),vec3(.0433,.0113,.8956)), T7=mat3(vec3(1.6605,-.1246,-.0182),vec3(-.5876,1.1329,-.1006),vec3(-.0728,-.0083,1.1187));
    c=I*(T2*(c*toneMappingExposure)); c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); c=agxC(c);
    float l=dot(c,vec3(.2126,.7152,.0722)); c=l+1.22*(pow(max(c*1.10,0.),vec3(1.24))-l);
    c=T7*pow(max(O*c,0.),vec3(2.2)); return clamp(c,0.,1.); }`;
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', C.toneChunk);

  const NOISE = `float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return .55*vn(p)+.28*vn(p*2.1+7.)+.17*vn(p*4.3+3.); }`;

  /* ---- the outside model gives way where the real rooms stand (only while walking) ---- */
  const holeU = () => ({ hOn: U.hole.on, hTex: U.hole.tex, hA: U.hole.a, hB: U.hole.b });
  const HOLE = `uniform float hOn; uniform sampler2D hTex; uniform vec3 hA[24],hB[24];
  bool inHole(vec3 p){ if(p.x<-33.||p.x>41.||p.z<-18.||p.z>48.||p.y<-3.6) return false; if(p.y>-3.2&&p.y<18.3){ vec2 u=(p.xz+vec2(32.,17.))/vec2(72.,64.); if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ float m=floor(texture2D(hTex,u).r*255.+.5), l=floor((p.y+3.35)/3.6); if(mod(floor(m/exp2(l)+.001),2.)>.5) return true; } } for(int i=0;i<24;i++){ if(all(greaterThan(p,hA[i]))&&all(lessThan(p,hB[i]))) return true; } return false; }`;
  /* ---- the stair rooms on the roofs have a lamp and white walls inside ---- */
  const HUTL = `vec3 hutL(vec3 p,vec3 b){ vec3 lo[3],hi[3]; lo[0]=vec3(-22.49,18.0,-12.56); hi[0]=vec3(-15.77,21.98,-6.35); lo[1]=vec3(14.95,18.0,7.84); hi[1]=vec3(21.37,21.68,13.26); lo[2]=vec3(16.44,18.0,26.43); hi[2]=vec3(24.97,21.88,33.01);
    for(int i=0;i<3;i++) if(all(greaterThan(p,lo[i]))&&all(lessThan(p,hi[i]))){ vec3 n=normalize(cross(dFdx(p),dFdy(p))); if(dot(n,cameraPosition-p)<0.) n=-n; vec3 c=vec3((lo[i].x+hi[i].x)*.5,hi[i].y-.25,(lo[i].z+hi[i].z)*.5), d=c-p; float r=dot(d,d); vec3 q=min(p-lo[i],hi[i]-p); q.y=hi[i].y-p.y; float s=min(min(max(q.x,q.y),max(q.y,q.z)),max(q.x,q.z)); return vec3(1.,.97,.92)*(HUTE)*(.55+1.9*max(dot(n,normalize(d)),0.)/(1.+r*.22))*mix(.62,1.,smoothstep(0.,.7,s)); } return b; }`.replace('HUTE', 'mix(.115,.085,uMix)');
  /* ---- distance haze: far surfaces dissolve into the very sky behind them, so there is no band at the horizon ---- */
  const SKYT = {}, skyU = () => { SKYT.d = SKYT.d || tex('sky_day' + M_, { repeat: true, mip: false }); SKYT.e = SKYT.e || tex('sky_eve' + M_, { repeat: true, mip: false }); return { skD: { value: SKYT.d }, skE: { value: SKYT.e } }; };
  const SKYV = (3072 / 1655 / 3.1415927).toFixed(6);
  const HAZE = `uniform sampler2D skD,skE; vec3 skyAt(vec3 d,float el,float m){ vec2 u=vec2(atan(d.z,d.x)/6.2831853+.5,1.-(1.5707963-el)*${SKYV}); vec3 a=textureLod(skD,u,0.).rgb,b=textureLod(skE,u,0.).rgb; return mix(a*a*5.,b*b*1.6,m); }
  vec3 hazeAt(vec3 d,float m){ vec3 c=vec3(0.); for(int i=-3;i<=3;i++){ float a=float(i)*.045; c+=skyAt(vec3(d.x*cos(a)-d.z*sin(a),0.,d.x*sin(a)+d.z*cos(a)),.022,m); } return c/7.; }
  float hazeK(float d){ return 1.-exp(-pow(d/1500.,1.6)); }`;
  const HAZE_END = (dir, dist) => `{ float hk=hazeK(${dist}); if(hk>.004){ vec4 hz=vec4(toneMapping(hazeAt(normalize(${dir}),uMix)*uGain),1.); hz=linearToOutputTexel(hz); gl_FragColor.rgb=mix(gl_FragColor.rgb,hz.rgb,hk); } }`;

  /* ---- one wind for trees, clouds and cloud shadows ---- */
  const WN = `const vec2 WD=vec2(.9206,.3903); float wh(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); } float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f*=f*(3.-2.*f); return mix(mix(wh(i),wh(i+vec2(1.,0.)),f.x),mix(wh(i+vec2(0.,1.)),wh(i+vec2(1.,1.)),f.x),f.y); }
    float cs(vec2 x,float t){ vec2 q=x*.0135-WD*t*.10; return smoothstep(.47,.74,wn(q)*.74+wn(q*2.7+3.1)*.26); }`;
  const WIND = `${WN} float gust(vec2 x,float t){ vec2 q=vec2(dot(x,WD),dot(x,vec2(-WD.y,WD.x))); float a=wn(vec2(q.x/30.-t*.17,q.y/44.+t*.011)), b=wn(vec2(q.x/10.-t*.46,q.y/15.+7.)); return .22+smoothstep(.25,.85,a)*(.62+.36*b)+.10*b; }
    vec3 treeMove(vec3 p,vec4 tb,float t){ float H=tb.w, h=clamp((p.y-tb.y)/H,0.,1.3), hs=wh(floor(tb.xz*8.)), om=6.472/sqrt(max(H,.4)), g=gust(tb.xz,t), A=H*.021*pow(h,1.6); vec2 r=p.xz-tb.xz; float R=length(r), br=smoothstep(.2,2.3,R)*g, ph=11.*wn(p.xz*.8+hs*50.)+p.y*.9;
      vec2 o=A*(WD*(.62*gust(tb.xz,t-.7)+.42*g*sin(om*t+hs*6.283)+.10*g*sin(om*1.9*t+hs*17.))+vec2(-WD.y,WD.x)*.26*g*sin(om*1.08*t+hs*29.));
      return vec3(o+r/max(R,.05)*br*.016*sin(om*2.3*t+ph),br*(.040*sin(om*2.6*t+ph)+.016*sin(om*4.3*t+ph*1.7)-.018)).xzy; }`;

  /* ---- baked materials ---- */
  let LM = {}, LMAX = [2.2, 2.2];
  const SOFT = { lawn: .30, asphalt: .16, paver: .16, turf: .10, wall: .08, stone: .10, rooftile: .12, slab: .08, wallwarm: .08, street: .1, soilg: .2 };
  function bake(m, name, src, extra = {}) {      // src: 'G','E','B' light map, or 'V' light per vertex
    const vl = src === 'V', soft = SOFT[name] || 0;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uMix: U.mix, uGain: U.gain, uTime: U.time, uCS: CL.k, uSun: U.sun, lD: { value: vl ? null : LM[src + 'd'] }, lE: { value: vl ? null : LM[src + 'e'] } }, extra.haze ? skyU() : {}, holeU(), extra.uniforms || {});
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW0; ${vl ? 'attribute vec3 ld; attribute vec3 le; varying vec3 vBL; uniform float uMix;' : 'attribute vec2 uvL; varying vec2 vUL;'} ${extra.vpars || ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvW0=(modelMatrix*vec4(position,1.)).xyz; ${vl ? `vBL=mix(ld*ld*${LMAX[0].toFixed(3)},le*le*${LMAX[1].toFixed(3)},uMix);` : 'vUL=uvL;'} ${extra.vmain || ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW0; uniform float uMix,uGain,uTime,uCS; uniform vec3 uSun; ${WN} ${vl ? 'varying vec3 vBL; vec3 bakedL(){ return vBL; }' : `varying vec2 vUL; uniform sampler2D lD,lE; vec3 bakedL(){ vec3 a=texture2D(lD,vUL).rgb, b=texture2D(lE,vUL).rgb; return mix(a*a*${LMAX[0].toFixed(3)},b*b*${LMAX[1].toFixed(3)},uMix); }`}\n${NOISE}\n${extra.haze ? HAZE : ''}\n${HOLE}\n${HUTL}\n${extra.pars || ''}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(hOn>.5&&abs(vW0.x-4.)<40.&&abs(vW0.z-14.)<36.&&inHole(vW0)) discard;`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${soft ? `diffuseColor.rgb*=1.+${soft.toFixed(2)}*(fbm(vW0.xz*.17+vW0.y*.3)*2.-1.);` : ''}${extra.color || ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${extra.rough || ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${extra.normal || ''}`)
        .replace('#include <lights_fragment_begin>', `GeometricContext geometry; geometry.position=-vViewPosition; geometry.normal=normal; geometry.viewDir=normalize(vViewPosition);
          vec3 iblIrradiance=vec3(0.), irradiance=vec3(0.), radiance=vec3(0.), clearcoatRadiance=vec3(0.); vec3 bl=bakedL(); if(hOn>.5&&vW0.y>18.&&vW0.y<22.) bl=hutL(vW0,bl); bl*=uGain*(1.-.27*cs(vW0.xz,uTime)*uCS*(1.-uMix)*smoothstep(.45,1.5,max(bl.r,bl.g)));
          #ifdef USE_NORMALMAP
            vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); bl*=clamp(1.+(dot(normal,sv)-dot(geometryNormal,sv))*1.1*(1.-.6*uMix),.35,1.8);
          #endif
          ${extra.light || ''}
          irradiance=bl*PI;
          #if defined(USE_ENVMAP)
            radiance=getIBLRadiance(geometry.viewDir,geometry.normal,material.roughness)*clamp(dot(bl,vec3(.333))*${extra.occ || 'mix(1.25,4.,uMix)'},0.,1.)*uGain${extra.refl || ''};
          #endif`)
        .replace('#include <lights_fragment_maps>', '');
      if (extra.haze) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', HAZE_END('vW0-cameraPosition', 'length(vViewPosition)'));
      if (extra.end) s.fragmentShader = s.fragmentShader.replace('#include <output_fragment>', extra.end + '\n#include <output_fragment>');
    };
    m.customProgramCacheKey = () => 'kgk' + src.replace(/[GEB]/, 'L') + name + (extra.key || '') + (extra.haze ? 'h' : '');
    m.dithering = true; return m;
  }
  const lin = (h, g = 1) => { const c = new THREE.Color(h || '#FFFFFF'); return c.multiplyScalar(g); };
  const FAR_COL = `{ vec2 fu=vec2((vW0.x+600.)/1200.,1.-(vW0.z+600.)/1200.); vec3 f=texture2D(farT,fu).rgb; float gr=smoothstep(.0,.05,f.g-f.r*.98), dst=length(vViewPosition);
      vec3 dd=mix(texture2D(dirtT,vW0.xz*.25).rgb/vec3(.115,.082,.058),texture2D(grassT,vW0.xz*.36).rgb/vec3(.10,.115,.035),gr); float n=fbm(vW0.xz*.075);
      diffuseColor.rgb=f*mix(vec3(1.),clamp(dd,.3,2.2),.62*(1.-smoothstep(60.,420.,dst)))*(.8+.4*n); }`;
  let D = null; const LEAF = [[-11.25, -9.55, -9.65, -1.5, 0], [13.6, 15.875, 13.65, 1.5, 1], [15.875, 18.15, 18.1, -1.5, 1], [-17.65, -15.35, -17.6, 1.5, 2], [-15.35, -13.05, -13.1, -1.5, 2]];      // from z, to z, hinge, swing inwards, gate
  function material(mat, src, rt, env_) {
    const d = D.mats[mat] || {}, p = { color: lin(d.col, d.gain || 1), roughness: d.r || .8, metalness: d.m || 0, side: THREE.DoubleSide };
    if (mat === 'far') {
      const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6 });
      const un = { farT: { value: tex('farmap' + M_, { srgb: true, repeat: false }) }, dirtT: { value: tex('dirt_aerial_03_diff.webp', { srgb: true }) }, grassT: { value: tex('leafy_grass_diff.webp', { srgb: true }) } };
      if (!rt) return bake(m, 'far', src, { haze: true, uniforms: un, pars: 'uniform sampler2D farT,dirtT,grassT;', color: FAR_COL });
      m.onBeforeCompile = (s) => { Object.assign(s.uniforms, un, skyU(), { uMix: U.mix, uGain: U.gain }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW0=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW0; uniform sampler2D farT,dirtT,grassT; uniform float uMix,uGain;' + NOISE + HAZE).replace('#include <map_fragment>', FAR_COL).replace('#include <fog_fragment>', HAZE_END('vW0-cameraPosition', 'length(vViewPosition)')); };
      return m;
    }
    if (d.d) p.map = tex(W(d.d), { srgb: true, repeat: !d.uv });
    if (d.nor) { p.normalMap = tex(W(d.nor)); p.normalScale = new THREE.Vector2((d.n || .6) * 1.3, (d.n || .6) * 1.3); }
    if (d.alpha) { p.transparent = true; p.depthWrite = false; if (mat === 'mesh') p.opacity = .5; }
    if (['hop', 'mandala', 'yoga0', 'yoga1', 'yoga2', 'yoga3', 'yoga4', 'yoga5', 'dial', 'chess', 'paint', 'logo', 'wallsign'].includes(mat)) Object.assign(p, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (['soilg', 'far2'].includes(mat)) Object.assign(p, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
    const m = new THREE.MeshStandardMaterial(p); m.name = mat;
    if (rt) { if (env_ && !d.alpha) C.hazeRT(m); return m; }
    const x = { haze: env_ };
    if (mat === 'pooltile' || mat === 'poolshal') { x.light = `{ vec2 q=vW0.xz*1.5; float a=uTime*.6; q+=.45*vec2(sin(q.y*1.7+a),cos(q.x*1.9-a*1.1)); float c=pow(1.-abs(sin(q.x*1.3+sin(q.y*1.1+a))*sin(q.y*1.4+cos(q.x*1.2-a))),6.); vec2 q2=vW0.xz*2.3+vec2(uTime*.11,-uTime*.08); float c2=pow(1.-abs(sin(q2.x*1.2+1.3*sin(q2.y*.9-a*1.3))*cos(q2.y*1.3+1.1*sin(q2.x*1.1+a*1.2))),7.); bl*=1.18+(c*mix(.75,.95,uPool)+c2*.70*uPool)*(1.-uMix); }`; x.pars=(x.pars||'')+' uniform float uPool;'; x.uniforms=Object.assign(x.uniforms||{},{ uPool: U.pool }); x.occ = '0.'; }
    if (mat === 'steel') x.refl = '*1.4';
    return bake(m, mat, src, x);
  }
  function special(mat) {
    const d = D.mats[mat];
    if (d.kind === 'ledb') { const m = new THREE.MeshBasicMaterial({ color: '#fff' }), c = lin(d.col); C.glow = C.glow || []; C.glow.push(() => m.color.copy(c).multiplyScalar(6 * U.gain.value)); m.color.copy(c).multiplyScalar(6); return m; }      // lights that are on all day
    if (d.kind === 'led' || d.kind === 'lamp') {
      const m = new THREE.MeshBasicMaterial({ color: '#fff' }), c = lin(d.col), hi = d.kind === 'led' ? 7 : 14, lo = d.kind === 'led' ? 1.1 : 1; C.glow = C.glow || []; C.glow.push((k) => m.color.copy(c).multiplyScalar((lo + (hi - lo) * k) * U.gain.value)); m.color.copy(c).multiplyScalar(lo); return m;
    }
    if (d.kind === 'win') {      // glazing: the rooms behind (from the school's own interior renders) plus a real sky reflection
      const m = new THREE.MeshStandardMaterial({ color: '#000', roughness: .06, metalness: 0, emissive: '#fff', emissiveMap: tex('rooms.webp', { srgb: true, repeat: true }), side: THREE.DoubleSide });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uMix: U.mix, uGain: U.gain, hG: U.hole.g }, holeU());
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aG; varying float vG0; varying vec3 vW0,vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW0=(modelMatrix*vec4(position,1.)).xyz; vN0=normal; vG0=aG;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vG0; varying vec3 vW0,vN0; uniform vec2 hG; uniform float uMix,uGain;' + NOISE + HOLE).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(hOn>.5&&(dot(vN0,cameraPosition-vW0)<0.||inHole(vW0))) discard;\nfloat g0=hOn>.5&&vG0>.5?(vG0<1.5?hG.x:hG.y):0.; if(g0>.5&&vW0.y<3.56) discard;')      // ground floor while walking: the real room shows through its own glass, a plain panel above the ceiling
          .replace('#include <normal_fragment_maps>', '{ vec2 q=vW0.xy*.45+vW0.z*.45; normal=normalize(normal+.018*(vec3(vn(q*1.3),vn(q*1.3+9.),0.)-.5)); }')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(g0>.5) totalEmissiveRadiance=vec3(.42,.41,.39); float fz=pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),5.); fz=mix(.135,.115,uMix)+.86*fz; totalEmissiveRadiance*=mix(vec3(.150,.142,.130),vec3(2.1,1.38,.66),uMix)*(1.-fz)*uGain;')
          .replace('#include <lights_fragment_begin>', 'GeometricContext geometry; geometry.position=-vViewPosition; geometry.normal=normal; geometry.viewDir=normalize(vViewPosition); vec3 iblIrradiance=vec3(0.), irradiance=vec3(0.), radiance=vec3(0.), clearcoatRadiance=vec3(0.);\n#if defined(USE_ENVMAP)\n totalEmissiveRadiance+=getIBLRadiance(geometry.viewDir,geometry.normal,.04)*fz*uGain;\n#endif')
          .replace('#include <lights_fragment_maps>', '');
      };
      m.customProgramCacheKey = () => 'kgkwin'; m.dithering = true; return m;
    }
    if (d.kind === 'water') {
      const m = new THREE.MeshStandardMaterial({ color: '#2E9DB8', roughness: .04, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uMix: U.mix, uGain: U.gain, uTime: U.time, uPool: U.pool, uSun: U.sun });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW0=(modelMatrix*vec4(position,1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW0; uniform float uMix,uGain,uTime,uPool; uniform vec3 uSun;' + NOISE)
          .replace('#include <normal_fragment_maps>', `{ vec2 q=vW0.xz; float t=uTime*.55; vec2 e=vec2(.06,0.); 
            #define WH(p) (vn((p)*1.1+vec2(t,t*.6))+.5*vn((p)*2.6-vec2(t*1.2,-t*.8))+.22*vn((p)*6.+vec2(-t,t*1.7))+uPool*(1.25*vn((p)*.55+vec2(-t*.62,t*.41))+.42*sin((p).x*2.1+(p).y*.7+t*2.3)*.5+.30*sin((p).y*2.7-(p).x*.9+t*2.9)*.5))
            float a=WH(q), b=WH(q+e.xy), c=WH(q+e.yx); float hw=mix(.55,1.05,uPool); vec3 nw=normalize(vec3((a-b)*hw,1.,(a-c)*hw)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); if(dot(normal,normalize(vViewPosition))<0.) normal=-normal; }`)
          .replace('#include <lights_fragment_begin>', 'GeometricContext geometry; geometry.position=-vViewPosition; geometry.normal=normal; geometry.viewDir=normalize(vViewPosition); vec3 iblIrradiance=vec3(0.), irradiance=vec3(0.), radiance=vec3(0.), clearcoatRadiance=vec3(0.); float fz=.02+.98*pow(1.-clamp(dot(geometry.viewDir,normal),0.,1.),5.); vec3 rf=vec3(0.);\n#if defined(USE_ENVMAP)\n rf=getIBLRadiance(geometry.viewDir,normal,.03)*uGain;\n#endif\n float tn=mix(.13,.10,uMix), al=fz+tn*(1.-fz); vec3 wcol=(rf*fz+diffuseColor.rgb*mix(.62,.30,uMix)*uGain*tn*(1.-fz))/al; { vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); float gt=pow(clamp(dot(reflect(-geometry.viewDir,normal),sv),0.,1.),420.)*uPool*(1.-uMix); wcol=mix(wcol,vec3(7.,6.7,6.1)*uGain,clamp(gt,0.,1.)); al=max(al,clamp(gt*1.2,0.,1.)); }')
          .replace('#include <lights_fragment_maps>', '').replace('#include <output_fragment>', 'gl_FragColor=vec4(wcol,al);');
      };
      m.customProgramCacheKey = () => 'kgkwater'; return m;
    }
    return new THREE.MeshStandardMaterial({ color: lin(d.col), roughness: .95, side: THREE.DoubleSide });
  }

  /* ---- plants ---- */
  // alpha drives multisample coverage only; the canvas itself stays opaque
  const A2C = { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const PL = { sunD: { value: V3([.86, .83, .76]) }, skyD: { value: V3([.30, .35, .42]) }, sunN: { value: V3([.05, .045, .05]) }, skyN: { value: V3([.19, .18, .22]) } };
  const inBox = (p, s, b) => { let a = 0, z = 1e9; for (let i = 0; i < 3; i++) { const q = 1 / s[i], t1 = (b[i] - p[i]) * q, t2 = (b[i + 3] - p[i]) * q; a = Math.max(a, Math.min(t1, t2)); z = Math.min(z, Math.max(t1, t2)); } return z > a; };
  const BLK = [[-34.2, 0, -16.7, 30.5, 20, 17.2], [12.2, 0, 18.4, 40, 20, 46.8]];
  function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const CARDV = `attribute vec3 iP,iX,iY,iN; attribute vec4 iC,iT; varying vec2 vU,vG; varying vec3 vN,vV; varying vec3 vT; uniform float uTime,uWind,uCS,uMix; ${WIND}
    float tri(float x){ x=abs(fract(x+.5)*2.-1.); return x*x*(3.-2.*x)*2.-1.; }
    void main(){ vec2 q=position.xy; float w=iC.w, h1=wh(iP.xz*7.3+iP.y*3.1), t=uTime, g=gust(iP.xz,t), gg=g*g*w*uWind, gw=g*w*uWind, pv=mod(iC.x,2.)*-.5; vec3 p=iP+treeMove(iP,iT,t)*uWind;
      float tw=gw*.046*tri(t*.85+h1)+gg*(.026*tri(t*1.8+h1*3.)+.009*tri(t*3.4+h1*5.)), ct=cos(tw), st=sin(tw); vec2 Q=vec2(q.x*ct-(q.y-pv)*st,q.x*st+(q.y-pv)*ct+pv); vec3 nP=normalize(cross(iX,iY)); float fl=(q.y-pv)*gw*.13*tri(t*1.0+h1*7.)+q.x*gg*.10*tri(t*2.0+h1*11.);
      p+=iX*Q.x+iY*Q.y+nP*fl*length(iX); vec4 wp=modelMatrix*vec4(p,1.); vV=cameraPosition-wp.xyz; vN=normalize(iN+.35*(iX*q.x+iY*q.y)/max(length(iX),.01)+nP*(tw*1.1+gg*.09*tri(t*1.6+h1*13.))); vU=vec2((mod(iC.x,4.)+q.x+.5)/4.,1.-(floor(iC.x/4.)+.5-q.y)/4.); vG=vec2(gg,h1*6.283); vT=vec3(iC.y,iC.z*(1.-.30*cs(iP.xz,t)*uCS*(1.-uMix)),w); gl_Position=projectionMatrix*viewMatrix*wp; }`;
  const CARDF = `uniform sampler2D map; uniform float uMix,uGain,uTime; varying vec2 vG; uniform vec3 uSun,uSunE,sunD,skyD,sunN,skyN; varying vec2 vU; varying vec3 vN,vV,vT;
    void main(){ vec4 t=texture2D(map,vU+.0032*vG.x*vec2(sin(uTime*7.1+vU.y*190.+vG.y),cos(uTime*6.3+vU.x*170.+vG.y*2.))); float a=(t.a-.42)/max(fwidth(t.a),1e-4)+.5; if(a<.06) discard; vec3 al=t.rgb*t.rgb*1.6*(.82+.36*fract(vT.x*7.31)); vec3 N=normalize(vN), V=normalize(vV); float ao=vT.x*.6+.4, nl=clamp(dot(N,uSun)*.72+.24,0.,1.), tr=pow(clamp(dot(-V,uSun),0.,1.),3.)*.40;
      vec3 day=sunD*(nl+tr)*vT.y*mix(.45,1.,vT.x)+skyD*(.55+.45*N.y)*ao, nig=sunN*clamp(dot(N,uSunE)*.5+.5,0.,1.)+skyN*(.62+.38*N.y)*ao;
      gl_FragColor=vec4(al*.70*mix(day,nig,uMix)*uGain,clamp(a,0.,1.)); 
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;
  function buildCards(list, parent) {
    const r = rng(7), P = [], X = [], Y = [], N = [], Cc = [], Tb = [], S = U.sun.value.toArray(), CELL = { plum: 0, neem: 2, gold: 4, cone: 6, hedge: 8, hedgey: 10, shrubs: 8, flower: 12, creeper: 14 }, wood = [], q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3();
    const put = (p, d, side, sz, cell, sh, sway, nrm) => {
      const lit = BLK.some((bx) => inBox(p, S, bx)) ? .06 : 1; q.copy(d).normalize(); t.set(r() - .5, r() - .5, r() - .5).normalize();
      if (side) { b.copy(q); a.crossVectors(b, t).normalize(); } else { a.crossVectors(q, t).normalize(); b.crossVectors(q, a).normalize(); }
      a.multiplyScalar(sz); b.multiplyScalar(sz); P.push(...p); X.push(a.x, a.y, a.z); Y.push(b.x, b.y, b.z); N.push(nrm.x, nrm.y, nrm.z); Cc.push(cell + (side ? 1 : 0), sh, lit, sway); Tb.push(...bs);
    };
    const nv = new THREE.Vector3(), dv = new THREE.Vector3(), keep = LITE ? .5 : 1; let bs = null; const grow = LITE ? 1.32 : 1;
    for (const [ki, x, y, z, h, rot, tint] of list) {
      const k = D.kinds[ki], c0 = CELL[k]; bs = ki < 4 && y > .5 ? [x, 0, z, y + h] : [x, y, z, k === 'creeper' ? .5 : h];
      if (ki < 4) {
        const L = D.lib[k], T = L[Math.floor(r() * L.length)], s = h / 6, w = tint === 1.4 ? 1.25 : .92 + r() * .18, cs = Math.cos(rot), sn = Math.sin(rot), cz = { plum: 3.36, neem: 3.6, gold: 3.6, cone: 2.6 }[k], rz = k === 'cone' ? 3 : 1.95, rx = k === 'cone' ? 1.2 : 2.5;
        const tf = (v) => [x + (v[0] * cs - v[1] * sn) * s * w, y + v[2] * s, z - (v[0] * sn + v[1] * cs) * s * w];
        for (const A of T.a) { if (keep < 1 && r() > keep) continue; const p = tf(A); dv.set(A[3] * cs - A[4] * sn, A[5], -(A[3] * sn + A[4] * cs)); nv.set((A[0] * cs - A[1] * sn) / rx, (A[2] - cz) / rz * 1.05 + .22, -(A[0] * sn + A[1] * cs) / rx); const e = Math.min(1, nv.length()); nv.normalize(); put(p, dv, r() < .42, A[6] * s * (k === 'cone' ? .82 : 1.12) * grow, c0, Math.max(.12, Math.min(1, (e - .3) / .62)) * (.85 + .15 * r()), 1, nv); }
        if (k !== 'cone' && y > .5) wood.push([[x, 0, z], [x, y + .05, z], .265 * s, .186 * s, bs]);
        if (k !== 'cone') for (const g of T.s) wood.push([tf(g), tf([g[3], g[4], g[5]]), g[6] * s * w, g[7] * s * w, bs]);
      } else {
        const n = k === 'creeper' ? (LITE ? 1 : 2) : Math.round((k.startsWith('hedge') ? 17 : 11) * (LITE ? .55 : 1));
        for (let i = 0; i < n; i++) {
          if (k === 'creeper') { nv.set((r() - .5) * .9, 1, (r() - .5) * .9).normalize(); dv.set((r() - .5) * 1.1, .8, (r() - .5) * 1.1); put([x + (r() - .5) * .22, y + (r() - .5) * .12 + .02, z + (r() - .5) * .22], dv, i === 1 || r() < .25, h * (1.5 + r() * .5) * (LITE ? 1.25 : 1), c0, .72 + .28 * r(), .6, nv); continue; }
          const th = r() * 6.283, u = r() < .3 ? .98 : r() * 1.15 - .15, rr = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u))); nv.set(rr * Math.cos(th), Math.max(u, -.1) + .25, rr * Math.sin(th)); const p = [x + .40 * h * rr * Math.cos(th) * 1.05, y + h * (.42 + .40 * u), z + .40 * h * rr * Math.sin(th) * 1.05]; dv.copy(nv); nv.normalize(); put(p, dv, r() < .3, h * (.72 + r() * .2) * (LITE ? 1.25 : 1), c0, .45 + .55 * Math.max(0, .4 + .6 * u), .5, nv);
        }
      }
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, A, k] of [['iP', P, 3], ['iX', X, 3], ['iY', Y, 3], ['iN', N, 3], ['iC', Cc, 4], ['iT', Tb, 4]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(A), k));
    g.instanceCount = P.length / 3; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: CARDV, fragmentShader: '#include <common>\n' + CARDF, uniforms: { map: { value: tex('cards.webp', { repeat: false }) }, uMix: U.mix, uGain: U.gain, uTime: U.time, uWind: U.wind, uCS: CL.k, uSun: U.sun, uSunE: U.sunE, ...PL }, side: THREE.DoubleSide, ...A2C })); m.frustumCulled = false; parent.add(m);
    /* trunks and branches */
    if (wood.length) {
      const seg = LITE ? 5 : 7, v = [], n = [], uv = [], ld = [], le = [], tb = [], I = []; let bI = 0; const up = new THREE.Vector3(), d0 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
      for (const [p0, p1, ra, rb, bs] of wood) {
        d0.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); const len = d0.length(); d0.normalize(); up.set(Math.abs(d0.y) > .9 ? 1 : 0, Math.abs(d0.y) > .9 ? 0 : 1, 0); e1.crossVectors(d0, up).normalize(); e2.crossVectors(d0, e1); const lit = BLK.some((bx) => inBox(p0, S, bx)) ? .06 : 1;
        for (let i = 0; i <= seg; i++) { const th = i / seg * 6.2832, c = Math.cos(th), s = Math.sin(th), nx = e1.x * c + e2.x * s, ny = e1.y * c + e2.y * s, nz = e1.z * c + e2.z * s, sh = p0[1] < 1.6 ? .75 : .42, nl = Math.max(0, nx * S[0] + ny * S[1] + nz * S[2]) * lit * sh; for (const [p, rr, t] of [[p0, ra, 0], [p1, rb, 1]]) { v.push(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr); n.push(nx, ny, nz); tb.push(...bs); uv.push(i / seg, p[1] * .7 + t * .001); for (const k of [0, 1, 2]) { ld.push(Math.sqrt((PL.sunD.value.getComponent(k) * nl + PL.skyD.value.getComponent(k) * (.55 + .25 * ny)) / LMAX[0])); le.push(Math.sqrt(PL.skyN.value.getComponent(k) * (.6 + .3 * ny) / LMAX[1])); } } }
        for (let i = 0; i < seg; i++) { const k = bI + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } bI += (seg + 1) * 2;
      }
      const w = new THREE.BufferGeometry(); for (const [nm, A, k] of [['position', v, 3], ['normal', n, 3], ['uv', uv, 2], ['ld', ld, 3], ['le', le, 3], ['tb', tb, 4]]) w.setAttribute(nm, new THREE.Float32BufferAttribute(A, k)); w.setIndex(I);
      const wm = new THREE.Mesh(w, bake(new THREE.MeshStandardMaterial({ color: lin('#D9CBB8', 1.25), map: tex('bark_brown_02_diff.webp', { srgb: true }), normalMap: tex('bark_brown_02_nor.webp'), roughness: .95 }), 'bark', 'V', { occ: '.3', uniforms: { uWind: U.wind }, vpars: `attribute vec4 tb; uniform float uTime,uWind; ${WIND}`, vmain: 'transformed+=treeMove(transformed,tb,uTime)*uWind;' })); parent.add(wm);
    }
    return P.length / 3;
  }
  const IMPV = `attribute vec4 iA; attribute vec4 iB; varying vec2 vQ; varying vec4 vF; varying vec2 vS; varying float vD; varying vec3 vWd,vTi; varying float vGu; uniform float uTime,uWind,uCS,uMix; ${WIND}
    void main(){ float H=iA.w/6.; vec3 c=vec3(iA.x,iA.y+3.15*H,iA.z), d=cameraPosition-c; float L=length(d); d/=L; vec3 r=normalize(vec3(d.z,0.,-d.x)+vec3(1e-5,0.,0.)), u=cross(d,r); float w=iB.y; float hq=wh(floor(iA.xz*8.)), gu=gust(iA.xz,uTime), om=6.472/sqrt(iA.w), tp=position.y+.5, wr=dot(WD,vec2(r.x,r.z)); vGu=gu*uWind; vec3 p=c+(r*(position.x*w+uWind*tp*tp*(wr*(.012*gust(iA.xz,uTime-.7)+.010*gu*sin(om*uTime+hq*6.283))+.005*gu*sin(om*1.08*uTime+hq*29.)))+u*position.y)*7.*H; vQ=position.xy+.5;
      float az=atan(-d.z,d.x)/6.2831853*8.+iB.z; az=mod(az+16.,8.); float el=clamp(degrees(asin(clamp(d.y,-1.,1.))),3.,76.), e=el<27.?(el-3.)/24.:el<51.?1.+(el-27.)/24.:2.+(el-51.)/25.; float f=fract(az), g=fract(e); vF=vec4(floor(az),mod(floor(az)+1.,8.),min(floor(e),3.),min(floor(e)+1.,3.)); vS=vec2(smoothstep(.3,.7,f),smoothstep(.3,.7,g)); vF.zw+=iB.x*4.; vD=iB.w*(1.-.26*cs(iA.xz,uTime)*uCS*(1.-uMix)); vWd=p-cameraPosition; float hs=fract(sin(iA.x*12.98+iA.z*78.23)*437.58); vTi=mix(mix(vec3(.70,.93,.78),vec3(.90,.99,.86),min(hs*1.5,1.)),vec3(1.06,1.02,.78),smoothstep(.80,1.,hs)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
  const IMPF = `uniform sampler2D map; uniform float uMix,uGain; varying vec2 vQ; varying vec4 vF; varying vec2 vS; varying float vD; uniform vec3 duskC; varying vec3 vWd,vTi; ${HAZE}
    uniform float uTime,uWind; varying float vGu; vec4 fr(float x,float y){ float k=vTi.x*90.; vec2 Q=clamp(vQ+vGu*(.0050*vec2(.45*sin(uTime*2.4+vQ.y*8.+k),sin(uTime*2.9+vQ.x*11.+vQ.y*5.+k*1.7))+.0024*vec2(sin(uTime*6.3+vQ.y*61.+k),cos(uTime*5.7+vQ.x*57.+k))),.004,.996); vec4 t=texture2D(map,vec2((x+Q.x)/8.,1.-(y+1.-Q.y)/16.)); t.rgb*=t.rgb; return t; }
    void main(){ vec4 a=mix(fr(vF.x,vF.z),fr(vF.y,vF.z),vS.x), b=mix(fr(vF.x,vF.w),fr(vF.y,vF.w),vS.x), t=mix(a,b,vS.y); float al=(t.a-.40)/max(fwidth(t.a),1e-4)+.5; if(al<.06) discard; vec3 c=t.rgb*2.4*vD; float l=dot(c,vec3(.3,.6,.1)); c=max(l+(c-l)*1.22,0.)*vTi; l=dot(c,vec3(.3,.6,.1)); c=mix(c,mix(vec3(l),c,.75)*duskC,uMix);
      gl_FragColor=vec4(c*uGain,clamp(al,0.,1.));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      ${HAZE_END('vWd', 'length(vWd)')} }`;
  C.haze = { d: { value: V3([.80, .85, .89]) }, e: { value: V3([.50, .47, .55]) } };
  function buildFar(parent) {
    const F = LITE ? D.far.filter((f, i) => i % 3 || Math.hypot(f[0], f[1]) < 220) : D.far, A = new Float32Array(F.length * 4), B = new Float32Array(F.length * 4);
    F.forEach((f, i) => { A.set([f[0], -.02, f[1], f[2]], i * 4); B.set([f[3], f[5] < 1 ? 1.05 : .95, 0, f[5]], i * 4); });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = F.length;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: IMPV, fragmentShader: '#include <common>\n' + IMPF, uniforms: { map: { value: tex('imp' + M_, { repeat: false }) }, uMix: U.mix, uGain: U.gain, duskC: { value: V3([.24, .225, .27]) }, uTime: U.time, uWind: U.wind, uCS: CL.k, ...skyU() }, side: THREE.DoubleSide, ...A2C })); m.frustumCulled = false; parent.add(m); C.farTrees = m;
  }

  /* ---- sky: the same photographed skies that lit the bakes ---- */
  const air16 = async (n) => { try { const b = await createImageBitmap(await (await fetch(DIR + n)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = b.width, h = b.height / 2, cv = document.createElement('canvas'); cv.width = w; cv.height = h * 2; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); const p = x.getImageData(0, 0, w, h * 2).data, o = new Uint16Array(w * h * 4), H = THREE.DataUtils.toHalfFloat, one = H(1);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (j * w + i) * 4, l = q + w * h * 4, k = ((h - 1 - j) * w + i) * 4; for (let c = 0; c < 3; c++) o[k + c] = H((p[q + c] * 256 + p[l + c]) / 65535); o[k + 3] = one; } const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; CL.b.value = t; } catch (e) {} };          // clear air in fine steps
  C.stepSky = () => { if (U.cloud.value > .01 && !CL.w) { CL.w = 1; CL.a.value = tex('clouds_day' + M_, { repeat: true, mip: false }); air16('sky_base_day.webp'); } CL.k.value = CL.a.value && CL.a.value.image && CL.b.value ? Math.min(U.cloud.value, (CL.f = Math.min(1, (CL.f || 0) + .012))) : 0; };
  C.skyMaterial = () => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...skyU(), uMix: U.mix, uGain: U.gain, uEnv: U.env, uTime: U.time, uCl: CL.k, clT: CL.a, sbT: CL.b, gD: { value: V3([.40, .37, .31]) }, gE: { value: V3([.085, .075, .08]) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uMix,uGain,uEnv,uTime,uCl; uniform vec3 gD,gE; uniform sampler2D clT,sbT; varying vec3 vW; ${HAZE}
    ${WN} float fb3(vec2 p){ return wn(p)*.55+wn(p*2.13+5.)*.29+wn(p*4.4+9.)*.16; }
    vec2 uvOf(vec3 d){ return vec2(atan(d.z,d.x)/6.2831853+.5,1.-(1.5707963-asin(clamp(d.y,-1.,1.)))*${SKYV}); }
    vec4 cloudAt(vec3 d,vec2 o){ vec2 p=d.xz/(d.y+.15)-o; float r=dot(p,p), y=(-r*.15+sqrt(1.+r-r*.0225))/(1.+r); vec2 h=p*(y+.15); vec4 c=textureLod(clT,uvOf(normalize(vec3(h.x,y,h.y))),0.); c.rgb*=c.rgb; return c; }
    vec4 clouds(vec3 d){ d.y=max(d.y,.012); d=normalize(d); vec2 p=d.xz/(d.y+.15); float r=length(p), k=wn(p/(1.+.45*r)*1.25+4.), u=uTime/60.+k*1.1, a=fract(u), b=fract(u+.5), wa=1.-abs(2.*a-1.), wb=1.-wa; wa=wa*wa*(3.-2.*wa); wb=1.-wa; vec2 o=WD*.0086*60., na=vec2(floor(u),3.), nb=vec2(floor(u+.5),8.); vec4 A=cloudAt(d,o*(a-.5)+(vec2(wh(na),wh(na+5.))-.5)*.34), B=cloudAt(d,o*(b-.5)+(vec2(wh(nb),wh(nb+5.))-.5)*.34);
      float m=A.a*wa+B.a*wb, up=smoothstep(.05,.22,d.y), e=(fb3(p*(5.+4.*d.y)-WD*uTime*.012+vec2(0.,uTime*.021))-.5)*.22*up*smoothstep(0.,.3,m)*(1.-smoothstep(.8,1.,m)), al=mix(m,smoothstep(.15,.87,m+e),up); vec3 c=(A.rgb*(A.a*wa+.002)+B.rgb*(B.a*wb+.002))/(m+.004); return vec4(c,al); }
    float veil(vec3 d){ vec2 p=d.xz/(max(d.y,.02)+.15), q=vec2(dot(p,WD)*.8-uTime*.011,dot(p,vec2(-WD.y,WD.x))*2.3); vec2 w=vec2(wn(q*1.3+2.),wn(q*1.3+8.)); return smoothstep(.42,.86,wn(q+w*1.1)*.55+wn(q*2.6+w*2.+uTime*.006)*.29+wn(q*vec2(5.,8.)+w*3.)*.16); }
    void main(){ vec3 d=normalize(vW); float el=asin(clamp(d.y,-1.,1.)); vec3 sk=skyAt(d,max(el,.012),uMix); if(uCl>.001){ if(uMix<.999){ vec4 cl=clouds(d); vec3 bs=textureLod(sbT,vec2(atan(d.z,d.x)/6.2831853+.5,1.-(1.5707963-max(el,.012))*${SKYV}),0.).rgb; sk+=(mix(bs*bs,cl.rgb,cl.a)*5.-skyAt(d,max(el,.012),0.))*uCl*(1.-uMix); } if(uMix>.001){ float su=pow(clamp(dot(d,normalize(vec3(-.923,.05,.34)))*.5+.5,0.,1.),4.); sk=mix(sk,sk*mix(vec3(1.10,1.02,1.04),vec3(1.34,1.10,1.02),su)+vec3(.035,.016,.014)*(.4+su),veil(d)*.60*smoothstep(.06,.24,d.y)*uCl*uMix); } } vec3 c=mix(hazeAt(d,uMix),max(sk,0.),smoothstep(.0,.09,el)); c=mix(c,mix(gD,gE,uMix),uEnv*smoothstep(.0,-.05,d.y)); gl_FragColor=vec4(c*uGain,1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }` });

  /* ---- load ---- */
  C.load = async function (json) {
    D = C.data = json; LMAX = [D.lmax.day, D.lmax.eve]; const raw = Uint8Array.from(atob(D.bin), (c) => c.charCodeAt(0)).buffer; D.bin = null;
    if (D.open) { PL.skyD.value.fromArray(D.open.skyD); PL.sunD.value.fromArray(D.open.sunD); PL.skyN.value.fromArray(D.open.eve); }
    for (const k of 'GEB') { for (const [m, s] of [['day', 'd'], ['eve', 'e']]) { const t = tex(`lm_${k}_${m}${M_}`, { repeat: false }); t.anisotropy = Math.min(4, MAXANI); LM[k + s] = t; } }
    const mc = {}, tris = { n: 0 }; C.envPairs = []; C.arcCut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4); renderer.localClippingEnabled = true;
    for (const p of D.prims) {
      const src = p.g === 'S' ? 'V' : p.g, d = D.mats[p.m] || {}, g = new THREE.BufferGeometry(), P = new Uint16Array(raw, p.P, p.n * 3), pos = new Float32Array(p.n * 3); for (let i = 0; i < pos.length; i++) pos[i] = p.o[i % 3] + P[i] * p.s[i % 3];
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw, p.N, p.n * 4), 4, true));
      if (p.U !== undefined) { const u = new Float32Array(raw, p.U, p.n * 2).slice(), s = d.uv || p.g === 'N' ? 1 : 1 / (d.tile || 1); if (s !== 1) for (let i = 0; i < u.length; i++) u[i] *= s; g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
      if (p.L !== undefined) { const l = new Float32Array(raw, p.L, p.n * 2).slice(); for (let i = 1; i < l.length; i += 2) l[i] = p.g === 'B' ? 1 - l[i] : l[i]; g.setAttribute('uvL', new THREE.BufferAttribute(l, 2)); }
      if (p.D !== undefined) { g.setAttribute('ld', new THREE.BufferAttribute(new Uint8Array(raw, p.D, p.n * 4), 4, true)); g.setAttribute('le', new THREE.BufferAttribute(new Uint8Array(raw, p.E, p.n * 4), 4, true)); }
      if (p.R !== undefined) g.setAttribute('cr', new THREE.BufferAttribute(new Uint8Array(raw, p.R, p.n * 4), 4, true));
      let I = p.w === 2 ? new Uint16Array(raw, p.I, p.k) : new Uint32Array(raw, p.I, p.k), leaves = [];
      if (p.p === 'GND' && p.m === 'blk') {      // gate leaves are pieces of their own, so they can swing
        const on = (i) => { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; return x > -45.05 && x < -44.85 && y < 2.36 ? LEAF.findIndex((l) => z > l[0] && z < l[1]) : -1; }, A = [], B = LEAF.map(() => []); for (let i = 0; i < I.length; i += 3) { const l = on(I[i]); (l >= 0 && on(I[i + 1]) === l && on(I[i + 2]) === l ? B[l] : A).push(I[i], I[i + 1], I[i + 2]); }
        B.forEach((b, i) => { if (b.length) { const leaf = new THREE.BufferGeometry(); for (const k in g.attributes) leaf.setAttribute(k, g.attributes[k]); leaf.setIndex(b); leaves.push([i, leaf]); } }); if (leaves.length) I = new I.constructor(A);
      }
      g.setIndex(new THREE.BufferAttribute(I, 1)); tris.n += p.k / 3;
      const ev = p.p === 'ENV', key = p.m + '|' + src + (ev ? '|e' : p.p === 'PA' ? '|a' : ''); let m = mc[key];
      if (!m) m = mc[key] = p.m === 'car' ? bake(new THREE.MeshStandardMaterial({ color: '#fff', roughness: .3, metalness: 0, side: THREE.DoubleSide }), 'car', 'V', { vpars: 'attribute vec4 cr; varying vec4 vCR;', vmain: 'vCR=cr;', pars: 'varying vec4 vCR;', color: 'diffuseColor.rgb=vCR.rgb*vCR.rgb;', rough: 'roughnessFactor=vCR.a;', refl: '*1.9' }) : p.g === 'N' ? special(p.m) : material(p.m, src, false, ev);
      for (const [i, leaf] of leaves) { const q = new THREE.Mesh(leaf, m); q.matrixAutoUpdate = false; q.frustumCulled = false; gnd.add(q); C.gates[LEAF[i][4]].leaves.push([q, LEAF[i][2], LEAF[i][3]]); }
      const me = new THREE.Mesh(g, m); if (p.p === 'PA') m.clippingPlanes = [C.arcCut]; me.name = p.p + '|' + p.m; me.matrixAutoUpdate = false; if (p.m === 'cap') (C.caps = C.caps || []).push(me); if (p.m === 'water') me.renderOrder = 3; else if (d.alpha) me.renderOrder = p.m === 'mesh' ? 4 : 2;
      if (p.p === 'ENV') { env.add(me); if (p.m !== 'car' && p.g !== 'N') { const rk = p.m + '|rt'; C.envPairs.push([me, m, mc[rk] || (mc[rk] = material(p.m, src, true, ev))]); } }
      else (partGroup[p.p] || gnd).add(me);
      if (STYLE && m.isMeshStandardMaterial && !['far', 'far2', 'water', 'winroom', 'asphalt', 'lawn'].includes(p.m) && !STYLE.some((s) => s.m === m)) STYLE.push({ m, real: m.color.clone(), model: new THREE.Color('#E9E6DF'), map: m.map, baked: true });
    }
    const inS = D.plants.filter((p) => p[7]), out = D.plants.filter((p) => !p[7]); const up = inS.filter((p) => p[2] > 17); C.cards = buildCards(inS.filter((p) => !(p[2] > 17)), gnd) + (up.length ? buildCards(up, partGroup.PR || gnd) : 0) + buildCards(out, env); buildFar(env);
    /* soft halo round each lamp, evening only */
    const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,226,170,.9)'); gr.addColorStop(.25, 'rgba(255,205,130,.28)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(D.lights.flat(), 3)); const hm = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(gc), size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false }); C.halo = new THREE.Points(hg, hm); C.halo.renderOrder = 6; C.halo.visible = false; gnd.add(C.halo);
    C.tris = tris.n; C.ready = true; return Promise.all(waits);
  };
  // plain live-lit materials of the far ground: same haze as everything else, so no pale strip stands at the horizon
  C.hazeRT = (m) => { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, skyU(), { uMix: U.mix, uGain: U.gain }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW0=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW0; uniform float uMix,uGain;' + HAZE).replace('#include <fog_fragment>', HAZE_END('vW0-cameraPosition', 'length(vViewPosition)')); }; m.customProgramCacheKey = () => 'kgkhz' + (m.map ? 1 : 0); m.needsUpdate = true; };
  // trees of the other phases: the same photographed leaves as on the campus. rows [x, z, height]
  C.addPlants = (rows, parent) => { const r = rng(11); return buildCards(rows.map(([x, z, h]) => [1, x, 0, z, h, r() * 6.28, 1, 0]), parent); };
  C.setHole = (on) => { if (U.hole.on.value === on) return; U.hole.on.value = on; (C.caps || []).forEach((c) => { c.visible = !on; }); };      // slab caps belong to the construction film, not to a walk through the rooms
  C.setMix = (k) => { U.mix.value = k; (C.glow || []).forEach((f) => f(k)); if (C.halo) { C.halo.visible = k > .02; C.halo.material.opacity = k * .8; } };
  // the walk-in gate, the cars' way in (south) and the cars' way out (north)
  C.gates = [[-10.4, 1.5, 3.8, .9], [15.875, 4.45, 6.6, 1.5], [-15.35, 4.45, 6.6, 1.5]].map(([z, w, r, sp]) => ({ d: { ax: 'z', w }, k: 'gate', x: -44.95, z, y: 0, t: 0, want: 0, hold: 0, r, sp, leaves: [], set(t) { this.t = t; const e = t * t * (3 - 2 * t); for (const [q, h, a] of this.leaves) { q.matrix.makeTranslation(-44.95, 0, h).multiply(new THREE.Matrix4().makeRotationY(a * e)).multiply(new THREE.Matrix4().makeTranslation(44.95, 0, -h)); q.matrixWorldNeedsUpdate = true; q.updateMatrixWorld(true); } } }));
  C.bake = bake;
  C.realtimeGround = (on) => { for (const [me, a, b] of C.envPairs || []) { me.material = on ? b : a; me.receiveShadow = on; } };
  return C;
};
