// ephemeris.cpp — 太阳系星历预计算工具
// 用 J2000 轨道根数解开普勒方程，输出各行星日心黄道坐标样本(AU)。
// 页面运行时由 js/kepler.js 用同一算法实时计算；validate.mjs 交叉校验两者，
// 最大偏差必须 < 1e-6 AU。
//
// 构建运行: ./build.sh  (等价于 clang++ -O2 -std=c++17 ephemeris.cpp -o ephemeris && ./ephemeris ../data/ephemeris.json)

#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

static const double DEG = M_PI / 180.0;

struct Elements {
    const char* name;
    double a;      // 半长轴 AU
    double e;      // 偏心率
    double i;      // 轨道倾角 deg
    double Om;     // 升交点黄经 deg
    double varpi;  // 近日点黄经 deg
    double L0;     // J2000 平黄经 deg
    double P;      // 公转周期 天
};

// J2000 行星轨道根数（JPL 近似值）
static const std::vector<Elements> PLANETS = {
    {"Mercury", 0.38710, 0.20563, 7.005,  48.331,  77.456, 252.251,   87.969},
    {"Venus",   0.72333, 0.00677, 3.395,  76.680, 131.533, 181.980,  224.701},
    {"Earth",   1.00000, 0.01671, 0.000, -11.261, 102.947, 100.464,  365.256},
    {"Mars",    1.52368, 0.09340, 1.850,  49.558, 336.041, 355.453,  686.980},
    {"Jupiter", 5.20260, 0.04849, 1.303, 100.464,  14.331,  34.351, 4332.589},
    {"Saturn",  9.55491, 0.05551, 2.489, 113.666,  92.432,  50.077, 10759.22},
    {"Uranus", 19.21845, 0.04630, 0.773,  74.006, 170.964, 314.055, 30685.40},
    {"Neptune",30.11039, 0.00899, 1.770, 131.784,  44.971, 304.348, 60189.00},
};

struct Vec3 { double x, y, z; };

// t: 自 J2000 起的天数 → 日心黄道坐标(AU)
static Vec3 heliocentric(const Elements& p, double t) {
    double M = (p.L0 - p.varpi) * DEG + 2.0 * M_PI * t / p.P; // 平近点角
    M = std::fmod(M, 2.0 * M_PI);
    if (M < 0) M += 2.0 * M_PI;

    double E = M; // 牛顿迭代解开普勒方程 E - e·sinE = M
    for (int k = 0; k < 50; ++k) {
        double d = (E - p.e * std::sin(E) - M) / (1.0 - p.e * std::cos(E));
        E -= d;
        if (std::fabs(d) < 1e-14) break;
    }

    double nu = 2.0 * std::atan2(std::sqrt(1.0 + p.e) * std::sin(E / 2.0),
                                 std::sqrt(1.0 - p.e) * std::cos(E / 2.0));
    double r = p.a * (1.0 - p.e * std::cos(E));
    double xp = r * std::cos(nu), yp = r * std::sin(nu); // 轨道面内坐标

    double w = (p.varpi - p.Om) * DEG; // 近日点幅角
    double cw = std::cos(w), sw = std::sin(w);
    double cO = std::cos(p.Om * DEG), sO = std::sin(p.Om * DEG);
    double ci = std::cos(p.i * DEG), si = std::sin(p.i * DEG);

    return {
        (cO * cw - sO * sw * ci) * xp + (-cO * sw - sO * cw * ci) * yp,
        (sO * cw + cO * sw * ci) * xp + (-sO * sw + cO * cw * ci) * yp,
        (sw * si) * xp + (cw * si) * yp,
    };
}

int main(int argc, char** argv) {
    const char* out = argc > 1 ? argv[1] : "../data/ephemeris.json";
    FILE* f = std::fopen(out, "w");
    if (!f) { std::fprintf(stderr, "cannot open %s\n", out); return 1; }

    const int SAMPLES = 12; // 每颗行星取一个公转周期内 13 个采样点
    std::fprintf(f, "{\n  \"generated_by\": \"ephemeris.cpp (clang++)\",\n"
                    "  \"epoch\": \"J2000\",\n  \"unit\": \"AU\",\n  \"planets\": [\n");
    for (size_t pi = 0; pi < PLANETS.size(); ++pi) {
        const Elements& p = PLANETS[pi];
        std::fprintf(f, "    {\"name\": \"%s\", \"a\": %.5f, \"e\": %.5f, \"i\": %.3f, "
                        "\"Om\": %.3f, \"varpi\": %.3f, \"L0\": %.3f, \"P\": %.3f,\n"
                        "     \"samples\": [\n",
                     p.name, p.a, p.e, p.i, p.Om, p.varpi, p.L0, p.P);
        for (int k = 0; k <= SAMPLES; ++k) {
            double t = p.P * k / SAMPLES;
            Vec3 v = heliocentric(p, t);
            std::fprintf(f, "       {\"t\": %.6f, \"x\": %.10f, \"y\": %.10f, \"z\": %.10f}%s\n",
                         t, v.x, v.y, v.z, k < SAMPLES ? "," : "");
        }
        std::fprintf(f, "     ]}%s\n", pi + 1 < PLANETS.size() ? "," : "");
    }
    std::fprintf(f, "  ]\n}\n");
    std::fclose(f);
    std::printf("ephemeris written: %s\n", out);
    return 0;
}
