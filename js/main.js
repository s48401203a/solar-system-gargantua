// main.js — 三模式(太阳系/银河系/黑洞) + Bloom 后处理 + 实时光照 + 运动轨迹。
// 太阳系轨道根数来自 C++ 生成的 data/ephemeris.json。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { heliocentric } from './kepler.js';
import { PHYS, ROT_RAD_PER_DAY, MOON, SUN_VIS_RADIUS, distanceMap, visualRadius, toScene } from './planets.js';
import { createEarth } from './earth.js';
import { Trail } from './trails.js';
import { createGalaxy } from './galaxy.js';
import { createBlackHole } from './blackhole.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 12000);
camera.position.set(0, 170, 350);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 12;
controls.maxDistance = 2000;

// 后处理：泛光让太阳/星系核/吸积盘产生真实辉光
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.6, 0.85);
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const texLoader = new THREE.TextureLoader();
function texturedMaterial(file, fallbackColor, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...opts });
  texLoader.load(`textures/${file}`,
    t => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; },
    undefined,
    () => { mat.color.set(fallbackColor); }); // 纹理缺失时降级为纯色
  return mat;
}

// 星空背景
{
  const starMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x555566 });
  texLoader.load('textures/2k_stars_milky_way.jpg', t => {
    t.colorSpace = THREE.SRGBColorSpace;
    starMat.map = t; starMat.color.set(0x9a9aa8); starMat.needsUpdate = true;
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 32), starMat));
}

// 太阳 + 光源 + 辉光（无光照材质保留纹理细节；亮度抬到 bloom 阈值以上）
const sunMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
texLoader.load('textures/2k_sun.jpg', t => {
  t.colorSpace = THREE.SRGBColorSpace;
  sunMat.map = t; sunMat.color.setRGB(1.9, 1.9, 1.9); sunMat.needsUpdate = true;
});
const sun = new THREE.Mesh(new THREE.SphereGeometry(SUN_VIS_RADIUS, 64, 48), sunMat);
sun.name = 'Sun';
scene.add(sun);
scene.add(new THREE.PointLight(0xfff3e0, 2.4, 0, 0));
scene.add(new THREE.AmbientLight(0x334155, 0.55));
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,235,180,0.9)');
  g.addColorStop(0.35, 'rgba(255,160,60,0.35)');
  g.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  sprite.scale.setScalar(SUN_VIS_RADIUS * 4.5);
  scene.add(sprite);
}

// 其他视图
const galaxy = createGalaxy();
const blackhole = createBlackHole(texLoader);

// ---- 状态 ----
const state = {
  mode: 'solar',
  simDays: 0, daysPerSec: 5, paused: false, viewTime: 0,
  selected: null, focusPending: null,
  planets: [], // {name, el, group, mesh, labelEl, orbitLine, trail}
};

const MODES = {
  solar:     { pos: [0, 170, 350], min: 12,  max: 2000, bloom: 0.55, info: '' },
  galaxy:    { pos: [0, 620, 820], min: 60,  max: 4500, bloom: 1.0,
               info: '简易银河系 · 6.5 万恒星粒子 · 双主旋臂差速旋转（示意） · 青色脉冲点 = 太阳系位置（约 2.6 万光年）' },
  blackhole: { pos: [0, 1.4, 15],  min: 3.2, max: 60,  bloom: 0.35,
               info: '史瓦西黑洞 · 光线沿测地线实时弯曲（光线步进渲染） · 黑洞上下的光环是吸积盘背面被引力透镜翻折的像 · 拖动旋转 / 滚轮缩放' },
};

const raycastTargets = [];
const labelsBox = document.getElementById('labels');

