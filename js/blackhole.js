// blackhole.js — 星际穿越风格黑洞：全屏光线步进
// 光线按史瓦西度规零测地线近似弯曲（d²x/dλ² = -3/2·h²·x/r⁵，rs=1 单位制），
// 光子环与"吸积盘上下缘翻到黑洞上下方"的透镜效果由积分自然产生，非贴图伪造。
import * as THREE from 'three';

const FRAG = /* glsl */`
precision highp float;
uniform float uTime;
uniform vec2 uRes;
uniform vec3 uCamPos;
uniform mat3 uCamMat;
uniform float uFov;
uniform sampler2D uSky;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// 吸积盘：温度梯度（内白热外橙红）+ 开普勒差速流动条纹 + 多普勒束射（一侧增亮）
vec3 diskColor(vec3 p, vec3 rd) {
  float r = length(p.xz);
  float ang = atan(p.z, p.x);
  float omega = 1.0 / pow(r, 1.5);
  float n = noise(vec2(r * 5.0, ang * 3.0 - uTime * omega * 14.0));
  n = 0.55 + 0.75 * noise(vec2(r * 13.0 + n * 3.0, ang * 9.0 - uTime * omega * 26.0));
  float t = clamp((r - 2.6) / (9.0 - 2.6), 0.0, 1.0);
  vec3 col = mix(vec3(1.30, 1.08, 0.86), vec3(1.0, 0.42, 0.12), pow(t, 0.65));
  float bright = n * pow(1.0 - t, 1.15) * 1.15 + 0.08;
  vec3 vel = normalize(vec3(-p.z, 0.0, p.x));            // 顺行盘切向速度
  float dop = clamp(pow(max(1.0 + 1.1 * dot(vel, -rd) / max(sqrt(r) * 0.9, 1.0), 0.0), 2.0), 0.25, 2.4);
  return col * bright * dop;
}

void main() {
  vec2 ndc = vUv;
  ndc.x *= uRes.x / uRes.y;
  float tf = tan(uFov * 0.5);
  vec3 rd = normalize(uCamMat * vec3(ndc.x * tf, ndc.y * tf, -1.0));

  vec3 p = uCamPos;
  vec3 v = rd;
  vec3 hvec = cross(p, v);
  float h2 = dot(hvec, hvec);      // 比角动量²，沿测地线守恒

  vec3 col = vec3(0.0);
  float trans = 1.0;
  bool captured = false;

  for (int i = 0; i < 320; i++) {
    float r = length(p);
    if (r < 1.02) { captured = true; break; }            // 落入视界
    if (r > 46.0 && dot(p, v) > 0.0) break;              // 逃逸
    float dt = clamp(r * 0.07, 0.02, 0.32);
    v += -1.5 * h2 * p / pow(r, 5.0) * dt;               // 引力弯折
    v = normalize(v);
    vec3 np = p + v * dt;
    if (p.y * np.y < 0.0) {                              // 穿过赤道面：命中吸积盘?
      vec3 hit = mix(p, np, p.y / (p.y - np.y));
      float hr = length(hit.xz);
      if (hr > 2.6 && hr < 9.0) {
        col += diskColor(hit, v) * trans;
        trans *= 0.22;                                    // 盘半透明，透过可见背面像
        if (trans < 0.02) break;
      }
    }
    p = np;
  }

  if (!captured && trans > 0.02) {                        // 透镜畸变后的银河背景
    vec3 d = normalize(v);
    vec2 uv = vec2(atan(d.z, d.x) / 6.28318 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.5);
    col += texture2D(uSky, uv).rgb * 0.55 * trans;
  }
  col = vec3(1.0) - exp(-col * 1.35);                     // 胶片式色调映射，防高光溢出
  gl_FragColor = vec4(col, 1.0);
}`;

export function createBlackHole(texLoader) {
  const scene = new THREE.Scene();
  const sky = texLoader.load('textures/2k_stars_milky_way.jpg');
  sky.colorSpace = THREE.SRGBColorSpace;

  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(innerWidth, innerHeight) },
    uCamPos: { value: new THREE.Vector3() },
    uCamMat: { value: new THREE.Matrix3() },
    uFov: { value: 60 * Math.PI / 180 },
    uSky: { value: sky },
  };

  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms, depthWrite: false, depthTest: false,
      vertexShader: `varying vec2 vUv;
        void main() { vUv = uv * 2.0 - 1.0; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: FRAG,
    })
  );
  quad.frustumCulled = false;
  scene.add(quad);

  const mat3 = new THREE.Matrix3();
  function update(camera, time, paused) {
    if (!paused) uniforms.uTime.value = time;
    uniforms.uCamPos.value.copy(camera.position);
    mat3.setFromMatrix4(camera.matrixWorld);
    uniforms.uCamMat.value.copy(mat3);
    uniforms.uFov.value = camera.fov * Math.PI / 180;
    uniforms.uRes.value.set(innerWidth, innerHeight);
  }

  return { scene, update };
}
