// planets.js — 行星显示与物理数据（信息面板展示用的真实参数 + 视觉压缩规则）。
// 轨道根数不在这里：运行时从 C++ 生成的 data/ephemeris.json 读取，保证单一事实来源。

// 视觉压缩：真实比例下行星不可见，这里距离按 |r|^0.55 幂律压缩、半径按 √ 比例放大。
export const SUN_VIS_RADIUS = 7;

export function distanceMap(au) {
  return 34 * Math.pow(au, 0.6); // AU → 场景单位
}

export function visualRadius(radiusKm) {
  const rEarth = 6371;
  return Math.max(0.55, 1.15 * Math.sqrt(radiusKm / rEarth));
}

// 黄道坐标(x,y,z / z为黄道北) → three.js 场景坐标(y-up)
export function toScene(p, scale) {
  const r = Math.hypot(p.x, p.y, p.z);
  if (r === 0) return { x: 0, y: 0, z: 0 };
  const k = scale(r) / r;
  return { x: p.x * k, y: p.z * k, z: -p.y * k };
}

export const PHYS = {
  Mercury: { cn: '水星',   radiusKm: 2439.7, massE24: 0.330, rotation: '58.6 天',   tilt: 0.03,  periodY: 0.24,  texture: '2k_mercury.jpg',          color: 0x9c8e84 },
  Venus:   { cn: '金星',   radiusKm: 6051.8, massE24: 4.87,  rotation: '−243 天(逆)', tilt: 177.4, periodY: 0.62,  texture: '2k_venus_atmosphere.jpg', color: 0xd9b98a },
  Earth:   { cn: '地球',   radiusKm: 6371.0, massE24: 5.97,  rotation: '23.9 小时', tilt: 23.44, periodY: 1.00,  texture: '2k_earth_daymap.jpg',     color: 0x4d79c9 },
  Mars:    { cn: '火星',   radiusKm: 3389.5, massE24: 0.642, rotation: '24.6 小时', tilt: 25.19, periodY: 1.88,  texture: '2k_mars.jpg',             color: 0xc06040 },
  Jupiter: { cn: '木星',   radiusKm: 69911,  massE24: 1898,  rotation: '9.9 小时',  tilt: 3.13,  periodY: 11.86, texture: '2k_jupiter.jpg',          color: 0xc9a37a },
  Saturn:  { cn: '土星',   radiusKm: 58232,  massE24: 568,   rotation: '10.7 小时', tilt: 26.73, periodY: 29.46, texture: '2k_saturn.jpg',           color: 0xd8c08a },
  Uranus:  { cn: '天王星', radiusKm: 25362,  massE24: 86.8,  rotation: '−17.2 小时(逆)', tilt: 97.77, periodY: 84.01, texture: '2k_uranus.jpg',      color: 0x8fd1d8 },
  Neptune: { cn: '海王星', radiusKm: 24622,  massE24: 102,   rotation: '16.1 小时', tilt: 28.32, periodY: 164.8, texture: '2k_neptune.jpg',          color: 0x4666e0 },
};

// 自转角速度（弧度/模拟天），负值为逆行自转
export const ROT_RAD_PER_DAY = {
  Mercury: 2 * Math.PI / 58.65,
  Venus:  -2 * Math.PI / 243.02,
  Earth:   2 * Math.PI / 0.997,
  Mars:    2 * Math.PI / 1.026,
  Jupiter: 2 * Math.PI / 0.414,
  Saturn:  2 * Math.PI / 0.444,
  Uranus: -2 * Math.PI / 0.718,
  Neptune: 2 * Math.PI / 0.671,
};

export const MOON = { cn: '月球', radiusKm: 1737.4, periodDays: 27.32, distVis: 2.4, texture: '2k_moon.jpg', color: 0xbbbbbb };