async function build() {
  let eph;
  try {
    eph = await (await fetch('data/ephemeris.json')).json();
  } catch {
    document.getElementById('fatal').style.display = 'flex';
    return;
  }
  document.getElementById('gen-by').textContent = eph.generated_by;

  for (const el of eph.planets) {
    const phys = PHYS[el.name];
    const group = new THREE.Group();
    const rVis = visualRadius(phys.radiusKm);

    let mesh;
    if (el.name === 'Earth') {
      const e = createEarth(rVis, texLoader); // 昼夜/城市灯光/云层实时光照
      mesh = e.surface;
      e.clouds.rotation.order = 'ZXY';
      e.clouds.rotation.z = phys.tilt * Math.PI / 180;
      group.add(e.clouds);
      group.userData.earth = e;
    } else {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(rVis, 48, 32), texturedMaterial(phys.texture, phys.color));
    }
    mesh.name = el.name;
    mesh.rotation.order = 'ZXY';
    mesh.rotation.z = phys.tilt * Math.PI / 180; // 轴倾角
    group.add(mesh);
    raycastTargets.push(mesh);

    if (el.name === 'Saturn') {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rVis * 1.35, rVis * 2.35, 96),
        new THREE.MeshBasicMaterial({ color: 0xcdb891, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      texLoader.load('textures/2k_saturn_ring_alpha.png', t => {
        ring.material.map = t; ring.material.color.set(0xffffff); ring.material.needsUpdate = true;
      });
      // 环面 UV 沿半径重映射，避免纹理呈放射状拉伸
      const pos = ring.geometry.attributes.position, uv = ring.geometry.attributes.uv;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        uv.setXY(i, (v.length() - rVis * 1.35) / rVis, 0.5);
      }
      ring.rotation.x = Math.PI / 2;
      const tilted = new THREE.Group();
      tilted.rotation.z = phys.tilt * Math.PI / 180;
      tilted.add(ring);
      group.add(tilted);
    }

    if (el.name === 'Earth') {
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(visualRadius(MOON.radiusKm) * 0.7, 24, 16),
        texturedMaterial(MOON.texture, MOON.color)
      );
      moon.name = 'Moon';
      group.add(moon);
      group.userData.moon = moon;
    }

    // 轨道线：同一映射下采样一整圈
    const pts = [];
    for (let k = 0; k <= 256; k++) {
      const p = toScene(heliocentric(el, el.P * k / 256), distanceMap);
      pts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const orbitLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x5a6a8a, transparent: true, opacity: 0.45 })
    );
    scene.add(orbitLine);
    scene.add(group);

    const labelEl = document.createElement('div');
    labelEl.className = 'label';
    labelEl.textContent = phys.cn;
    labelsBox.appendChild(labelEl);

    const trail = new Trail(scene, phys.color); // 运动轨迹拖尾

    state.planets.push({ name: el.name, el, group, mesh, labelEl, orbitLine, trail });
  }
  buildPlanetBar();
}

// 银河系视图里的太阳系标签
const galaxyLabel = document.createElement('div');
galaxyLabel.className = 'label';
galaxyLabel.style.color = '#7de0ff';
galaxyLabel.style.display = 'none';
galaxyLabel.textContent = '太阳系 · 约 26,000 光年';
labelsBox.appendChild(galaxyLabel);

// ---- UI ----
const $ = id => document.getElementById(id);
const infoPanel = $('info'), datePill = $('date'), modeInfo = $('mode-info');

function buildPlanetBar() {
  const bar = $('planet-bar');
  for (const p of state.planets) {
    const b = document.createElement('button');
    b.textContent = PHYS[p.name].cn;
    b.dataset.name = p.name;
    b.addEventListener('click', () => focusPlanet(p.name));
    bar.appendChild(b);
  }
}

function focusPlanet(name) {
  state.selected = name;
  state.focusPending = true;
  document.body.dataset.view = 'focus';
  for (const b of $('planet-bar').children) b.classList.toggle('selected', b.dataset.name === name);
  const el = state.planets.find(p => p.name === name).el;
  const phys = PHYS[name];
  $('info-title').textContent = `${phys.cn} ${name}`;
  $('info-body').innerHTML = `
    <tr><td>半径</td><td>${phys.radiusKm.toLocaleString()} km</td></tr>
    <tr><td>质量</td><td>${phys.massE24} ×10²⁴ kg</td></tr>
    <tr><td>轨道半长轴</td><td>${el.a} AU</td></tr>
    <tr><td>偏心率</td><td>${el.e}</td></tr>
    <tr><td>轨道倾角</td><td>${el.i}°</td></tr>
    <tr><td>公转周期</td><td>${phys.periodY} 年 (${Math.round(el.P)} 天)</td></tr>
    <tr><td>自转周期</td><td>${phys.rotation}</td></tr>
    <tr><td>自转轴倾角</td><td>${phys.tilt}°</td></tr>`;
  infoPanel.style.display = 'block';
}

function resetView() {
  state.selected = null;
  state.focusPending = false;
  document.body.dataset.view = 'free';
  infoPanel.style.display = 'none';
  for (const b of $('planet-bar').children) b.classList.remove('selected');
  const m = MODES[state.mode];
  controls.target.set(0, 0, 0);
  camera.position.set(...m.pos);
}

function setMode(mode) {
  if (state.mode === mode) return;
  MODES[state.mode].saved = { pos: camera.position.toArray(), target: controls.target.toArray() };
  state.mode = mode;
  document.body.dataset.mode = mode;
  for (const b of $('mode-bar').children) b.classList.toggle('selected', b.dataset.mode === mode);

  const m = MODES[mode];
  const saved = m.saved;
  camera.position.set(...(saved ? saved.pos : m.pos));
  controls.target.set(...(saved ? saved.target : [0, 0, 0]));
  controls.minDistance = m.min;
  controls.maxDistance = m.max;
  bloomPass.strength = m.bloom;
  renderPass.scene = mode === 'galaxy' ? galaxy.scene : mode === 'blackhole' ? blackhole.scene : scene;

  // 黑洞是全屏光线步进，降低像素比保帧率
  const pr = mode === 'blackhole' ? 1 : Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
  composer.setSize(innerWidth, innerHeight);

  modeInfo.textContent = m.info;
  modeInfo.style.display = m.info ? 'block' : 'none';
  galaxyLabel.style.display = 'none';
  for (const p of state.planets) p.labelEl.style.display = 'none';
  if (mode !== 'solar') { infoPanel.style.display = 'none'; }
  datePill.textContent = mode === 'galaxy' ? '银河系视图' : mode === 'blackhole' ? '黑洞视图 · Gargantua' : datePill.textContent;
}

