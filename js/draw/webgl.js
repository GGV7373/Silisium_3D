"use strict";
// ---------- GPU preview: steady image while editing ----------
let noGL = ""; // why the graphics card is not used
const startGL = () => {
  const c = $("gl"),
    how = { antialias: true, alpha: false, stencil: true },
    why = (e) => (noGL = e.statusMessage || noGL);
  noGL = "WebGL2 is turned off or missing.";
  c.addEventListener("webglcontextcreationerror", why);
  const g = c.getContext("webgl2", how) || c.getContext("webgl2", { ...how, antialias: false });
  c.removeEventListener("webglcontextcreationerror", why);
  if (!g) return null;
  const VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 P;
layout(location = 1) in vec3 N;
layout(location = 2) in vec2 T;
// where a copy stands: place and size, and the rows of its rotation
layout(location = 3) in vec4 cP;
layout(location = 4) in vec3 c0;
layout(location = 5) in vec3 c1;
layout(location = 6) in vec3 c2;
layout(location = 7) in vec2 T2;
layout(location = 8) in vec3 P0;
uniform bool rst;
out vec3 Pp;
uniform vec3 e, f, R, U, pos, siz, sun;
uniform vec2 hv;
uniform mat3 M;
uniform int mode;
out vec3 L, W, Nn;
out vec3 Ln;
out vec2 uv, nuv;
flat out float cs;
flat out mat3 cR;
void main() {
  nuv = T2;
  cs = cP.w;
  cR = transpose(mat3(c0, c1, c2));
  L = P;
  Pp = rst ? P0 : P;
  uv = T;
  Ln = N;
  W = cR * (M * (P * siz) + pos) * cs + cP.xyz;
  Nn = cR * (M * (N / siz));
  vec3 w = W;
  if (mode == 1)
    w.y = -w.y;
  if (mode == 2) {
    w -= sun * (max(w.y, 0.) / max(sun.y, .05));
    w.y = .002;
  }
  vec3 q = w - e;
  float d = dot(q, f);
  gl_Position = vec4(dot(q, R) / hv.x, dot(q, U) / hv.y, d * 1.0005 - .06, d);
}
`;
  const CM = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uG, uS, uI;
uniform vec3 e, f, R, U, sun, amb, sc, fa, fb, hz;
uniform vec2 hv;
uniform float fr, ft, ro, far, dp, halo;
uniform int fl, lnum;
uniform vec3 lpos[${LAMPS}], lcol[${LAMPS}];
uniform float lk[${LAMPS}];
uniform mat3 lrot[${LAMPS}];
uniform vec3 lcone[${LAMPS}];
uniform vec2 lflat[${LAMPS}];
out vec4 O;
float gg(int a, int b) {
  return texelFetch(uG, ivec2(a & 255, b & 255), 0).r;
}
float ns(float x, float y) {
  float X = floor(x), Y = floor(y);
  int a = int(X), b = int(Y);
  float u = x - X, v = y - Y;
  u = u * u * (3. - 2. * u);
  v = v * v * (3. - 2. * v);
  return mix(mix(gg(a, b), gg(a + 1, b), u), mix(gg(a, b + 1), gg(a + 1, b + 1), u), v);
}
float fbm(float x, float y, int n) {
  float s = 0., a = .5;
  for (int i = 0; i < n; i++) {
    s += a * ns(x + float(i) * 17., y + float(i) * 9.);
    x *= 2.;
    y *= 2.;
    a *= .5;
  }
  return s;
}
// l: how blurry, as a level of the smaller versions of the sky
vec3 sky(vec3 d, float l) {
  float u = atan(d.x, d.z) / 6.2831853 + .5,
        v = sqrt(abs(asin(clamp(d.y, -1., 1.))) / 1.5707963);
  return textureLod(uS, vec2(u, .5 + .5 * sign(d.y) * v), l).rgb;
}
vec3 sky(vec3 d) {
  return sky(d, 0.);
}
float pw = 90.;  // size of highlights: high is small
float ck(vec2 q, vec2 w) {
  w = max(w, vec2(.002));
  vec2 i = 2. * (abs(fract((q - .5 * w) * .5) - .5) - abs(fract((q + .5 * w) * .5) - .5)) / w;
  return .5 - .5 * i.x * i.y;
}
// how much of the light of spotlight i goes to a place, in direction v from there. See aimed() in scene.rs
float aimed(int i, vec3 v) {
  if (lcone[i].x == 0.)
    return 1.;
  vec3 l = lrot[i] * v;
  if (l.y < 1e-6)
    return 0.;
  vec2 q = l.xz / l.y / lcone[i].x, a = abs(q);
  float so = lcone[i].y, e = .06 + .5 * so, th = lcone[i].z,
        r = smoothstep(0., 1., (1. - (th == 0. ? length(q) : max(a.x, a.y))) / max(so, .02));
  if (th == 1.)
    r *= smoothstep(0., 1., (.6 - abs(fract(q.y * 4.5 + .5) - .5) * 2.) / e + .5);
  else if (th == 2.)
    r *= smoothstep(0., 1., (.9 - abs(fract(q.x) - .5) * 2.) / e + .5) *
         smoothstep(0., 1., (.86 - abs(fract(q.y * 1.5 + .5) - .5) * 2.) / e + .5);
  return r;
}
// the place on flat lamp i that a ray from o in direction d goes nearest to, all in the rotation of the lamp
vec3 nearest(int i, vec3 o, vec3 d) {
  float by = -dot(o, d), far = by + length(lflat[i]);
  if (d.y > 1e-6)
    far = clamp(-o.y / d.y, by - length(lflat[i]), far);
  vec2 q = clamp(o.xz + d.xz * max(far, 0.), -lflat[i], lflat[i]);
  return vec3(q.x, 0., q.y);
}
// how much light flat lamp i gives at p, and the highlight. See light_at() in scene.rs and trace() in trace.rs
vec2 flatLamp(int i, vec3 p, vec3 n, vec3 d) {
  vec3 o = lrot[i] * (p - lpos[i]), m = lrot[i] * n;
  if (o.y >= 0.)
    return vec2(0);
  const vec2 P[3] = vec2[3](vec2(.0127016654, .0626133979), vec2(.25, .4444444444), vec2(.7872983346, .4929421576));
  float s = 0.;
  vec2 A = lflat[i], c = clamp(o.xz, -A, A);
  for (int j = 0; j < 36; j++) {
    int a = j % 6, b = j / 6;
    vec2 l = vec2(a < 3 ? A.x : -A.x, b < 3 ? A.y : -A.y) - c, u = P[a % 3], w = P[b % 3];
    vec3 v = vec3(c.x + l.x * u.x - o.x, -o.y, c.y + l.y * w.x - o.z);
    float q = dot(v, v);
    s += u.y * w.y * abs(l.x * l.y) / (4. * A.x * A.y) * max(1. / (1. + q * lk[i]) - .0025, 0.) * max(dot(m, v), 0.) * v.y / q;
  }
  vec3 e = lrot[i] * d, v = nearest(i, o, reflect(e, m)) - o;
  float q = max(dot(v, v), 1e-8);
  v /= sqrt(q);
  float h = s > 0. && dot(m, v) > 0. ? pow(max(dot(m, normalize(v - e)), 0.), pw) : 0.;
  return vec2(s, h * max(1. / (1. + q * lk[i]) - .0025, 0.) * v.y / (1. + 4. * lflat[i].x * lflat[i].y * v.y / q * pw / 25.));
}
// light from lamps at p, without shadows; h gets the highlights. See trace() in trace.rs
vec3 lmp(vec3 p, vec3 n, vec3 d, float gs, out vec3 h) {
  vec3 s = vec3(0);
  h = s;
  for (int i = 0; i < lnum; i++) {
    if (lflat[i].x > 0.) {
      vec2 q = flatLamp(i, p, n, d);
      s += lcol[i] * q.x;
      h += lcol[i] * q.y * gs;
      continue;
    }
    vec3 v = lpos[i] - p;
    float q = dot(v, v), a = max(1. / (1. + q * lk[i]) - .0025, 0.);
    v /= max(sqrt(q), 1e-4);
    float l = dot(n, v);
    if (l <= 0.)
      continue;
    a *= aimed(i, v);
    s += lcol[i] * l * a;
    h += lcol[i] * a * gs * pow(max(dot(n, normalize(v - d)), 0.), pw);
  }
  return s;
}
// see floor() in trace.rs
float pud(vec2 q) {
  return clamp((fbm(q.x * .45 + 20., q.y * .45 + 20., 4) - .44) * 9., 0., 1.);
}
// what the water does to color c, seen through l of it. See under() in trace.rs
vec3 wat(vec3 c, float l) {
  float a = exp(-l * .22);
  return c * exp(-l * (1. - fb) * .5) * a + fb * (amb + sc * .5 * max(sun.y, 0.)) * (1. - a);
}
// see lined() in trace.rs
vec2 lnb(vec2 v, float w) {
  return floor(v) * 2. * w + min(fract(v), w) + max(fract(v) - 1. + w, 0.);
}
vec3 flo(vec3 p, vec3 d, float T, vec2 w) {
  vec2 q = p.xz / ft;
  float t = 0.;
  vec3 n = vec3(0, 1, 0);
  float rf = fr, gs = .3;
  if (fl == 0)
    t = ck(q, w);
  else if (fl == 2)
    t = (1. - clamp(abs(sin((q.x + q.y) * 1.4 + 9. * fbm(q.x * .7 + 20., q.y * .7 + 20., 5))) * 2.4,
                    0., 1.)) *
        .75;
  else if (fl == 3) {
    float k = .03 + T * .0022;
    vec2 a = fract(q);
    a = min(a, 1. - a);
    vec2 z = smoothstep(vec2(k) - w, vec2(k) + w, a);
    t = min(z.x, z.y);
  } else if (fl == 1) {
    float E = .35 / (1. + T * .05);
    n = normalize(
        vec3((ns(q.x * 1.6 + 3., q.y * 3.2) - .5) * E + (ns(q.x * 4., q.y * 8. + 7.) - .5) * E * .5,
             1., (ns(q.x * 1.6 + 60., q.y * 3.2 + 30.) - .5) * E));
    t = .6;
    gs = .9;
    rf = fr + (1. - fr) * pow(1. - abs(d.y), 4.) * .7;
  }
  else if (fl == 10) {
    float E = .25 / (1. + T * .05);
    n.xz = (vec2(ns(q.x * 1.1 + 3., q.y * 2.), ns(q.x * 1.1 + 60., q.y * 2. + 30.)) - .5) * E +
           (vec2(ns(q.x * 4.3, q.y * 5.1 + 7.), ns(q.x * 4.3 + 50., q.y * 5.1)) - .5) * E * .5;
    n = normalize(n);
    n = normalize(n - d * max(dot(d, n) + .02, 0.));
    gs = .9;
    rf = (.04 + .96 * pow(1. - abs(dot(d, n)), 5.)) * (.5 + .5 * fr);
  } else if (fl == 11) {
    float k = min(.03 + T * .0022, .3);
    w = max(w, 1e-4);
    vec2 a = (lnb(q + w * .5, k) - lnb(q - w * .5, k)) / w;
    t = (1. - a.x) * (1. - a.y);
  } else if (fl > 5) {
    float nr = exp(-T / 8.), E = .35 / (1. + T * .05);
    if (fl == 6) {
      float a = 6.2831853 * (q.y * 1.2 + 1.5 * ns(q.x * .6 + 20., q.y * .6 + 20.));
      n.xz = vec2(ns(q.x * 1.3 + 9., q.y * 1.3) - .5, cos(a) * .6) * E;
      t = .3 + .2 * sin(a) * nr + (fbm(q.x * .7 + 30., q.y * .7 + 30., 3) - .44) * .8 +
          (ns(q.x * 40., q.y * 40.) - .5) * .5 * nr;
    } else if (fl == 7) {
      float a = ns(q.x * 26. + q.y * 3., q.y * 9.), b = ns(q.x * 31. - q.y * 6., q.y * 11. + 40.);
      n.xz = (vec2(a, b) - .5) * E * 2.2;
      t = .5 + (a * b * 2.4 - .6) * nr + (fbm(q.x * .8 + 20., q.y * .8 + 20., 3) - .44) * 1.2;
      gs = .05;
    } else if (fl == 8) {
      n.xz = (vec2(ns(q.x * .9 + 3., q.y * .9), ns(q.x * .9 + 60., q.y * .9 + 30.)) - .5) * E * 1.6 +
             (vec2(ns(q.x * 5., q.y * 5. + 7.), ns(q.x * 5. + 50., q.y * 5.)) - .5) * E * .35;
      t = (fbm(q.x * .6 + 20., q.y * .6 + 20., 3) - .2) * 2.;
    } else {
      float u = pud(q);
      vec2 a = vec2(ns(q.x * 45., q.y * 45.), ns(q.x * 45. + 60., q.y * 45. + 30.)) - .5;
      n.xz = a * E * .7 * (1. - u) * nr;
      t = .25 + .6 * u + a.x * (1. - u) * nr;
      gs = .2 + .7 * u;
      rf = fr * (.25 + .75 * u);
      rf += (1. - rf) * pow(1. - abs(d.y), 4.) * .5 * u * fr;
    }
    t = clamp(t, 0., 1.);
    n = normalize(n);
    n = normalize(n - d * max(dot(d, n) + .02, 0.));
  }
  if (fl != 1 && fl != 11)
    t = mix(.5, t, exp(-T / 28.));
  vec3 lh, ll = lmp(p, n, d, gs, lh), c = mix(fa, fb, t) * (amb + sc * max(dot(n, sun), 0.) + ll);
  if (fl == 10) {
    vec3 u = refract(d, n, 1. / 1.33);
    u.y = min(u.y, -.1);
    u = normalize(u);
    float l = dp / -u.y;
    vec2 b = p.xz + u.xz * l;
    float net = pow(clamp(1. - abs(ns(b.x * 1.9 + 9., b.y * 1.9) + ns(b.x * 2.7 + 40., b.y * 2.3 + 30.) - 1.) * 2.2, 0., 1.), 3.);
    c = fa * (1. - .5 * clamp((fbm(b.x * .9 + 20., b.y * .9 + 20., 4) - .3) * 2., 0., 1.)) *
        (amb + sc * max(sun.y, 0.) * (.75 + .8 * net));
    c = wat(c, l);
  }
  vec3 r = reflect(d, n);
  r.y = abs(r.y);
  c = mix(c, sky(r), rf * ro);
  c += pow(max(dot(n, normalize(sun - d)), 0.), 90.) * gs + lh;
  return mix(c, hz, 1. - exp(-pow(T * max(far, 1.) / 60., 1.5)));
}
vec3 env(vec3 p, vec3 d) {
  float T = -p.y / min(d.y, -1e-4);
  vec3 h = p + d * T;
  vec2 w = min(fwidth(h.xz / ft), vec2(3.));
  return d.y < -1e-4 && fl != 5 && p.y > 0. ? flo(h, d, T, w) : sky(d);
}
// env(), but blurry like smear() in trace.rs: soft floor and sky that fade into each other
vec3 enb(vec3 p, vec3 d, float b) {
  float s = b * .5, l = log2(1. + s * .32 * float(textureSize(uS, 0).x));
  vec3 k = sky(normalize(vec3(d.x, max(d.y, 0.), d.z)), l);
  if (fl == 5)
    return sky(d, l);
  if (p.y <= 0.)
    return k;
  vec3 q = normalize(vec3(d.x, min(d.y, -.05 - s * .2), d.z));
  float T = -p.y / q.y;
  return mix(flo(p + q * T, q, T, min(vec2(T * s * 2. / ft + .01), vec2(3.))), k,
             smoothstep(-s * .7 - .001, s * .7 + .001, d.y));
}
// from where to where a ray is in the light of spotlight i. See inside() in scene.rs
vec2 inside(int i, vec3 v, vec3 d) {
  vec2 al = vec2(-1e9, 1e9);
  float t = lcone[i].x * lcone[i].x * (lcone[i].z == 0. ? 1. : 2.);
  if (t == 0.)
    return al;
  vec3 p = lrot[i] * v, q = lrot[i] * d;
  float a = dot(q.xz, q.xz) - t * q.y * q.y;
  a = abs(a) < 1e-6 ? 1e-6 : a;
  float b = (dot(p.xz, q.xz) - t * p.y * q.y) / a, r = b * b - (dot(p.xz, p.xz) - t * p.y * p.y) / a;
  if (r < 0.)
    return a > 0. ? vec2(0) : al;
  r = sqrt(r);
  if (a < 0.)
    return q.y > 0. ? vec2(-1e9, b - r) : vec2(b + r, 1e9);
  return p.y - q.y * b > 0. ? vec2(b - r, b + r) : vec2(0);
}
// The glow of the lamps in the haze on top of color c, along l of a ray from o. See halos() in trace.rs
vec3 hal(vec3 c, vec3 o, vec3 d, float l) {
  vec3 s = vec3(0);
  for (int i = 0; i < lnum; i++) {
    vec3 v = lpos[i] - o;
    float b = dot(v, d), h = max(dot(v, v) - b * b, 0.), r = 399. / lk[i] - h;
    if (r <= 0.)
      continue;
    vec2 in2 = inside(i, v, d);
    float t0 = max(b - sqrt(r), max(in2.x, 0.)), t1 = min(b + sqrt(r), min(in2.y, l));
    if (t0 >= t1)
      continue;
    float w = sqrt(1. / lk[i] + h), a = atan((t0 - b) / w), z = atan((t1 - b) / w), g = 0.;
    int n = lcone[i].z > 0. ? 24 : lflat[i].x > 0. ? 16 : 8;
    for (int j = 0; j < n; j++) {
      vec3 q = lpos[i] - o - d * (b + w * tan(a + (z - a) * (float(j) + .5) / float(n)));
      float at = 1.;
      if (lflat[i].x > 0.) {
        vec3 o = lrot[i] * -q;
        q = nearest(i, o, vec3(0)) - o;
        at = max(q.y / max(length(q), 1e-4), 0.);
      }
      float m = dot(q, q), e = 1. + m * lk[i];
      g += max(1. - .0025 * e, 0.) * (lcone[i].x > 0. ? .5 * aimed(i, q / max(sqrt(m), 1e-4)) : at / e);
    }
    s += lcol[i] * g / float(n) * (z - a) / (lk[i] * w);
  }
  return c + max(1. - c, 0.) * (1. - exp(-.12 * halo * s));
}
vec3 gm(vec3 c) {
  return pow(clamp(c, 0., 1.), vec3(.92));
}
`;
  const FO =
    CM +
    `in vec3 L, W, Nn, Ln, Pp;
// see painted() in surface.rs
uniform highp sampler3D uP;
uniform bool pnt;
uniform vec3 pcn, phf;
in vec2 uv, nuv;
flat in float cs;
flat in mat3 cR;
uniform highp sampler2D uN;
uniform vec3 ca, cb, cc, siz, es, nd;
uniform bool nm;
// the logo, see logo() in comp.rs
uniform sampler2D uL;
uniform bool lgo;
uniform vec4 lgu, lgv;
uniform vec3 lgn;
// the size of this copy, for patterns
#define SZ (siz * cs)
uniform vec2 lim;
uniform mat3 M;
uniform float rise;
uniform int bk, sk, cvr;
uniform float mch, lay;
uniform float refl, blr, gla, glo, k, glw, flk, own, bnd, oil, run;
uniform int tx, ty, mode;
// see across() in surface.rs
vec2 acr(vec3 q) {
  vec3 a = abs(Ln);
  bool b = ty == 0 || ty == 6;
  if (b || ((ty == 2 || ty == 3) && a.y < .9))
    return vec2(atan(L.x, L.z) / 3.14159265 * max(1., floor((SZ.x + SZ.z) * k * 1.5708 + .5)),
                b ? asin(clamp(L.y / length(L), -1., 1.)) * SZ.y * k : q.y);
  return a.y > a.x && a.y > a.z ? q.xz : a.x > a.z ? q.zy : q.xy;
}
// cloth, see thread() in surface.rs
float rnd(float v) {
  return sqrt(max(sin(fract(v) * 3.14159265), 0.));
}
float thr(vec3 q) {
  vec2 u = acr(q);
  if (tx == 21) {
    float a = abs(fract(u.x * 6.) - .5);
    return 1. - rnd(u.y * 6. - a * 1.6) * rnd(a * 2.);
  }
  u *= tx == 20 ? 28. : 20.;
  int i = int(floor(u.x)), j = int(floor(u.y));
  if (tx == 20)
    return (((i + j) & 3) != 0 ? .22 * (1. - rnd(u.x)) : .6 * rnd(u.y)) + .15 * gg(i, j >> 2);
  bool o = ((i + j) & 1) == 1;
  return 1. - rnd(o ? u.y : u.x) * (.7 + .3 * rnd(o ? u.x : u.y)) * (.8 + .2 * gg(o ? j : i, o ? 1 : 0));
}
// the place in a picture, see spot() in surface.rs
vec2 spot() {
  vec3 a = abs(Ln);
  if (ty == 0 || ty == 6) {
    float l = length(L);
    return vec2(atan(-L.x, L.z) / 3.14159265 + .5, acos(clamp(L.y / l, -1., 1.)) / 3.14159265);
  } else if ((ty == 2 || ty == 3) && a.y < .9)
    return vec2(-atan(L.x, -L.z) / 3.14159265 + .5, .5 - L.y / 2.);
  else if (a.y > a.x && a.y > a.z)
    return vec2(L.x / 2. + .5, .5 - L.z / 2.);
  else if (a.x > a.z)
    return vec2((Ln.x > 0. ? L.z : -L.z) / 2. + .5, .5 - L.y / 2.);
  else
    return vec2((Ln.z > 0. ? -L.x : L.x) / 2. + .5, .5 - L.y / 2.);
}
// how much of color 2 a screen has, see screen() in surface.rs
float scr() {
  vec2 u = spot(), p = fract((u - .5) * k + .5) * 256.;
  if (tx == 26) {
    // with a dark edge around it
    p = p * 1.08 - 10.24;
    if (min(p.x, p.y) < 0. || max(p.x, p.y) >= 256.)
      return 0.;
    p.y = mod(p.y + run, 256.);
  } else if (tx == 27)
    p.x = mod(p.x + run, 256.);
  else {
    float y = p.y / 25.6 - 1.5;
    if (y < 0. || y >= 8.)
      return 0.;
    vec3 a = abs(Ln);
    float w = ty == 0 || ty == 6 || ((ty == 2 || ty == 3) && a.y < .9)
                  ? 3.14159265 * (SZ.x + SZ.z) / 2. / SZ.y
                  : a.y > a.x && a.y > a.z ? SZ.x / SZ.z : a.x > a.z ? SZ.z / SZ.y : SZ.x / SZ.y,
          x = mod((u.x - .5) * k * w * 10. + run, 8192.);
    p = vec2(mod(x, 256.), floor(x / 256.) * 8. + y);
  }
  return texelFetch(uI, min(ivec2(p), 255), 0).r;
}
vec3 tex() {
  if (tx == 11) {
    vec4 c = texture(uI, uv);
    return c.rgb / max(c.a, .01) * ca;
  }
  float t = 0.;
  vec3 q = L * SZ * k;
  if (tx == 1) {
    t = (1. - clamp(abs(sin((q.x + q.z) * 3. + q.y * 2.2 +
                            9. * fbm(q.x * 1.5 + q.z + 20., q.y * 1.5 + 20., 5))) *
                        2.4,
                    0., 1.)) *
        .75;
  } else if (tx == 2) {
    float r = length(vec2(q.x, q.z + .35)) * 7. + 2.2 * fbm(q.x + 9., q.y * .7 + q.z + 9., 3);
    t = fract(r);
    t = t < .8 ? t / .8 : (1. - t) * 5.;
    t = t * .8 + .2 * ns(q.x * 28., q.y * 2.5 + q.z * 3.);
  } else if (tx == 3) {
    if (ty == 0 || ty == 6) {
      float l = length(L);
      t = float((int(floor((atan(L.x, L.z) / 3.14159265 + 1.) * 6. * k)) +
                 int(floor(acos(clamp(L.y / l, -1., 1.)) / 3.14159265 * 6. * k))) &
                1);
    } else {
      ivec3 i = ivec3(floor(q * 2. + 50.001));
      t = float((i.x + i.y + i.z) & 1);
    }
  } else if (tx == 4)
    t = float(int(floor(q.y * 4. + 100.001)) & 1);
  else if (tx == 5)
    t = clamp((ns(q.x * 13. + q.z * 7., q.y * 13. + q.z * 5.) * .6 +
               ns(q.x * 29. + q.z * 11., q.y * 29. - q.z * 17.) * .6 - .25) *
                  1.5,
              0., 1.);
  else if (tx == 6)
    t = clamp((fbm(q.x * 2. + q.z + 9., q.y * 2.4 + q.z * .6 + 4., 5) - .4) * 4., 0., 1.);
  else if (tx == 7)
    return textureLod(uI, (spot() - .5) * k + .5, 0.).rgb;
  else if (tx == 26 || tx == 27 || tx == 28)
    t = scr();
  else if (tx == 8) {
    t = clamp(1. - abs(ns(q.x * 4. + q.z * 2. + 9., q.y * 5. + 7.) +
                       ns(q.x * 7. - q.z * 3. + 40., q.y * 3. + q.z * 6. + 30.) - 1.) *
                       4.,
              0., 1.);
    t *= t * .8;
  } else if (tx == 9)
    t = clamp(
        L.y * .55 + .5 + (fbm(q.x * 5. + q.z * 3. + 20., q.y * 2.2 - q.z + 20., 4) - .47) * 2.2, 0.,
        1.);
  else if (tx == 10)
    t = clamp(1.15 - abs(fbm(q.x * 1.8 + q.z + 20., q.y * 1.8 - q.z * 1.3 + 20., 4) - .47) * 14.,
              0., 1.);
  if (tx == 18) {
    float w = fbm(q.x * 1.3 + q.z * .3 + 20., q.z * 1.3 - q.y * .7 + 20., 4) - .47,
          h = L.y * .5 + .5 + w * .3, up = normalize(Nn).y,
          p = max(clamp((.74 - up + w * .4) * 5., 0., 1.), clamp((h - lim.x) * 7., 0., 1.)),
          s = lim.y < 1. ? clamp((h - lim.y) * 9., 0., 1.) * clamp((up - .5) * 6., 0., 1.) : 0.,
          l = .8 + .25 * ns(q.x * 9. + q.y * 5. + 40., q.z * 9. - q.y * 4. + 40.) + .5 * w;
    return mix(ca, cb, p) * (1. - s) * l + cc * s;
  }
  if (tx == 12)
    t = clamp(.5 - L.y * .5 * k, 0., 1.);
  else if (tx == 13 || tx == 14) {
    bool br = tx == 13;
    vec2 u = acr(q) * vec2(2, br ? 4. : 2.);
    int j = int(floor(u.y));
    if (br)
      u.x += .5 * float(j & 1);
    vec2 f = fract(u);
    t = f.x < (br ? .05 : .04) || f.y < (br ? .1 : .04)
            ? 1.
            : gg(int(floor(u.x)), j) * (br ? .35 : .12);
  } else if (tx == 15)
    t = clamp((fbm(q.x * 2. + q.z + 30., q.y * 2. + q.z * .7 + 30., 5) - .42) * 6., 0., 1.) *
        (.7 + .3 * ns(q.x * 17. + q.z * 9. + 60., q.y * 17. - q.z * 5. + 60.));
  else if (tx == 16) {
    vec2 u = acr(q) * 12., f = fract(u);
    bool o = ((int(floor(u.x)) + int(floor(u.y))) & 3) < 2;
    t = 1. - (o ? 1. : .5) * sin((o ? f.y : f.x) * 3.14159265);
  } else if (tx == 17) {
    vec2 u = acr(q) * 4., f = fract(u) - .5;
    int i = int(floor(u.x)), j = int(floor(u.y));
    bool r = gg(i, j) > .5, l = gg(i - 1, j) > .5, a = gg(i + 91, j + 37) > .5,
         b = gg(i + 91, j + 36) > .5;
    float d = length(f);
    t = (abs(f.y) < .07 && (f.x > 0. ? r : l)) || (abs(f.x) < .07 && (f.y > 0. ? a : b)) ? 1. : 0.;
    if (int(r) + int(l) + int(a) + int(b) == 1 && d < .22)
      t = d > .09 ? 1. : 0.;
  } else if (tx == 22) {
    vec2 u = acr(q);
    float n = floor(u.y * 2.), d;
    vec2 f;
    for (int i = 0; i < 2; i++) {
      f = vec2(fract(u.x - .5 * float(int(n) & 1)) - .5, u.y - n * .5);
      d = length(f) * 2.;
      if (d < 1.)
        break;
      n += 1.;
    }
    float r = fract(atan(f.x, f.y) / 3.14159265 * 8.) - .5;
    t = d > .93 || abs(d - .8) < .025 || (d < .8 && (.5 - abs(r)) * d < .08) ? 1. : 0.;
  } else if (tx == 23) {
    vec2 f = fract(acr(q)) - vec2(.5, 0);
    float d = length(f);
    t = d < .18 ? 1. : d < .22 ? 0. : float(int(floor(atan(f.x, f.y) / 3.14159265 * 15. + .5)) & 1);
  } else if (tx == 24) {
    vec2 f = fract(acr(q));
    t = float(int(floor((f.y + floor(abs(f.x - .5) * 8.) / 8.) * 4.)) & 1);
  } else if (tx == 25) {
    vec2 f = abs(fract(acr(q)) - .5);
    float m = f.x + f.y;
    t = (m > .475 && m < .525) || abs(m - .41) < .016 || (f.x < .016 && m < .41) ? 1. : 0.;
  } else if (tx > 18 && tx < 22)
    t = thr(q);
  return mix(ca, cb, t);
}
// see spots() in surface.rs
float spt(vec3 c) {
  vec3 q = L * SZ * k;
  float w;
  if (sk == 1)
    w = (fbm(q.x * .9 + q.z * .5 + 20., q.y * .9 - q.z * .7 + 20., 4) - .43) * 14.;
  else if (sk == 2) {
    vec2 u = acr(q) * 4.;
    int i = int(floor(u.x)), j = int(floor(u.y));
    float t = gg(i + 11, j + 23) * 3.;
    vec2 f = fract(u) - .35 - .3 * vec2(gg(i + 31, j), gg(i, j + 47));
    f = vec2(f.x * cos(t) + f.y * sin(t), f.y * cos(t) - f.x * sin(t));
    float n = 1. - length(f / vec2(.17, .26));
    w = gg(i + 5, j + 9) > .45 ? clamp(n * 5., 0., 1.) * (.35 + .65 * (.5 + .5 * sin(length(f + vec2(0, .07)) * 130.))) : 0.;
    w = max(w, min((fbm(q.x * 1.6 + q.z * .8 + 50., q.y * 1.6 - q.z * 1.1 + 50., 4) - .5) * 3., .5));
  } else if (sk == 3) {
    vec3 d = (1. - abs(L)) * SZ;
    float e = ty == 0 || ty == 6 ? 1e3
              : ty == 2 || ty == 3
                  ? max((1. - length(L.xz)) * min(SZ.x, SZ.z), d.y)
                  : d.x + d.y + d.z - min(min(d.x, d.y), d.z) - max(max(d.x, d.y), d.z),
          n = fbm(q.x * 5. + q.z * 3. + 20., q.y * 5. - q.z * 4. + 20., 4);
    w = max((n * .11 - e * k) * 25., (n - .66) * 12.);
  } else
    w = dot(c - ca, cb - ca) / max(dot(cb - ca, cb - ca), 1e-6);
  return clamp(w, 0., 1.) * mch;
}
// see lying() in surface.rs
vec4 lyi(float up) {
  vec3 q = L * SZ * k;
  float n = fbm(q.x * 1.7 + q.y * 1.1 + 20., q.z * 1.7 - q.y * 1.3 + 20., 5) - .47,
        f = ns(q.x * 21. + q.y * 13. + 40., q.z * 21. - q.y * 17. + 40.);
  vec3 c = cvr == 1 ? vec3(.94, .96, 1)
           : cvr == 3 ? mix(vec3(.15, .22, .07), vec3(.42, .5, .17), clamp(.5 + n * 1.5, 0., 1.))
                     : vec3(.5, .43, .33);
  return vec4(c * (1. - (cvr == 1 ? .04 : cvr == 3 ? .55 : .2) * f),
              clamp((up - 1.05 + .9 * lay - n * 1.5 - (f - .5) * .25) * (cvr == 1 ? 7. : cvr == 3 ? 6. : 2.), 0., 1.) *
                  min(lay * 8., 1.));
}
// see film() in surface.rs
vec3 flm(float c) {
  vec3 q = L * SZ * k;
  float w = (1.1 + 2.4 * fbm(q.x * .9 + q.z * .6 + 20., q.y * .9 - q.z * .5 + 20., 3)) * sqrt(1. - (1. - c * c) / 1.77);
  return .5 - .5 * cos(6.2831853 * w * vec3(1, 1.22, 1.5));
}
// bumps: see height() and bump() in surface.rs
float hgt(vec3 q) {
  if (bk == 1) {
    float h = 0.;
    for (int i = 0; i < 3; i++) {
      float I = float(i), c = cos(I * 1.1 + .3), s = sin(I * 1.1 + .3),
            p = q.x * c + q.y * s + q.z * .7, r = q.y * c - q.x * s + q.z * .5;
      h -= clamp(1. - abs(ns(p * 9. + I * 31., r * .7 + I * 17.) - .5) * 8., 0., 1.) *
           clamp((ns(r * 1.3 + I * 13., p * 2. + 50.) - .45) * 6., 0., 1.);
    }
    return h * .008;
  }
  if (bk == 2)
    return (.5 - abs(ns(q.x * 6. + q.y * .4 + 20., q.z * 6. + q.y * .9 + 20.) - .5) +
            .35 * ns(q.x * 15. + q.y * 2. + 5., q.z * 15. - q.y * 3. + 40.)) *
           .16;
  if (bk == 4)
    return (ns(q.x * 1.7 + q.z * 1.3 + q.y * .4 + 20., q.y * .5 - q.z * .4 + 20.) +
            .4 * ns(q.x * 3.1 - q.z * 2.3 - q.y * .9 + 50., q.y * 1.1 + q.z * .8 + 50.)) *
           .3;
  float u, v;
  vec3 a = abs(Ln);
  bool b = ty == 0 || ty == 6;
  if (b || ((ty == 2 || ty == 3) && a.y < .9)) {
    vec3 l = q / SZ;
    u = atan(l.x, l.z) / 3.14159265 * max(2., floor((SZ.x + SZ.z) * k * 4. + .5));
    v = b ? asin(clamp(l.y / length(l), -1., 1.)) * SZ.y * 5. : q.y * 5.;
  } else {
    bool t = a.y > a.x && a.y > a.z;
    u = (t ? q.x : a.x > a.z ? q.z : q.x) * 5.;
    v = (t ? q.z : q.y) * 5.;
  }
  float j = floor(v);
  u = fract(u + .5 * float(int(j) & 1)) - .5;
  v -= j + 2. * u * u;
  if (v < 0.) {
    u = .5 - abs(u);
    v = 1. + v + 2. * (.5 - u) * (.5 - u) - 2. * u * u;
  }
  return (1. - v / 1.5 - u * u) * .1;
}
vec3 bmp(vec3 n, vec3 d, float side) {
  vec3 q = L * SZ * k;
  float e = .005, h = hgt(q);
  vec3 g =
      vec3(hgt(q + vec3(e, 0, 0)) - h, hgt(q + vec3(0, e, 0)) - h, hgt(q + vec3(0, 0, e)) - h) *
      2. * rise / e;
  g = cR * M * g * min(1., 1.2 / max(length(g), 1e-6));
  n = normalize(n - side * (g - dot(g, n) * n));
  return normalize(n - d * max(dot(d, n) + .02, 0.));
}
void main() {
  if (mode == 3 ? W.y > 0. || W.y < -dp : fl != 5 && e.y > 0. && W.y < -.001)
    discard;
  if (tx == 11 && texture(uI, uv).a < .5)
    discard;
  if (mode == 2) {
    float a = 1. - gla * .8;
    vec3 lh,
        ll = lmp(vec3(W.xz - sun.xz * (max(W.y, 0.) / max(sun.y, .05)), 0).xzy, vec3(0, 1, 0),
                 vec3(0, -1, 0), 0., lh),
        s = (amb + ll) / (amb + ll + sc * max(sun.y, 0.));
    O = vec4(mix(vec3(1), s, a), 1);
    return;
  }
  vec3 d = normalize(W - es), n = normalize(Nn);
  float side = dot(n, d) > 0. ? -1. : 1.;
  n *= side;
  vec3 gn = n;
  if (nm) {
    // from the picture of a finer model, but never facing away. See meshHit() in mesh.js
    n = side * normalize(cR * (M * (texture(uN, nuv).xyz * nd / siz)));
    float a = dot(n, d), b = dot(gn, d);
    if (a > .05 * b)
      n = normalize(n + gn * (a / min(b, -1e-4) < .05 ? .05 - a / min(b, -1e-4) : 0.));
  }
  if (bk > 0)
    n = bmp(n, d, side);
  vec3 c = tex(), bar = c;
  // see stamp() in surface.rs. The picture is read here, since the size of a step on the
  // screen is only known outside an if
  float prt = 0.;
  if (pnt) {
    vec4 q = texture(uP, (Pp - pcn) / phf * .5 + .5);
    c = c * (1. - q.a) + q.rgb;
    prt = q.a;
  }
  vec2 lu = vec2(dot(lgu, vec4(L, 1)), dot(lgv, vec4(L, 1)));
  vec4 lg = texture(uL, lu);
  if (lgo && lu == clamp(lu, 0., 1.) && dot(lgn, Ln) >= .05 * length(Ln)) {
    c = c * (1. - lg.a) + lg.rgb * (tx > 18 && tx < 22 ? 1. - .45 * thr(L * SZ * k) : 1.);
    prt = 1. - (1. - prt) * (1. - lg.a);
  }
  float rfl = refl * (1. - .7 * prt), gls = gla * (1. - prt), ol = oil * (1. - prt), bl = blr, go = glo;
  if (sk > 0) {
    float w = spt(bar) * (1. - prt);
    if (sk == 2) {
      rfl *= 1. - .55 * w;
      go *= 1. - .5 * w;
      bl = mix(bl, max(bl, .5), w);
      gls *= 1. - .25 * w;
    } else {
      rfl = mix(rfl, max(rfl, sk == 1 ? .3 : sk == 3 ? .35 : .6), w);
      go = mix(go, max(go, sk == 3 ? .9 : 1.2), w);
      if (sk == 1)
        c *= 1. - .35 * w;
      if (sk == 3) {
        c = mix(c, vec3(.78, .76, .72), w);
        gls *= 1. - w;
      } else
        bl *= 1. - w;
    }
  }
  float lft = 1.;
  if (cvr > 0) {
    vec4 t = lyi(normalize(Nn).y);
    c = mix(c, t.rgb, t.a);
    lft = 1. - t.a;
    rfl *= lft;
    go *= lft;
    gls *= lft;
    ol *= lft;
  }
  float gs = go * (1. - .6 * bl), sh = 90. / (1. + 8. * bl);
  pw = sh;
  vec3 lh, ll = lmp(W, n, d, gs, lh);
  pw = 90.;
  vec3 fm = vec3(1);
  if (ol > 0.) {
    fm = flm(min(-dot(d, n), 1.));
    c = mix(c, fm, ol * (1. - gls));
    if (gls > .02)
      rfl += (1. - rfl) * ol * .35;
  }
  vec3 b = c * (amb * (.75 + .25 * n.y) + sc * max(dot(n, sun), 0.) + ll);
  b = mix(
      b, c * 1.15, lft * (
      flk > 0.
          ? glw *
                clamp((ns(W.x * 2.3 + W.z * 1.7 + 40., W.y * 2.3 + W.z * .9 + 40.) - flk) * 8. + .5,
                      0., 1.)
          : glw));
  vec3 rd = reflect(d, n);
  rd -= 2. * min(dot(rd, gn), 0.) * gn;
  vec3 er = bl > 0. ? enb(W + n * .002, rd, bl) : env(W + n * .002, rd),
       eg = env(W, refract(d, n, min(1.08 / bnd, 1.)));
  float rf = rfl;
  if (gls > .02) {
    b = mix(b, eg * c, gls);
    rf += (1. - rf) * pow(1. + dot(d, n), 4.) * .6;
  }
  b = mix(b, er * mix(rfl > .3 && gls < .02 ? c : vec3(1), fm * 1.5, ol), rf * ro);
  b += pow(max(dot(n, normalize(sun - d)), 0.), sh) * gs * step(0., dot(n, sun)) + lh;
  b = mix(b, hz, 1. - exp(-pow(length(W - es) * far * own / 60., 1.5)));
  if (mode == 3) {
    // under clear water, with the sky in front of it
    b = wat(b, length(W - es) * W.y / min(W.y - es.y, -1e-4));
    float F = (.04 + .96 * pow(1. - abs(d.y), 5.)) * (.5 + .5 * fr);
    b = mix(b, sky(vec3(d.x, abs(d.y), d.z)), F * ro);
  }
  float al = mode == 1 ? fr : 1.;
  if (mode == 1 && fl == 10)
    al = (.04 + .96 * pow(1. - abs(d.y), 5.)) * (.5 + .5 * fr);
  if (mode == 1 && fl == 9) {
    // the place on the street where this is seen in the mirror
    vec3 q = mix(e, vec3(W.x, -W.y, W.z), e.y / max(e.y + W.y, 1e-4));
    al *= .25 + .75 * pud(q.xz / ft);
  }
  if (halo > 0.) {
    // what is in the mirror or under water has it only as far as the floor
    vec3 q = mode == 0 ? W : mix(e, vec3(W.x, -abs(W.y), W.z), e.y / max(e.y + abs(W.y), 1e-4));
    b = hal(b, e, normalize(q - e), length(q - e));
  }
  O = vec4(gm(b), al);
}
`;
  const VB = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 1, 1);
}
`,
    FB =
      CM +
      `uniform vec2 rs;
