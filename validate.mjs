// validate.mjs — 交叉校验：JS 开普勒解算 vs C++ 星历输出。
// 用法: node validate.mjs   （需先运行 cpp/build.sh 生成 data/ephemeris.json）
// 可失败检查：任一采样点偏差 >= 1e-6 AU 时 exit 1。

import { readFileSync } from 'node:fs';
import { heliocentric } from './js/kepler.js';

const TOL = 1e-6; // AU
const eph = JSON.parse(readFileSync(new URL('./data/ephemeris.json', import.meta.url)));

let maxErr = 0, worst = '';
for (const p of eph.planets) {
  for (const s of p.samples) {
    const v = heliocentric(p, s.t);
    const err = Math.max(Math.abs(v.x - s.x), Math.abs(v.y - s.y), Math.abs(v.z - s.z));
    if (err > maxErr) { maxErr = err; worst = `${p.name} t=${s.t.toFixed(1)}d`; }
  }
}

console.log(`checked ${eph.planets.length} planets × ${eph.planets[0].samples.length} samples`);
console.log(`max |JS - C++| = ${maxErr.toExponential(3)} AU (${worst}), tolerance ${TOL}`);
if (maxErr >= TOL) { console.error('VALIDATE FAIL'); process.exit(1); }
console.log('VALIDATE PASS');
