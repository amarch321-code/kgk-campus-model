/* KGK rooms: every floor of both blocks with its furniture, doors, lifts and people, and the walkable map of the campus.
   Light is computed in Blender Cycles as three separate parts (sky, lamps, sun) and mixed here for day and evening. */
window.KGKRooms = function (o) {
  'use strict';
  const { THREE, LITE, MAXANI, scene, renderer, U } = o, DIR = 'campus/in/', M_ = LITE ? '_m.webp' : '.webp';
  const R = { ready: false, floors: {}, meta: null, group: new THREE.Group(), progress: 0 }; scene.add(R.group); R.group.visible = false;
  const LV = ['B1', 'L00', 'L01', 'L02', 'L03', 'L04'], LY = [-3, .6, 4.2, 7.8, 11.4, 15], KEYS = LV.flatMap((l) => [l + '_main', l + '_annex']);
  const UN = { uCut: { value: 1e4 }, uSky: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() }, uGainIn: { value: 1 }, uM: { value: [] }, tA: { value: null }, tS: { value: null }, uRefl: { value: null }, uReflOn: { value: 0 }, uFloorY: { value: -99 }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: U.time, uMix: U.mix, uLed: { value: 3 } };
  R.un = UN; R.tone = (k) => {      // k: 0 day … 1 evening
    const d = 1 - k; UN.uSky.value.set(.94 * d + .012 * k, 1.0 * d + .017 * k, 1.08 * d + .040 * k).multiplyScalar(6.4); UN.uSunC.value.set(1, .91, .77).multiplyScalar(5.4 * d); UN.uLamp.value.set(1, .925, .82).multiplyScalar(6.6 + .8 * k); UN.uLed.value = 2.4 + 1.2 * k;
  };
  // how bright it is around a point (the eye opens up in dim corners and closes down in bright rooms)
  R.lum = (k, x, y, z) => { const F = R.floors[k]; if (!F || !F.pr) return null; const o = [0, 0, 0]; let s = 0; for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { probe(F, x, y, z, a, b, c, o, 0); const q = (i) => (o[i] / 255) ** 2 * R.meta.lmax[i]; s += q(0) * UN.uSky.value.y + q(1) * UN.uLamp.value.y + q(2) * UN.uSunC.value.y; } return s / 6; };

  /* ---- files ---- */
  function inflate(src, n) {           // small stand-in for browsers without DecompressionStream
    const out = new Uint8Array(n); let p = 10, bp = 0, bb = 0, op = 0; const f = src[3]; if (f & 8) { while (src[p++]); }
    const bits = (k) => { while (bp < k) { bb |= src[p++] << bp; bp += 8; } const v = bb & ((1 << k) - 1); bb >>>= k; bp -= k; return v; };
    const tree = (L) => { const c = new Uint16Array(16), s = new Uint16Array(L.length), of = new Uint16Array(16); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) of[i] = of[i - 1] + c[i - 1]; for (let i = 0; i < L.length; i++) if (L[i]) s[of[L[i]]++] = i; return { c, s }; };
    const sym = (t) => { let code = 0, first = 0, ix = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.c[l]; if (code - c < first) return t.s[ix + (code - first)]; ix += c; first += c; first <<= 1; code <<= 1; } return -1; };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    let last = 0; const fl = new Uint8Array(288); fl.fill(8, 0, 144); fl.fill(9, 144, 256); fl.fill(7, 256, 280); fl.fill(8, 280, 288); const FT = tree(fl), FD = tree(new Uint8Array(30).fill(5));
    while (!last) {
      last = bits(1); const ty = bits(2); let lt = FT, dt = FD;
      if (ty === 0) { bp = 0; bb = 0; const l = src[p] | src[p + 1] << 8; p += 4; out.set(src.subarray(p, p + l), op); p += l; op += l; continue; }
      if (ty === 2) { const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19); for (let i = 0; i < hc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const ct = tree(cl), a = new Uint8Array(hl + hd); let i = 0; while (i < hl + hd) { const s = sym(ct); if (s < 16) a[i++] = s; else { let v = 0, r; if (s === 16) { v = a[i - 1]; r = 3 + bits(2); } else r = s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) a[i++] = v; } } lt = tree(a.subarray(0, hl)); dt = tree(a.subarray(hl)); }
      for (;;) { const s = sym(lt); if (s < 256) out[op++] = s; else if (s === 256) break; else { const l = LB[s - 257] + bits(LE[s - 257]), q = sym(dt), d = DB[q] + bits(DE[q]); for (let i = 0; i < l; i++) { out[op] = out[op - d]; op++; } } }
    }
    return out;
  }
  async function unpack(j) {
    const z = Uint8Array.from(atob(j.z), (c) => c.charCodeAt(0)); j.z = null;
    if (typeof DecompressionStream !== 'undefined') { try { return await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch (e) { /* use the small one */ } }
    return inflate(z, j.n).buffer;
  }
  const getJ = async (f) => { for (let t = 0; ; t++) { try { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); return await r.json(); } catch (e) { if (t > 1) throw e; await new Promise((s) => setTimeout(s, 600)); } } };
  const img = (f) => new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => rej(new Error('missing ' + f)); i.src = DIR + f; });
  const TY = [Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Float32Array], arr = (b, r) => new TY[r[2]](b, r[0], r[1]);
  const cols = (a, k, s, T) => { const n = a.length / k, q = new T(n * s); for (let c = 0; c < k; c++) for (let i = 0, b = c * n; i < n; i++) q[i * s + c] = a[b + i]; return q; };
  function decode(b, m) {              // -> plain arrays, y up, metres
    const n = m.v, p = arr(b, m.P), P = new Float32Array(n * 3); for (let c = 0; c < 3; c++) { let s = 0; for (let i = 0, a = c * n; i < n; i++) { s = (s + p[a + i]) & 65535; P[i * 3 + c] = m.g[c] + s * m.u; } }
    const d = arr(b, m.T), T = new Uint32Array(d.length); for (let i = 0, h = 0; i < d.length; i++) { const e = d[i]; T[i] = h - e; if (!e) h++; }
    return { v: n, t: m.t, o: m.o, P, T, N: cols(arr(b, m.N), 3, 4, Int8Array), K: arr(b, m.K), C: cols(arr(b, m.C), 3, 4, Uint8Array), U: cols(arr(b, m.U), 2, 2, Int16Array), A: m.A && arr(b, m.A), L: m.L && cols(arr(b, m.L), 3, 4, Uint8Array), W: m.W && cols(arr(b, m.W), 2, 2, Uint16Array) };
  }

  /* ---- surfaces ---- */
  const VERT = `attribute vec4 aN,aC,aL; attribute vec2 aU,aW; varying vec3 vP,vN,vC; varying vec4 vL; varying vec2 vU,vW; flat varying float vK;
    void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*aN.xyz; vC=aC.rgb; vL=vec4(aL.rgb,aC.a); vU=aU/512.; vW=aW; vK=aN.w; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const FRAG = `precision highp sampler2DArray; varying vec3 vP,vN,vC; varying vec4 vL; varying vec2 vU,vW; flat varying float vK;
    uniform float uCut,uGainIn,uReflOn,uFloorY,uLed,uMix,uTime; uniform vec3 uSky,uLamp,uSunC,LX; uniform vec4 uM[NM]; uniform sampler2DArray tA; uniform sampler2D tS,uRefl; uniform vec2 uRes;
    #ifdef LMAP
    uniform sampler2D lmap;
    #endif
    #ifdef PROBE
    uniform sampler2DArray tP; uniform vec4 pO; uniform vec3 pN,pH;
    vec3 pr(vec3 q,vec3 n){ vec2 u=((q.xz-pO.xy)/pO.z+.5)/pN.xy; float h=q.y<pH.y?clamp((q.y-pH.x)/(pH.y-pH.x),0.,1.):1.+clamp((q.y-pH.y)/(pH.z-pH.y),0.,1.); float a=min(floor(h),1.), f=h-a; vec3 s=vec3(n.x>0.?0.:1.,n.y>0.?2.:3.,n.z>0.?4.:5.), w=n*n, c=vec3(0.);
      for(int i=0;i<3;i++){ vec3 g=mix(texture(tP,vec3(u,a*6.+s[i])).rgb,texture(tP,vec3(u,(a+1.)*6.+s[i])).rgb,f); c+=w[i]*g*g; } return c*LX; }
    #endif
    vec3 mixL(vec3 l){ return uSky*l.r+uLamp*(l.g+.007)+uSunC*l.b; }
    void main(){
      if(vP.y>uCut) discard;
      int k=int(vK+.5); vec4 M=uM[k]; vec3 V=normalize(cameraPosition-vP), N=normalize(vN); bool bk=dot(N,V)<0.; if(bk) N=-N; vec3 Ng=N; float nv=clamp(dot(N,V),0.,1.), dist=length(cameraPosition-vP);
      vec4 t=texture(tA,vec3(vU/M.x,float(k))), s=texture(tS,vU*.125); bool sg=k==K_ATLAS||k==K_ATLASG;
      #ifdef LMAP
        vec3 l=texture2D(lmap,vW).rgb; l=l*l*LX;
      #else
        vec3 l=vL.rgb*vL.rgb*LX;
      #endif
      vec3 alb=pow(vC,vec3(2.2)), tl=pow(t.rgb,vec3(2.2)); if(sg&&bk){ alb=vec3(.16); sg=false; } else alb*=sg?pow(s.rgb,vec3(2.2)):tl*2.; float rough=clamp(M.y+(.5-t.a)*.5,.05,1.);
      if(M.w>0.&&dist<14.){ float h=dot(t.rgb,vec3(.333))*.010*M.w; vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); N=normalize(abs(det)*N-clamp(1.-dist/14.,0.,1.)*g); }
      vec3 E=mixL(l)*vL.a; E*=1.+(dot(N,vec3(.28,.92,.28))-dot(Ng,vec3(.28,.92,.28)))*.9;
      vec3 rd=reflect(-V,N); float F0=.04, fr=pow(1.-nv,5.), g=1.-rough;
      #ifdef PROBE
        vec3 sp=mixL(pr(vP+Ng*.12+rd*.5,rd))*mix(.55,1.,vL.a);
      #else
        vec3 sp=E*mix(.6,1.3,smoothstep(-.4,.8,rd.y));
      #endif
      float F=F0+(max(g,F0)-F0)*fr; vec3 c;
      if(M.z>.05){ float st=.82+.36*smoothstep(.1,.9,rd.y)+.22*sin(rd.x*7.+rd.z*5.+rd.y*3.)*g; vec3 ma=alb*(.30+.95*st); c=mix(alb*E,ma*mix(sp,E,.35),M.z); }
      else c=alb*E*(1.-F)+sp*F;
      #ifdef MIRR
      if(uReflOn>.5&&Ng.y>.9&&abs(vP.y-uFloorY)<.03&&rough<.62){ vec2 q=gl_FragCoord.xy/uRes; vec4 rc=textureLod(uRefl,q+N.xz*.02*(1.-step(.99,N.y)),1.0+rough*5.5); float Fm=(.045+.62*fr)*smoothstep(.66,.2,rough); c=alb*E*(1.-Fm)+rc.rgb*Fm; }
      #endif
      if(k==K_LED) c=pow(vC,vec3(2.2))*uLed;
      if(k==K_ATLAS&&vC.b<.97&&vC.r>.98&&distance(s.rgb,vec3(.608,.659,.549))<.085) discard;      // the logo sits straight on the wall, without a plate
      if(k==K_ATLASG&&!bk) c=pow(s.rgb,vec3(2.2))*(1.5+.5*uMix);
      #ifdef CAP
        c=vec3(.62,.60,.57);
      #endif
      float al=1.;
      #ifdef TRN
        float f2=.045+.9*fr; if(k==K_JALI){ float fz=step(.985,vC.g); al=vC.r<.3?.34:mix(.60,.93,fz); c=(alb*E*mix(.95,.55,fz)+sp*.05+fz*uSky*.085)*al; } else { al=clamp(f2+.05,0.,1.); c=sp*f2+E*.010; }
      #endif
      gl_FragColor=vec4(c*uGainIn,al);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;
  let MATS = null, KI = {};
  function mkMat(def, un = {}, extra = {}) {
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG.replace(/K_ATLASG/g, KI.atlasg).replace(/K_ATLAS/g, KI.atlas).replace(/K_LED/g, KI.led).replace(/K_JALI/g, KI.jali).replace(/\bNM\b/g, UN.uM.value.length), uniforms: { ...UN, LX: { value: new THREE.Vector3(...R.meta.lmax) }, ...un }, defines: def, side: THREE.DoubleSide, ...extra }); return m;
  }
  const BL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  function geo(a) {
    const g = new THREE.BufferGeometry(), A = (x, n, z) => new THREE.BufferAttribute(x, n, z); g.setAttribute('position', A(a.P, 3)); g.setAttribute('aN', A(a.N, 4)); g.setAttribute('aC', A(a.C, 4, true)); g.setAttribute('aU', A(a.U, 2)); if (a.L) g.setAttribute('aL', A(a.L, 4, true)); if (a.W) g.setAttribute('aW', A(a.W, 2, true)); g.setIndex(A(a.T, 1)); g.computeBoundingSphere(); return g;
  }
  function pair(a, mo, mt, parent) {     // one buffer, two draws: solid part and glass part
    const g = geo(a), out = []; if (a.o) { const s = a.o < a.t ? share(g) : g; s.setDrawRange(0, a.o * 3); const m = new THREE.Mesh(s, mo); out.push(m); }
    if (a.o < a.t && mt) { const s = share(g); s.setDrawRange(a.o * 3, (a.t - a.o) * 3); const m = new THREE.Mesh(s, mt); m.renderOrder = 5; out.push(m); }
    for (const m of out) { m.matrixAutoUpdate = false; parent && parent.add(m); } return out;
  }
  function share(g) { const s = new THREE.BufferGeometry(); for (const k in g.attributes) s.setAttribute(k, g.attributes[k]); s.setIndex(g.index); s.boundingSphere = g.boundingSphere; return s; }

  /* ---- light at a point, from the baked grid ---- */
  const SQ = new Float32Array(256); for (let i = 0; i < 256; i++) SQ[i] = (i / 255) ** 2;
  function probe(F, x, y, z, nx, ny, nz, out, at) {
    const q = F.pr; if (!q) { out[at] = out[at + 1] = out[at + 2] = 110; return; }
    const [NX, NZ] = q.n, h = q.h, D = q.d; let u = (x - q.o[0]) / q.s, v = (z - q.o[1]) / q.s; u = u < 0 ? 0 : u > NX - 1.001 ? NX - 1.001 : u; v = v < 0 ? 0 : v > NZ - 1.001 ? NZ - 1.001 : v;
    let w = y < h[1] ? (y - h[0]) / (h[1] - h[0]) : 1 + (y - h[1]) / (h[2] - h[1]); w = w < 0 ? 0 : w > 1.999 ? 1.999 : w; const i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k; let r0 = 0, r1 = 0, r2 = 0;
    const X = nx * nx, Yy = ny * ny, Z = nz * nz, dx = nx > 0 ? 0 : 1, dy = ny > 0 ? 2 : 3, dz = nz > 0 ? 4 : 5;
    for (let e = 0; e < 8; e++) { const wi = (e & 1 ? a : 1 - a) * (e & 2 ? b : 1 - b) * (e & 4 ? c : 1 - c); if (wi < .002) continue; const base = (((k + (e >> 2)) * NZ + j + (e >> 1 & 1)) * NX + i + (e & 1)) * 18, p = base + dx * 3, s = base + dy * 3, t = base + dz * 3, wx = wi * X, wy = wi * Yy, wz = wi * Z; r0 += SQ[D[p]] * wx + SQ[D[s]] * wy + SQ[D[t]] * wz; r1 += SQ[D[p + 1]] * wx + SQ[D[s + 1]] * wy + SQ[D[t + 1]] * wz; r2 += SQ[D[p + 2]] * wx + SQ[D[s + 2]] * wy + SQ[D[t + 2]] * wz; }
    out[at] = Math.sqrt(r0) * 255; out[at + 1] = Math.sqrt(r1) * 255; out[at + 2] = Math.sqrt(r2) * 255;
  }
  R.probe = probe;
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  /* ---- pieces ---- */
  const PN = {}, PF = {}, chunk = {};
  const loadPieces = (c, near) => { const k = (near ? 'n_' : 'f_') + c; return chunk[k] || (chunk[k] = getJ('p' + k + '.json').then(async (j) => { const b = await unpack(j), T = near ? PN : PF; for (const i in j.m) T[i] = { b, m: j.m[i] }; }).catch((e) => { chunk[k] = null; throw e; })); };
  const piece = (i, near) => { let q = near && PN[i] || PF[i]; if (!q) return null; if (q.b) { const d = decode(q.b, q.m); q = (near && PN[i] ? PN : PF)[i] = d; } return q; };
  function mergePieces(F, L, near) {       // pieces with their light -> one mesh in world coordinates
    const D = L.map((p) => piece(p[0], near)); let nv = 0, no = 0, nt = 0; D.forEach((d) => { if (d) { nv += d.v; no += d.o * 3; nt += d.t * 3; } }); if (!nv) return null;
    const a = { v: nv, t: nt / 3, o: no / 3, P: new Float32Array(nv * 3), N: new Int8Array(nv * 4), C: new Uint8Array(nv * 4), L: new Uint8Array(nv * 4), U: new Int16Array(nv * 2), T: new Uint32Array(nt) }; let v = 0, io = 0, it = no;
    for (let q = 0; q < L.length; q++) {
      const d = D[q]; if (!d) continue; const [, x, yy, z, ry, ti, , sc, y0 = F.y] = L[q], c = Math.cos(ry), s = Math.sin(ry), y = y0 + yy, tint = ti ? F.tint[ti - 1] : null;
      for (let i = 0; i < d.v; i++) {
        const px = d.P[i * 3] * sc, py = d.P[i * 3 + 1] * sc, pz = d.P[i * 3 + 2] * sc, nx = d.N[i * 4], ny = d.N[i * 4 + 1], nz = d.N[i * 4 + 2], j = v + i, X = x + px * c + pz * s, Yp = y + py, Z = z - px * s + pz * c, Nx = nx * c + nz * s, Nz = -nx * s + nz * c, k = d.K[i];
        a.P[j * 3] = X; a.P[j * 3 + 1] = Yp; a.P[j * 3 + 2] = Z; a.N[j * 4] = Nx; a.N[j * 4 + 1] = ny; a.N[j * 4 + 2] = Nz; a.N[j * 4 + 3] = k & 63;
        if (k > 63 && tint) { a.C[j * 4] = tint[0]; a.C[j * 4 + 1] = tint[1]; a.C[j * 4 + 2] = tint[2]; } else { a.C[j * 4] = d.C[i * 4]; a.C[j * 4 + 1] = d.C[i * 4 + 1]; a.C[j * 4 + 2] = d.C[i * 4 + 2]; } a.C[j * 4 + 3] = d.A ? d.A[i] : 255;
        const l = 1 / Math.max(1, Math.hypot(Nx, ny, Nz)); probe(F, X + Nx * l * .15, Yp + ny * l * .12, Z + Nz * l * .15, Nx * l, ny * l, Nz * l, a.L, j * 4); a.U[j * 2] = d.U[i * 2]; a.U[j * 2 + 1] = d.U[i * 2 + 1];
      }
      const oe = d.o * 3; for (let i = 0; i < oe; i++) a.T[io++] = d.T[i] + v; for (let i = oe; i < d.t * 3; i++) a.T[it++] = d.T[i] + v; v += d.v;
    }
    return a;
  }

  /* ---- a floor ---- */
  const CELL = 6.5;
  function floor(k) {
    if (R.floors[k]) return R.floors[k]; const S = R.meta.fl[k], F = R.floors[k] = { k, y: S.y, S, tint: S.tints.map(hex), g: new THREE.Group(), gs: new THREE.Group(), cells: [], doors: [], state: 0, near: 0, pr: null }; F.g.visible = false; F.g.add(F.gs); R.group.add(F.g);
    F.load = (async () => {
      const [j, , , lm] = await Promise.all([getJ(`fl_${k}.json`), loadPieces('all', false), loadPieces(k, false), img(`lm_${k}${M_}`)]), b = await unpack(j), m = j.m;
      if (m.probe) { const p = m.probe; F.pr = { o: p.o, s: p.s, n: p.n, h: p.h, d: arr(b, p.d) }; }
      if (m.lab) F.lab = { ...m.lab, d: arr(b, m.lab.d) };
      const t = new THREE.Texture(lm); t.flipY = false; t.anisotropy = Math.min(4, MAXANI); t.needsUpdate = true; if (renderer.initTexture) renderer.initTexture(t); const pu = {}, df = {};
      if (F.pr && !LITE) { const [nx, nz, nh] = F.pr.n, q = new Uint8Array(nx * nz * nh * 6 * 4); for (let h = 0; h < nh; h++) for (let i = 0; i < nx * nz; i++) for (let d = 0; d < 6; d++) { const s = ((h * nz * nx + i) * 6 + d) * 3, e = ((h * 6 + d) * nz * nx + i) * 4; q[e] = F.pr.d[s]; q[e + 1] = F.pr.d[s + 1]; q[e + 2] = F.pr.d[s + 2]; q[e + 3] = 255; } const ta = new THREE.DataArrayTexture(q, nx, nz, nh * 6); ta.format = THREE.RGBAFormat; ta.magFilter = ta.minFilter = THREE.LinearFilter; ta.needsUpdate = true; Object.assign(pu, { tP: { value: ta }, pO: { value: new THREE.Vector4(F.pr.o[0], F.pr.o[1], F.pr.s, 0) }, pN: { value: new THREE.Vector3(nx, nz, 0) }, pH: { value: new THREE.Vector3(...F.pr.h) } }); df.PROBE = 1; }
      F.mv = mkMat({ ...df, MIRR: 1 }, pu); F.ml = mkMat({ ...df, LMAP: 1, MIRR: 1 }, { ...pu, lmap: { value: t } }); F.mt = mkMat({ ...df, TRN: 1 }, pu, BL); F.mc = mkMat({ CAP: 1 }, {}, { side: THREE.DoubleSide });
      const dec = (q) => { const d = decode(b, q); for (let i = 0; i < d.v; i++) { d.N[i * 4 + 3] = d.K[i] & 63; d.C[i * 4 + 3] = 255; } if (!d.L) d.L = new Uint8Array(d.v * 4).fill(120); return d; };
      const db = dec(m.b); delete db.L; pair(db, F.ml, F.mt, F.gs); const dm = dec(m.m); pair(dm, F.mv, F.mt, F.gs);
      if (m.g) { const d = dec(m.g); for (let i = 0; i < d.v; i++) probe(F, d.P[i * 3], d.P[i * 3 + 1], d.P[i * 3 + 2], d.N[i * 4] / 127, d.N[i * 4 + 1] / 127, d.N[i * 4 + 2] / 127, d.L, i * 4); pair(d, F.mv, F.mt, F.gs); }
      F.cap = pair(dec(m.c), F.mc, null, F.g)[0]; F.cap.visible = false;
      const G = {}, pl = S.pl; for (let i = 0; i < pl.length; i += 8) { const p = pl.slice(i, i + 8), q = Math.floor(p[1] / CELL) + '_' + Math.floor(p[3] / CELL); (G[q] = G[q] || []).push(p); }
      for (const q in G) { const L = G[q]; let x = 0, z = 0; L.forEach((p) => { x += p[1] / L.length; z += p[3] / L.length; }); F.cells.push({ L, x, z, lod: -1, want: 0, m: null }); }
      buildDoors(F); F.state = 1; if (R.onfloor) R.onfloor(k); return F;
    })().catch((e) => { console.warn('floor', k, e); delete R.floors[k]; R.group.remove(F.g); return null; });
    return F;
  }
  function buildCell(F, c, lod) {
    const a = mergePieces(F, c.L, lod > 0); if (c.m) for (const m of c.m) { F.g.remove(m); m.geometry.dispose(); } c.m = a ? pair(a, F.mv, F.mt, F.g) : []; c.lod = lod;
  }

  /* ---- doors ---- */
  function flipSigns(q) {       // the second leaf of a pair is a mirrored first leaf: its signs must still read the right way round
    if (q.UF) return q.UF; const U = q.UF = q.U.slice(), pa = new Int32Array(q.v).map((_, i) => i), f = (i) => { while (pa[i] !== i) i = pa[i] = pa[pa[i]]; return i; }, box = {};
    for (let i = 0; i < q.t * 3; i += 3) { const A = q.T[i], B = q.T[i + 1], C = q.T[i + 2]; if (q.K[A] !== KI.atlas && q.K[A] !== KI.atlasg) continue; pa[f(B)] = f(A); pa[f(C)] = f(A); }
    for (let i = 0; i < q.v; i++) if (q.K[i] === KI.atlas || q.K[i] === KI.atlasg) { const b = box[f(i)] = box[f(i)] || [1e9, -1e9]; b[0] = Math.min(b[0], q.U[i * 2]); b[1] = Math.max(b[1], q.U[i * 2]); }
    for (let i = 0; i < q.v; i++) if (q.K[i] === KI.atlas || q.K[i] === KI.atlasg) { const b = box[f(i)]; U[i * 2] = b[0] + b[1] - q.U[i * 2]; } return U;
  }
  function buildDoors(F) {
    F.S.D.forEach((d) => {
      const D = { d, x: d.x, z: d.z, y: F.y + (d.dy || 0), k: d.k, t: 0, want: 0, L: [], built: 0 };
      D.make = (near) => {
        for (const l of D.L) for (const m of l.m) { F.g.remove(m); m.geometry.dispose(); } D.L = [];
        for (const l of d.L) { const [id, x, z, ry, mode, a, b, mz] = l, q = piece(id, near); if (!q) continue; const n = { v: q.v, t: q.t, o: q.o, P: q.P, N: q.N.slice(), C: q.C.slice(), U: mz < 0 ? flipSigns(q) : q.U, T: q.T, L: new Uint8Array(q.v * 4) }, c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < q.v; i++) { const nx = q.N[i * 4] / 127, ny = q.N[i * 4 + 1] / 127, nz = q.N[i * 4 + 2] / 127 * mz, pz = q.P[i * 3 + 2] * mz, Nx = nx * c + nz * s, Nz = -nx * s + nz * c; n.N[i * 4 + 3] = q.K[i] & 63; n.C[i * 4 + 3] = q.A ? 90 + q.A[i] * .647 : 255; probe(F, x + q.P[i * 3] * c + pz * s + Nx * .45, D.y + q.P[i * 3 + 1], z - q.P[i * 3] * s + pz * c + Nz * .45, Nx, ny, Nz, n.L, i * 4); } D.L.push({ x, z, ry, mode, a, b, mz, m: pair(n, F.mv, F.mt, F.g) }); }
        D.built = near ? 2 : 1; D.set(D.t);
      };
      D.set = (t) => { D.t = t; const e = t * t * (3 - 2 * t); for (const l of D.L) for (const m of l.m) { m.position.set(l.x + (l.mode === 's' ? l.a * e : 0), D.y, l.z + (l.mode === 's' ? l.b * e : 0)); m.rotation.y = l.ry + (l.mode === 'r' ? l.a * e : 0); m.scale.z = l.mz; m.updateMatrix(); m.updateMatrixWorld(true); } };
      F.doors.push(D); D.make(false);
    });
  }

  /* ---- people ---- */
  const PV = `attribute vec4 iP; attribute vec4 iR; attribute vec3 iL; uniform vec4 uv4[NS]; uniform vec4 ft[NF]; uniform vec2 aw; uniform float shd; uniform vec3 uSun; varying vec2 vU; varying vec3 vL; varying float vF, vO; uniform float uCut; uniform int offA, offR;
    void main(){ int sh=int(iR.y)&31; vec3 d=cameraPosition-iP.xyz; vec3 dd=shd>.5?uSun:d; float az=atan(dd.x,dd.z)-iR.x; az=mod(az+3.14159265,6.2831853)-3.14159265; float s=az>0.?1.:0., a=abs(az)/.78539816; float v=floor(a+.5); int j=sh*6+(v==1.&&s>.5?5:int(v)); bool fl=s>.5&&(v==2.||v==3.);
      vec4 u=uv4[j]; float fo=ft[j/4][j-(j/4)*4]; vec3 z=vec3((u.z-u.x)*aw.x,(u.y-u.w)*aw.y,fo)*iP.w; vec2 q=position.xy; float fx=(fl?1.:-1.)*fo*z.x; vec3 r=normalize(vec3(dd.z,0.,-dd.x)); float hd=max(length(d.xz),.01), el=clamp(atan(d.y-.9,hd)-.45,0.,.75)*(1.-shd); vec3 f=vec3(d.x/hd,0.,d.z/hd), up=vec3(0.,cos(el),0.)-f*sin(el);
      vec3 p=iP.xyz+r*((q.x)*z.x+fx)+up*q.y*z.y; if(shd>.5){ vec3 g=iP.xyz+r*((q.x)*z.x+fx); float h=q.y*z.y; p=g-uSun*(h/uSun.y); p.y=iP.y+.014; }
      vU=vec2(mix(u.x,u.z,fl?.5-q.x:q.x+.5),mix(u.w,u.y,q.y)); vL=iL; vF=iR.z; vO=iR.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(iP.y+.4>uCut||(shd>.5&&iR.z<.5)||(offR==1&&iR.y>31.5)||(shd<.5&&((offA>>sh)&1)==1)) gl_Position=vec4(2.,2.,2.,1.); }`;
  const PG = `uniform sampler2D map; varying vec2 vU; varying vec3 vL; varying float vF, vO; uniform float shd,uGainIn,uGain,uMix; uniform vec3 uSky,uLamp,uSunC,sunD,skyD,skyN;
    void main(){ vec4 t=texture2D(map,vU); if(shd>.5){ if(t.a<.05) discard; gl_FragColor=vec4(0.,0.,0.,t.a*.62*(1.-uMix)); return; }
      float a=(t.a-.45)/max(fwidth(t.a),1e-4)+.5; if(a<.06) discard; vec3 al=pow(t.rgb,vec3(2.2))*1.12, E=vF<-.5?(uSky*vL.r+uLamp*vL.g+uSunC*vL.b)*uGainIn:mix(sunD*.52*vF+skyD*(.10+.72*vO),skyN*1.3*(.45+.55*vO),uMix)*uGain; gl_FragColor=vec4(al*E,clamp(a,0.,1.));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;
  const BV = `attribute vec4 iP; attribute vec4 iR; varying vec2 vQ; uniform float uCut; uniform int offR; void main(){ vQ=position.xy*2.; float r=.34*iP.w; gl_Position=projectionMatrix*viewMatrix*vec4(iP.x+position.x*2.*r,iP.y+.012,iP.z+position.y*2.*r,1.); if(iP.y+.4>uCut||(offR==1&&iR.y>31.5)) gl_Position=vec4(2.); }`, BF = `varying vec2 vQ; void main(){ float d=length(vQ); gl_FragColor=vec4(0.,0.,0.,.42*pow(clamp(1.-d,0.,1.),1.4)); }`;
  const A2C = { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const BLK = [[-34.2, 0, -16.7, 30.5, 20, 17.2], [12.2, 0, 18.4, 40, 20, 46.8], [-22.6, 18, -12.7, -15.6, 21.6, -6.2]];
  const inBox = (p, s, b) => { let a = 0, z = 1e9; for (let i = 0; i < 3; i++) { const q = 1 / s[i], t1 = (b[i] - p[i]) * q, t2 = (b[i + 3] - p[i]) * q; a = Math.max(a, Math.min(t1, t2)); z = Math.min(z, Math.max(t1, t2)); } return z > a; };
  let PMAP = null; const quad = (y0) => new THREE.Float32BufferAttribute([-.5, y0, 0, .5, y0, 0, .5, y0 + 1, 0, -.5, y0 + 1, 0], 3);
  function people(k, L, F, parent) {
    if (!L || !L.length) return []; const n = L.length, P = new Float32Array(n * 4), Q = new Float32Array(n * 4), C = new Float32Array(n * 3), tmp = [0, 0, 0], S = U.sun.value.toArray();
    L.forEach((p, i) => { const [s, x, y, z, ry, sc, sn, sk] = p; let op = 1; P.set([x, y, z, sc], i * 4); let f = -1; if (!F) { f = sn != null ? sn : BLK.some((b) => inBox([x, y + 1, z], S, b)) ? 0 : 1; op = sk != null ? sk : 1; } else { let a = [0, 0, 0]; const U1 = y + .8 > F.y + 2.6 && over(k) || F; for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) { probe(U1, x, y + .8, z, d[0], d[1], d[2], tmp, 0); for (let c = 0; c < 3; c++) a[c] += (tmp[c] / 255) ** 2 * R.meta.lmax[c] / 5; } const L0 = a[0] * 6.355 + a[1] * 6.16 + a[2] * 4.963, L1 = Math.hypot(L0, .23); if (L0 < .02) a = [.012, .024, 0]; else a = a.map((v) => v * L1 / L0); C.set(a, i * 3); } /* nobody stands in the dark: faces and clothes always keep some light */ Q.set([ry, s + R.life.mark(k, p), f, op], i * 4); });
    const ns = R.meta.sheets.length * 6, uv4 = [], fo = [], ft = []; R.meta.sheets.forEach((s) => s.v.forEach((v) => { uv4.push(new THREE.Vector4(v[0], 1 - v[1], v[2], 1 - v[3])); fo.push(v[6]); })); const v0 = R.meta.sheets[0].v[0], aw = new THREE.Vector2(v0[4] / (v0[2] - v0[0]), v0[5] / (v0[3] - v0[1])); while (fo.length % 4) fo.push(0); for (let i = 0; i < fo.length; i += 4) ft.push(new THREE.Vector4(...fo.slice(i, i + 4)));
    const sh = R.meta.sheets, stand = L.map((p, i) => i).filter((i) => !/seat|floor|sit|desk|listen/.test(sh[L[i][0]].n)); const inst = (g, nm, A, c, idx) => g.setAttribute(nm, new THREE.InstancedBufferAttribute(idx ? new Float32Array(idx.flatMap((i) => [...A.slice(i * c, i * c + c)])) : A, c));
    const mk = (idx, y0, mat, ro) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad(y0)); g.setIndex([0, 1, 2, 0, 2, 3]); inst(g, 'iP', P, 4, idx); inst(g, 'iR', Q, 4, idx); inst(g, 'iL', C, 3, idx); g.instanceCount = idx ? idx.length : n; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = ro; parent.add(m); return m; };
    const un = { map: { value: PMAP }, uv4: { value: uv4 }, ft: { value: ft }, aw: { value: aw }, offA: UN.offA, offR: UN.offR, uSun: U.sun, uGain: U.gain, uMix: U.mix, uCut: UN.uCut, uGainIn: UN.uGainIn, uSky: UN.uSky, uLamp: UN.uLamp, uSunC: UN.uSunC, sunD: { value: new THREE.Vector3(.86, .83, .76) }, skyD: { value: new THREE.Vector3(.30, .35, .42) }, skyN: { value: new THREE.Vector3(.19, .18, .22) } }, vs = PV.replace(/NS/g, ns).replace(/NF/g, ft.length), out = [];
    out.push(mk(null, 0, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: PG, uniforms: { ...un, shd: { value: 0 } }, side: THREE.DoubleSide, ...A2C }), 1));
    if (stand.length) out.push(mk(stand, -.5, new THREE.ShaderMaterial({ vertexShader: BV, fragmentShader: BF, uniforms: { uCut: UN.uCut, offR: UN.offR }, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 4));
    if (!F && stand.length) { const m = mk(stand, 0, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: PG, uniforms: { ...un, shd: { value: 1 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false }), 4); out.push(m); }
    if (R.life.D) R.life.reg(k, L, parent, { P, Q, C }); return out;
  }

  /* ---- walking map: heights of every place a person can stand, in layers ---- */
  const NAV = { b: [], ground(x, z, y, up = .27, dn = .34) {
    const i = Math.floor((x - NAV.o[0]) / NAV.s), j = Math.floor((z - NAV.o[1]) / NAV.s); let best = null; for (const [a, e, w, h, y0, g] of NAV.b) { if (y0 > y + up || y0 + 1.6 < y - dn) continue; const p = i - a, q = j - e; if (p < 0 || q < 0 || p >= w || q >= h) continue; const v = g[p * h + q]; if (!v) continue; const Y = y0 + (v - 1) / 100; if (Y <= y + up && Y >= y - dn && (best === null || Y > best)) best = Y; } return best; } };
  R.nav = NAV; R.blocked = null;
  R.near = (x, z, y, r = 2, up = .6, dn = .6, ok = null) => { let b = null, bd = 1e9; for (let d = 0; d <= r; d += .15) { for (let a = 0; a < 6.28; a += .5) { const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, g = NAV.ground(X, Z, y, up, dn); if (g !== null && d < bd && (!ok || ok(X, Z))) { b = [X, g, Z]; bd = d; } } if (b) return b; } return b; };
  R.move = (p, dx, dz) => {              // p {x,y,z} feet; slides along walls and round people
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .07)); dx /= n; dz /= n; let mv = false, soft = false; const ok = (x, z) => { const g = NAV.ground(x, z, p.y); if (g === null || (o.block && o.block(p, x, z))) return null; if (!soft) for (const q of R.folk || []) if (Math.abs(q[1] - p.y) < .9) { const a = (x - q[0]) ** 2 + (z - q[2]) ** 2; if (a < .11 && a < (p.x - q[0]) ** 2 + (p.z - q[2]) ** 2) return null; } for (const d of R.shut || []) if (Math.abs(d.y - p.y) < 1 && Math.abs(d.d.ax === 'x' ? z - d.z : x - d.x) < .2 && Math.abs(d.d.ax === 'x' ? x - d.x : z - d.z) < d.d.w / 2 + .1) return null; return g; };
    for (let i = 0; i < n; i++) { let g = ok(p.x + dx, p.z + dz); if (g !== null) { p.x += dx; p.z += dz; p.y = g; mv = true; continue; } const L = Math.hypot(dx, dz) || 1; let done = false; for (const a of [.35, -.35, .7, -.7, 1.05, -1.05, 1.4, -1.4]) { const c = Math.cos(a), s = Math.sin(a), X = (dx * c - dz * s) * c, Z = (dx * s + dz * c) * c; if (Math.hypot(X, Z) / L < .12) continue; g = ok(p.x + X, p.z + Z); if (g !== null) { p.x += X; p.z += Z; p.y = g; mv = done = true; break; } } if (!done) { if (soft || !(R.folk || []).length) break; soft = true; i--; } }     // nobody can be walled in by a group: squeeze past
    return mv; };

  /* ---- where am I ---- */
  let MSK = null; R.inside = (x, y, z) => { if (!MSK) return null; const l = Math.floor((y + .5 + 3.35) / 3.6), i = Math.floor((x + 32) * 10), j = Math.floor((z + 17) * 10); if (l < 0 || l > 5 || i < 0 || j < 0 || i >= 720 || j >= 640) return null; return (MSK[j * 720 + i] >> l) & 1 ? LV[l] + (z > 19 && x > 14 ? '_annex' : '_main') : null; };
R.room = (k, x, z) => { const F = R.floors[k], q = F && F.lab; if (!q) return null; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const i = Math.floor((x - q.o[0]) / q.s) + a, j = Math.floor((z - q.o[1]) / q.s) + b; if (i < 0 || j < 0 || i >= q.w || j >= q.h) continue; const c = q.d[j * q.w + i]; if (c) return F.S.rooms[c - 1] || null; } return null; };

  /* ---- loading ---- */
  R.load = () => R._l || (R._l = (async () => {
    const [meta, nav, tex, gl, atl, ppl, msk] = await Promise.all([getJ('meta.json'), getJ('nav.json'), img('tex' + M_), img('gloss' + M_), img('atlas' + M_), img('people' + M_), img('mask.webp')]); R.meta = meta;
    const px = (im) => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    { const d = px(msk); MSK = new Uint8Array(d.length / 4); for (let i = 0; i < MSK.length; i++) MSK[i] = d[i * 4]; const t = new THREE.DataTexture(new Uint8Array(MSK), 720, 640, THREE.RedFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.hole.tex.value = t; meta.mask.doors.forEach((b, i) => { U.hole.a.value[i].set(b[0], b[1], b[2]); U.hole.b.value[i].set(b[3], b[4], b[5]); });
      const W = meta.mask.win0 || [], c = new THREE.Vector3(), v = new THREE.Vector3(); const G0 = o.ground; if (G0) G0.updateMatrixWorld(true), G0.traverse((m) => { if (!m.isMesh || !/winroom/.test(m.name)) return; const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, g = new Float32Array(p.count); for (let i = 0; i < n; i += 3) { const T = [0, 1, 2].map((q) => ix ? ix.getX(i + q) : i + q); c.set(0, 0, 0); T.forEach((q) => c.add(v.fromBufferAttribute(p, q).applyMatrix4(m.matrixWorld))); c.divideScalar(3); const w = W.find((b) => c.x > b[0] - .04 && c.y > b[1] - .04 && c.z > b[2] - .04 && c.x < b[3] + .04 && c.y < b[4] + .04 && c.z < b[5] + .04); if (w) T.forEach((q) => { g[q] = w[6]; }); } m.geometry.setAttribute('aG', new THREE.BufferAttribute(g, 1)); }); }
    { const n = meta.mats.length, S = LITE ? 256 : 512, a = px(tex), g = px(gl), W = 2 * S, q = new Uint8Array(S * S * 4 * n); for (let m = 0; m < n; m++) { const ox = m % 2 * S, oy = (m >> 1) * S; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = ((oy + y) * W + ox + x) * 4, e = ((m * S + y) * S + x) * 4; q[e] = a[s]; q[e + 1] = a[s + 1]; q[e + 2] = a[s + 2]; q[e + 3] = g[(((oy + y) >> 1) * S + ((ox + x) >> 1)) * 4]; } }
      const t = new THREE.DataArrayTexture(q, S, S, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(MAXANI, LITE ? 2 : 8); t.needsUpdate = true; UN.tA.value = t; UN.uM.value = meta.mats.map((m) => new THREE.Vector4(m[1], m[2], m[3], m[4])); meta.mats.forEach((m, i) => { KI[m[0]] = i; }); }
    { const t = new THREE.Texture(atl); t.flipY = false; t.anisotropy = Math.min(MAXANI, 8); t.needsUpdate = true; UN.tS.value = t; const p = new THREE.Texture(ppl); p.anisotropy = 4; p.needsUpdate = true; PMAP = p; }
    { const b = await unpack(nav); NAV.o = nav.o; NAV.s = nav.s; NAV.b = nav.b.map(([a, e, w, h, y, r]) => { const s = arr(b, r), g = new Uint16Array(w * h); for (let i = 0; i < w; i++) { let v = 0; for (let j = 0; j < h; j++) { v = (v + s[i * h + j]) & 65535; g[i * h + j] = v; } } return [a, e, w, h, y, g]; }); }
    R.tone(U.mix.value); await R.life.info().catch((e) => { console.warn('moving people unavailable', e); }); R.ready = true; return R;
  })().catch((e) => { R._l = null; throw e; }));

  /* outdoor signs, hydrants and people stand with the outside model */
  R.outdoor = async () => { if (R.out) return R.out; await R.load(); await Promise.all([loadPieces('all', false), loadPieces('OUT_main', false), loadPieces('all', true), loadPieces('OUT_main', true)]); const S = R.meta.fl.OUT_main, F = { k: 'OUT', y: 0, tint: S.tints.map(hex), pr: null }, L = []; for (let i = 0; i < S.pl.length; i += 8) L.push(S.pl.slice(i, i + 8)); const g = R.out = new THREE.Group(), a = mergePieces(F, L, true), S0 = U.sun.value.toArray();
    const O = R.meta.olit || []; for (let i = 0; i < a.v; i++) { const x = a.P[i * 3], z = a.P[i * 3 + 2], n = [a.N[i * 4] / 127, a.N[i * 4 + 1] / 127, a.N[i * 4 + 2] / 127]; let bd = 1e9, sn = 1, sk = .5; for (const o of O) { const d = (o[0] - x) ** 2 + (o[1] - z) ** 2; if (d < bd) { bd = d; sn = o[2]; sk = o[3]; } }
      a.L[i * 4] = Math.sqrt(.055 * (.10 + .72 * sk) * (1 + .35 * n[1]) / R.meta.lmax[0]) * 255; a.L[i * 4 + 1] = Math.sqrt(.012 / R.meta.lmax[1]) * 255; a.L[i * 4 + 2] = Math.sqrt(.17 * sn * Math.max(0, n[0] * S0[0] + n[1] * S0[1] + n[2] * S0[2]) / R.meta.lmax[2]) * 255; }
    const un = { uGainIn: U.gain }; pair(a, mkMat({}, un), mkMat({ TRN: 1 }, un, BL), g); R.ppl = new THREE.Group(); people('OUT', R.meta.people.OUT, null, R.ppl); g.add(R.ppl); return g; };

  /* ---- what is shown ---- */
  R.show = (list, opt = {}) => {       // list of floor keys, first = the one being looked at
    R.sel = list; UN.uCut.value = opt.cut ?? 1e4; for (const k in R.floors) { const F = R.floors[k], on = list.includes(k); F.g.visible = on; F.rank = on ? list.indexOf(k) : 99; } R.group.visible = list.length > 0; for (const k of list) { const F = floor(k); F.g.visible = true; F.rank = list.indexOf(k); }
    R.opt = opt; for (const k of list) { const F = R.floors[k]; if (F.cap) F.cap.visible = !!opt.cap && F.rank < (opt.full || 1); }
  };
  R.preload = async (list, cb) => { let n = 0; for (const k of list) { await floor(k).load; n++; cb && cb(n / list.length); } };
  const near3 = (c) => (R.life.OF ? R.life.OF.folk : R.life.folk('OUT')).filter((p) => Math.abs(p[0] - c.x) < 3 && Math.abs(p[2] - c.z) < 3);
  let queue = [], acc = 0;
  function over(k) { const [l, b] = k.split('_'), U = R.floors[R.LV[R.LV.indexOf(l) + 1] + '_' + b]; return U && U.pr ? U : null; }      // the floor above, once its light is there
  R.stepGates = (dt, who) => { for (const D of o.gates || []) { const e = who && Math.abs(who.y - D.y) < 2 ? Math.hypot(D.x - who.x, 2.5 * Math.max(0, Math.abs(D.z - who.z) - D.d.w / 2)) : 99; D.want = D.hold || e < D.r + (D.want ? .4 : 0) ? 1 : 0; if (D.t !== D.want) D.set(D.want > D.t ? Math.min(1, D.t + dt / D.sp) : Math.max(0, D.t - dt / D.sp / 1.2)); } };      // gates open for whoever comes near, on foot or by car
  R.update = (cam, dt, who) => {         // near pieces in full detail, doors, people; a few milliseconds per frame
    if (!R.ready || !R.sel || !R.sel.length) { R.shut = who ? (o.gates || []).filter((D) => D.t < .35) : []; R.folk = R.out && who ? near3(cam.position) : []; return; } const NR = (R.opt.nearR || (LITE ? 4.5 : 9)), c = cam.position; acc += dt; const t0 = performance.now();
    R.sel.forEach((k, r) => {
      const F = R.floors[k]; if (!F || !F.state) return; if (F.cap) F.cap.visible = !!R.opt.cap && r < (R.opt.full || 1); const main = r < (R.opt.full || 1) && Math.abs(c.y - F.y) < (R.opt.cut < 1e3 ? 60 : 5);
      if (!F.ppl && (k !== 'B1_main' || !R.sel.includes('L00_main') || over(k))) { F.ppl = people(k, R.meta.people[k] || [], F, F.g); F.folk = R.life.folk(k).slice(); }
      for (const q of F.cells) { const d = Math.hypot(q.x - c.x, q.z - c.z, R.opt.cut < 1e3 ? c.y - F.y : 0), show = r < (R.opt.furn || 3); let w = show ? 0 : -2; if (main && d < NR + (q.lod === 1 ? 2.5 : 0)) w = F.near === 2 ? 1 : (F.near || (F.near = 1, Promise.all([loadPieces('all', true), loadPieces(k, true)]).then(() => { F.near = 2; }).catch(() => { F.near = 0; })), 0); if (w === -2) { if (q.m) q.m.forEach((m) => { m.visible = false; }); continue; } if (q.m) q.m.forEach((m) => { m.visible = true; }); if (q.lod !== w && !(q.lod === 1 && w === 0 && d < NR + 2.5)) queue.push([d + r * 8 + (q.lod < 0 ? 0 : 6), F, q, w]); }
      for (const D of F.doors) {
        const d = Math.hypot(D.x - c.x, D.z - c.z), v = d < 26 && r < 3; D.L.forEach((l) => l.m.forEach((m) => { m.visible = v || R.opt.cut < 1e3; })); if (v && d < 7 && main && F.near === 2 && D.built === 1) { D.make(true); }
        if (who) { const e = Math.hypot(D.x - who.x, D.z - who.z), same = Math.abs(D.y - who.y) < 1.4; if (D.d.lock) D.want = 0; else if (D.k === 'lift') D.want = R.lift ? 0 : same && e < 1.75 ? 1 : 0; else D.want = same && e < (D.want ? 2.1 : 1.85) ? 1 : 0; } else D.want = R.opt.cut < 1e3 && !D.d.lock && D.k !== 'lift' ? .55 : 0;
        if (D.t !== D.want) { const s = dt / (D.k === 'lift' ? 1.1 : .75); D.set(D.want > D.t ? Math.min(D.want, D.t + s) : Math.max(D.want, D.t - s * .8)); }
      }
    });
    R.shut = who ? (o.gates || []).filter((D) => D.t < .35) : []; R.folk = []; R.sel.forEach((k) => { const F = R.floors[k]; if (F && F.state) { if (who) for (const D of F.doors) if ((D.d.lock || D.t < .35) && Math.abs(D.x - c.x) < 3 && Math.abs(D.z - c.z) < 3) R.shut.push(D); if (F.folk) R.folk.push(...F.folk.filter((p) => Math.abs(p[0] - c.x) < 3 && Math.abs(p[2] - c.z) < 3)); } }); if (R.out && who) R.folk.push(...near3(c));
    if (queue.length) { queue.sort((a, b) => a[0] - b[0]); for (const [, F, q, w] of queue) { buildCell(F, q, w); if (performance.now() - t0 > (R.opt.fast ? 200 : 7)) break; } R.busy = queue.length > 1; queue = []; } else R.busy = false;
  };

  /* ---- polished floors mirror the room: a second, small picture from below the floor ---- */
  let RT = null; const mc = new THREE.PerspectiveCamera(), pl = new THREE.Plane(), v0 = new THREE.Vector3(), q4 = new THREE.Vector4(), cp = new THREE.Vector4();
  R.mirror = (cam, y, on) => {
    UN.uReflOn.value = 0; if (LITE || !on || !R.sel || !R.sel.length || cam.position.y < y + .2) return; const s = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, s.x >> 1), h = Math.max(2, s.y >> 1);
    if (!RT || RT.width !== w || RT.height !== h) { RT && RT.dispose(); RT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); }
    UN.uRes.value.set(s.x, s.y); UN.uRefl.value = null; cam.updateMatrixWorld(); mc.projectionMatrix.copy(cam.projectionMatrix); const M = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); mc.matrixAutoUpdate = false; mc.matrixWorld.multiplyMatrices(M, cam.matrixWorld); mc.matrixWorldInverse.copy(mc.matrixWorld).invert(); mc.matrix.copy(mc.matrixWorld);
    pl.set(new THREE.Vector3(0, 1, 0), -(y + .012)); pl.applyMatrix4(mc.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const p = mc.projectionMatrix.elements; q4.set((Math.sign(cp.x) + p[8]) / p[0], (Math.sign(cp.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); cp.multiplyScalar(2 / cp.dot(q4)); p[2] = cp.x; p[6] = cp.y; p[10] = cp.z + 1; p[14] = cp.w; mc.projectionMatrixInverse.copy(mc.projectionMatrix).invert();
    const vis = []; for (const ch of scene.children) if (ch !== R.group && ch.visible && !(R.opt.keep || []).includes(ch)) { vis.push(ch); ch.visible = false; } const bg = scene.background, au = scene.autoUpdate, ma = mc.matrixWorldAutoUpdate; mc.matrixWorldAutoUpdate = false; const cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc); const d = 1 - U.mix.value; renderer.setClearColor(new THREE.Color(1.9 * d + .03, 2.1 * d + .035, 2.4 * d + .05), 1);
    const rt = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(RT); renderer.clear(); renderer.render(scene, mc); renderer.setRenderTarget(rt); renderer.setClearColor(cc, ca); renderer.shadowMap.autoUpdate = sh; mc.matrixWorldAutoUpdate = ma; vis.forEach((c) => { c.visible = true; }); scene.background = bg; UN.uRefl.value = RT.texture; UN.uReflOn.value = 1; UN.uFloorY.value = y;
  };
  R.floor = floor; R.LV = LV; R.LY = LY; R.KEYS = KEYS; R.kit = { UN, unpack, getJ, img, arr, probe, A2C, shade: (p) => BLK.some((b) => inBox(p, U.sun.value.toArray(), b)) }; R.life = window.KGKLife({ THREE, LITE, MAXANI, R, U, renderer, scene }); R.live = window.KGKLive ? window.KGKLive({ THREE, LITE, MAXANI, R, U, renderer }) : null; return R;
};
