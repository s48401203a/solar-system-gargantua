// galaxy.js — 简易银河系：程序化双主旋臂粒子系（GPU 差速旋转）+ 核球辉光 + 太阳系位置标记
import * as THREE from 'three';

export const GALAXY_R = 500;

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d').createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  const ctx = c.getContext('2d'); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createGalaxy() {
  const scene = new THREE.Scene();
  const uTime = { value: 0 };
  const R = GALAXY_R, N = 65000, ARMS = 2, WIND = 0.0135;

  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rad = new Float32Array(N);
  const cCore = new THREE.Color(0xffe3b8), cArm = new THREE.Color(0x9db4ff), cHII = new THREE.Color(0xff9fb4);
  const tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const r = Math.pow(Math.random(), 1.8) * R + 2;
    const t = Math.min(r / R, 1);
    const spread = (Math.random() + Math.random() + Math.random() - 1.5) * (0.55 - 0.3 * t);
    const a = (i % ARMS) * Math.PI + r * WIND + spread;
    const y = (Math.random() + Math.random() - 1) * (14 * Math.exp(-r / (R * 0.25)) + 1.6);
    pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    rad[i] = r;
    tmp.copy(cCore).lerp(cArm, Math.sqrt(t));
    if (Math.random() < 0.015 && t > 0.25) tmp.copy(cHII); // 旋臂上的电离氢区
    const b = (0.5 + 0.6 * Math.random()) * (1.3 - 0.55 * t);
    col.set([tmp.r * b, tmp.g * b, tmp.b * b], i * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aRadius', new THREE.BufferAttribute(rad, 1));

  const mat = new THREE.PointsMaterial({
    size: 2.2, map: softDot(), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  // 差速旋转在顶点着色器完成：外圈角速度低（近似平坦旋转曲线）
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'uniform float uTime;\nattribute float aRadius;\n' +
      s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float th = uTime * 60.0 / (aRadius + 25.0);
        float cs = cos(th), sn = sin(th);
        transformed.xz = mat2(cs, -sn, sn, cs) * transformed.xz;`);
  };
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  // 核球辉光
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softDot(), color: 0xffe0b0, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(170);
  scene.add(glow);

  // 远景恒星
  {
    const M = 2500, sp = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(2600 + Math.random() * 1500);
      sp.set([v.x, v.y, v.z], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 2, color: 0x8888aa, sizeAttenuation: false })));
  }

  // 太阳系标记：约 2.6 万光年 ≈ 0.55R，随同差速旋转（JS 侧同公式）
  const sunR = R * 0.55, sunBaseA = Math.PI + sunR * WIND;
  const marker = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softDot(), color: 0x7de0ff, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  marker.scale.setScalar(26);
  scene.add(marker);

  function update(time) {
    uTime.value = time;
    const th = time * 60.0 / (sunR + 25.0);
    const a = sunBaseA + th;
    marker.position.set(Math.cos(a) * sunR, 2, Math.sin(a) * sunR);
    marker.material.opacity = 0.65 + 0.35 * Math.sin(time * 4);
  }
  update(0);

  return { scene, update, marker };
}
