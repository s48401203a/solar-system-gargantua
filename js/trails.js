// trails.js — 行星运动轨迹拖尾：环形缓冲 + 顶点色向黑渐隐（加色混合下呈自然拖尾）
import * as THREE from 'three';

export class Trail {
  constructor(parent, colorHex, max = 260) {
    this.max = max;
    this.pts = [];
    this.base = new THREE.Color(colorHex);
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    g.setDrawRange(0, 0);
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.line.frustumCulled = false;
    parent.add(this.line);
  }

  push(p) {
    const last = this.pts[this.pts.length - 1];
    if (last && last.distanceToSquared(p) < 0.02) return; // 静止/慢速时不堆积重复点
    this.pts.push(p.clone());
    if (this.pts.length > this.max) this.pts.shift();
    const n = this.pts.length;
    for (let i = 0; i < n; i++) {
      const f = Math.pow(i / Math.max(n - 1, 1), 1.6); // 越旧越暗
      this.positions.set([this.pts[i].x, this.pts[i].y, this.pts[i].z], i * 3);
      this.colors.set([this.base.r * f, this.base.g * f, this.base.b * f], i * 3);
    }
    const g = this.line.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }

  clear() { this.pts.length = 0; this.line.geometry.setDrawRange(0, 0); }
  set visible(v) { this.line.visible = v; }
  get visible() { return this.line.visible; }
}
