/* KGK cars: they come down Hans Marg, turn in at the south gate, go down the ramp to the basement drop-off and leave by the north gate.
   Nothing is parked at the entry. Cars keep their distance, wait at the gates and stop for anyone on foot. */
window.KGKCars = async function (o) {
  'use strict';
  const { THREE, LITE, CAMPUS, parent } = o, U = CAMPUS.U, D = await (await fetch('campus/car.json')).json(), A = CAMPUS.data.open;
  const raw = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
  const geo = (m) => { const g = new THREE.BufferGeometry(), P = raw(m.P, Uint16Array), p = new Float32Array(m.n * 3); for (let i = 0; i < p.length; i++) p[i] = m.o[i % 3] + P[i] * m.s[i % 3]; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(raw(m.N, Int8Array), 4, true)); g.setAttribute('kd', new THREE.BufferAttribute(raw(m.K, Uint8Array), 1)); g.setIndex(new THREE.BufferAttribute(raw(m.I, Uint16Array), 1)); g.computeBoundingSphere(); return g; };
  const GB = geo(D.body), GW = geo(D.wheel), v3 = (a) => new THREE.Vector3(...a);
  /* number plates: made-up numbers */
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const cx = cv.getContext('2d'); cx.fillStyle = '#F4F4F0'; cx.fillRect(0, 0, 256, 512); cx.fillStyle = '#15171A'; cx.font = '600 32px Arial, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; for (let i = 0; i < 8; i++) { cx.fillText('RJ 00 AA 00' + (17 + i * 9), 128, i * 64 + 34, 236); cx.strokeStyle = '#333'; cx.lineWidth = 3; cx.strokeRect(3, i * 64 + 3, 250, 58); }
  const plate = new THREE.CanvasTexture(cv); plate.anisotropy = 4;
  const PARS = `varying vec3 vLP,vLN; varying float vKD; uniform vec3 uPaint,sunD,skyD,skyN; uniform vec4 uLt; uniform float uPl; uniform sampler2D plT; float cRough,cGlow,cMet; vec3 cGC;
    float sdL(vec2 p,vec2 a,vec2 b){ vec2 d=normalize(b-a); return d.y*(p.x-a.x)-d.x*(p.y-a.y); }
    float aa(float d){ float w=max(fwidth(d),1e-4); return clamp(.5-d/w,0.,1.); }
    float bx(vec2 p,vec2 c,vec2 h,float r){ vec2 q=abs(p-c)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
    vec3 carC(){ vec3 p=vLP, n=normalize(vLN); float az=abs(p.z), k=floor(vKD+.5); cRough=.24; cGlow=0.; cMet=.35; cGC=vec3(0.);
      if(k>.5){ if(k<1.5){ cRough=.92; cMet=0.; return vec3(.012); } if(k<2.5){ cRough=.3; cMet=.8; return vec3(.55,.57,.6); } if(k<3.5){ cRough=.7; cMet=0.; return vec3(.013); } if(k<4.5) return uPaint; cRough=.25; cMet=.9; return vec3(.6); }
      vec2 s=p.xy; float side=smoothstep(.36,.48,abs(n.z)), wd=min(length(s-vec2(${D.wx[0]},${D.wr})),length(s-vec2(${D.wx[1]},${D.wr}))); if(az>.5&&wd<${D.ar}) discard;
      vec3 c=uPaint; float belt=.965-.014*p.x;
      /* seams */ float dr=1e3; if(p.y>.37&&p.y<belt+.02){ dr=min(abs(p.x-.80+.05*smoothstep(.55,.40,p.y)),abs(p.x+.36)); dr=min(dr,max(abs(p.x+1.24-.32*smoothstep(.86,.52,p.y)),.55-p.y)); } if(p.x<.80&&p.x>-1.0) dr=min(dr,abs(p.y-.375)); if(p.y>belt) dr=1e3;
      float seam=side*aa(dr-.0032); if(n.y>.5&&p.x>1.02&&p.x<2.0) seam=max(seam,aa(abs(az-(.70-.05*(p.x-1.)))-.003)); if(p.x>1.9&&n.y<.75&&az<.70) seam=max(seam,aa(abs(p.y-.845)-.003)); if(p.x<-1.75&&az<.66) seam=max(seam,aa(abs(p.y-.66)-.003)); if(p.x<-1.7&&p.y>.66&&p.y<1.12&&n.x<-.35) seam=max(seam,aa(abs(az-.66)-.003)); c=mix(c,vec3(.006),seam*.9);
      /* sills, arches and bumper edges in black plastic */ float cl=max(aa(p.y-.345+.0*p.x),side*aa(wd-${D.ar}-.045)*step(p.y,1.)); c=mix(c,vec3(.018),cl); cRough=mix(cRough,.75,cl); cMet*=1.-cl;
      /* glass */ float g=max(max(belt+.045-p.y,p.y-(1.535-.022*(p.x+.55)*(p.x+.55))),max(sdL(s,vec2(.40,1.50),vec2(1.0,1.02))*-1.+.055,sdL(s,vec2(-1.86,1.0),vec2(-1.52,1.50))*-1.+.10)); float gs=step(.40,abs(n.z))*aa(g-.012);
      float gi=step(.40,abs(n.z))*aa(g)*(1.-aa(abs(p.x+.36)-.045))*(1.-aa(abs(p.x+1.22)-.035));
      float kk=clamp((p.y-1.02)/.5,0.,1.), gf=0.; if(n.x>.25&&n.y>.2) gf=aa(max(max(1.09-p.y,p.y-1.530),az-(.735-.14*kk))); if(n.x<-.25) gf=max(gf,aa(max(max(1.13-p.y,p.y-1.505),az-(.70-.13*kk))));
      c=mix(c,vec3(.01),gs); cRough=mix(cRough,.35,gs); float gl=max(gi,gf); c=mix(c,vec3(.010,.013,.015),gl); cRough=mix(cRough,.05,gl); cMet*=1.-max(gs,gl);
      /* wipers and handles */ if(gf>.5&&n.x>0.){ float w=abs(p.y-1.105-.05*abs(sin(p.z*2.2)))-.006; c=mix(c,vec3(.02),aa(w)*step(az,.6)); }
      float h=side*(aa(bx(s,vec2(-.19,.865),vec2(.095,.016),.014))+aa(bx(s,vec2(-1.08,.882),vec2(.095,.016),.014))); c=mix(c,vec3(.5),h); cRough=mix(cRough,.25,h);
      /* front */ if(p.x>1.6){ float gr=aa(bx(p.zy,vec2(0.,.71),vec2(.50,.075),.03))*step(1.9,p.x); float bar=smoothstep(.35,.5,abs(fract(p.y*26.)-.5)); c=mix(c,mix(vec3(.012),vec3(.16),bar),gr); cRough=mix(cRough,.4,gr); float fr=aa(abs(bx(p.zy,vec2(0.,.71),vec2(.50,.075),.03))-.006)*step(1.9,p.x); c=mix(c,vec3(.55),fr);
        float lo=aa(bx(p.zy,vec2(0.,.425),vec2(.56,.04),.03))*step(1.95,p.x); c=mix(c,vec3(.012),lo);
        float hl=aa(max(max(.775-p.y+.06*(2.1-p.x),p.y-.868),.545-az)); c=mix(c,vec3(.03),hl); float ey=aa(length(vec2((az-.655)*1.,p.y-.822))-.030)+aa(length(vec2((az-.735)*1.,p.y-.822))-.026), drl=aa(abs(p.y-.856)-.006); c=mix(c,vec3(.75,.78,.8),hl*clamp(ey+drl,0.,1.)); cRough=mix(cRough,.06,hl); cGC+=vec3(1.,.95,.86)*hl*(ey*(uMix*9.+uLt.z*5.)+drl*1.1);
        float fg=aa(length(vec2(az-.66,p.y-.50))-.045)*step(1.7,p.x); c=mix(c,vec3(.25),fg); }
      /* back */ if(p.x<-1.6){ float tl=aa(max(max(.885-p.y,p.y-.995),.40-az)); c=mix(c,vec3(.32,.006,.006),tl); float lb=aa(abs(p.y-.955)-.009)*step(az,.42); c=mix(c,vec3(.32,.006,.006),lb*step(p.x,-1.9)); cRough=mix(cRough,.1,tl); cGC+=vec3(1.,.03,.02)*(tl*(.18+uMix*.9+uLt.z*.6+uLt.w*2.2)); }
      /* plates */ vec2 pc=p.x>0.?vec2(0.,.565):vec2(0.,.775); if(abs(p.x)>1.92){ vec2 q=(p.zy-pc)/vec2(.50,.112); if(p.x>0.) q.x=-q.x; if(max(abs(q.x),abs(q.y))<.5){ c=texture2D(plT,vec2(q.x+.5,1.-(uPl+.5-q.y)/8.)).rgb; c*=c; cRough=.5; cMet=0.; } }
      return c; }
    vec3 carL(vec3 n){ float up=n.y*.5+.5, lo=mix(.30,1.,smoothstep(.08,.75,vLP.y+.5*max(n.y,0.))); if(vKD>2.5&&vKD<3.5) lo*=.35; vec3 sky=skyD*(.28+.92*up)*uLt.y, gnd=vec3(.30,.29,.28)*(sunD*.74*uLt.x+skyD*uLt.y)*(1.-up)*.9, day=sunD*max(dot(n,uSun),0.)*uLt.x+(sky+gnd)*lo, eve=skyN*(.45+.6*up)*max(uLt.y,.25)*lo, und=vec3(.80,.83,.88)*(.30+.75*up*up)*lo; return mix(day,eve,uMix)*(1.-uLt.z)+und*uLt.z; }`;
  const mat = (un, wheel) => CAMPUS.bake(new THREE.MeshStandardMaterial({ color: '#fff', roughness: .3, metalness: .3, side: THREE.DoubleSide }), 'carx', 'V', { vpars: 'attribute float kd; varying vec3 vLP,vLN; varying float vKD;', vmain: 'vLP=position; vLN=normal; vKD=kd;', pars: PARS, color: 'diffuseColor.rgb=carC();', rough: 'roughnessFactor=cRough;',
    light: '{ vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); if(!gl_FrontFacing&&vKD<.5) diffuseColor.rgb=vec3(.004); bl=carL(wn)*uGain; } material.diffuseColor=diffuseColor.rgb*(1.-cMet); material.specularColor=mix(vec3(.05),diffuseColor.rgb,cMet);', occ: '(.10+.9*max(uLt.y,uLt.z*.35))/max(dot(bl,vec3(.333)),1e-3)', refl: '*1.25', end: 'outgoingLight+=cGC*uGain;', uniforms: un, key: 'k3' });
  /* soft shadow: the outline of the car thrown along the sun, and the dark patch under the floor */
  const OUTL = []; for (const z of [-1, 1]) for (const [x, y, w] of [[2.12, .42, .72], [2.13, .8, .72], [1.75, .97, .84], [1.05, 1.08, .72], [.2, 1.6, .62], [-1.3, 1.62, .60], [-1.62, 1.5, .62], [-2.02, 1.08, .74], [-2.13, .85, .74], [-2.13, .46, .74], [-1.7, .28, .86], [1.7, .28, .86]]) OUTL.push([x, y, z * w]);
  const hull = (P) => { P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = (Q) => { const r = []; for (const p of Q) { while (r.length > 1 && c(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop(); r.push(p); } r.pop(); return r; }; return h(P).concat(h(P.slice().reverse())); };
  const SHM = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { uK: { value: 1 } }, vertexShader: 'attribute float al; varying float vA; void main(){ vA=al; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vA; uniform float uK; void main(){ gl_FragColor=vec4(mix(vec3(1.),vec3(.47,.50,.57),smoothstep(0.,1.,vA)*uK),1.); }' });
  const PCM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: 'varying vec2 vQ; void main(){ vQ=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vQ; void main(){ vec2 q=abs(vQ); float a=smoothstep(1.,.62,q.x)*smoothstep(1.,.45,q.y); gl_FragColor=vec4(vec3(1.-.72*a),1.); }' });
  const PCG = new THREE.PlaneGeometry(4.7, 2.3); PCG.rotateX(-Math.PI / 2); const MAXH = 26;
  const G = new THREE.Group(); G.name = 'cars'; parent.add(G); const list = [], COL = ['#860D0B', '#E9EAEB', '#17407E', '#868C93', '#101316', '#D9DADB', '#4E1013'].map((h) => new THREE.Color(h)), N = LITE ? 3 : 5, NF = LITE ? 1 : 2, W = 6;
  const line = (a) => { const n = a.length / W, t = new Float32Array(n); for (let i = 1; i < n; i++) t[i] = t[i - 1] + D.st / Math.max(.6, a[i * W + 3]); return { a, n, L: (n - 1) * D.st, t }; }, main = line(D.main), far = line(D.far);
  const at = (l, s, k) => { const u = Math.max(0, Math.min(l.n - 1.001, s / D.st)), i = Math.floor(u), f = u - i; return l.a[i * W + k] * (1 - f) + l.a[i * W + W + k] * f; };
  const find = (l, f) => { let b = 1e9, j = 0; for (let i = 0; i < l.n; i++) { const e = f(l.a[i * W], l.a[i * W + 1], l.a[i * W + 2], i * D.st); if (e < b) { b = e; j = i; } } return j * D.st; };
  const KEY = { in: find(main, (x, y, z) => Math.hypot(x + 44.95, z - 15.9)), out: find(main, (x, y, z) => Math.hypot(x + 44.95, z + 15.35)), drop: find(main, (x, y, z) => Math.hypot(x - 30.1, z - 3.2) + Math.abs(y + 3) * 9) }; KEY.cross = find(main, (x, y, z, q) => (q < KEY.in ? Math.abs(z + 11) : 1e9));      // where cars coming in pass the way out
  for (let i = 0; i < N + NF; i++) {
    const g = new THREE.Group(), un = { uPaint: { value: COL[i % COL.length] }, sunD: { value: v3(A.sunD) }, skyD: { value: v3(A.skyD) }, skyN: { value: v3(A.eve) }, uLt: { value: new THREE.Vector4(1, 1, 0, 0) }, uPl: { value: i % 8 }, plT: { value: plate } }, m = mat(un), b = new THREE.Mesh(GB, m), wh = []; g.add(b);
    for (const x of D.wx) for (const sd of [1, -1]) { const q = new THREE.Mesh(GW, m); q.position.set(x, D.wr, sd * D.wz); q.scale.z = sd; q.rotation.order = 'YXZ'; g.add(q); wh.push(q); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXH * 6 + 3), 3)); sg.setAttribute('al', new THREE.BufferAttribute(new Float32Array(MAXH * 2 + 1), 1)); sg.setIndex(new THREE.BufferAttribute(new Uint16Array(MAXH * 9), 1)); const sm = new THREE.Mesh(sg, SHM()); sm.frustumCulled = false; sm.renderOrder = 1; g.add(sm); const pc = new THREE.Mesh(PCG, PCM); pc.position.y = .012; pc.renderOrder = 1; g.add(pc);
    G.add(g); g.rotation.order = 'YZX'; const c = { g, un, wh, sm, l: i < N ? main : far, far: i >= N, s: 0, v: 0, wait: 0, x: 0, y: 0, z: 0, dx: 1, dz: 0, on: true, i, stop: 0 }; list.push(c);
  }
  const T = main.t[main.n - 1], Tf = far.t[far.n - 1], sAt = (l, t) => { let i = 0; while (i < l.n - 1 && l.t[i] < t) i++; return i * D.st; };
  list.forEach((c) => { c.s = c.far ? sAt(far, Tf * (c.i - N + .3) / NF) : sAt(main, T * ((c.i + .42) / N)); c.v = at(c.l, c.s, 3); c.dropped = c.s > KEY.drop; });
  const inv = new THREE.Vector3(), Q = new THREE.Quaternion(), S = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  function shade(c, sun) {
    const k = S(.04, .5, sun) * (1 - U.mix.value) , sm = c.sm; sm.visible = k > .02; if (!sm.visible) return; sm.material.uniforms.uK.value = k * .92; inv.copy(U.sun.value).applyQuaternion(Q.copy(c.g.quaternion).invert()); const P = OUTL.map(([x, y, z]) => [x - inv.x * y / inv.y, z - inv.z * y / inv.y]), H = hull(P), n = Math.min(H.length, MAXH), p = sm.geometry.attributes.position.array, a = sm.geometry.attributes.al.array, I = sm.geometry.index.array; let mx = 0, mz = 0; for (const h of H) { mx += h[0] / n; mz += h[1] / n; }
    p[0] = mx; p[1] = .02; p[2] = mz; a[0] = 1; for (let i = 0; i < n; i++) { const [x, z] = H[i], L = Math.hypot(x - mx, z - mz), e = .07 / L; p.set([x + (mx - x) * e, .02, z + (mz - z) * e], 3 + i * 3); p.set([x - (mx - x) * e, .02, z - (mz - z) * e], 3 + (n + i) * 3); a[1 + i] = 1; a[1 + n + i] = 0; const j = (i + 1) % n; I.set([0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + j, 1 + j, 1 + n + i, 1 + n + j], i * 9); }
    sm.geometry.setDrawRange(0, n * 9); sm.geometry.attributes.position.needsUpdate = sm.geometry.attributes.al.needsUpdate = sm.geometry.index.needsUpdate = true;
  }
  function pose(c) {
    const l = c.l, a = Math.min(l.L - .01, c.s + 1.3), b = Math.max(0, c.s - 1.3), fx = at(l, a, 0), fy = at(l, a, 1), fz = at(l, a, 2), rx = at(l, b, 0), ry = at(l, b, 1), rz = at(l, b, 2), L = Math.hypot(fx - rx, fz - rz) || 1; c.x = (fx + rx) / 2; c.y = (fy + ry) / 2; c.z = (fz + rz) / 2; c.dx = (fx - rx) / L; c.dz = (fz - rz) / L;
    c.g.position.set(c.x, c.y, c.z); c.g.rotation.set(0, Math.atan2(-c.dz, c.dx), Math.atan2(fy - ry, L)); const sun = at(l, c.s, 4), sky = at(l, c.s, 5), un = S(-1.1, -2.6, c.y) * (1 - S(.12, .4, sky)); c.un.uLt.value.set(sun, sky, un, c.br || 0);
    const st = Math.max(-.5, Math.min(.5, (Math.atan2(at(l, c.s + 2.6, 2) - fz, at(l, c.s + 2.6, 0) - fx) - Math.atan2(c.dz, c.dx) + 9.42478) % 6.28319 - 3.14159)); for (let i = 0; i < 4; i++) { c.wh[i].rotation.z = -c.s / D.wr * 1; c.wh[i].rotation.y = i < 2 ? -st : 0; } shade(c, sun * (1 - un)); c.g.visible = c.on;
  }
  const R = { list, KEY, group: G, on: true }; let clock = 0;
  R.update = (dt, who) => {
    if (!R.on) return; dt = Math.min(dt, .1); clock += dt; const gi = CAMPUS.gates[1], go = CAMPUS.gates[2]; let hi = 0, ho = 0;
    for (const c of list) {
      const l = c.l; if (c.wait > 0) { c.wait -= dt; c.on = false; c.g.visible = false; if (c.wait <= 0) { if (list.some((q) => q !== c && q.l === l && q.on && q.s < 26)) c.wait = 1; else { c.on = true; c.s = 1; c.v = at(l, 1, 3); c.dropped = false; } } continue; }
      let vm = at(l, c.s + .5, 3); const lim = (gap) => { vm = Math.min(vm, gap <= 0 ? 0 : Math.sqrt(2 * 1.7 * gap)); };
      for (const q of list) if (q !== c && q.on && Math.abs(q.y - c.y) < 1.7) { const ex = q.x - c.x, ez = q.z - c.z, a = ex * c.dx + ez * c.dz, b = Math.abs(ex * c.dz - ez * c.dx); if (a > 0 && a < 24 && b < 1.75 && q.dx * c.dx + q.dz * c.dz > -.4) lim(a - 4.4 - 1.6); }
      if (who && Math.abs(who.y - c.y) < 1.5) { const ex = who.x - c.x, ez = who.z - c.z, a = ex * c.dx + ez * c.dz, b = Math.abs(ex * c.dz - ez * c.dx); if (a > 0 && a < 16 && b < 1.5) lim(a - 2.15 - 1.3); }
      if (!c.far) {
        const di = KEY.in - c.s, dO = KEY.out - c.s, dd = KEY.drop - c.s; if (di > -4 && di < 17) hi = 1; if (dO > -4.5 && dO < 17) ho = 1; if (di > 2 && gi.t < .92) lim(di - 3.1); if (dO > 4 && go.t < .92) lim(dO - 5.2);
        if (!c.dropped && dd > -1) { lim(dd); if (dd < .35 && c.v < .3) { c.stop += dt; if (c.stop > 5 + (c.i % 3) * 1.5) { c.dropped = true; c.stop = 0; } } }
        const dm = KEY.out + .4 - c.s; if (dm > -.6 && dm < 14 && list.some((q) => !q.far && q !== c && q.on && q.s > KEY.cross - 46 && q.s < KEY.cross + 9)) lim(dm);
      }
      const acc = vm > c.v ? 1.35 : 3.4; c.br = vm < c.v - .15 || (vm < .05 && c.v < .1) ? 1 : 0; c.v += Math.max(-acc * dt, Math.min(acc * dt, vm - c.v)); if (c.v < .02 && vm <= 0) c.v = 0; c.s += c.v * dt; if (c.s > l.L - 1.5) { c.wait = c.far ? 6 : 3; c.on = false; c.g.visible = false; continue; } pose(c);
    }
    gi.hold = hi; go.hold = ho;
  };
  // somebody on foot is never walked through by a car, and never walks through one
  R.blocks = (p, x, z) => { for (const c of list) if (c.on && Math.abs(c.y - p.y) < 1.4 && Math.abs(c.x - x) < 4 && Math.abs(c.z - z) < 4) { const f = (X, Z) => { const ex = X - c.x, ez = Z - c.z; return Math.max(Math.abs(ex * c.dx + ez * c.dz) - 2.45, Math.abs(ex * c.dz - ez * c.dx) - 1.2); }; const a = f(x, z); if (a < 0 && a <= f(p.x, p.z)) return true; } return false; };
  R.update(.001, null); return R;
};
