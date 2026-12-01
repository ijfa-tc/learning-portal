// ユニット10　計算問題の数字を作る（毎回ちがう問題）
// gen[id]() → { v: {置きかえる値}, ans: 正答（文字）, wrong: [まちがい2つ] }
(function (root) {
  const R = (a) => a[Math.floor(Math.random() * a.length)];
  const fmt = (x) => (Math.round(x * 1000) / 1000).toString();
  const PUN = { 0: "ぷん", 1: "ぷん", 2: "ふん", 3: "ぷん", 4: "ぷん", 5: "ふん", 6: "ぷん", 7: "ふん", 8: "ぷん", 9: "ふん" };
  const fun = (n, kan) => `{分${kan ? "間" : ""}|${PUN[String(n).slice(-1)]}${kan ? "かん" : ""}}`;
  const uniq3 = (ans, cands) => {
    const out = [];
    for (const c of cands) if (c !== ans && !out.includes(c) && Number(c) > 0) out.push(c);
    return out.slice(0, 2);
  };
  const gen = {
    mix_make() {
      const a = R([200, 250, 400, 500]), b = R([50, 80, 100]), c = R([60, 100, 120]);
      const n = R([10, 12, 20, 24, 30]), k = R([2, 3, 4, 5, 6]);
      const Ag = a * k, A = Ag / 1000, ans = n * k;
      if (!Number.isInteger(Ag / 100)) return gen.mix_make();
      return { v: { a, b, c, n, A: fmt(A), Ag, k }, ans: String(ans),
        wrong: uniq3(String(ans), [String(n * (k - 1)), String(n * k * 2), String(Math.round(n * A)), String(ans + n)]) };
    },
    mix_need() {
      const a = R([500, 600, 800]), b = R([100, 150, 200, 250]), c = R([50, 60, 80]);
      const n = R([10, 20, 25]), k = R([2, 3, 4, 6]);
      const N = n * k, ans = b * k;
      return { v: { a, b, c, n, N, k }, ans: String(ans),
        wrong: uniq3(String(ans), [String(a * k), String(b * (k + 1)), String(b * k / 2), String(c * k)]) };
    },
    mix_limit() {
      const a = R([250, 500]), b = R([40, 50, 60]), n = R([10, 20]);
      const ka = R([4, 5, 6, 8]), kb = ka + R([-2, -1, 1, 2]);
      if (kb < 2) return gen.mix_limit();
      const Ag = a * ka, A = Ag / 1000, B = b * kb;
      const xa = n * ka, xb = n * kb, ans = Math.min(xa, xb);
      return { v: { a, b, n, A: fmt(A), Ag, B, xa, xb }, ans: String(ans),
        wrong: uniq3(String(ans), [String(Math.max(xa, xb)), String(xa + xb), String(ans - n)]) };
    },
    unit_kg_g() {
      const A = R([0.3, 0.5, 1.2, 1.5, 2.4, 3.5]), ans = Math.round(A * 1000);
      return { v: { A: fmt(A) }, ans: String(ans), wrong: uniq3(String(ans), [String(ans / 10), String(ans * 10), String(ans / 100)]) };
    },
    unit_g_kg() {
      const a = R([250, 400, 500, 750]), n = R([4, 6, 8, 10, 12]);
      const tg = a * n, ans = tg / 1000;
      return { v: { a, n, tg }, ans: fmt(ans), wrong: uniq3(fmt(ans), [fmt(ans * 10), fmt(ans / 10), fmt(ans + 1)]) };
    },
    pack_count() {
      const a = R([150, 200, 250, 300]), k = R([8, 10, 12, 15, 20]);
      const Ag = a * k, A = Ag / 1000;
      if (!Number.isInteger(Ag / 50)) return gen.pack_count();
      return { v: { a, A: fmt(A), Ag }, ans: String(k), wrong: uniq3(String(k), [String(k * 10), String(k - 2), String(k + 5)]) };
    },
    work_time() {
      const r = R([8, 10, 12, 15, 20, 25]), t = R([20, 30, 40, 45, 60]);
      const N = r * t;
      const w = uniq3(String(t), [String(t * 2), String(t + 10), String(Math.round(t / 2))]);
      return { v: { r, N }, ans: t + fun(t), wrong: w.map((x) => x + fun(x)) };
    },
    cool_deadline() {
      const h = R([9, 10, 11, 13, 14]), m = R([0, 10, 15, 20, 40, 45, 50]);
      const tt = (min) => { const mm = min % 60; return `${Math.floor(min / 60)}{時|じ}${mm === 0 ? "" : mm + fun(mm)}`; };
      const base = h * 60 + m;
      return { v: { hm: tt(base) }, ans: tt(base + 30), wrong: [tt(base + 60), tt(base + 20)] };
    },
    ppm_dilute() {
      const [P, t] = R([[6, 200], [6, 100], [5, 200], [5, 100], [12, 200], [1, 200], [1, 100]]);
      const Pp = P * 10000, ans = Pp / t;
      return { v: { P, t, Pp: Pp.toLocaleString("en-US") }, ans: String(ans),
        wrong: uniq3(String(ans), [String(ans / 10), String(ans * 10), String(P * 100 / t * 10)]) };
    },
    heat_check() {
      const C = "{中心温度|ちゅうしんおんど}", S = "{秒間|びょうかん}";
      const ok = () => { const m = R([1, 2, 3]); return `${C}${R([75, 76, 78, 80, 82])}℃・${m}${fun(m, true)}`; };
      const bad = R([(() => { const m = R([1, 2]); return `${C}${R([70, 72, 73, 74])}℃・${m}${fun(m, true)}`; })(), `${C}${R([76, 78, 80])}℃・${R([30, 40, 50])}${S}`]);
      let o1 = ok(), o2 = ok();
      while (o2 === o1) o2 = ok();
      return { v: {}, ans: bad, wrong: [o1, o2] };
    },
  };
  root.FoodCalc = { gen };
  if (typeof module !== "undefined") module.exports = root.FoodCalc;
})(typeof window !== "undefined" ? window : globalThis);
