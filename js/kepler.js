// kepler.js — JS 开普勒轨道解算，与 cpp/ephemeris.cpp 算法逐行对应。
// validate.mjs 会用 C++ 输出交叉校验本模块，最大偏差必须 < 1e-6 AU。

const DEG = Math.PI / 180;

// t: 自 J2000 起的天数 → 日心黄道坐标 {x,y,z} (AU)
export function heliocentric(el, t) {
  let M = (el.L0 - el.varpi) * DEG + 2 * Math.PI * t / el.P;
  M = M % (2 * Math.PI);
  if (M < 0) M += 2 * Math.PI;

  let E = M;
  for (let k = 0; k < 50; k++) {
    const d = (E - el.e * Math.sin(E) - M) / (1 - el.e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-14) break;
  }

  const nu = 2 * Math.atan2(
    Math.sqrt(1 + el.e) * Math.sin(E / 2),
    Math.sqrt(1 - el.e) * Math.cos(E / 2)
  );
  const r = el.a * (1 - el.e * Math.cos(E));
  const xp = r * Math.cos(nu), yp = r * Math.sin(nu);

  const w = (el.varpi - el.Om) * DEG;
  const cw = Math.cos(w), sw = Math.sin(w);
  const cO = Math.cos(el.Om * DEG), sO = Math.sin(el.Om * DEG);
  const ci = Math.cos(el.i * DEG), si = Math.sin(el.i * DEG);

  return {
    x: (cO * cw - sO * sw * ci) * xp + (-cO * sw - sO * cw * ci) * yp,
    y: (sO * cw + cO * sw * ci) * xp + (-sO * sw + cO * cw * ci) * yp,
    z: (sw * si) * xp + (cw * si) * yp,
  };
}