void main() {
  vec2 u = gl_FragCoord.xy / rs * 2. - 1.;
  vec3 d = normalize(f + u.x * hv.x * R + u.y * hv.y * U), c = env(e, d);
  if (halo > 0.)
    c = hal(c, e, d, d.y < -1e-4 && fl != 5 && e.y > 0. ? -e.y / d.y : 1e9);
  O = vec4(gm(c), 1);
}
`;
  // particles: squares that face the camera; see haze() in dust.rs
  const VP = `#version 300 es
precision highp float;
layout(location = 0) in vec4 P;
layout(location = 1) in vec4 A;
layout(location = 2) in float kind;
uniform vec3 e, f, R, U;
uniform vec2 hv;
uniform int mode;
out vec4 cl;
out vec3 q, W;
out float r;
void main() {
  cl = A;
  // the corners of two triangles
  int i = gl_VertexID;
  vec3 Q = vec3(i == 1 || i == 2 || i == 4 ? 1. : -1., i == 2 || i == 4 || i == 5 ? 1. : -1., kind);
  q = Q;
  r = P.w;
  W = P.xyz;
  if (mode == 1)
    W.y = -W.y;
  W += P.w * (Q.x * R + Q.y * U);
  vec3 w = W - e;
  float d = dot(w, f);
  gl_Position = vec4(dot(w, R) / hv.x, dot(w, U) / hv.y, d * 1.0005 - .06, d);
}
`,
    FP =
      CM +
      `in vec4 cl;
