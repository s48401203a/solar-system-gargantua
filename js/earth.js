// earth.js — 地球实时光照:昼夜混合 + 夜面城市灯光 + 海面高光 + 大气边缘 + 云层壳
import * as THREE from 'three';

export function createEarth(radius, texLoader) {
  const srgb = f => { const t = texLoader.load(`textures/${f}`); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const uniforms = {
    uDay:    { value: srgb('2k_earth_daymap.jpg') },
    uNight:  { value: srgb('2k_earth_nightmap.jpg') },
    uSpec:   { value: texLoader.load('textures/2k_earth_specular.jpg') },
    uSunDir: { value: new THREE.Vector3(1, 0, 0) }, // 每帧由 main 更新（指向太阳）
  };

  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 48),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vWp;
        void main() {
          vUv = uv;
          vN = normalize(mat3(modelMatrix) * normal);
          vWp = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uDay, uNight, uSpec;
        uniform vec3 uSunDir;
        varying vec2 vUv; varying vec3 vN; varying vec3 vWp;
        void main() {
          vec3 n = normalize(vN);
          float d = dot(n, uSunDir);
          float k = smoothstep(-0.12, 0.25, d);            // 晨昏线过渡
          vec3 day = texture2D(uDay, vUv).rgb;
          vec3 night = pow(texture2D(uNight, vUv).rgb, vec3(0.85)) * vec3(1.0, 0.82, 0.55) * 2.3;
          vec3 col = mix(night, day, k);
          vec3 v = normalize(cameraPosition - vWp);
          vec3 h = normalize(uSunDir + v);                  // 海面镜面高光
          col += vec3(pow(max(dot(n, h), 0.0), 40.0) * texture2D(uSpec, vUv).r * k * 0.6);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);  // 大气瑞利散射边缘
          col += vec3(0.25, 0.45, 1.0) * rim * 0.5 * max(k, 0.12);
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  surface.name = 'Earth';

  // 云层：跟随太阳方向照明的专用 shader（避免场景环境光把夜面云染灰）
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.016, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { uMap: { value: srgb('2k_earth_clouds.jpg') }, uSunDir: uniforms.uSunDir },
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN;
        void main() {
          vUv = uv;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; uniform vec3 uSunDir;
        varying vec2 vUv; varying vec3 vN;
        void main() {
          float k = smoothstep(-0.05, 0.3, dot(normalize(vN), uSunDir));
          gl_FragColor = vec4(texture2D(uMap, vUv).rgb * k * 0.9, 1.0);
        }`,
    })
  );

  return { surface, clouds, uniforms };
}