$('mode-bar').addEventListener('click', e => {
  if (e.target.dataset.mode) setMode(e.target.dataset.mode);
});

$('btn-pause').addEventListener('click', e => {
  state.paused = !state.paused;
  e.currentTarget.textContent = state.paused ? '▶ 播放' : '⏸ 暂停';
});
$('btn-orbits').addEventListener('click', e => {
  const off = e.currentTarget.classList.toggle('off');
  for (const p of state.planets) p.orbitLine.visible = !off;
});
$('btn-trails').addEventListener('click', e => {
  const off = e.currentTarget.classList.toggle('off');
  for (const p of state.planets) { p.trail.visible = !off; if (off) p.trail.clear(); }
});
$('btn-labels').addEventListener('click', e => {
  const off = e.currentTarget.classList.toggle('off');
  labelsBox.style.display = off ? 'none' : 'block';
});
$('btn-reset').addEventListener('click', resetView);
$('btn-scale').addEventListener('click', () => { $('scale-modal').style.display = 'flex'; });
$('btn-close-scale').addEventListener('click', () => { $('scale-modal').style.display = 'none'; });
$('btn-close-info').addEventListener('click', resetView);
$('speed').addEventListener('input', e => {
  state.daysPerSec = Math.pow(10, parseFloat(e.target.value));
  $('speed-val').textContent = state.daysPerSec < 10
    ? state.daysPerSec.toFixed(1) : Math.round(state.daysPerSec);
});

// 点击行星聚焦
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (state.mode !== 'solar') return;
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return; // 拖拽不算点击
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(raycastTargets)[0];
  if (hit) focusPlanet(hit.object.name);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// ---- 动画循环 ----
const J2000 = Date.UTC(2000, 0, 1, 12);
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();

function animateSolar(dt) {
  if (!state.paused) state.simDays += dt * state.daysPerSec;

  sun.rotation.y += dt * 0.05;
  for (const p of state.planets) {
    const pos = toScene(heliocentric(p.el, state.simDays), distanceMap);
    p.group.position.set(pos.x, pos.y, pos.z);
    p.mesh.rotation.y += (ROT_RAD_PER_DAY[p.name] || 0) * Math.min(dt * state.daysPerSec, 0.4);
    if (!state.paused && p.trail.visible) p.trail.push(p.group.position);

    const e = p.group.userData.earth;
    if (e) {
      e.uniforms.uSunDir.value.copy(p.group.position).negate().normalize(); // 实时光照方向
      e.clouds.rotation.y += (ROT_RAD_PER_DAY.Earth || 0) * Math.min(dt * state.daysPerSec, 0.4) * 0.6;
    }
    const moon = p.group.userData.moon;
    if (moon) {
      const a = 2 * Math.PI * state.simDays / MOON.periodDays;
      moon.position.set(Math.cos(a) * MOON.distVis, 0, -Math.sin(a) * MOON.distVis);
    }
  }

  // 标签投影
  if (labelsBox.style.display !== 'none') {
    for (const p of state.planets) {
      tmp.copy(p.group.position).project(camera);
      const behind = tmp.z > 1;
      p.labelEl.style.display = behind ? 'none' : 'block';
      if (!behind) {
        p.labelEl.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`;
        p.labelEl.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight - 14}px`;
      }
    }
  }

  // 聚焦跟随
  if (state.selected) {
    const p = state.planets.find(q => q.name === state.selected);
    controls.target.lerp(p.group.position, 0.08);
    if (state.focusPending) {
      const rVis = visualRadius(PHYS[state.selected].radiusKm);
      tmp.copy(camera.position).sub(p.group.position);
      const want = Math.max(rVis * 7, 8);
      if (Math.abs(tmp.length() - want) > 0.5) {
        camera.position.copy(p.group.position).addScaledVector(tmp.normalize(), THREE.MathUtils.lerp(tmp.length(), want, 0.08) || want);
      } else state.focusPending = false;
    }
  }

  datePill.textContent = new Date(J2000 + state.simDays * 86400e3).toISOString().slice(0, 10)
    + `　${state.simDays >= 0 ? '+' : ''}${Math.round(state.simDays)} 天`;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!state.paused) state.viewTime += dt;

  if (state.mode === 'solar') {
    animateSolar(dt);
  } else if (state.mode === 'galaxy') {
    galaxy.update(state.viewTime * 0.02);
    if (labelsBox.style.display !== 'none') {
      tmp.copy(galaxy.marker.position).project(camera);
      const behind = tmp.z > 1;
      galaxyLabel.style.display = behind ? 'none' : 'block';
      if (!behind) {
        galaxyLabel.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`;
        galaxyLabel.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight - 16}px`;
      }
    }
  } else {
    blackhole.update(camera, state.viewTime, state.paused);
  }

  controls.update();
  composer.render();
}

build();
animate();
window.__app = { camera, controls, state, setMode }; // 调试/自动化验收句柄
