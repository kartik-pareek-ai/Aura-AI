/* Molten Ink — WebGL metaball engine, ported from the molten-ink template.
   One tiny renderer, two modes: ink trails (mode 0) and tile reveal (mode 1). */

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
export const span = (t, ab) => clamp01((t - ab[0]) / (ab[1] - ab[0]))
export const easeOut3 = (x) => 1 - Math.pow(1 - x, 3)
export const easeInOut3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

/** Trail radius multiplier after `age` seconds: ink thins, then dries. */
export function inkLife(age, hold) {
  if (age < hold) return 1
  const k = (age - hold) / 0.3
  return k >= 1 ? 0 : 1 - k * k
}

export const T = {
  dot: [0.0, 0.28],
  split: [0.3, 0.8],
  markYellow: [0.82, 1.0],
  markOut: [1.05, 1.35],
  field: [1.2, 2.25],
  flood: [1.95, 2.45],
  loaderOut: [2.35, 2.75],
  heroIn: 2.4,
  scriptWrite: [2.75, 3.6],
  swoosh: [2.7, 3.9],
  gadgetIn: [2.9, 3.5],
}
export const LOADER_END = T.loaderOut[1]

/** Point on the intro ink swoosh (0..1) — Catmull-Rom through control points. */
export function swooshAt(u) {
  const P = [
    [0.3, 0.08],
    [0.55, 0.42],
    [0.86, 0.58],
    [0.76, 0.96],
    [0.46, 0.69],
    [0.2, 0.58],
    [0.03, 0.85],
  ]
  const s = clamp01(u) * (P.length - 1)
  const i = Math.min(P.length - 2, Math.floor(s))
  const f = s - i
  const p0 = P[Math.max(0, i - 1)]
  const p1 = P[i]
  const p2 = P[i + 1]
  const p3 = P[Math.min(P.length - 1, i + 2)]
  const cr = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f)
  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]
}

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
export const reduced = reducedMotion

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'

export const INK_FRAG = [
  'precision highp float;',
  'uniform vec2 uRes;uniform float uDpr;uniform vec3 uPts[64];uniform int uCount;uniform float uTime;',
  'uniform vec3 uInk;uniform int uMode;uniform sampler2D uTex;uniform float uHasTex;',
  'float field(vec2 q){float f=0.;for(int i=0;i<64;i++){if(i>=uCount)break;vec3 b=uPts[i];vec2 d=q-b.xy;float k=clamp(1.-dot(d,d)/(4.*b.z*b.z+.001),0.,1.);f+=2.37*k*k*k;}return f;}',
  'void main(){',
  ' vec2 q=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr;',
  ' float f=field(q);',
  ' float w=fwidth(f)*1.2+0.02;',
  ' float a=smoothstep(1.-w,1.+w,f);',
  ' vec2 uv=gl_FragCoord.xy/uRes;',
  ' vec4 tex=uHasTex>0.5?texture2D(uTex,uv):vec4(0.);',
  ' vec3 col;',
  ' if(uMode==1){',
  '  float fs=field(q+vec2(26.,-30.));',
  '  float rim=1.-smoothstep(1.,1.6,fs);',
  '  col=mix(tex.rgb,vec3(0.05),rim*0.92);',
  ' }else{',
  '  vec3 irid=0.55+0.45*cos(6.2832*(f*0.22+q.x*0.0016-q.y*0.001+uTime*0.12+vec3(0.,0.33,0.67)));',
  '  float edge=1.-smoothstep(1.,2.4,f);',
  '  vec3 chrome=mix(vec3(.97,.97,.95),irid,.18+.82*edge);',
  '  col=mix(uInk,chrome,tex.r);',
  ' }',
  ' gl_FragColor=vec4(col*a,a);',
  '}',
].join('\n')

