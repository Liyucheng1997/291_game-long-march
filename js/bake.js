// 纹理烘焙：用 GPU 生成可平铺的程序化材质（反照率/高度 + 法线/粗糙度），打包成纹理数组
import { THREE, renderer } from './core.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const NOISE = `
precision highp float; varying vec2 vUv;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+71.7)); }
float vn(vec2 p,float P){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(mod(i,P)),h1(mod(i+vec2(1,0),P)),f.x),mix(h1(mod(i+vec2(0,1),P)),h1(mod(i+vec2(1,1),P)),f.x),f.y); }
float vn2(vec2 p,vec2 P){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(mod(i,P)),h1(mod(i+vec2(1,0),P)),f.x),mix(h1(mod(i+vec2(0,1),P)),h1(mod(i+vec2(1,1),P)),f.x),f.y); }
float fb(vec2 u,float P,int o){ float s=0.,a=.5,t=0.; for(int i=0;i<8;i++){ if(i>=o) break; s+=a*vn(u*P,P); t+=a; P*=2.; a*=.5; } return s/t; }
float rg(vec2 u,float P,int o){ float s=0.,a=.5,t=0.; for(int i=0;i<8;i++){ if(i>=o) break; s+=a*(1.-abs(vn(u*P,P)*2.-1.)); t+=a; P*=2.; a*=.5; } return s/t; }
// 随机朝向的草叶：x=高度 y=单叶明暗
vec2 fib(vec2 u,float P,float L,float w){ vec2 best=vec2(0.); for(int k=0;k<5;k++){ float fk=float(k); vec2 p=u*P+vec2(fk*.37,fk*.71),i=floor(p),f=fract(p); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,P)+fk*31.; vec2 r=h2(c); float a=h1(c+5.5)*6.283; vec2 d=vec2(cos(a),sin(a)),q=f-g-r; float t=clamp(dot(q,d),-L,L); float ds=length(q-d*t); float ww=w*(1.-.75*abs(t)/L); float v=smoothstep(ww,ww*.35,ds)*(.45+.11*fk+.12*(t/L)); if(v>best.x) best=vec2(v,h1(c+9.1)); } } return best; }
// 返回 x=F1 y=F2 z=id
vec3 wo(vec2 u,float P,float j){ vec2 p=u*P,i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,P); vec2 r=g+0.5+(h2(c)-0.5)*j-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=h1(c+3.3); } else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
`;
const V = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
let quad;
function run(frag, rt, uniforms = {}) {
  quad = quad || new FullScreenQuad();
  const m = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  quad.material = m; const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(old); m.dispose();
}
const NRM = `uniform sampler2D T; uniform float S,R; float H(vec2 u){ return texture2D(T,u).a; }`;
/** layers: [{ body: 'glsl，写入 vec3 col、float hgt、float rgh', n: 法线强度 }] → { albedo, normal } 两个纹理数组 */
export function bakeArray(layers, size = 512, wantAlbedo = true) {
  const D = layers.length, N = size * size * 4;
  const A = wantAlbedo ? new Uint8Array(N * D) : null, B = new Uint8Array(N * D);
  const opt = { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  const t1 = new THREE.WebGLRenderTarget(size, size, opt), t2 = new THREE.WebGLRenderTarget(size, size, opt), out = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
  layers.forEach((L, i) => {
    const body = `${NOISE}${L.fn || ''} void main(){ vec2 u=vUv; vec3 col=vec3(.5); float hgt=.5,rgh=.8; ${L.body}`;
    run(body + ` gl_FragColor=vec4(col,hgt); }`, t1);
    run(body + ` gl_FragColor=vec4(rgh,0.,0.,1.); }`, t2);
    if (A) { run(`varying vec2 vUv; uniform sampler2D T; void main(){ gl_FragColor=clamp(texture2D(T,vUv),0.,1.); }`, out, { T: { value: t1.texture } }); renderer.readRenderTargetPixels(out, 0, 0, size, size, A.subarray(i * N, (i + 1) * N)); }
    // RG=法线  B=粗糙度  A=明暗（反照率调制与缝隙遮蔽）
    run(`varying vec2 vUv; ${NRM} uniform sampler2D U; void main(){ float e=1./R; float l=H(vUv-vec2(e,0.)),r=H(vUv+vec2(e,0.)),d=H(vUv-vec2(0.,e)),t=H(vUv+vec2(0.,e)),c=H(vUv);
      vec3 n=normalize(vec3((l-r)*S,(d-t)*S,1.)); float av=0.; for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++) av+=H(vUv+vec2(float(x),float(y))*e*4.); av/=25.;
      gl_FragColor=vec4(n.xy*.5+.5,texture2D(U,vUv).x,clamp(.62+(c-av)*2.2+(c-.5)*.35,0.,1.)); }`, out, { T: { value: t1.texture }, U: { value: t2.texture }, S: { value: (L.n ?? 6) * size / 512 }, R: { value: size } });
    renderer.readRenderTargetPixels(out, 0, 0, size, size, B.subarray(i * N, (i + 1) * N));
  });
  t1.dispose(); t2.dispose(); out.dispose();
  const mk = (d) => { const t = new THREE.DataArrayTexture(d, size, size, D); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.userData.shared = true; return t; };
  return { albedo: A && mk(A), normal: mk(B) };
}

/* ---------------- 地表材质（线性色空间反照率） ---------------- */
export const GROUND = ['grass', 'dirt', 'rock', 'snow', 'mud', 'dry', 'loess', 'gravel'];
export const GI = Object.fromEntries(GROUND.map((k, i) => [k, i]));
let ground = null;
export function groundTex() {
  if (ground) return ground;
  ground = bakeArray([
    { n: 7, body: `float a=fb(u,8.,5); vec2 b=fib(u,26.,.62,.075); hgt=a*.35+b.x*.75; col=mix(vec3(.040,.050,.016),mix(vec3(.080,.110,.030),vec3(.155,.175,.055),b.y),smoothstep(.1,.7,b.x)); col=mix(col,vec3(.17,.14,.06),smoothstep(.60,.8,fb(u+.3,11.,4))*.45); col*=.75+.5*a; rgh=.88;` },
    { n: 5.5, body: `float a=fb(u,5.,7),g=wo(u,34.,1.).x,s=smoothstep(.42,.1,g)*step(.93,wo(u,34.,1.).z); float cr=wo(u+vec2(fb(u,8.,3),fb(u+.5,8.,3))*.03,9.,1.).y-wo(u+vec2(fb(u,8.,3),fb(u+.5,8.,3))*.03,9.,1.).x; hgt=a*.72+s*.16-.035*smoothstep(.05,0.,cr)*step(.55,fb(u+.8,3.,3)); col=mix(vec3(.105,.068,.038),vec3(.24,.165,.098),a); col=mix(col,vec3(.20,.165,.12),s*.4); col*=.85+.3*fb(u,40.,3); rgh=.93;` },
    { n: 10, body: `vec2 w=u+(vec2(fb(u,4.,6),fb(u+.37,4.,6))-.5)*.30; vec3 c1=wo(w*vec2(1.,1.),4.,1.),c2=wo(w+.21,11.,1.),c3=wo(w+.43,27.,1.); float f1=c1.y-c1.x,f2=c2.y-c2.x,f3=c3.y-c3.x; float r=rg(w,3.,8),f=fb(w+.2,5.,8); float st=vn2(vec2(w.x*3.,w.y*24.+fb(w,4.,4)*3.),vec2(3.,24.)); hgt=r*.30+f*.18+f1*.34+f2*.20+f3*.08+c1.z*.10+c2.z*.06+st*.10; col=mix(vec3(.085,.080,.072),vec3(.33,.31,.28),clamp(f*.45+r*.25+f1*.25+c2.z*.18,0.,1.)); col=mix(col,vec3(.21,.155,.10),smoothstep(.52,.8,fb(u+.7,4.,6))*.5); col*=.80+.40*st; float li=smoothstep(.58,.72,fb(u+.2,12.,6)); col=mix(col,vec3(.22,.235,.15),li*.32); rgh=.9;` },
    { n: 3.2, body: `float a=fb(u,4.,6),b=vn2(u*vec2(26.,9.)+fb(u,5.,3)*3.,vec2(26.,9.)); hgt=a*.55+b*.35+.1*h1(floor(u*512.)); col=mix(vec3(.70,.77,.87),vec3(.90,.92,.95),a*.7+b*.4); rgh=.55+.25*a;` },
    { n: 6, body: `float a=fb(u,5.,7),r=rg(u,7.,5); float wt=smoothstep(.52,.40,a); hgt=max(a*.7+r*.2,.38); col=mix(vec3(.05,.038,.025),vec3(.13,.098,.062),a); rgh=mix(.86,.14,wt);` },
    { n: 7, body: `float a=fb(u,7.,5); vec2 b=fib(u+.13,24.,.70,.070); hgt=a*.38+b.x*.72; col=mix(vec3(.105,.078,.040),mix(vec3(.21,.155,.07),vec3(.37,.295,.15),b.y),smoothstep(.1,.7,b.x)); col=mix(col,vec3(.11,.12,.04),smoothstep(.55,.75,fb(u+.6,8.,4))*.4); col*=.78+.45*a; rgh=.9;` },
    { n: 6, body: `float a=fb(u,5.,7),s=vn2(u*vec2(4.,60.)+fb(u,4.,4)*5.,vec2(4.,60.)); hgt=a*.66+s*.22+.10*fb(u,48.,3); col=mix(vec3(.27,.185,.095),vec3(.50,.375,.215),a*.8+s*.3); rgh=.95;` },
    { n: 11, body: `vec3 a=wo(u,16.,1.),b=wo(u+.4,37.,1.); float s1=smoothstep(.62,.12,a.x),s2=smoothstep(.6,.1,b.x)*.55; hgt=max(s1*(.55+.45*a.z),s2*(.5+.5*b.z)); float k=s1*(.55+.45*a.z)>s2*(.5+.5*b.z)?a.z:b.z; col=mix(vec3(.11,.10,.088),vec3(.40,.375,.335),k)*(.45+.6*hgt); col=mix(col,vec3(.24,.17,.12),step(.8,k)*.5); rgh=.72;` },
  ], 1024);
  return ground;
}
/* ---------------- 物件材质细节 ---------------- */
// 每层：法线 + 粗糙 + 明暗；颜色来自顶点色
export const LAYER = { plain: 0, skin: 1, cloth: 2, straw: 3, metal: 4, leather: 5, wood: 6, hair: 7, plaster: 8, stone: 9, bark: 10, thatch: 11, canvas: 12, brick: 13, clay: 14, rockobj: 15 };
// 每层纹理一格对应的米数
export const LSCALE = [1, 0.12, 0.10, 0.11, 0.35, 0.22, 0.9, 0.12, 2.4, 1.5, 0.9, 0.7, 0.14, 1.3, 1.1, 2.6];
let detail = null;
export function detailTex() {
  if (detail) return detail;
  const brick = `vec4 bk(vec2 u,vec2 n,float w){ vec2 p=u*n; float r=floor(p.y); p.x+=mod(r,2.)*.5; vec2 i=vec2(mod(floor(p.x),n.x),mod(r,n.y)),f=fract(p); float d=min(min(f.x,1.-f.x)*n.y/n.x,min(f.y,1.-f.y)); return vec4(smoothstep(0.,w,d),h1(i),f); }`;
  detail = bakeArray([
    { n: 1.2, body: `hgt=fb(u,10.,5); rgh=1.;` },
    { n: 1.0, body: `vec3 a=wo(u,95.,1.); hgt=.5+.16*smoothstep(0.,.35,a.y-a.x)+.30*fb(u,14.,5); rgh=.85+.2*fb(u,20.,3);` },
    { n: 6, body: `vec2 p=u*64.; float x=sin(p.x*3.14159*2.)*.5+.5,y=sin(p.y*3.14159*2.)*.5+.5; float ck=mod(floor(p.x)+floor(p.y),2.); hgt=mix(x,y,ck)*.42+.3*fb(u,24.,4)+.26*fb(u,5.,4); rgh=.95+.05*fb(u,30.,2);` },
    { n: 11, body: `vec2 p=u*16.; float ck=mod(floor(p.x)+floor(p.y),2.); vec2 f=fract(p); float s=ck>.5?f.x:f.y,t=ck>.5?f.y:f.x; float st=abs(sin(s*3.14159*3.)); hgt=st*.55*sin(t*3.14159)+.25*vn2(u*(ck>.5?vec2(256.,32.):vec2(32.,256.)),ck>.5?vec2(256.,32.):vec2(32.,256.)); rgh=.85;` },
    { n: 2.2, body: `float s=vn2(u*vec2(8.,200.),vec2(8.,200.)); hgt=.5+.18*s+.3*fb(u,8.,5); rgh=.75+.5*fb(u,9.,5);` },
    { n: 5, body: `vec3 a=wo(u,42.,1.); hgt=.35+.4*smoothstep(0.,.3,a.y-a.x)+.3*fb(u,7.,5); rgh=.8+.35*fb(u,8.,4);` },
    { n: 6, body: `float w=fb(u,3.,4)*.35; float g=vn2(vec2(u.x*42.+w*6.,u.y*3.),vec2(42.,3.)),f=vn2(vec2(u.x*170.+w*9.,u.y*7.),vec2(170.,7.)); float r=abs(sin((u.x*6.+w*2.4)*3.14159*2.)); hgt=g*.4+f*.32+r*.22; float ck=smoothstep(.80,.9,vn2(vec2(u.x*60.,u.y*2.)+w,vec2(60.,2.))); hgt-=ck*.35; rgh=.95;` },
    { n: 7, body: `hgt=vn2(vec2(u.x*190.+fb(u,4.,3)*7.,u.y*5.),vec2(190.,5.))*.6+vn2(vec2(u.x*70.,u.y*3.),vec2(70.,3.))*.4; rgh=.7;` },
    { n: 3.6, body: `float a=fb(u,4.,7),t=vn2(u*vec2(60.,22.)+fb(u,6.,3)*5.,vec2(60.,22.)); vec3 c=wo(u+vec2(fb(u,7.,4),fb(u+.5,7.,4))*.08,4.,1.); float cr=smoothstep(.018,0.,c.y-c.x)*step(.5,fb(u+.2,3.,3)); float pe=smoothstep(.70,.73,fb(u+.61,5.,6)); hgt=.5+a*.22+t*.12-cr*.3-pe*.25; rgh=.95;` },
    { n: 10, body: `vec4 b=bk(u+vec2(0.,(fb(u,4.,3)-.5)*.03),vec2(4.,7.),.10); hgt=b.x*(.5+.3*b.y)+fb(u,10.,6)*.32; rgh=.9;`, fn: brick },
    { n: 12, body: `float w=fb(u,4.,4)*.5; float a=vn2(vec2(u.x*15.+w*4.,u.y*3.+w),vec2(15.,3.)),r=1.-abs(vn2(vec2(u.x*22.+w*5.,u.y*4.),vec2(22.,4.))*2.-1.); hgt=pow(r,1.6)*.6+a*.2+fb(u,24.,4)*.25; rgh=.95;` },
    { n: 11, body: `float w=fb(u,5.,3); float a=vn2(vec2(u.x*110.+w*5.,u.y*4.),vec2(110.,4.)),b=vn2(vec2(u.x*50.-w*4.,u.y*6.),vec2(50.,6.)); float r=fract(u.y*3.+w*.12); hgt=a*.45+b*.3+r*.3; rgh=.95;` },
    { n: 6, body: `vec2 p=u*40.; float x=sin(p.x*3.14159*2.)*.5+.5,y=sin(p.y*3.14159*2.)*.5+.5; hgt=mix(x,y,mod(floor(p.x)+floor(p.y),2.))*.5+.35*fb(u,8.,4); rgh=.95;` },
    { n: 10, body: `vec4 b=bk(u,vec2(5.,16.),.16); hgt=b.x*(.55+.25*b.y)+fb(u,20.,5)*.25; rgh=.92;`, fn: brick },
    { n: 6, body: `float a=fb(u,5.,7),s=vn2(u*vec2(90.,30.)+fb(u,5.,3)*8.,vec2(90.,30.)); hgt=a*.6+s*.25; rgh=.96;` },
    { n: 9, body: `vec2 w=u+(vec2(fb(u,4.,6),fb(u+.37,4.,6))-.5)*.28; vec3 c1=wo(w,5.,1.),c2=wo(w+.21,13.,1.); hgt=rg(w,3.,7)*.30+fb(w,7.,7)*.30+(c1.y-c1.x)*.30+(c2.y-c2.x)*.18+vn2(vec2(w.x*4.,w.y*30.),vec2(4.,30.))*.10; rgh=.92;` },
  ], 512, false).normal;
  return detail;
}