in vec3 q, W;
in float r;
uniform int mode;
void main() {
  float d = dot(q.xy, q.xy), a = cl.a;
  if (d >= 1.)
    discard;
  vec3 o = q.x * R + q.y * U, c = cl.rgb;
  if (mode == 1) {
    o.y = -o.y;
    a *= fr;
  } else if (fl != 5) {
    float y = normalize(W - e).y;
    if (y < 0.)
      a *= clamp(W.y / -y / r * .5 + .5, 0., 1.);
  }
  if (q.z == 1.) {
    a *= (1. - d) * (1. - d);
    O = vec4(c * a, 0);
    return;
  }
  if (q.z == 0.) {
    a *= (1. - d) * (1. - d);
    c *= .85 + .15 * o.y + .15 * dot(o, sun);
  } else if (q.z == 2.)
    a *= clamp((1. - d) * 6., 0., 1.);
  else {
    float h = clamp((o.y * .8 - o.x * .6 - .45) * 8., 0., 1.) * clamp((.7 - d) * 8., 0., 1.);
    a *= max(.08 + .75 * clamp((d - .5) * 2.2, 0., 1.) * clamp((1. - d) * 12., 0., 1.), h);
    c += h;
  }
  O = vec4(gm(c) * a, a);
}
`;
  const prog = (v, f) => {
    const p = g.createProgram();
    for (const [t, x] of [
      [g.VERTEX_SHADER, v],
      [g.FRAGMENT_SHADER, f],
    ]) {
      const h = g.createShader(t);
      g.shaderSource(h, x);
      g.compileShader(h);
      if (!g.getShaderParameter(h, g.COMPILE_STATUS))
        throw Error(g.getShaderInfoLog(h));
      g.attachShader(p, h);
    }
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS))
      throw Error(g.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) {
      const n = g.getActiveUniform(p, i).name;
      u[n] = g.getUniformLocation(p, n);
    }
    return { p, u };
  };
  let po, pb, pp;
  try {
    po = prog(VS, FO);
    pb = prog(VB, FB);
    pp = prog(VP, FP);
  } catch (e) {
    console.warn(e);
    noGL = "The graphics driver refused the preview. " + e.message;
    return null;
  }
  const T = (unit, min, wrap) => {
    const t = g.createTexture();
    g.activeTexture(g.TEXTURE0 + unit);
    g.bindTexture(g.TEXTURE_2D, t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, min);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, min);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap);
    g.texParameteri(
      g.TEXTURE_2D,
      g.TEXTURE_WRAP_T,
      wrap == g.REPEAT && unit == 1 ? g.CLAMP_TO_EDGE : wrap,
    );
    return t;
  };
  g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  T(0, g.NEAREST, g.REPEAT);
  g.texImage2D(
    g.TEXTURE_2D,
    0,
    g.R8,
    256,
    256,
    0,
    g.RED,
    g.UNSIGNED_BYTE,
    Uint8Array.from(G, (v) => v * 255),
  );
  T(1, g.LINEAR, g.REPEAT);
  const mesh = (p, n, uv, nuv, rest) => {
    const v = g.createVertexArray();
    g.bindVertexArray(v);
    [p, n, uv, , , , , nuv, rest].forEach((a, i) => {
      if (!a) return;
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(a), g.STATIC_DRAW);
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, i < 2 || i == 8 ? 3 : 2, g.FLOAT, false, 0, 0);
    });
    return { v, n: p.length / 3 };
  };
  // a shape that is no copy stands where it is
  const alone = () => {
    g.vertexAttrib4f(3, 0, 0, 0, 1);
    g.vertexAttrib3f(4, 1, 0, 0);
    g.vertexAttrib3f(5, 0, 1, 0);
    g.vertexAttrib3f(6, 0, 0, 1);
  };
  alone();
  const GM = {};
  for (const k of SIMPLE) GM[k] = mesh(...simple(k).slice(0, 2));
  const pv = g.createVertexArray(),
    pbuf = g.createBuffer();
  g.bindVertexArray(pv);
  g.bindBuffer(g.ARRAY_BUFFER, pbuf);
  // each particle is stored once and drawn as a square
  [4, 4, 1].forEach((n, i) => {
    g.enableVertexAttribArray(i);
    g.vertexAttribPointer(i, n, g.FLOAT, false, PN * 4, i * 16);
    g.vertexAttribDivisor(i, 1);
  });
  // fills the buffer with all particles: far to near, glowing ones last. The order of
  // glowing ones does not matter, since they only add light. Returns how many there are.
  function fillP(K, cm) {
    const a = [];
    let n = 0;
    for (const { d } of K.fx) {
      n += d.length;
      for (let i = 0; i < d.length; i += PN)
        if (d[i + 8] != GLOW)
          a.push({ d, i, far: (d[i] - cm.e[0]) * cm.f[0] + (d[i + 1] - cm.e[1]) * cm.f[1] + (d[i + 2] - cm.e[2]) * cm.f[2] });
    }
    a.sort((p, q) => q.far - p.far);
    const v = new Float32Array(n);
    let at = 0;
    const put = (d, i) => {
      for (let k = 0; k < PN; k++) v[at++] = d[i + k];
    };
    for (const { d, i } of a) put(d, i);
    for (const { d } of K.fx) for (let i = 0; i < d.length; i += PN) if (d[i + 8] == GLOW) put(d, i);
    g.bindBuffer(g.ARRAY_BUFFER, pbuf);
    g.bufferData(g.ARRAY_BUFFER, v, g.DYNAMIC_DRAW);
    return n / PN;
  }
  // the places of the copies in a set, in a buffer that is kept as long as they stand there
  const AT = new WeakMap(),
    copiesIn = (at) => {
      let b = AT.get(at);
      if (!b) {
        const v = new Float32Array(at.length);
        for (let i = 0; i < at.length; i++) v[i] = at[i];
        AT.set(at, (b = g.createBuffer()));
        g.bindBuffer(g.ARRAY_BUFFER, b);
        g.bufferData(g.ARRAY_BUFFER, v, g.STATIC_DRAW);
      }
      return b;
    },
    // draws model q once for each copy
    drawCopies = (q, { at, n }) => {
      g.bindBuffer(g.ARRAY_BUFFER, copiesIn(at));
      [4, 3, 3, 3].forEach((size, i) => {
        g.enableVertexAttribArray(3 + i);
        g.vertexAttribPointer(3 + i, size, g.FLOAT, false, CN * 4, i ? 16 + (i - 1) * 12 : 0);
        g.vertexAttribDivisor(3 + i, 1);
      });
      g.drawArraysInstanced(g.TRIANGLES, 0, q.n, n);
      for (let i = 3; i < 7; i++) g.disableVertexAttribArray(i);
    },
    // Simple shapes and models with few triangles, for copies. See rough() in detail.js
    LOW = new WeakMap(),
    lowOf = (o) => {
      const key = o.mesh || simple(o.type);
      let q = LOW.get(key);
      if (!q) {
        const [P, N, dim, uv] = o.mesh ? [o.mesh.P, normalsOf(o.mesh), o.mesh.dim, o.mesh.uv] : [key[0], key[1], [1, 1, 1]];
        if (P.length <= 900 || o.mesh?.rest) q = modelOf(o);
        else {
          const r = rough(P, N, uv, [6, 6, 6]);
          q = r.P.length ? mesh(r.P, r.N, r.uv) : modelOf(o);
        }
        LOW.set(key, q);
      }
      return q;
    },
    normalsOf = (M) => new Float32Array(M.N).map((v, i) => (v / 32767) * M.dim[i % 3]),
    modelOf = (o) => {
      if (!o.mesh) return GM[o.type];
      let q = MG.get(o.mesh);
      if (!q) {
        const { nm, n } = o.mesh;
        MG.set(o.mesh, (q = mesh(o.mesh.P, normalsOf(o.mesh), o.mesh.uv, nm && nmPlaces(nm, n), o.mesh.rest)));
      }
      return q;
    },
    MANY = 400000; // triangles in all the copies of a set, before they get simple models
  // the paint on a shape, see paint.js. One that is being painted keeps its texture
  const PT = new Map(),
    paintTex = ({ key, px, n }) => {
      let t = PT.get(key);
      g.activeTexture(g.TEXTURE5);
      if (!t || String(t.n) != String(n)) {
        if (t) g.deleteTexture(t.t);
        t = { t: g.createTexture(), n };
        g.bindTexture(g.TEXTURE_3D, t.t);
        for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_3D, k, g.LINEAR);
        for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(g.TEXTURE_3D, k, g.CLAMP_TO_EDGE);
      } else g.bindTexture(g.TEXTURE_3D, t.t);
      if (t.px != px) g.texImage3D(g.TEXTURE_3D, 0, g.RGBA, ...n, 0, g.RGBA, g.UNSIGNED_BYTE, px);
      t.px = px;
      PT.delete(key);
      PT.set(key, t);
      if (PT.size > 24) {
        const [k, old] = PT.entries().next().value;
        g.deleteTexture(old.t);
        PT.delete(k);
      }
    };
  const MG = new WeakMap(),
    IT = new WeakMap(),
    FI = ["check", "water", "marble", "grid", "plain", "none", "sand", "grass", "snow", "street", "clear", "neon"],
    TI = Object.keys(TX),
    TT = Object.keys(TY),
    BK = Object.keys(BUMPS),
    SK = Object.keys(SHINES),
    CK = Object.keys(COVERS);
  let key = "",
    making = "", // the key of the sky that finest() works on
    sw = 0,
    skc = null;
  const lost = (e) => {
    e.preventDefault(); // or it never comes back
    api.ok = false;
    making = "";
    noGL = "The browser lost contact with the graphics card.";
    c.addEventListener(
      "webglcontextrestored",
      () => {
        GLS = startGL();
        touch();
      },
      { once: true },
    );
    touch();
  };
  c.addEventListener("webglcontextlost", lost, { once: true });
  // K with nothing but its sky, since the models in the preview are not made for rays
  const bareSky = (K) => ({ ...K, sets: [], o: [], lamps: [], fx: [] });
  // The whole sky as a picture, see sky_rows() in sky.rs
  function skyT(W, K, d = skyHere(bareSky(K), W, 0, W / 2)) {
    const H = W / 2;
    g.activeTexture(g.TEXTURE1);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, d);
    // smaller versions for blurry reflections
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  }
  const api = {
    ok: true,
    // a sky with so many pixels that planets and mountains have smooth edges. It takes half a
    // second, so it is made a little at a time
    finest(k) {
      const W = Math.min(4096, g.getParameter(g.MAX_TEXTURE_SIZE)),
        me = key;
      if (sw >= W || making == me) return;
      making = me;
      const d = new Uint8Array(W * W * 2),
        bare = bareSky(k);
      let j = 0;
      (function go() {
        if (making != me) return;
        const t = performance.now();
        for (; j < W / 2 && performance.now() - t < 8; j += 4) d.set(skyHere(bare, W, j, j + 4), j * W * 4);
        if (j < W / 2) return setTimeout(go);
        making = "";
        sw = W;
        skyT(W, k, d);
      })();
    },
    // draws K, and gives how many ms the graphics card took
    time(K, cm) {
      const t = performance.now();
      api.draw(K, cm);
      g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
      return performance.now() - t;
    },
    sharp() {
      if (sw && sw < 1600) {
        sw = 1600;
        skyT(1600, K);
      }
    },
    draw(K, cm) {
      const w = sight(),
        k = JSON.stringify([
          w.sky,
          w.top,
          w.mid,
          w.low,
          w.clouds,
          w.stars,
          w.mount,
          w.city,
          w.planet,
          w.paz,
          w.palt,
          w.pcol,
          w.bars,
          w.ptop,
          w.floor == "none",
        ]);
      if (k != key) {
        sw = key ? 640 : 1600;
        key = k;
        making = "";
        skyT(sw, K);
      }
      g.viewport(0, 0, c.width, c.height);
      g.clearColor(0, 0, 0, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT | g.STENCIL_BUFFER_BIT);
      const fi = FI.indexOf(K.fl),
        lpos = new Float32Array(LAMPS * 3),
        lcol = new Float32Array(LAMPS * 3);
      K.lamps.forEach((l, i) => {
        lpos.set(l.p, i * 3);
        lcol.set(l.c, i * 3);
      });
      const com = ({ p, u }) => {
        g.useProgram(p);
        const v = (n, a) => u[n] && g.uniform3fv(u[n], a);
        v("e", cm.e);
        v("f", cm.f);
        v("R", cm.R);
        v("U", cm.U);
        v("sun", K.sun);
        v("amb", K.amb);
        v("sc", K.sc);
        v("fa", K.fa);
        v("fb", K.fb);
        v("hz", K.hz);
        v("lpos[0]", lpos);
        v("lcol[0]", lcol);
        u["lk[0]"] && g.uniform1fv(u["lk[0]"], K.lamps.length ? K.lamps.map((l) => l.k) : [1]);
        g.uniform1i(u.lnum, K.lamps.length);
        if (u["lcone[0]"] && K.lamps.length) {
          // the rows become columns, which turns the other way
          g.uniformMatrix3fv(u["lrot[0]"], false, K.lamps.flatMap((l) => l.r));
          g.uniform3fv(u["lcone[0]"], K.lamps.flatMap((l) => [l.tan, l.soft, l.through]));
          g.uniform2fv(u["lflat[0]"], K.lamps.flatMap((l) => l.flat));
        }
        g.uniform2f(u.hv, cm.h, cm.v);
        g.uniform1f(u.fr, K.fr);
        g.uniform1f(u.ft, K.ft);
        g.uniform1f(u.dp, K.deep);
        g.uniform1f(u.ro, K.refl ? 1 : 0);
        g.uniform1f(u.far, K.haze);
        g.uniform1f(u.halo, K.halo);
        g.uniform1i(u.fl, fi);
        g.uniform1i(u.uG, 0);
        g.uniform1i(u.uS, 1);
        u.uI && g.uniform1i(u.uI, 2);
        u.uN && g.uniform1i(u.uN, 3);
        u.uL && g.uniform1i(u.uL, 4);
        u.uP && g.uniform1i(u.uP, 5);
      };
      g.disable(g.DEPTH_TEST);
      g.disable(g.STENCIL_TEST);
      g.disable(g.BLEND);
      com(pb);
      g.uniform2f(pb.u.rs, c.width, c.height);
      g.bindVertexArray(GM.box.v);
      g.drawArrays(g.TRIANGLES, 0, 3);
      com(po);
      const u = po.u,
        np = K.fx.length ? fillP(K, cm) : 0;
      const parts = (m) => {
        if (!np) return;
        com(pp);
        g.uniform1i(pp.u.mode, m);
        g.enable(g.BLEND);
        g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
        g.depthMask(false);
        g.bindVertexArray(pv);
        g.drawArraysInstanced(g.TRIANGLES, 0, 6, np);
        g.depthMask(true);
        g.useProgram(po.p);
      };
      g.enable(g.DEPTH_TEST);
      const all = (m) => {
        g.uniform1i(u.mode, m);
        g.uniform3fv(u.es, m == 1 ? [cm.e[0], -cm.e[1], cm.e[2]] : cm.e);
        const old = K.o.length > 150; // copies from before they were one object
        for (const o of K.o) one(o, o.many && old ? lowOf(o) : modelOf(o));
        for (const s of K.sets) {
          const a = s.kit.o.map(modelOf),
            full = a.reduce((t, q) => t + q.n / 3, 0) * s.n < MANY;
          s.kit.o.forEach((o, i) => one(o, full ? a[i] : lowOf(o), s));
        }
      };
      // draws shape o as model q, once or for all the copies in `set`
      const one = (o, q, set) => {
          const M = o.m,
            R = o.R;
          g.uniformMatrix3fv(u.M, false, [
            R[0],
            R[3],
            R[6],
            R[1],
            R[4],
            R[7],
            R[2],
            R[5],
            R[8],
          ]);
          g.uniform3fv(u.pos, o.p);
          g.uniform3fv(u.siz, o.s);
          g.uniform3fv(u.ca, M.a);
          g.uniform3fv(u.cb, M.b);
          g.uniform3fv(u.cc, M.c);
          g.uniform2f(u.lim, M.rock, M.snow);
          g.uniform1f(u.refl, M.refl);
          g.uniform1f(u.blr, M.blur);
          g.uniform1i(u.bk, M.bump ? BK.indexOf(M.bump) : 0);
          g.uniform1f(u.rise, M.rise);
          g.uniform1f(u.gla, M.glass);
          g.uniform1f(u.glo, M.gloss);
          g.uniform1f(u.k, M.k);
          g.uniform1f(u.glw, M.glow);
          g.uniform1f(u.flk, M.flick);
          g.uniform1f(u.oil, M.oil);
          g.uniform1i(u.sk, M.shine ? SK.indexOf(M.shine) : 0);
          g.uniform1f(u.mch, M.much);
          g.uniform1i(u.cvr, M.cover ? CK.indexOf(M.cover) : 0);
          g.uniform1f(u.lay, M.lay);
          g.uniform1f(u.bnd, M.bend);
          g.uniform1f(u.own, o.clear ? 0 : 1);
          g.uniform1f(u.run, M.run || 0);
          const im = M.tex == "image" || SCREENS.includes(M.tex),
            px = M.tex == "own" && o.mesh?.pic?.px;
          g.uniform1i(
            u.tx,
            im && !M.img
              ? 0
              : TI.indexOf(M.tex) == 0
                ? 0
                : {
                    marble: 1,
                    wood: 2,
                    check: 3,
                    stripes: 4,
                    granite: 5,
                    clouds: 6,
                    image: 7,
                    water: 8,
                    fire: 9,
                    lava: 10,
                    own: px ? 11 : 0,
                    fade: 12,
                    brick: 13,
                    tiles: 14,
                    rust: 15,
                    carbon: 16,
                    circuit: 17,
                    ground: 18,
                    weave: 19,
                    denim: 20,
                    knit: 21,
                    fans: 22,
                    burst: 23,
                    steps: 24,
                    lines: 25,
                    text: 26,
                    chart: 27,
                    ticker: 28,
                  }[M.tex],
          );
          g.uniform1i(u.ty, TT.indexOf(o.type));
          if (im && M.img) {
            let t = IT.get(M.img);
            if (!t) {
              t = T(2, g.LINEAR, g.REPEAT);
              g.texImage2D(
                g.TEXTURE_2D,
                0,
                g.RGBA,
                Math.sqrt(M.img.length / 4),
                Math.sqrt(M.img.length / 4),
                0,
                g.RGBA,
                g.UNSIGNED_BYTE,
                new Uint8Array(M.img),
              );
              IT.set(M.img, t);
            }
            g.activeTexture(g.TEXTURE2);
            g.bindTexture(g.TEXTURE_2D, t);
          }
          // a picture with clear parts, `key` is what stays the same for each one
          const clearPic = (px, key, unit, wrap) => {
            const t = IT.get(key);
            g.activeTexture(g.TEXTURE0 + unit);
            if (t) g.bindTexture(g.TEXTURE_2D, t);
            else {
              IT.set(key, T(unit, g.LINEAR, wrap));
              // clear pixels must not mix their color into the edges
              g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
              g.texImage2D(
                g.TEXTURE_2D,
                0,
                g.RGBA,
                px.w,
                px.h,
                0,
                g.RGBA,
                g.UNSIGNED_BYTE,
                new Uint8Array(px.d),
              );
              g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
              g.generateMipmap(g.TEXTURE_2D);
              g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
            }
          };
          if (px) clearPic(px, px, 2, g.REPEAT);
          g.uniform1i(u.lgo, M.logo ? 1 : 0);
          if (M.logo) {
            clearPic(M.logo.px, M.logo.px.d, 4, g.CLAMP_TO_EDGE);
            g.uniform4fv(u.lgu, M.logo.u);
            g.uniform4fv(u.lgv, M.logo.v);
            g.uniform3fv(u.lgn, M.logo.n);
          }
          g.uniform1i(u.rst, o.mesh?.rest ? 1 : 0);
          g.uniform1i(u.pnt, M.paint ? 1 : 0);
          if (M.paint) {
            paintTex(M.paint);
            g.uniform3fv(u.pcn, M.paint.c);
            g.uniform3fv(u.phf, M.paint.h);
          }
          const nm = o.mesh?.nm;
          g.uniform1i(u.nm, nm && q == MG.get(o.mesh) ? 1 : 0);
          if (nm) {
            g.uniform3fv(u.nd, o.mesh.dim);
            g.activeTexture(g.TEXTURE3);
            const t = IT.get(nm);
            if (t) g.bindTexture(g.TEXTURE_2D, t);
            else {
              IT.set(nm, T(3, g.LINEAR, g.CLAMP_TO_EDGE));
              g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8_SNORM, nm.W, nm.H, 0, g.RGBA, g.BYTE, nm.px);
            }
          }
          g.bindVertexArray(q.v);
          if (set) drawCopies(q, set);
          else g.drawArrays(g.TRIANGLES, 0, q.n);
      };
      g.depthFunc(g.LEQUAL);
      if (K.fl != "none") {
        if (K.fl == "clear") {
          g.disable(g.BLEND);
          all(3);
          g.clear(g.DEPTH_BUFFER_BIT);
        }
        if (K.shad && K.fl != "water" && K.fl != "clear" && K.sun[1] > 0.02) {
          g.enable(g.STENCIL_TEST);
          g.stencilFunc(g.EQUAL, 0, 255);
          g.stencilOp(g.KEEP, g.KEEP, g.INCR);
          g.enable(g.BLEND);
          g.blendFunc(g.ZERO, g.SRC_COLOR);
          g.depthMask(false);
          all(2);
          g.disable(g.STENCIL_TEST);
          g.depthMask(true);
        }
        if (K.refl && K.fr > 0.02) {
          g.enable(g.BLEND);
          g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
          g.colorMask(false, false, false, false);
          all(1);
          g.colorMask(true, true, true, true);
          all(1);
          parts(1);
        }
        g.clear(g.DEPTH_BUFFER_BIT);
      }
      g.disable(g.BLEND);
      all(0);
      parts(0);
    },
  };
  noGL = "";
  return api;
};
let GLS = startGL();