// Loader: an X mark of five dots, then a 45-degree dot field that grows out of
// the centre, melts into stripes and floods yellow. The background is navy.
export const LOADER_FRAG = [
  'precision highp float;',
  'uniform vec2 uRes;uniform float uDpr;uniform float uT;',
  'float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}',
  'float cl(float x){return clamp(x,0.,1.);}',
  'float sp(float t,float a,float b){return cl((t-a)/(b-a));}',
  'float eo(float x){return 1.-pow(1.-x,3.);}',
  'float markSdf(vec2 q,float t){',
  ' float grow=eo(sp(t,0.,.28));float sp2=eo(sp(t,.3,.8));',
  ' float r=7.*grow+2.*sp2;float d=length(q)-r*(1.-sp2*.25);',
  ' float s=14.*sp2;',
  ' for(int i=0;i<4;i++){float a=.7854+1.5708*float(i);vec2 c=vec2(cos(a),sin(a))*s;d=smin(d,length(q-c)-r*.8,8.*sp2+.01);}',
  ' return d;}',
  'float fieldSdf(vec2 q,float t,float maxD){',
  ' float g=34.;mat2 R=mat2(.7071,-.7071,.7071,.7071);vec2 p=R*q;',
  ' vec2 cell=floor(p/g);float d=1e5;',
  ' float front=eo(sp(t,1.2,2.25))*maxD*1.15;float flood=sp(t,1.95,2.45);',
  ' for(int j=-1;j<=1;j++){float dr=1e5;float kr=.01;',
  '  for(int i=-1;i<=1;i++){',
  '   vec2 c=(cell+vec2(float(i),float(j))+.5)*g;vec2 cw=c*R;float D=length(cw);',
  '   float on=cl((front-D)/(maxD*.12));',
  '   float core=cl(1.-D/(maxD*.6))*cl((t-1.4)/.55);',
  '   float r=g*(.13*on+.27*core*on)+g*1.2*flood*flood;',
  '   if(on<=0.)continue;',
  '   kr=max(kr,g*.55*core+g*.9*flood);',
  '   dr=smin(dr,length(p-c)-r,g*.55*core+g*.9*flood+.01);',
  '  }',
  '  d=smin(d,dr,g*.9*flood+.01);',
  ' }',
  ' return d;}',
  'void main(){',
  ' vec2 q=(vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr)-(uRes/uDpr)*vec2(.5,.5);',
  ' float maxD=length(uRes/uDpr)*.5;',
  ' vec3 navy=mix(vec3(.02,.05,.15),vec3(.09,.2,.48),cl(.5-q.y/(uRes.y/uDpr)+.2));',
  ' vec3 yel=vec3(.97,.84,0.);',
  ' float t=uT;vec3 col=navy;',
  ' float md=markSdf(q,t);float mA=(1.-smoothstep(-.8,.8,md))*(1.-sp(t,1.05,1.35));',
  ' vec3 mCol=mix(vec3(1.),yel,sp(t,.82,1.));col=mix(col,mCol,mA);',
  ' float fa=1.-smoothstep(-.8,.8,fieldSdf(q,t,maxD));',
  ' float fr=1.-smoothstep(-.8,.8,fieldSdf(q+vec2(1.6,0.),t,maxD));',
  ' float fb=1.-smoothstep(-.8,.8,fieldSdf(q-vec2(1.6,0.),t,maxD));',
  ' float toY=sp(t,1.8,2.3);',
  ' vec3 dotCol=mix(vec3(1.),yel,toY);',
  ' vec3 fcol=vec3(mix(col.r,dotCol.r,fr),mix(col.g,dotCol.g,fa),mix(col.b,dotCol.b,fb));',
  ' col=fcol;',
  ' gl_FragColor=vec4(col,1.);',
  '}',
].join('\n')

export function makeGl(canvas, frag) {
  // a lost or blocked context paints the canvas white, so a canvas without
  // working GL hides itself
  const off = () => {
    canvas.style.display = 'none'
    return null
  }
  canvas.addEventListener('webglcontextlost', off)
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
  if (!gl || gl.isContextLost()) return off()
  gl.getExtension('OES_standard_derivatives')
  const sh = (type, src) => {
    const s = gl.createShader(type)
    if (!s) return null
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
  }
  const fragSrc = '#extension GL_OES_standard_derivatives : enable\n' + frag
  const vs = sh(gl.VERTEX_SHADER, VERT)
  const fs = sh(gl.FRAGMENT_SHADER, fragSrc)
  if (!vs || !fs) return off()
  const prog = gl.createProgram()
  if (!prog) return off()
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return off()
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const cache = {}
  const u = (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(prog, n)))
  return { gl, prog, u, tex: null }
}

export function uploadTex(g, src) {
  const { gl } = g
  if (!g.tex) g.tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, g.tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

/** Draw an element's text into a mask canvas at its on-screen place, in white. */
export function paintText(ctx, el, origin, dpr) {
  const cs = getComputedStyle(el)
  const r = el.getBoundingClientRect()
  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'
  ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily
  const ls = parseFloat(cs.letterSpacing)
  const c = ctx
  if ('letterSpacing' in c) c.letterSpacing = (isNaN(ls) ? 0 : ls) + 'px'
  const m = ctx.measureText('Hg')
  const ascent = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.8
  const descent = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.2
  const lh = ascent + descent
  const pad = (r.height - lh) / 2
  const raw = el.textContent || ''
  const txt = cs.textTransform === 'uppercase' ? raw.toUpperCase() : cs.textTransform === 'lowercase' ? raw.toLowerCase() : raw
  ctx.fillText(txt, r.left - origin.left, r.top - origin.top + pad + ascent)
  ctx.restore()
}
