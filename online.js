// オンライン授業のテスト（宿題）。online.html?t=a2-01 など
// 問題は GAS から受けとる（正解は入っていない）。送信すると GAS が採点し、1回目だけ成績（「オンライン授業 結果」シート）に入る。
// 2回目からは練習（受験ログだけ）。先生が指定したテストだけ受けられる（先生は確認用に全部見られる。送信はできない）
(function () {
  const API_URL = (window.PORTAL_CONFIG || {}).API_URL || "";
  const STUDENT_KEY = "ijfa_portal_student";                  // ポータルでログインした生徒（app.js と同じ）
  const TEACHER_KEY = "ijfa_portal_teacher";                  // ポータルでログインした先生
  const $ = id => document.getElementById(id);

  const tid = (new URLSearchParams(location.search).get("t") || "").toLowerCase();
  let student = null;   // { id, name, cohort, key, until }
  let test = null;      // GAS からの問題
  let draft = null;     // { aid, ans: { 問題番号: 選んだ番号(1〜。データの並びの番号) }, order: { 問題番号: [画面の並び] }, plays: { 音声URL: 回数 }, started, begun, deadline }
  const audios = {};    // 音声URL → Audio
  let playing = null;
  let locked = false;   // 時間切れ・送信中は答えを変えられない
  let clock = null;     // 残り時間のタイマー

  // ---- 小さな道具 ----
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  // ふりがな：「水(みず)」または「{水|みず}」→ 漢字の上にふりがな。改行はそのまま改行
  function ruby(s) {
    return esc(s)
      .replace(/\{([^{}|]+)\|([^{}|]+)\}/g, "<ruby>$1<rt>$2</rt></ruby>")
      .replace(/([㐀-鿿々〆ヶ]+)[(（]([ぁ-ゟ゠-ヿー]+)[)）]/g, "<ruby>$1<rt>$2</rt></ruby>")
      .replace(/\n/g, "<br>");
  }
  function two(ja, idn) { return ruby(ja) + (idn ? "<span class=\"id-text\">" + ruby(idn) + "</span>" : ""); }
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function msg(text) { $("it-msg").textContent = text || ""; }
  function loading(on) { $("loading").hidden = !on; }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  }
  function draftKey() { return "ijfa_online_" + tid + "_" + (student ? student.id : "preview"); }
  function saveDraft() { if (!student) return; try { localStorage.setItem(draftKey(), JSON.stringify(draft)); } catch (e) {} }
  function loadDraft() { try { return JSON.parse(localStorage.getItem(draftKey())); } catch (e) { return null; } }
  function clearDraft() { try { localStorage.removeItem(draftKey()); } catch (e) {} }
  function eachItem(fn) { test.sections.forEach(s => s.items.forEach(it => fn(it, s))); }
  // （2026-12-14）選択肢の順番は、受けるたびにシャッフルする。並びは draft.order に覚える（ページを開きなおしても同じ並び）。
  // 答え（draft.ans）と採点は、いつもデータの並びの番号（1〜）。画面の番号・A〜D は画面の並びでつける
  function shuffled(n) {
    const a = []; for (let i = 1; i <= n; i++) a.push(i);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function makeOrder() {
    draft.order = draft.order || {};
    eachItem(it => {
      if (!it.n || !it.choices) return;
      const o = draft.order[it.n];
      const okOld = Array.isArray(o) && o.length === it.choices.length && o.slice().sort((x, y) => x - y).every((v, i) => v === i + 1);
      if (!okOld) draft.order[it.n] = shuffled(it.choices.length);
    });
  }
  function orderOf(it) { return (draft.order && draft.order[it.n]) || it.choices.map((c, i) => i + 1); }
  const LETTERS = ["A", "B", "C", "D", "E", "F"];

  // ---- はじめ ----
  async function start() {
    try { const s = JSON.parse(localStorage.getItem(STUDENT_KEY)); if (s && s.id && s.key && s.until > Date.now()) student = s; } catch (e) {}
    let teacherKey = "";
    try { const t = JSON.parse(localStorage.getItem(TEACHER_KEY)); if (t && t.key && t.until > Date.now()) teacherKey = t.key; } catch (e) {}
    if (!/^[a-z0-9]+-\d{2}$/.test(tid) || !API_URL) { msg("テストが見つかりません。ポータルの「先生からの指定」から開いてください / Tes tidak ditemukan. Buka dari \"Tugas dari guru\" di portal."); return; }
    if (!student && !teacherKey) { msg("ポータルでログインしてから、もう一度このテストを開いてください / Masuk dulu di portal, lalu buka tes ini lagi."); return; }
    $("preview-banner").hidden = !!student;
    if (!student) $("preview-banner").textContent = "先生の確認用の画面です（送信はできません） / Tampilan untuk guru";
    $("it-who").textContent = student ? student.name + " さん（" + student.id + "）" : "";
    loading(true);
    try {
      const res = await fetch(API_URL, { method: "POST", body: new URLSearchParams({ action: "otest", k: student ? student.key : teacherKey, t: tid }) });
      const r = await res.json();
      if (!r || !r.ok) {
        const why = r && r.reason;
        if (r && r.title) $("it-title").textContent = r.title;
        msg(why === "not_assigned" ? "🔒 このテストは、先生が指定したときだけ受けられます / Tes ini hanya bisa dikerjakan jika ditugaskan guru."
          : why === "auth" ? "ログインの期限が切れました。ポータルでログインしてから、もう一度このテストを開いてください / Sesi habis. Masuk lagi di portal, lalu buka tes ini lagi."
          : why === "not_ready" ? "このテストは、じゅんびちゅうです / Tes ini sedang disiapkan."
          : why === "broken" ? "テストのデータに まちがいがあります。先生に知らせてください / Data tes bermasalah. Beri tahu guru."
          : "テストを読みこめませんでした / Gagal memuat tes");
        return;
      }
      test = r;
    } catch (e) {
      msg("つながりません。電波を確認して、ページを読みこみなおしてください / Gagal terhubung. Cek sinyal lalu muat ulang.");
      return;
    } finally { loading(false); }
    document.title = test.title + " | IJFA";
    $("it-title").innerHTML = two(test.title, test.titleId);
    if (test.sub) { $("it-sub").innerHTML = two(test.sub, test.subId); $("it-sub").hidden = false; }
    if (test.intro) { $("it-intro-text").innerHTML = two(test.intro, test.introId); $("it-intro-text").hidden = false; }
    if (test.credit) { $("it-credit").innerHTML = ruby(test.credit); $("it-credit").hidden = false; }
    let hasAudio = false;
    eachItem(it => { if (it.audio) hasAudio = true; });
    document.querySelectorAll(".it-has-audio").forEach(x => { x.hidden = !hasAudio; });
    // 制限時間の説明（1回目だけ。2回目からは時間制限なし）
    if (test.limit) {
      const li = $("it-limit-line");
      li.innerHTML = test.timed
        ? "<b>1回目は 制限時間が あります：" + test.limit + "分</b>。時間になると、自動で 送信します。<span class=\"id-text\">Percobaan pertama ada batas waktu: " + test.limit + " menit. Jika waktu habis, jawaban otomatis terkirim.</span>"
        : student
        ? "2回目からは 時間制限は ありません。何回でも できます。<span class=\"id-text\">Mulai percobaan ke-2 tidak ada batas waktu. Boleh dikerjakan berkali-kali.</span>"
        : "生徒の1回目は " + test.limit + "分の制限時間があります（先生の確認用の画面では時間は数えません）。<span class=\"id-text\">Percobaan pertama siswa: " + test.limit + " menit.</span>";
      li.hidden = false;
    }

    const old = loadDraft();
    draft = old && old.aid && old.ver === test.ver && !!old.timed === !!test.timed ? old
      : { aid: uuid(), ans: {}, plays: {}, started: Date.now(), ver: test.ver, timed: !!test.timed };
    makeOrder();
    saveDraft();
    preloadAudio();
    if (old && draft === old && (old.begun || Object.keys(old.ans || {}).length)) {   // 途中だったら、つづきから
      if (test.timed) await syncTimer();
      showTest();
      return;
    }
    $("it-intro").hidden = false;
  }

  // ---- 制限時間（1回目だけ）----
  // 「はじめる」を押した時間は GAS が覚える（スマホの時計がずれていても、ページを開きなおしても同じ時間で終わる）
  async function syncTimer() {
    const full = test.limit * 60000;
    let end = Date.now() + full;
    try {
      const res = await fetch(API_URL, { method: "POST", body: new URLSearchParams({ action: "ostart", k: student.key, t: tid }) });
      const r = await res.json();
      if (r && r.ok && r.startedAt && r.now) end = Date.now() + (r.startedAt + full - r.now);
    } catch (e) {}
    draft.deadline = draft.deadline ? Math.min(draft.deadline, end) : end;
    saveDraft();
  }
  function fmt(ms) {
    const t = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2);
  }
  function startClock() {
    if (!test.timed || !draft.deadline) return;
    const bar = $("it-timer");
    bar.hidden = false;
    const tick = () => {
      const left = draft.deadline - Date.now();
      $("it-timer-text").textContent = fmt(left);
      bar.classList.toggle("it-timer-low", left <= 3 * 60000);
      if (left <= 0) { clearInterval(clock); clock = null; timeUp(); }
    };
    clearInterval(clock);
    clock = setInterval(tick, 1000);
    tick();
  }
  function stopClock() { clearInterval(clock); clock = null; $("it-timer").hidden = true; }
  function timeUp() {
    locked = true;
    Object.values(audios).forEach(a => { try { a.pause(); } catch (e) {} });
    playing = null;
    document.querySelectorAll("#it-form input, .it-play").forEach(x => { x.disabled = true; });
    $("it-send").hidden = true;
    $("it-check-text").innerHTML = "⏰ 時間です。答えを 送信します。<span class=\"id-text\">Waktu habis. Jawaban dikirim.</span>";
    $("it-cancel").hidden = true;
    $("it-check").hidden = false;
    $("it-check").scrollIntoView({ block: "center" });
    send();
  }

  // 音声の場所：http から始まればそのまま、ほかはこのページと同じ場所
  function src(path) { return /^https?:\/\//.test(path) ? path : new URL(path, location.href).href; }

  // 音声を先に読みこむ（電波が弱くても止まりにくいように）
  function preloadAudio() {
    const urls = [];
    eachItem(it => { if (it.audio && !urls.includes(it.audio)) urls.push(it.audio); });
    if (!urls.length) { $("it-preload").textContent = ""; return; }
    let ready = 0;
    const show = () => { $("it-preload").textContent = "音声の準備 " + ready + " / " + urls.length + (ready === urls.length ? " ✓" : "…") + " / Menyiapkan audio"; };
    show();
    urls.forEach(u => {
      const a = new Audio();
      a.preload = "auto";
      let counted = false;
      const done = () => { if (!counted) { counted = true; ready++; show(); } };
      a.addEventListener("canplaythrough", done, { once: true });
      a.addEventListener("error", done, { once: true });
      a.src = src(u);
      a.load();
      audios[u] = a;
    });
  }

  // 音のテスト：ピッという音（ファイルを使わない）
  $("it-beep").addEventListener("click", () => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx(), o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 660; g.gain.value = 0.2;
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.8);
    } catch (e) {}
  });
  $("it-start").addEventListener("click", async () => {
    $("it-start").disabled = true;
    draft.started = Date.now();
    draft.begun = true;
    if (test.timed) { loading(true); await syncTimer(); loading(false); }
    saveDraft();
    showTest();
  });

  // ---- 問題を出す ----
  function showTest() {
    $("it-intro").hidden = true;
    const body = $("it-body");
    body.replaceChildren();
    let lastAudio = "";
    test.sections.forEach(sec => {
      const box = el("section", "it-sec");
      if (sec.name) box.append(el("h2", "h2 it-sec-title", two(sec.name, sec.nameId)));
      if (sec.help) box.append(el("p", "it-help", two(sec.help, sec.helpId)));
      sec.items.forEach(it => {
        // 同じ音声がつづく問題（1つの音声で2問など）は、はじめの問題にだけボタンを出す
        const showAudio = it.audio && it.audio !== lastAudio;
        if (it.audio) lastAudio = it.audio;
        box.append(itemView(it, showAudio));
      });
      body.append(box);
    });
    $("it-form").hidden = false;
    $("it-send").hidden = !student;
    if (!student) $("it-send-msg").textContent = "先生の確認用なので送信できません / Tampilan guru, tidak bisa mengirim";
    window.scrollTo(0, 0);
    startClock();
  }

  function mediaView(box, it) {
    if (it.ctx) box.append(el("div", "it-ctx", ruby(it.ctx)));
    if (it.img) {
      const img = el("img", "it-img");
      img.src = src(it.img);
      img.alt = "";
      img.loading = "lazy";
      box.append(img);
    }
  }

  function itemView(it, showAudio) {
    const box = el("div", "it-item" + (it.n ? "" : " it-k-header"));
    mediaView(box, it);
    if (showAudio) box.append(audioButton(it.audio, it.plays || 2));
    if (it.text) box.append(el("p", "it-q", (it.n ? "<b>" + it.n + ".</b> " : "") + two(it.text, it.textId)));
    if (it.choices) {
      const list = el("div", "it-choices" + (it.cimg ? " it-pics" : ""));
      orderOf(it).forEach((k, p) => {   // k＝データの並びの番号（1〜）、p＝画面の並び（0〜）
        const c = it.choices[k - 1];
        const lab = el("label", "it-choice" + (it.cimg ? " it-pic" : ""));
        const inp = document.createElement("input");
        inp.type = "radio";
        inp.name = "q" + it.n;
        inp.value = String(k);
        inp.checked = draft.ans[it.n] === k;
        inp.addEventListener("change", () => {
          if (locked) return;
          draft.ans[it.n] = k;
          box.classList.remove("it-missing");
          saveDraft();
        });
        if (it.cimg) {   // 絵の選択肢：画面の並びで A・B・C・D と絵
          const img = el("img", "it-cimg");
          img.src = src(it.cimg[k - 1]);
          img.alt = LETTERS[p] || "";
          img.loading = "lazy";
          lab.append(inp, el("span", "it-plab", esc(LETTERS[p] || "")), img);
        } else lab.append(inp, el("span", "", ruby(c)));
        list.append(lab);
      });
      box.append(list);
      box.dataset.n = it.n;
    }
    return box;
  }

  // 聴解の再生ボタン（決まった回数まで。再生中はほかの音声を止める）
  function audioButton(url, max) {
    const b = el("button", "btn it-play");
    b.type = "button";
    const left = () => max - (draft.plays[url] || 0);
    const label = () => {
      if (playing === url) b.innerHTML = "■ 再生中… <span class=\"id-text\">Memutar…</span>";
      else if (left() <= 0) b.innerHTML = "もう聞けません <span class=\"id-text\">Sudah habis</span>";
      else b.innerHTML = "▶ 聞く（のこり " + left() + " 回）<span class=\"id-text\">Putar (sisa " + left() + "x)</span>";
      b.disabled = playing === url || left() <= 0;
    };
    label();
    b.addEventListener("click", () => {
      const a = audios[url];
      if (!a || left() <= 0 || playing || locked) return;
      draft.plays[url] = (draft.plays[url] || 0) + 1;
      saveDraft();
      playing = url;
      label();
      a.currentTime = 0;
      const end = () => { playing = null; refreshPlays(); };
      a.onended = end;
      a.onerror = () => { draft.plays[url]--; saveDraft(); end(); alertAudio(); };
      const pr = a.play();
      if (pr && pr.catch) pr.catch(() => { draft.plays[url]--; saveDraft(); end(); alertAudio(); });
    });
    b._label = label;
    return b;
  }
  function refreshPlays() { document.querySelectorAll(".it-play").forEach(b => b._label && b._label()); }
  function alertAudio() { $("it-send-msg").textContent = "音声を再生できませんでした。電波を確認してもう一度押してください（回数は減っていません） / Audio gagal diputar."; }

  // ---- 送信 ----
  function unanswered() {
    const out = [];
    eachItem(it => { if (it.n && !draft.ans[it.n]) out.push(it.n); });
    return out;
  }
  $("it-form").addEventListener("submit", e => {
    e.preventDefault();
    if (!student) return;
    const miss = unanswered();
    document.querySelectorAll(".it-item").forEach(x => x.classList.toggle("it-missing", miss.includes(Number(x.dataset.n))));
    $("it-check-text").innerHTML = miss.length
      ? "まだ答えていない問題が <b>" + miss.length + "</b> 問あります（" + miss.join("・") + "）。<span class=\"id-text\">Masih ada " + miss.length + " soal yang belum dijawab.</span>"
      : "送信しますか？ 送信したら答えは変えられません。<span class=\"id-text\">Kirim jawaban? Setelah dikirim, jawaban tidak bisa diubah.</span>";
    $("it-check").hidden = false;
    $("it-send").hidden = true;
    $("it-check").scrollIntoView({ block: "center" });
  });
  // 答えの表示（k＝データの並びの番号。画面に出した並びの番号・A〜D で出す。絵の選択肢は A などの文字と小さい絵）
  function choiceHtml(it, k) {
    if (!k) return "";
    const p = orderOf(it).indexOf(k) + 1;
    return (it.cimg ? esc(LETTERS[p - 1] || "") + " <img class=\"it-cimg-mini\" src=\"" + esc(src(it.cimg[k - 1] || "")) + "\" alt=\"\">" : p + ". " + ruby(it.choices[k - 1] || ""));
  }
  $("it-cancel").addEventListener("click", () => {
    $("it-check").hidden = true;
    $("it-send").hidden = false;
    const first = document.querySelector(".it-missing");
    if (first) first.scrollIntoView({ block: "center" });
  });
  $("it-send2").addEventListener("click", send);

  async function send() {
    const btn = $("it-send2");
    if (btn.disabled) return;
    btn.disabled = true;
    $("it-send-msg").textContent = "";
    loading(true);
    try {
      const res = await fetch(API_URL, { method: "POST", body: new URLSearchParams({
        action: "osubmit", k: student.key, t: tid, aid: draft.aid,
        ans: JSON.stringify(draft.ans), sec: String(Math.round((Date.now() - (draft.started || Date.now())) / 1000))
      }) });
      const r = await res.json();
      if (!r || !r.ok) {
        $("it-send-msg").textContent = (r && r.reason === "auth")
          ? "ログインの期限が切れました。答えはこのスマホに残っています。ポータルでログインしてから、もう一度このテストを開いてください / Sesi habis. Masuk lagi di portal, lalu buka tes ini lagi."
          : (r && r.reason === "not_assigned")
          ? "🔒 このテストの指定がはずれたので、送れませんでした。先生に聞いてください / Tugas tes ini sudah dibatalkan guru. Tanyakan ke guru."
          : "送れませんでした。もう一度「このまま送る」を押してください / Gagal mengirim. Tekan lagi.";
        return;
      }
      stopClock();
      showResult(r);
      clearDraft();
    } catch (e) {
      $("it-send-msg").textContent = "送れませんでした。電波を確認して、もう一度「このまま送る」を押してください。答えはこのスマホに残っています / Gagal mengirim. Cek sinyal lalu tekan lagi.";
    } finally {
      btn.disabled = false;
      loading(false);
    }
  }

  // ---- 結果 ----
  function showResult(r) {
    Object.values(audios).forEach(a => { try { a.pause(); } catch (e) {} });
    $("it-form").hidden = true;
    $("it-total").textContent = r.total;
    $("it-max").textContent = r.max;
    $("it-kind").innerHTML = r.first
      ? "✔ 成績に入りました（1回目） <span class=\"id-text\">Tercatat sebagai nilai (percobaan ke-1)</span>"
      : r.attempt + "回目（練習）。成績は1回目の点数です <span class=\"id-text\">Percobaan ke-" + r.attempt + " (latihan). Nilai yang dipakai adalah percobaan pertama.</span>";
    const secs = $("it-secs");
    secs.replaceChildren();
    r.detail.forEach(d => secs.append(el("span", "it-sec-score", esc(d.sec) + " " + d.score + "/" + d.max)));
    $("it-receipt").textContent = "受付番号 / Nomor: " + r.receipt;
    // 正解率と、目標（goal）より下のときの「もう一度」
    const pct = r.max ? Math.round(r.total / r.max * 100) : 0;
    $("it-pct").textContent = "正解率 / Persentase benar：" + pct + "%";
    const goal = Number(r.goal || test.goal) || 0;
    const again = $("it-again");
    if (goal && r.max && r.total / r.max * 100 < goal) {
      again.innerHTML = goal + "%を こえるまで もう一度 やりましょう。<span class=\"id-text\">Ayo coba lagi sampai lebih dari " + goal + "%.</span>";
      again.hidden = false;
    } else again.hidden = true;
    $("it-retry").hidden = !student;

    const res = {};
    r.items.forEach(x => { res[x.n] = x; });
    const rv = $("it-review");
    rv.replaceChildren();
    test.sections.forEach(sec => {
      if (sec.name) rv.append(el("h3", "it-rv-sec", two(sec.name, sec.nameId)));
      sec.items.forEach(it => {
        if (!it.n) {   // 文章・資料はそのまま出す（答えあわせのときに問題がわかるように）
          const head = el("div", "it-rv-head");
          mediaView(head, it);
          if (it.text) head.append(el("p", "it-q", (it.audio ? "🔊 " : "") + ruby(it.text)));
          rv.append(head);
          return;
        }
        const x = res[it.n];
        if (!x) return;
        const box = el("div", "it-rv " + (x.ok ? "it-ok" : "it-ng"));
        if (it.ctx || it.img) { const d = el("details", "it-rv-more", "<summary>文章・絵を見る / Lihat teks</summary>"); mediaView(d, it); box.append(d); }
        box.append(el("p", "it-q", (x.ok ? "⭕ " : "❌ ") + "<b>" + it.n + ".</b> " + (it.audio ? "🔊 " : "") + ruby(it.text)));
        const me = draft.ans[it.n];
        box.append(el("p", "it-rv-line", "あなた / Anda：" + (me ? choiceHtml(it, me) : "（なし / tidak dijawab）")));
        if (!x.ok && x.a) box.append(el("p", "it-rv-line it-rv-correct", "正解 / Benar：" + choiceHtml(it, x.a)));
        if (x.exp || x.expId) box.append(el("p", "it-rv-note", two(x.exp, x.expId)));
        rv.append(box);
      });
    });
    $("it-result").hidden = false;
    window.scrollTo(0, 0);
  }

  $("it-retry").addEventListener("click", () => { location.reload(); });

  start();
})();
