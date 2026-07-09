# 太阳系模拟 · Solar System & Gargantua

> 接近真实的太阳系交互演示：C++ 星历预计算 + 开普勒实时解算 + 地球昼夜实时光照 + 简易银河系 + 星际穿越风格黑洞（实时引力透镜光线步进）。
>
> An interactive solar system in Three.js: real J2000 orbital elements computed by a C++ ephemeris tool and cross-validated against the JS runtime, real-time day/night lighting on Earth, a procedural Milky Way, and an Interstellar-style black hole rendered by geodesic ray-marching.

![太阳系](docs/screenshot-solar.png)

## 三个视图 · Three Views

| 太阳系 | 银河系 | 黑洞 Gargantua |
|---|---|---|
| ![](docs/screenshot-saturn.png) | ![](docs/screenshot-galaxy.png) | ![](docs/screenshot-blackhole.png) |

**地球实时光照**：昼夜混合、夜面城市灯光、海面高光、大气边缘、独立云层，光照方向随公转实时变化。

| 昼面 | 夜面（城市灯光） |
|---|---|
| ![](docs/screenshot-earth-day.png) | ![](docs/screenshot-earth-night.png) |

## 运行 · Run

```bash
./start.sh          # 启动本地服务器（默认 8123 端口）
# 打开 http://localhost:8123
```

无需构建步骤；three.js 已本地化，离线可用。修改轨道数据后运行 `./cpp/build.sh` 重新生成星历（需要 clang++）。

## 架构与真实性 · Architecture

- **C++ 计算链**：`cpp/ephemeris.cpp` 用 J2000 轨道根数解开普勒方程，生成
  `data/ephemeris.json`——页面运行时的轨道根数即来自此文件（单一事实来源）。
- **JS 运行时**：`js/kepler.js` 用同一算法实时驱动行星位置。
- **交叉校验**：`node validate.mjs` 对比 JS 与 C++ 在 8 行星 × 13 采样点的结果，
  最大偏差必须 < 1e-6 AU（当前实测 ~6e-9 AU）。
- **黑洞**：史瓦西度规零测地线近似（d²x/dλ² = −3/2·h²·x/r⁵），全屏 fragment shader
  光线步进；光子环与吸积盘上下翻折的透镜像由积分自然产生，非贴图伪造。
  吸积盘含开普勒差速条纹与多普勒束射（一侧增亮）。
- **银河系**：6.5 万粒子双主旋臂，GPU 顶点着色器差速旋转，标注太阳系位置。
- 轨道形状/倾角/偏心率/公转自转周期/轴倾角均为真实天文参数；
  **距离与半径经视觉压缩**（距离 0.6 次幂、半径平方根），否则行星不可见——页面内「比例说明」有完整说明。

## 交互 · Controls

- 鼠标拖转 / 滚轮缩放；点击行星或底部行星栏 → 相机聚焦 + 真实数据面板
- 顶部切换 太阳系 / 银河系 / 黑洞 视图
- 播放/暂停、时间速度 0.1–1000 天/秒、轨道线、运动轨迹拖尾、标签开关

## 目录 · Layout

```
cpp/ephemeris.cpp   C++ 星历工具（./cpp/build.sh 重新生成）
data/ephemeris.json C++ 输出的轨道根数与校验样本
js/kepler.js        JS 开普勒解算（与 C++ 逐行对应）
js/planets.js       行星物理数据与视觉压缩规则
js/earth.js         地球昼夜/城市灯光/云层 shader
js/trails.js        运动轨迹拖尾
js/galaxy.js        程序化银河系
js/blackhole.js     黑洞引力透镜 raymarching shader
js/main.js          场景、动画、三模式切换
validate.mjs        JS↔C++ 交叉校验（可失败检查）
lib/                three.js r160 本地副本 + 后处理插件（离线可用）
textures/           行星纹理（Solar System Scope, CC BY 4.0）
legacy/             旧版 SVG/WebGL 项目归档（不进仓库）
```

## 验收 · Verify

```bash
node validate.mjs   # 物理正确性：JS 与 C++ 星历交叉校验
```

## 许可 · License

代码 MIT；行星纹理来自 [Solar System Scope](https://www.solarsystemscope.com/textures/)（CC BY 4.0，再分发需保留署名）。详见 `LICENSE`。
