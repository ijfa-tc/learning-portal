/**
 * IJFA Learning Portal「ポータルAPI」
 * ポータル（https://ijfa-tc.github.io/learning-portal/）からの問い合わせに答える窓口。
 *
 * ※ このファイルは控え（バックアップ）。実際に動いているのは「IJFA ポータル設定」スプレッドシートの Apps Script。
 *   直したら、両方を同じ内容にそろえること。
 *
 * できること
 *   POST action=slogin  id=JKT14001 pw=パスワード
 *                                → 生徒のログイン。はじめのパスワードは生年月日8けた（例 20070415）。
 *                                   合えば名前・期生と「生徒キー」（10日）を返す。5回まちがえると15分ロック
 *   POST action=scheck  k=生徒キー → 生徒キーがいまも使えるか（パスワード変更・期限切れで使えなくなる）
 *   POST action=spw     k=生徒キー old=いまのパスワード pw=新しいパスワード（4けた以上の数字）
 *                                → パスワードを変える。ほかのスマホのログインは切れ、このスマホには新しいキーを返す
 *   POST action=slogout k=生徒キー → 生徒キーを消す（ログアウト）
 *   ※ 生徒のパスワードは「生徒ログイン」シートに「印（ハッシュ）」だけ保存。行がない生徒は生年月日で入る。
 *     パスワードを忘れた生徒は、その行の B列・C列（印・ソルト）を消せば生年月日にもどる
 *   ?action=student              → 使わなくなった（IDだけで名前が出ないように、名前はログインのあとだけ返す）
 *   ?action=portal&cohort=JKT14  → カテゴリー・公開中の教材・その期生への指定テストを返す
 *                                   （フォームのテストは出さない。いろどりのウェブ版は、その期に指定されていないものに lock を付ける）
 *   POST（Googleから）credential  → 先生か確かめ、ポータルへもどるボタンの画面を出す（合言葉 t つき）
 *   ?action=tsession&t=合言葉     → 先生の名前と期生の一覧を返す（合言葉は5分・1回だけ有効）
 *   ?action=cohorts              → 期生の一覧（例 JKT16）だけを返す。先生のホームの選択肢を最新にする用
 *   ?action=minna&id=JKT14001    → みんなの日本語で、その生徒の期に先生が指定している課（例 ["L03","M01"]）だけを返す
 *   ?action=minna&cohort=JKT14   → 同じものを期生で（先生の確認用の画面から）
 *   POST action=feedback         → ホームの「ご意見をお聞かせください」の内容を「報告・要望」シートに1行足す
 *                                   （シートがなければ自動で作る。メールは送らない）
 *   POST action=tassign  k=先生キー cohort=JKT16
 *                                → 先生の「指定テストを選ぶ」画面用：いまの指定・教材の一覧（公開OFFもふくむ）を返す
 *   POST action=tsave    k=先生キー cohort=JKT16 names=["教材名",…] ver=読みこんだときの印
 *                                → 指定テストシートのその期生の行を、画面で選んだ内容に入れかえる
 *   POST action=tlogout  k=先生キー → 先生キーを消す（ログアウト）
 *   POST action=tpwlook  k=先生キー id=JKT14001
 *                                → 先生の「パスワードを生年月日に戻す」画面用：生徒の名前・期生・パスワードを変えているか・ロック中か
 *   POST action=tpwreset k=先生キー id=JKT14001
 *                                → その生徒のパスワードを生年月日にもどす（ロック解除・ほかのスマホもログアウト・メモに記録）
 *   POST action=itest  k=生徒キー（または先生キー） f=フォームID
 *                                → いろどり課テスト（ウェブ版）の問題（正解はふくまない）。教材リストに irodori.html?f=フォームID の行があるテストだけ。
 *                                   生徒は、その期に先生が指定しているテストだけ（指定がなければ not_assigned）。先生は確認用に全部見られる
 *   POST action=isubmit k=生徒キー f=フォームID ans={"順番":["選んだ答え"]} aid=受験の番号（二重送信よけ） sec=かかった秒
 *                                → 採点して結果（点数・○×・正解）を返す。「受験ログ」に毎回1行。
 *                                   その生徒のそのテストが「IJFA テスト結果DB」の「結果」シートにまだなければ1行足す（＝1回目だけ成績）
 *                                   → 「IJFAテスト自動取り込み」がフォームの行と同じようにクラス管理へ書き込む
 *   POST action=msubmit k=生徒キー（または先生キー） t=L05 / M01 items=[{"s":わく,"v":A/B(0/1),"p":[選択肢のならび],"me":選んだ番号}] aid=受験の番号 sec=かかった秒
 *                                → みんなの日本語テストを採点し、点数・○×・正解・解説を返す（2026-12-07〜）。
 *                                   正解は「みんなの日本語 正解」シート（minna-key）にだけある。公開の minna-*.json には正解・解説を入れない。
 *                                   生徒は、その期に先生が指定している課だけ（指定外は not_assigned）。「受験ログ」に毎回1行、
 *                                   「結果」シートには1回目だけ1行（フォームID＝WEB:minna-L05）→ 自動取り込みがクラス管理へ。
 *                                   先生キーのときは採点だけ（どこにも記録しない。確認用）
 *   POST action=jsubmit k=生徒キー（または先生キー） aid=受験の番号 r={JFT練習の結果}
 *                                → JFT-Basic 練習テスト（https://ijfa-tc.github.io/jft/）の模擬試験・ミニ試験の結果を「受験ログ」に1行（2026-12-07〜）。
 *                                   採点はJFTのページ側（正解はページに入っている練習用）。「結果」シート・クラス管理には書かない。
 *                                   何回目かを数え、1回目は「1回目」、2回目からは「練習」。先生キーのときは記録しない
 *   POST action=troster k=先生キー [cls=クラス名]
 *                                → 先生の「オンライン授業名簿」画面用：クラスの一覧（授業日・人数）。cls があればそのクラスの生徒の出席・宿題（2026-12-11〜）
 *   POST action=trsave  k=先生キー cls=クラス名 changes=[{id,k:"att"|"hw",n,old,v}]
 *                                → 「12・13期 オンラインクラス名簿」の「記録」シートに出席・宿題を書く。読みこんだあとに変わっていたセルは書かない
 *   POST action=sattend k=生徒キー → 生徒のホーム用：自分のオンライン授業の出席・宿題（点数は返さない）
 *   POST action=treview k=先生キー cls=クラス名 n=第何回
 *                                → 先生の「オンライン授業名簿」の「結果」タブ用：そのクラスの1回目の解答と問題・正解（2026-12-15〜）。シートは変えない
 *   ※ 先生キー：先生がGoogleでログインしたときに1つ作る合鍵（1年有効）。スクリプト プロパティに「印（ハッシュ）」だけ保存。
 *     使うたびに「先生」シートで、いまも有効な先生か確かめる（シートで有効を外せば、すぐ使えなくなる）
 *
 * 最初に1回だけ：setup を実行（シートの準備・フォーム一覧の取り込み・毎日の自動更新を設定）
 * 先生用ログインの準備：setupTeachers を1回実行（「先生」シートを作る＋外部への問い合わせを許可）
 * 生徒のパスワードの準備：setupStudentLogin を1回実行（「生徒ログイン」シートを作る＋原本の生年月日を確認）
 * オンライン授業名簿の準備：setupRoster を1回実行（1時間ごとの自動＝宿題の◎△×・ポータル結果のコピーを設定）。確かめるのは testRoster
 * コードを直したら：「デプロイ」→「デプロイを管理」→ 鉛筆 →「新バージョン」で公開し直す
 */

// ---- 設定（ふつうは変えない） ----
const FORM_FOLDER_ID = '13ubBplPb4-pdNW_DnucMHVG_Xp8YJTWl';           // 「IJFA テストフォーム」フォルダ（中のフォルダも全部見る）
const DB_ID = '12DTewBMLeAMChvtLLqSyjZVD7sm5-diTrq_3EAWWjVI';          // DATA BASE SISWA IJFA - UPDATE（原本）
const DB_RANGE = "'DATABASE SISWA・生徒データベース'!A5:G";            // 原本の範囲（B名前・D生徒ID・F出身TC・G期生）
const ID_RE = /^[A-Z]{3}[0-9]{5}$/;                                    // 生徒IDの形（例 JKT16001）
const SHEET = { roster: '名簿', cat: 'カテゴリー', mat: '教材リスト', asg: '指定テスト' };
const CACHE_SEC = 60;                                                  // 設定の変更がポータルに出るまで最大60秒
// 先生用ログイン：Google Cloud で作った「OAuth クライアントID」（公開してよい値）。ポータルの config.js と同じものを入れる
const TEACHER_CLIENT_ID = '104523748851-6vkdfmldttl2h96i03utphdr83eil1qt.apps.googleusercontent.com';
const PORTAL_URL = 'https://ijfa-tc.github.io/learning-portal/';     // 先生用ログインのあと、もどる先
const TEACHER_SHEET = '先生';                                          // 許可リスト（A メールアドレス / B 名前 / C 有効 / D メモ）
                                                                       // A列に「@lpkjapan.com」のように @から書くと、その会社アカウント全員を許可
const FEEDBACK_SHEET = '報告・要望';                                   // ホームの意見フォームの送り先
const FEEDBACK_MAX = 1000;                                             // 内容は1000文字まで
const FEEDBACK_LIMIT = 10;                                             // 同じ人から1時間に10件まで（いたずら・連打よけ。ゲストは全員で30件）
const TEACHER_KEY_DAYS = 365;                                          // 先生キーの有効期間（ポータルのログインと同じ1年）
const ASSIGN_MAX = 50;                                                 // 1つの期生に指定できるテストは50個まで
const STUDENT_SHEET = '生徒ログイン';                                  // 生徒のパスワード（A 生徒ID / B 印 / C ソルト / D 変更日時 / E 世代 / F メモ）
const DB_BIRTH_RANGE = "'DATABASE SISWA・生徒データベース'!D5:E";      // 原本の D 生徒ID・E 生年月日
const STUDENT_KEY_DAYS = 10;                                           // 生徒のログインは10日で切れる
const LOGIN_MAX_FAIL = 5;                                              // 5回まちがえたら…
const LOGIN_LOCK_SEC = 900;                                            // …15分入れない
const PW_RE = /^[0-9]{4,20}$/;                                         // パスワードは4けた以上の数字（生年月日・かんたんな並びもOK）
const PW_ROUNDS = 100;                                                 // 印（ハッシュ）を作るときにくり返す回数
const QDATA_ID = '1yd1WPsB17XoIr5z0f5xypd-ccPvmg8eMsFLADFLVclc';        // いろどりテスト 問題データ（正解はここだけ）
const RESULT_DB_ID = '115cIwtL4yXfvWLrOEmkSYqREWFKExcSLkvw1uf-kclg';    // IJFA テスト結果DB（「結果」シートに1回目だけ足す）
const ITEST_LOG = '受験ログ';                                           // ウェブ版テストの受験の記録（毎回1行）
const MINNA_KEY_SHEET = 'minna-key';                                   // みんなの日本語の正解（このスプレッドシートの中。公開しない）
const MINNA_SEC = { vocab: 'ことば', kanji: '漢字', grammar: '文法', read: '読解' };   // 結果DBの分類名（クラス管理の列名と同じ）
// まとめテストの「結果」シートでのテスト名（クラス管理の列名と1文字でも違うと取り込めない。〜は U+301C）
const MINNA_MATOME_NAME = {
  M01: 'みんなの日本語 まとめ 1〜8課 テスト',
  M02: 'みんなの日本語 まとめ 9〜17課 テスト',
  M03: 'みんなの日本語 まとめ 18〜25課 テスト',
  M04: 'みんなの日本語 N5段階 総合（1〜25課） テスト',
  M05: 'みんなの日本語 まとめ 26〜33課 テスト',
  M06: 'みんなの日本語 まとめ 34〜42課 テスト',
  M07: 'みんなの日本語 まとめ 43〜50課 テスト',
  M08: 'みんなの日本語 N4段階 総合（26〜50課） テスト'
};
const AUDIO_TAG_RE = /【([XY])(\d{2})-(\d{2})】/;
// オンライン授業のテスト（2026-12-11〜）。3コース×6回。問題は「オンライン授業 問題」シートに JSON で置く（正解もここだけ）
const ONLINE_DATA_SHEET = 'オンライン授業 問題';                        // A テストID / B コース / C 回 / D〜 問題データ（JSON）
const ONLINE_RESULT_SHEET = 'オンライン授業 結果';                      // 1回目の点数だけ1行（成績）
const ONLINE_COURSES = [                                                // コース（並び順もこのとおり）
  { id: 'pass', ja: '面接合格済みクラス', idn: 'Kelas Sudah Lulus Wawancara' },
  { id: 'mensetsu', ja: '面接対策クラス', idn: 'Kelas Persiapan Wawancara' },
  { id: 'a2', ja: 'A2対策クラス', idn: 'Kelas Persiapan A2' }
];
const ONLINE_TIMES = 6;                                                 // 各コース6回
const ONLINE_RE = /^online-([a-z0-9]+-\d{2})$/;                         // 教材ID online-a2-01 → テストID a2-01                       // 問題文の【X05-01】＝音声 X05-01.mp3

// =====================================================================
// ポータルからの問い合わせ
// =====================================================================
function doGet(e) {
  const p = (e && e.parameter) || {};
  let out;
  try {
    if (p.action === 'student') out = { found: false, reason: 'login_required' };   // 名前はログインのあとだけ
    else if (p.action === 'portal') out = getPortal_(String(p.cohort || '').trim().toUpperCase());
    else if (p.action === 'tsession') out = teacherSession_(String(p.t || ''));
    else if (p.action === 'cohorts') out = { cohorts: cohorts_() };
    else if (p.action === 'itest') out = { ok: false, reason: 'auth' };   // 問題はログインした人だけ（POST action=itest）
    else if (p.action === 'otest') out = { ok: false, reason: 'auth' };   // 問題はログインした人だけ（POST action=otest）
    else if (p.action === 'minna') out = minnaOpen_(String(p.id || '').trim().toUpperCase(), String(p.cohort || '').trim().toUpperCase());
    else out = { error: 'unknown action' };
  } catch (err) {
    console.error(err);
    out = { error: 'server error' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Googleのログイン画面から、ここへ直接もどってくる（credential つき）。
// 先生か確かめたら、合言葉を作って「ポータルにもどる」ボタンの画面を出す
function doPost(e) {
  const p = (e && e.parameter) || {};
  // ホームの意見フォームから（ポータルが送ってくる）
  // ホームの意見フォーム・先生の「指定テストを選ぶ」画面から（ポータルが送ってくる）
  const api = { feedback: saveFeedback_, tassign: assignView_, tsave: assignSave_, tlogout: teacherLogout_,
                slogin: studentLogin_, scheck: studentCheck_, spw: studentPassword_, slogout: studentLogout_,
                tpwlook: teacherPwLook_, tpwreset: teacherPwReset_, isubmit: irodoriSubmit_, itest: irodoriTestApi_,
                msubmit: minnaSubmit_, jsubmit: jftSubmit_, otest: onlineTestApi_, ostart: onlineStart_, osubmit: onlineSubmit_,
                troster: rosterView_, trsave: rosterSave_, sattend: studentAttend_, treview: reviewView_ }[p.action];
  if (api) {
    let out;
    try { out = api(p); }
    catch (err) { console.error(err); out = { ok: false, reason: 'server' }; }
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
  }
  let back;
  try {
    const r = teacherLogin_(String(p.credential || ''));
    if (r.ok) {
      const t = Utilities.getUuid();
      CacheService.getScriptCache().put('tsession_' + t, JSON.stringify(r), 300);   // 5分だけ有効
      back = PORTAL_URL + '?t=' + t;
    } else {
      back = PORTAL_URL + '?tlerr=' + encodeURIComponent(r.reason);
    }
  } catch (err) {
    console.error(err);
    back = PORTAL_URL + '?tlerr=server';
  }
  return backPage_(back);
}

// 合言葉と引きかえに先生の情報を返す（1回使ったら消す）
function teacherSession_(t) {
  if (!/^[0-9a-f-]{36}$/i.test(t)) return { ok: false };
  const cache = CacheService.getScriptCache();
  const hit = cache.get('tsession_' + t);
  if (!hit) return { ok: false };
  cache.remove('tsession_' + t);
  return JSON.parse(hit);
}

// 「ポータルにもどる」画面。自動でもどれないブラウザのためにボタンも出す
function backPage_(url) {
  const u = JSON.stringify(url);
  const html = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="font-family:sans-serif;text-align:center;padding:48px 16px">' +
    '<p style="font-size:18px">ポータルにもどります / Kembali ke portal</p>' +
    '<a id="go" href="' + url.replace(/"/g, '&quot;') + '" target="_top" ' +
    'style="display:inline-block;margin-top:16px;padding:16px 28px;background:#1f5fa8;color:#fff;border-radius:12px;font-size:18px;text-decoration:none">' +
    'ポータルへ / Ke portal</a>' +
    '<script>try{window.top.location.href=' + u + ';}catch(e){}</script></body>';
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// 先生用ログイン：Googleの証明を確かめ、「先生」シートで有効になっているメールなら名前と期生の一覧を返す
// 1) メールアドレスが1人ずつ登録されていればその名前で入る
// 2) なければ「@lpkjapan.com」のような会社全体の行を見る。会社のGoogle Workspaceのアカウント（hd）だけ許可し、名前はGoogleの名前
function teacherLogin_(credential) {
  const g = verifyGoogle_(credential);
  if (!g) return { ok: false, reason: 'bad_token' };
  const name = teacherName_(g.email, g.hd, g.name);
  if (!name) {
    console.log('先生として未登録: ' + g.email);   // 実行ログで確認できる（シートに足すときの参考）
    return { ok: false, reason: 'not_allowed' };
  }
  const key = issueTeacherKey_(g.email, g.hd, name);   // 指定テストの変更などに使う合鍵
  return { ok: true, teacher: { name: name, email: g.email }, cohorts: cohorts_(), key: key };
}

// 「先生」シートで、いまも有効な先生か確かめる。有効なら名前を返す（だめなら ''）
function teacherName_(email, hd, googleName) {
  const rows = values_(TEACHER_SHEET).filter(r => r[2] === true);
  const person = rows.find(r => str_(r[0]).toLowerCase() === email);
  if (person) return str_(person[1]) || googleName || email;
  const domain = rows.find(r => {
    const a = str_(r[0]).toLowerCase();
    return a.charAt(0) === '@' && hd && a === '@' + hd;
  });
  return domain ? (googleName || email) : '';
}

// ---- 先生キー（合鍵） ----
// キーそのものは先生のスマホにだけ置き、こちらには「印（ハッシュ）」だけ保存する
function keyHash_(key) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(key)));
}
function issueTeacherKey_(email, hd, name) {
  const props = PropertiesService.getScriptProperties();
  // 期限切れのキーをそうじする
  const all = props.getProperties();
  Object.keys(all).filter(k => k.indexOf('tk_') === 0).forEach(k => {
    try { if (JSON.parse(all[k]).until < Date.now()) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
  const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  props.setProperty('tk_' + keyHash_(key), JSON.stringify({ email: email, hd: hd || '', name: name || '', until: Date.now() + TEACHER_KEY_DAYS * 86400000 }));
  return key;
}
// キーから先生を確かめる。OKなら { email, name }、だめなら null
function teacherFromKey_(key) {
  if (!/^[0-9a-f]{64}$/.test(String(key || ''))) return null;
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty('tk_' + keyHash_(key));
  if (!raw) return null;
  const s = JSON.parse(raw);
  if (s.until < Date.now()) { props.deleteProperty('tk_' + keyHash_(key)); return null; }
  const name = teacherName_(s.email, s.hd, s.name || '');
  return name ? { email: s.email, name: name } : null;
}
function teacherLogout_(p) {
  if (/^[0-9a-f]{64}$/.test(String(p.k || ''))) PropertiesService.getScriptProperties().deleteProperty('tk_' + keyHash_(p.k));
  return { ok: true };
}

// =====================================================================
// 先生の「指定テストを選ぶ」画面
// 「指定テスト」シート（A 期生 / B 教材（名前）/ C 指定 / D 表示順 / E メモ）を読み書きする。
// シートを直接さわってもよい（画面とシートは同じものを見ている）
// =====================================================================
// その期生の、いま指定ONのテスト名（表示順）
function assignedNames_(rows, cohortKey) {
  return rows.map((r, i) => ({ r: r, i: i }))
    .filter(x => str_(x.r[0]).toUpperCase() === cohortKey && x.r[2] === true && str_(x.r[1]))
    .sort((a, b) => (num_(a.r[3]) - num_(b.r[3])) || (a.i - b.i))
    .map(x => str_(x.r[1]));
}
// 読みこんだあとに、ほかの先生が変えていないかを見るための印
function assignVer_(names) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(names)));
}

function assignView_(p) {
  const t = teacherFromKey_(p.k);
  if (!t) return { ok: false, reason: 'auth' };
  const cohortKey = str_(p.cohort).toUpperCase();
  if (!/^[A-Z]{3}[0-9]{2}$/.test(cohortKey)) return { ok: false, reason: 'cohort' };
  const categories = values_(SHEET.cat)
    .filter(r => str_(r[0]))
    .map(r => ({ id: str_(r[0]), nameJa: str_(r[1]), nameId: str_(r[2]), order: num_(r[3]) }))
    .sort(byOrder_);
  // 公開OFFの教材も選べる（ただし「じゅんびちゅう」と、フォームのテストは除く）
  // lockable：いろどりのウェブ版（指定したときだけ生徒が受けられる）
  const materials = values_(SHEET.mat)
    .filter(r => str_(r[2]) && str_(r[5]) && str_(r[4]) !== 'soon' && str_(r[4]) !== 'form')
    .map(r => ({ categoryId: str_(r[1]), nameJa: str_(r[2]), nameId: str_(r[3]), type: str_(r[4]),
                 public: r[6] === true, order: num_(r[7]), group: str_(r[9]), lockable: !!irodoriFormId_(str_(r[5])) }));
  const names = assignedNames_(values_(SHEET.asg), cohortKey);
  return { ok: true, cohort: cohortKey, categories: categories, materials: materials, assigned: names, ver: assignVer_(names) };
}

function assignSave_(p) {
  const t = teacherFromKey_(p.k);
  if (!t) return { ok: false, reason: 'auth' };
  const cohortKey = str_(p.cohort).toUpperCase();
  if (!/^[A-Z]{3}[0-9]{2}$/.test(cohortKey)) return { ok: false, reason: 'cohort' };
  let names;
  try { names = JSON.parse(String(p.names || '[]')); } catch (e) { return { ok: false, reason: 'names' }; }
  if (!Array.isArray(names)) return { ok: false, reason: 'names' };
  names = names.map(str_).filter((n, i, a) => n && a.indexOf(n) === i);   // 空・重なりを消す
  if (names.length > ASSIGN_MAX) return { ok: false, reason: 'too_many' };
  const known = {};
  values_(SHEET.mat).forEach(r => { if (str_(r[2])) known[str_(r[2])] = true; });
  const unknown = names.filter(n => !known[n]);
  if (unknown.length) return { ok: false, reason: 'unknown', names: unknown };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_(SHEET.asg);
    const rows = values_(SHEET.asg);
    if (assignVer_(assignedNames_(rows, cohortKey)) !== str_(p.ver)) return { ok: false, reason: 'changed' };
    const width = Math.max(5, sh.getLastColumn());
    const mine = r => str_(r[0]).toUpperCase() === cohortKey;
    // 前からある行は、メモなどをそのまま使う
    const old = {};
    rows.filter(mine).forEach(r => { const n = str_(r[1]); if (n && !old[n]) old[n] = r; });
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy/MM/dd HH:mm');
    const fresh = names.map((n, i) => {
      const r = old[n] ? old[n].slice() : new Array(width).fill('');
      while (r.length < width) r.push('');
      r[0] = cohortKey; r[1] = n; r[2] = true; r[3] = i + 1;
      if (!old[n]) r[4] = '画面で追加：' + safeCell_(t.name) + ' ' + stamp;
      return r;
    });
    // その期生の行は、最初に出てきた場所にまとめて入れかえる（ほかの期生の行はそのまま）
    const out = [];
    let placed = false;
    rows.forEach(r => {
      if (!mine(r)) { const c = r.slice(); while (c.length < width) c.push(''); out.push(c); return; }
      if (!placed) { fresh.forEach(f => out.push(f)); placed = true; }
    });
    if (!placed) fresh.forEach(f => out.push(f));
    if (out.length) sh.getRange(2, 1, out.length, width).setValues(out);
    if (rows.length > out.length) sh.getRange(2 + out.length, 1, rows.length - out.length, width).clearContent();
    CacheService.getScriptCache().remove('portal_' + cohortKey);   // 生徒の画面にすぐ出るように
    console.log('指定テスト変更: ' + cohortKey + ' ' + t.email + ' ' + JSON.stringify(names));
    return { ok: true, ver: assignVer_(names) };
  } finally {
    lock.releaseLock();
  }
}

// Googleの証明（IDトークン）が本物か、Googleに問い合わせて確かめる。
// 正しければ { email（小文字）, name, hd（会社のWorkspaceのドメイン。個人Gmailは空） } を返す。だめなら null
function verifyGoogle_(token) {
  if (!TEACHER_CLIENT_ID || !token) return null;
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token),
                                { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return null;
  const t = JSON.parse(res.getContentText());
  const okIssuer = t.iss === 'accounts.google.com' || t.iss === 'https://accounts.google.com';
  const okTime = Number(t.exp) * 1000 > Date.now();
  if (t.aud !== TEACHER_CLIENT_ID || !okIssuer || !okTime || String(t.email_verified) !== 'true') return null;
  return { email: String(t.email || '').toLowerCase(), name: String(t.name || ''), hd: String(t.hd || '').toLowerCase() };
}

// 名簿にある期生の一覧（例 ["JKT16", "JKT15", "KLT16", ...]。新しい期が上）
function cohorts_() {
  const set = {};
  values_(SHEET.roster).forEach(r => { const id = str_(r[0]).toUpperCase(); if (ID_RE.test(id)) set[id.slice(0, 5)] = true; });
  return Object.keys(set).sort((a, b) => (b.slice(3) - a.slice(3)) || a.localeCompare(b));
}

// 生徒IDから名前と期生を返す。名簿シート（原本の4列だけを写したもの）を見る
function getStudent_(id) {
  if (!ID_RE.test(id)) return { found: false };
  const rows = values_(SHEET.roster);
  for (const r of rows) {
    if (str_(r[0]).toUpperCase() === id) {
      return {
        found: true,
        student: {
          id: id,
          name: str_(r[1]),
          cohort: String(parseInt(id.slice(3, 5), 10)),  // ID の4〜5文字目が期生
          cohortKey: id.slice(0, 5)                       // 例 JKT14
        }
      };
    }
  }
  return { found: false };
}

// 期生ごとのホーム表示データ
function getPortal_(cohortKey) {
  const guest = cohortKey === 'GUEST';   // ゲスト（IDがまだない人）：指定なし（いろどりは全部🔒）
  if (!guest && !/^[A-Z]{3}[0-9]{2}$/.test(cohortKey)) return { error: 'bad cohort' };
  const cache = CacheService.getScriptCache();
  const hit = cache.get('portal_' + cohortKey);
  if (hit) return JSON.parse(hit);

  const categories = values_(SHEET.cat)
    .filter(r => str_(r[0]))
    .map(r => ({ id: str_(r[0]), nameJa: str_(r[1]), nameId: str_(r[2]), order: num_(r[3]) }))
    .sort(byOrder_);

  const all = values_(SHEET.mat)
    .filter(r => str_(r[0]) && str_(r[5]))
    .map(r => ({
      id: str_(r[0]), categoryId: str_(r[1]), nameJa: str_(r[2]), nameId: str_(r[3]),
      type: str_(r[4]), url: str_(r[5]), public: r[6] === true, order: num_(r[7]),
      group: str_(r[9])   // J列「グループ」：カテゴリーの中のまとまり（例 いろどり入門）
    }));
  // フォームのテストはポータルから出さない（2026-11-27〜。フォームは先生がリンクを送って使う。
  // フォームの回答は今までどおり「IJFAテスト自動取り込み」がクラス管理に書く）
  const usable = all.filter(m => m.type !== 'form');

  // 指定テストは「教材の名前」で選ぶ（先生がプルダウンで選びやすいように）。公開OFFでも指定はできる
  const byName = {};
  usable.forEach(m => { byName[m.nameJa] = m; });
  const picked = guest ? [] : values_(SHEET.asg)
    .filter(r => str_(r[0]).toUpperCase() === cohortKey && r[2] === true)
    .map(r => ({ m: byName[str_(r[1])], order: num_(r[3]) }))
    .filter(x => x.m)
    .sort(byOrder_)
    .map(x => x.m);
  // みんなの日本語の課ごとの指定は、ホームの「先生からの指定」には出さない。
  // みんなの日本語のページで、その課だけ受けられるようにする（minna に 課の記号 L03・M01 を入れる）
  const MINNA_RE = /^minna-((?:L|M)\d{2})$/;
  const assigned = picked.filter(m => !MINNA_RE.test(m.id));
  const minna = picked.filter(m => MINNA_RE.test(m.id)).map(m => m.id.match(MINNA_RE)[1]);
  // いろどり（ウェブ版）は、その期に指定されているテストだけ受けられる。ほかは一覧に🔒（lock）で出す
  const irodori = picked.map(m => irodoriFormId_(m.url)).filter(Boolean);
  const materials = usable.filter(m => m.public).map(m => {
    const f = irodoriFormId_(m.url);
    return (f && irodori.indexOf(f) < 0) ? Object.assign({}, m, { lock: true }) : m;
  }).sort(byOrder_);

  // オンライン授業：指定されているテストID（a2-01 など）。ホームの「先生からの指定」にはそのまま出る（宿題なので）
  const online = picked.map(m => (m.id.match(ONLINE_RE) || [])[1]).filter(Boolean);
  const out = { categories, materials, assigned, minna, irodori, online };
  cache.put('portal_' + cohortKey, JSON.stringify(out), CACHE_SEC);
  return out;
}

// みんなの日本語のページ用：その生徒の期に指定されている課（名前や成績は返さない）
function minnaOpen_(id, cohortKey) {
  if (!id && /^[A-Z]{3}[0-9]{2}$/.test(cohortKey)) return { ok: true, open: getPortal_(cohortKey).minna || [] };
  const s = getStudent_(id);
  if (!s.found) return { ok: false };
  return { ok: true, open: getPortal_(s.student.cohortKey).minna || [] };
}

// =====================================================================
// 生徒のログイン（生徒ID＋パスワード）
// はじめのパスワードは原本の生年月日8けた（例 20070415）。変えた生徒は「生徒ログイン」シートに印（ハッシュ）がある。
// 生徒キー：ログインしたときに作る合鍵（10日）。キーそのものは生徒のスマホにだけ置き、
//           こちら（スクリプト プロパティ）には印だけ保存する
// =====================================================================
function studentLogin_(p) {
  const id = str_(p.id).toUpperCase();
  const pw = str_(p.pw);
  if (!ID_RE.test(id)) return { ok: false, reason: 'bad' };
  const cache = CacheService.getScriptCache();
  const failKey = 'slf_' + id;
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= LOGIN_MAX_FAIL) return { ok: false, reason: 'locked' };
  const s = getStudent_(id);
  // IDがない・パスワードがちがう、どちらも同じ答え（IDがあるかどうかを当てられないように）
  const ok = s.found && /^[0-9]{1,20}$/.test(pw) && passwordMatches_(id, pw);
  if (!ok) {
    cache.put(failKey, String(fails + 1), LOGIN_LOCK_SEC);
    return { ok: false, reason: fails + 1 >= LOGIN_MAX_FAIL ? 'locked' : 'bad' };
  }
  cache.remove(failKey);
  const login = loginRow_(id);
  const k = issueStudentKey_(id, login ? login.gen : 0);
  return { ok: true, student: s.student, key: k.key, until: k.until };
}

// 生徒キーがいまも使えるか（ポータルを開いたときに裏で確かめる）
function studentCheck_(p) {
  const r = studentFromKey_(p.k);
  return r ? { ok: true, student: r.student, until: r.until } : { ok: false, reason: 'auth' };
}

// パスワードを変える：いまのパスワードを確かめてから、新しい印を「生徒ログイン」シートに書く。
// 世代を1つ上げるので、ほかのスマホの生徒キーは使えなくなる。このスマホには新しいキーを返す
function studentPassword_(p) {
  const r = studentFromKey_(p.k);
  if (!r) return { ok: false, reason: 'auth' };
  const id = r.student.id;
  const pw = str_(p.pw);
  if (!PW_RE.test(pw)) return { ok: false, reason: 'format' };
  const cache = CacheService.getScriptCache();
  const failKey = 'slf_' + id;
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= LOGIN_MAX_FAIL) return { ok: false, reason: 'locked' };
  if (!passwordMatches_(id, str_(p.old))) {
    cache.put(failKey, String(fails + 1), LOGIN_LOCK_SEC);
    return { ok: false, reason: fails + 1 >= LOGIN_MAX_FAIL ? 'locked' : 'old' };
  }
  cache.remove(failKey);

  let gen;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(STUDENT_SHEET) || makeLoginSheet_();
    const row = loginRow_(id);
    gen = (row ? row.gen : 0) + 1;
    const salt = Utilities.getUuid().replace(/-/g, '');
    const rowNo = row ? row.rowNo : lastRow_(sh) + 1;
    sh.getRange(rowNo, 1, 1, 5).setValues([[id, pwHash_(salt, pw), salt, new Date(), gen]]);
  } finally {
    lock.releaseLock();
  }
  PropertiesService.getScriptProperties().deleteProperty('sk_' + keyHash_(p.k));
  const k = issueStudentKey_(id, gen);
  console.log('パスワード変更: ' + id);
  return { ok: true, key: k.key, until: k.until };
}

function studentLogout_(p) {
  if (/^[0-9a-f]{64}$/.test(String(p.k || ''))) PropertiesService.getScriptProperties().deleteProperty('sk_' + keyHash_(p.k));
  return { ok: true };
}

// =====================================================================
// いろどり課テスト（ウェブ版）
// 問題は「いろどりテスト 問題データ」（フォームから書き出したもの）。正解はページに出さず、ここで採点する
// 画面では聴解をいちばん最後に出す。課ごとのテストは【X05-01】、まとめテストは「1番」から音声をつなぐ
// =====================================================================
// URL「irodori.html?f=フォームID」からフォームIDを取り出す（いろどりのウェブ版でなければ空）
function irodoriFormId_(url) {
  const m = String(url || '').match(/irodori\.html\?f=([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : '';
}
// その期に、そのテストが指定されているか（指定は「指定テスト」シート。先生の画面で選ぶ）
function irodoriAssigned_(cohortKey, formId) {
  return (getPortal_(cohortKey).irodori || []).indexOf(formId) >= 0;
}
// 問題を見られるのは：その期に指定されている生徒、または先生（確認用に全部）
function irodoriTestApi_(p) {
  const formId = str_(p.f);
  const st = studentFromKey_(p.k);
  if (st) {
    if (!irodoriAssigned_(st.student.cohortKey, formId)) return { ok: false, reason: 'not_assigned' };
  } else if (!teacherFromKey_(p.k)) {
    return { ok: false, reason: 'auth' };
  }
  return irodoriTest_(formId);
}
// 教材リストに irodori.html?f=フォームID の行があるテストだけ使える（公開ON/OFFは問わない）
function irodoriAllowed_(formId) {
  if (!/^[A-Za-z0-9_-]{20,}$/.test(formId)) return false;
  return values_(SHEET.mat).some(r => str_(r[5]).indexOf('irodori.html?f=' + formId) >= 0);
}
// そのテストの行（順番どおり）。10分だけ覚えておく
function irodoriRows_(formId) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('iq_' + formId);
  if (hit) return JSON.parse(hit);
  const sh = SpreadsheetApp.openById(QDATA_ID).getSheetByName('問題');
  const rows = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 13).getValues()
    .filter(r => str_(r[1]) === formId)
    .map(r => r.map(v => v instanceof Date ? String(v) : v))
    .sort((a, b) => Number(a[2]) - Number(b[2]));
  try { cache.put('iq_' + formId, JSON.stringify(rows), 600); } catch (e) {}
  return rows;
}
// 行 → 画面用のテスト（sections）と、採点用の正解表（key）。分類ごとの満点はフォームと同じ数え方
function irodoriBuild_(rows) {
  const sections = [], key = {}, max = {};
  let cur = null;
  // まとめテスト（例 入門1-6課 テスト）の聴解は、問題文の「1番」から音声 KT01-06_L01 につなぐ（KT＝入門、SK＝初級1）
  const mt = str_(rows.length ? rows[0][0] : '').match(/^(入門|初級1)\s*(\d+)-(\d+)課 テスト$/);
  const two = n => ('0' + n).slice(-2);
  const matome = mt ? (mt[1] === '入門' ? 'KT' : 'SK') + two(mt[2]) + '-' + two(mt[3]) + '_L' : '';
  let lastAudio = '';
  rows.forEach(r => {
    const kind = str_(r[4]);
    if (kind.indexOf('other') === 0) return;   // 生徒ID・名前の欄は使わない
    if (kind === 'section') { cur = { name: str_(r[3]) || str_(r[5]), help: str_(r[6]), items: [] }; sections.push(cur); return; }
    if (!cur) { cur = { name: '', help: '', items: [] }; sections.push(cur); }
    let text = str_(r[5]), help = str_(r[6]), audio = '';
    const m = (text + ' ' + help).match(AUDIO_TAG_RE);
    if (m) { audio = m[1] + m[2] + '-' + m[3]; text = text.replace(AUDIO_TAG_RE, '').trim(); help = help.replace(AUDIO_TAG_RE, '').trim(); }
    else if (matome && str_(r[3]) === '聴解') {
      const b = text.match(/^(\d+)番/);
      if (b) audio = matome + two(b[1]);
    }
    if (audio && audio === lastAudio) audio = '';   // 同じ音声の2問目からはボタンを出さない
    else if (audio) lastAudio = audio;
    const item = { k: kind, n: Number(r[2]), text: text, help: help };
    if (audio) item.audio = audio;
    if (kind === 'image') item.img = str_(r[10]);
    if (kind === 'choice' || kind === 'checkbox') {
      let choices = [], correct = [];
      try { choices = JSON.parse(r[7] || '[]'); correct = JSON.parse(r[8] || '[]'); } catch (e) {}
      const pts = Number(r[9]) || 0, sec = str_(r[3]);
      item.choices = choices; item.multi = kind === 'checkbox'; item.pts = pts;
      if (sec && pts) {
        key[item.n] = { correct: correct, pts: pts, sec: sec };
        max[sec] = (max[sec] || 0) + pts;
      }
    }
    cur.items.push(item);
  });
  // 聴解はいちばん最後に出す（採点・成績には関係ない）
  const ordered = sections.filter(x => x.name.indexOf('聴解') < 0).concat(sections.filter(x => x.name.indexOf('聴解') >= 0));
  return { sections: ordered, key: key, max: max };
}
function irodoriTest_(formId) {
  if (!irodoriAllowed_(formId)) return { ok: false, reason: 'not_web' };
  const rows = irodoriRows_(formId);
  if (!rows.length) return { ok: false, reason: 'no_data' };
  const t = irodoriBuild_(rows);
  return { ok: true, formId: formId, title: str_(rows[0][0]), sections: t.sections, max: t.max,
           ver: assignVer_(rows.map(r => r.slice(2, 11))) };
}
function irodoriSubmit_(p) {
  const st = studentFromKey_(p.k);
  if (!st) return { ok: false, reason: 'auth' };
  const formId = str_(p.f), aid = str_(p.aid);
  if (!/^[0-9a-f-]{36}$/i.test(aid)) return { ok: false, reason: 'aid' };
  const cache = CacheService.getScriptCache();
  const again = cache.get('isub_' + aid);
  if (again) return JSON.parse(again);   // 同じ受験を2回送った（電波が悪くて送りなおした）→ 前の結果を返す
  if (!irodoriAllowed_(formId)) return { ok: false, reason: 'not_web' };
  if (!irodoriAssigned_(st.student.cohortKey, formId)) return { ok: false, reason: 'not_assigned' };   // 先生が指定をはずした
  const rows = irodoriRows_(formId);
  if (!rows.length) return { ok: false, reason: 'no_data' };
  const title = str_(rows[0][0]);
  const t = irodoriBuild_(rows);
  let ans = {};
  try { ans = JSON.parse(str_(p.ans) || '{}'); } catch (e) { return { ok: false, reason: 'ans' }; }

  // 採点（チェックボックスは、正解を全部えらび、まちがいをえらんでいないときだけ点）
  const score = {}, items = [];
  Object.keys(t.max).forEach(s => { score[s] = 0; });
  Object.keys(t.key).forEach(n => {
    const k = t.key[n];
    const given = (Array.isArray(ans[n]) ? ans[n] : []).map(String);
    const ok = given.length === k.correct.length && given.every(g => k.correct.indexOf(g) >= 0);
    if (ok) score[k.sec] += k.pts;
    items.push({ n: Number(n), ok: ok, correct: k.correct });
  });
  let total = 0, maxTotal = 0;
  const detail = Object.keys(t.max).map(s => { total += score[s]; maxTotal += t.max[s]; return s + ' ' + score[s] + '/' + t.max[s]; });
  const s = st.student;
  const receipt = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'MMdd-HHmm') + '-' + Utilities.getUuid().slice(0, 4).toUpperCase();

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let first = false, attempt = 1;
  try {
    // 1回目だけ「結果」シートへ（取り込みがクラス管理に書く）
    const res = SpreadsheetApp.openById(RESULT_DB_ID).getSheetByName('結果');
    const done = res.getLastRow() > 1 && res.getRange(2, 3, res.getLastRow() - 1, 2).getValues()
      .some(r => str_(r[0]) === title && str_(r[1]).toUpperCase() === s.id);
    first = !done;
    if (first) {
      res.appendRow([new Date(), 'WEB:' + formId, title, s.id, s.name, total, maxTotal, detail.join('、'),
                     JSON.stringify({ score: score, max: t.max }), 'WEB_' + Utilities.getUuid()]);
    }
    // 受験ログ（毎回）
    const ss = SpreadsheetApp.getActive();
    const log = ss.getSheetByName(ITEST_LOG) || ensure_(ss, ITEST_LOG,
      ['受験日時', '生徒ID', '期生', '名前', 'テスト名', 'フォームID', '問題の版', '合計', '満点', '内訳', '何回目', '成績/練習', 'かかった秒', '受付番号', '解答']);
    attempt = 1 + (log.getLastRow() > 1 ? log.getRange(2, 2, log.getLastRow() - 1, 5).getValues()
      .filter(r => str_(r[0]) === s.id && str_(r[4]) === formId).length : 0);
    log.appendRow([new Date(), s.id, s.cohortKey, s.name, title, formId, assignVer_(rows.map(r => r.slice(2, 11))),
                   total, maxTotal, detail.join('、'), attempt, first ? '成績' : '練習',
                   Math.max(0, Math.round(Number(p.sec) || 0)), receipt, JSON.stringify(ans).slice(0, 40000)]);
  } finally {
    lock.releaseLock();
  }
  const out = { ok: true, receipt: receipt, total: total, max: maxTotal, first: first, attempt: attempt,
                detail: Object.keys(t.max).map(x => ({ sec: x, score: score[x], max: t.max[x] })), items: items };
  try { cache.put('isub_' + aid, JSON.stringify(out), 21600); } catch (e) {}
  console.log('ウェブ版テスト: ' + s.id + ' ' + title + ' ' + total + '/' + maxTotal + (first ? '（成績）' : '（練習）'));
  return out;
}
// 動作確認用：入門5課の問題が読めるか（教材リストに行がないと not_web になる）
function testIrodori() {
  const r = irodoriTest_('1-opn4dX_tkp9xXuUrTNBNbaGrLAffj-tSIfiXRDpk-g');
  console.log(r.ok ? r.title + ' 満点 ' + JSON.stringify(r.max) : JSON.stringify(r));
}

// =====================================================================
// みんなの日本語テスト：採点と記録（2026-12-07〜）
// 正解・解説は「minna-key」シート（A テスト / B わく / C AB / D 正解 / E 分類 / F 解説ja / G 解説idn / H 版）。
// 公開の minna-Lxx.json は、選択肢をこのシートと同じ順番にまぜてあり、正解・解説は入っていない。
// =====================================================================
function minnaTestName_(t) {
  return /^L/.test(t) ? 'みんなの日本語 ' + Number(t.slice(1)) + '課 テスト' : MINNA_MATOME_NAME[t];
}
// そのテストの正解表 { ver, slots: [ [ {a, sec, ja, idn}（A）, …（B） ], … ] }。10分だけ覚えておく
function minnaKey_(t) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('mk_' + t);
  if (hit) return JSON.parse(hit);
  const sh = SpreadsheetApp.getActive().getSheetByName(MINNA_KEY_SHEET);
  if (!sh || sh.getLastRow() < 2) return null;
  const slots = [];
  let ver = '';
  sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().forEach(r => {
    if (str_(r[0]) !== t) return;
    const s = Number(r[1]), v = Number(r[2]);
    (slots[s] = slots[s] || [])[v] = { a: Number(r[3]), sec: str_(r[4]), ja: str_(r[5]), idn: str_(r[6]) };
    ver = str_(r[7]);
  });
  if (!slots.length) return null;
  const out = { ver: ver, slots: slots };
  try { cache.put('mk_' + t, JSON.stringify(out), 600); } catch (e) {}
  return out;
}
function minnaSubmit_(p) {
  const t = str_(p.t).toUpperCase();
  if (!/^(L(0[1-9]|[1-4][0-9]|50)|M0[1-8])$/.test(t)) return { ok: false, reason: 'test' };
  const st = studentFromKey_(p.k);
  const teacher = st ? null : teacherFromKey_(p.k);
  if (!st && !teacher) return { ok: false, reason: 'auth' };
  const aid = str_(p.aid);
  if (!/^[0-9a-f-]{36}$/i.test(aid)) return { ok: false, reason: 'aid' };
  const cache = CacheService.getScriptCache();
  const again = cache.get('msub_' + aid);
  if (again) return JSON.parse(again);   // 同じ受験を2回送った（電波が悪くて送りなおした）→ 前の結果を返す
  // 先生が指定している課だけ（いろどりと同じ。先生キーは確認用に全部）
  if (st && (getPortal_(st.student.cohortKey).minna || []).indexOf(t) < 0) return { ok: false, reason: 'not_assigned' };
  const key = minnaKey_(t);
  if (!key) return { ok: false, reason: 'no_data' };
  let given = [];
  try { given = JSON.parse(str_(p.items) || '[]'); } catch (e) { return { ok: false, reason: 'items' }; }
  if (!Array.isArray(given)) return { ok: false, reason: 'items' };

  // 採点：わくごとに1問。出ていない わく・おかしな答えは まちがい（満点は いつも わくの数）
  const score = {}, max = {}, seen = {}, items = [];
  key.slots.forEach(vs => { const sec = MINNA_SEC[vs[0].sec]; max[sec] = (max[sec] || 0) + 1; score[sec] = score[sec] || 0; });
  given.forEach(g => {
    const s = Number(g && g.s), v = Number(g && g.v), me = Number(g && g.me) || 0;
    if (!Number.isInteger(s) || !key.slots[s] || seen[s]) return;
    const k = key.slots[s][v];
    if (!k) return;
    const perm = Array.isArray(g.p) ? g.p.map(Number) : [];
    const n = 4;
    if (perm.length !== n || perm.slice().sort().join() !== '0,1,2,3') return;
    seen[s] = true;
    const ok = me >= 1 && me <= n && perm[me - 1] === k.a - 1;
    if (ok) score[MINNA_SEC[k.sec]]++;
    items.push({ s: s, v: v, ok: ok, a: k.a, ja: k.ja, idn: k.idn });
  });
  const order = ['ことば', '漢字', '文法', '読解'].filter(x => max[x]);
  const scoreO = {}, maxO = {};
  let total = 0, maxTotal = 0;
  order.forEach(x => { scoreO[x] = score[x]; maxO[x] = max[x]; total += score[x]; maxTotal += max[x]; });
  const detail = order.map(x => x + ' ' + score[x] + '/' + max[x]);
  const receipt = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'MMdd-HHmm') + '-' + Utilities.getUuid().slice(0, 4).toUpperCase();
  const title = minnaTestName_(t);

  let first = false, attempt = 0;
  if (st) {
    const s = st.student;
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      // 1回目だけ「結果」シートへ（取り込みがクラス管理に書く）
      const res = SpreadsheetApp.openById(RESULT_DB_ID).getSheetByName('結果');
      const done = res.getLastRow() > 1 && res.getRange(2, 3, res.getLastRow() - 1, 2).getValues()
        .some(r => str_(r[0]) === title && str_(r[1]).toUpperCase() === s.id);
      first = !done;
      if (first) {
        res.appendRow([new Date(), 'WEB:minna-' + t, title, s.id, s.name, total, maxTotal, detail.join('、'),
                       JSON.stringify({ score: scoreO, max: maxO }), 'WEB_' + Utilities.getUuid()]);
      }
      // 受験ログ（毎回）
      const ss = SpreadsheetApp.getActive();
      const log = ss.getSheetByName(ITEST_LOG) || ensure_(ss, ITEST_LOG,
        ['受験日時', '生徒ID', '期生', '名前', 'テスト名', 'フォームID', '問題の版', '合計', '満点', '内訳', '何回目', '成績/練習', 'かかった秒', '受付番号', '解答']);
      attempt = 1 + (log.getLastRow() > 1 ? log.getRange(2, 2, log.getLastRow() - 1, 5).getValues()
        .filter(r => str_(r[0]) === s.id && str_(r[4]) === 'minna-' + t).length : 0);
      log.appendRow([new Date(), s.id, s.cohortKey, s.name, title, 'minna-' + t, key.ver,
                     total, maxTotal, detail.join('、'), attempt, first ? '成績' : '練習',
                     Math.max(0, Math.round(Number(p.sec) || 0)), receipt,
                     JSON.stringify(given.map(g => [g.s, g.v, g.me])).slice(0, 40000)]);
    } finally {
      lock.releaseLock();
    }
    console.log('みんなの日本語: ' + s.id + ' ' + title + ' ' + total + '/' + maxTotal + (first ? '（成績）' : '（練習）'));
  }
  const out = { ok: true, receipt: receipt, total: total, max: maxTotal, first: first, attempt: attempt, teacher: !!teacher,
                detail: order.map(x => ({ sec: x, score: score[x], max: max[x] })), items: items };
  try { cache.put('msub_' + aid, JSON.stringify(out), 21600); } catch (e) {}
  return out;
}
// 動作確認用：正解シートが読めるか、テスト名・満点が合っているか（記録はしない）
function testMinna() {
  ['L05', 'M01', 'M04', 'M08'].forEach(t => {
    const k = minnaKey_(t);
    if (!k) { console.log(t + '：正解シートにありません'); return; }
    const max = {};
    k.slots.forEach(vs => { const sec = MINNA_SEC[vs[0].sec]; max[sec] = (max[sec] || 0) + 1; });
    console.log(minnaTestName_(t) + '　' + JSON.stringify(max) + '　版 ' + k.ver);
  });
}

// =====================================================================
// オンライン授業のテスト（2026-12-11〜）
// ・3コース（面接合格済み・面接対策・A2対策）×6回。教材リストの行は setupOnline が作る（教材ID online-a2-01 など、
//   カテゴリーID online、公開OFF）。先生が「指定テストを選ぶ」で指定すると、生徒のホームの「先生からの指定」に出る
// ・問題は「オンライン授業 問題」シートの D列から右に JSON（長いときは E・F…にわけて入れてよい。つなげて読む）。
//   正解・解説もここだけに置き、ページには正解をわたさない。書き方は Claude プロジェクトの claude/online-class-handoff.md
// ・成績：1回目だけ「オンライン授業 結果」シートに1行。受験ログには毎回1行（2回目からは練習）
// ・（2026-12-11 追加）問題データの limit（分）＝1回目だけの制限時間。「はじめる」を押した時間を GAS が覚えて（6時間）、
//   ページは時間になると自動で送信する。2回目からは時間制限なし・何回でもできる
// ・（2026-12-11 追加）goal（%）＝この正解率より下のとき、結果に「もう一度やりましょう」と出す
// ・（2026-12-11 追加）cimg＝絵の選択肢（画像URLの配列。choices と同じ数）
// =====================================================================
function onlineTid_(v) { const t = str_(v).toLowerCase(); return /^[a-z0-9]+-\d{2}$/.test(t) ? t : ''; }
// 教材リストの行（テストの名前は教材リストの名前を使う。指定テストの名前とそろえるため）
function onlineMeta_(tid) {
  const r = values_(SHEET.mat).find(x => str_(x[0]) === 'online-' + tid);
  return r ? { nameJa: str_(r[2]), nameId: str_(r[3]), group: str_(r[9]) } : null;
}
// 問題データ（正解つき）。10分だけ覚えておく。まだ入っていなければ null
function onlineData_(tid) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('od_' + tid);
  if (hit) return JSON.parse(hit);
  const sh = SpreadsheetApp.getActive().getSheetByName(ONLINE_DATA_SHEET);
  if (!sh || sh.getLastRow() < 2) return null;
  const width = Math.max(sh.getLastColumn(), 4);
  const row = sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues().find(r => str_(r[0]).toLowerCase() === tid);
  if (!row) return null;
  const raw = row.slice(3).map(v => v === null || v === undefined ? '' : String(v)).join('').trim();
  if (!raw) return null;
  let d;
  try { d = JSON.parse(raw); } catch (e) { console.error('オンライン授業 ' + tid + '：JSONが読めません ' + e.message); return { broken: true }; }
  const out = onlineNormalize_(d);
  try { cache.put('od_' + tid, JSON.stringify(out), 600); } catch (e) {}
  return out;
}
// JSON → { title, titleId, intro, introId, ver, sections:[{name,nameId,help,helpId,items:[…]}] }。選択肢のある問題に n（1から）をつける
function onlineNormalize_(d) {
  let n = 0;
  const sections = (Array.isArray(d.sections) ? d.sections : []).map(sec => ({
    name: str_(sec.name), nameId: str_(sec.nameId), help: str_(sec.help), helpId: str_(sec.helpId),
    items: (Array.isArray(sec.items) ? sec.items : []).map(it => {
      const o = { text: str_(it.text), textId: str_(it.textId), ctx: str_(it.ctx), img: str_(it.img), audio: str_(it.audio),
                  plays: Number(it.plays) > 0 ? Math.min(Number(it.plays), 9) : 2 };
      if (Array.isArray(it.choices) && it.choices.length >= 2) {
        o.n = ++n;
        o.choices = it.choices.map(str_);
        if (Array.isArray(it.cimg) && it.cimg.length === it.choices.length) o.cimg = it.cimg.map(str_);
        o.answer = Number(it.answer);
        o.exp = str_(it.exp); o.expId = str_(it.expId);
      }
      return o;
    })
  }));
  const limit = Number(d.limit) > 0 ? Math.min(Number(d.limit), 180) : 0;   // 分
  const goal = Number(d.goal) > 0 ? Math.min(Number(d.goal), 100) : 0;       // %
  return { title: str_(d.title), titleId: str_(d.titleId), intro: str_(d.intro), introId: str_(d.introId),
           credit: str_(d.credit), ver: str_(d.version), limit: limit, goal: goal, sections: sections };
}
// その生徒が、このテストをもう何回送ったか（受験ログで数える）
function onlineCount_(s, tid) {
  const log = SpreadsheetApp.getActive().getSheetByName(ITEST_LOG);
  if (!log || log.getLastRow() < 2) return 0;
  return log.getRange(2, 2, log.getLastRow() - 1, 5).getValues()
    .filter(r => str_(r[0]) === s.id && str_(r[4]) === 'online-' + tid).length;
}
// 1回目の「はじめる」を押した時間（6時間だけ覚える）
function onlineStartKey_(s, tid) { return 'ostart_' + s.id + '_' + tid; }
// 「はじめる」を押したとき（1回目で制限時間があるテストだけ、ページが送ってくる）。もう覚えていればその時間を返す
function onlineStart_(p) {
  const tid = onlineTid_(p.t);
  const meta = tid && onlineMeta_(tid);
  if (!meta) return { ok: false, reason: 'test' };
  const who = onlineWho_(p, tid);
  if (who.reason) return { ok: false, reason: who.reason };
  if (!who.st) return { ok: true, startedAt: Date.now(), now: Date.now() };   // 先生の確認用は覚えない
  const cache = CacheService.getScriptCache();
  const key = onlineStartKey_(who.st.student, tid);
  let at = Number(cache.get(key)) || 0;
  if (!at) { at = Date.now(); cache.put(key, String(at), 21600); }
  return { ok: true, startedAt: at, now: Date.now() };
}
// 見られるのは：その期に指定されている生徒、または先生（確認用に全部）
function onlineWho_(p, tid) {
  const st = studentFromKey_(p.k);
  if (st) return (getPortal_(st.student.cohortKey).online || []).indexOf(tid) >= 0 ? { st: st } : { reason: 'not_assigned' };
  return teacherFromKey_(p.k) ? { teacher: true } : { reason: 'auth' };
}
function onlineTestApi_(p) {
  const tid = onlineTid_(p.t);
  const meta = tid && onlineMeta_(tid);
  if (!meta) return { ok: false, reason: 'test' };
  const who = onlineWho_(p, tid);
  if (who.reason) return { ok: false, reason: who.reason };
  const d = onlineData_(tid);
  if (!d || d.broken) return { ok: false, reason: d ? 'broken' : 'not_ready', title: meta.nameJa };
  // 正解・解説をはずして返す
  const sections = d.sections.map(sec => Object.assign({}, sec, {
    items: sec.items.map(it => { const o = Object.assign({}, it); delete o.answer; delete o.exp; delete o.expId; return o; })
  }));
  // 1回目か（2回目からは時間制限なし）
  const done = who.st ? onlineCount_(who.st.student, tid) : 0;
  const first = !!who.st && done === 0;
  return { ok: true, tid: tid, title: meta.nameJa, titleId: meta.nameId, sub: d.title, subId: d.titleId,
           intro: d.intro, introId: d.introId, credit: d.credit, ver: d.ver, sections: sections,
           limit: d.limit || 0, goal: d.goal || 0, first: first, attempt: done + 1, timed: first && d.limit > 0 };
}
function onlineSubmit_(p) {
  const tid = onlineTid_(p.t);
  const meta = tid && onlineMeta_(tid);
  if (!meta) return { ok: false, reason: 'test' };
  const who = onlineWho_(p, tid);
  if (who.reason) return { ok: false, reason: who.reason };
  const aid = str_(p.aid);
  if (!/^[0-9a-f-]{36}$/i.test(aid)) return { ok: false, reason: 'aid' };
  const cache = CacheService.getScriptCache();
  const again = cache.get('osub_' + aid);
  if (again) return JSON.parse(again);   // 同じ受験を2回送った（電波が悪くて送りなおした）→ 前の結果を返す
  const d = onlineData_(tid);
  if (!d || d.broken) return { ok: false, reason: 'not_ready' };
  let ans = {};
  try { ans = JSON.parse(str_(p.ans) || '{}'); } catch (e) { return { ok: false, reason: 'ans' }; }

  // 採点：1問1点。分類（セクション名）ごとに数える
  const score = {}, max = {}, order = [], items = [];
  d.sections.forEach(sec => sec.items.forEach(it => {
    if (!it.n) return;
    const name = sec.name || '問題';
    if (order.indexOf(name) < 0) { order.push(name); score[name] = 0; max[name] = 0; }
    max[name]++;
    const me = Number(ans[it.n]) || 0;
    const ok = me >= 1 && me === it.answer;
    if (ok) score[name]++;
    items.push({ n: it.n, ok: ok, a: it.answer, exp: it.exp, expId: it.expId });
  }));
  let total = 0, maxTotal = 0;
  order.forEach(x => { total += score[x]; maxTotal += max[x]; });
  const detail = order.map(x => x + ' ' + score[x] + '/' + max[x]).join('、');
  const receipt = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'MMdd-HHmm') + '-' + Utilities.getUuid().slice(0, 4).toUpperCase();
  let sec = Math.max(0, Math.round(Number(p.sec) || 0));

  let first = false, attempt = 0, late = '';
  if (who.st) {
    const s = who.st.student;
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const ss = SpreadsheetApp.getActive();
      const log = ss.getSheetByName(ITEST_LOG) || ensure_(ss, ITEST_LOG,
        ['受験日時', '生徒ID', '期生', '名前', 'テスト名', 'フォームID', '問題の版', '合計', '満点', '内訳', '何回目', '成績/練習', 'かかった秒', '受付番号', '解答']);
      attempt = 1 + (log.getLastRow() > 1 ? log.getRange(2, 2, log.getLastRow() - 1, 5).getValues()
        .filter(r => str_(r[0]) === s.id && str_(r[4]) === 'online-' + tid).length : 0);
      first = attempt === 1;
      if (first && d.limit > 0) {
        // 制限時間のある1回目：かかった秒は「はじめる」を押した時間から GAS が数える。時間を1分以上こえて届いたら内訳に書く
        const at = Number(cache.get(onlineStartKey_(s, tid))) || 0;
        if (at) sec = Math.max(0, Math.round((Date.now() - at) / 1000));
        if (sec > d.limit * 60 + 60) late = '（制限時間 ' + d.limit + '分をこえて送信）';
        cache.remove(onlineStartKey_(s, tid));
      }
      if (first) {
        const course = ONLINE_COURSES.find(c => tid.indexOf(c.id + '-') === 0);
        const res = ss.getSheetByName(ONLINE_RESULT_SHEET) || ensure_(ss, ONLINE_RESULT_SHEET,
          ['受験日時', '生徒ID', '期生', '名前', 'コース', '回', 'テスト名', '合計', '満点', '正解率', '内訳', 'かかった秒', '受付番号']);
        res.appendRow([new Date(), s.id, s.cohortKey, s.name, course ? course.ja : '', Number(tid.slice(-2)), meta.nameJa,
                       total, maxTotal, maxTotal ? Math.round(total / maxTotal * 100) / 100 : 0, detail + late, sec, receipt]);
      }
      log.appendRow([new Date(), s.id, s.cohortKey, s.name, meta.nameJa, 'online-' + tid, d.ver,
                     total, maxTotal, detail + late, attempt, first ? '成績' : '練習', sec, receipt, JSON.stringify(ans).slice(0, 40000)]);
    } finally {
      lock.releaseLock();
    }
    console.log('オンライン授業: ' + s.id + ' ' + meta.nameJa + ' ' + total + '/' + maxTotal + (first ? '（成績）' : '（練習）'));
    // 1回目なら、オンライン授業名簿の「ポータル結果」と宿題の欄もすぐ入れる（失敗しても採点の結果は返す。1時間ごとにも入る）
    if (first) { try { rosterSync_(false); } catch (e) { console.error('オンライン授業名簿へ書けません: ' + e); } }
  }
  const out = { ok: true, receipt: receipt, total: total, max: maxTotal, first: first, attempt: attempt, teacher: !!who.teacher, goal: d.goal || 0,
                detail: order.map(x => ({ sec: x, score: score[x], max: max[x] })), items: items };
  try { cache.put('osub_' + aid, JSON.stringify(out), 21600); } catch (e) {}
  return out;
}

// 最初に1回だけ実行（何回実行しても同じ行は増えない）
// ・「オンライン授業 問題」シート（3コース×6回＝18行。D列に問題データを入れる）と「オンライン授業 結果」シートを作る
// ・教材リストに18行（カテゴリーID online、公開OFF）を足す → 先生の「指定テストを選ぶ」の「オンライン授業」に出る
function setupOnline() {
  const ss = SpreadsheetApp.getActive();
  const data = ensure_(ss, ONLINE_DATA_SHEET, ['テストID', 'コース', '回', '問題データ（JSON。長いときは右のセルにつづけて入れる）']);
  ensure_(ss, ONLINE_RESULT_SHEET, ['受験日時', '生徒ID', '期生', '名前', 'コース', '回', 'テスト名', '合計', '満点', '正解率', '内訳', 'かかった秒', '受付番号']);
  const have = new Set(data.getLastRow() > 1 ? data.getRange(2, 1, data.getLastRow() - 1, 1).getValues().map(r => str_(r[0]).toLowerCase()) : []);
  const known = new Set(values_(SHEET.mat).map(r => str_(r[0])));
  const addData = [], addMat = [];
  ONLINE_COURSES.forEach((c, ci) => {
    for (let no = 1; no <= ONLINE_TIMES; no++) {
      const tid = c.id + '-' + ('0' + no).slice(-2);
      if (!have.has(tid)) addData.push([tid, c.ja, no]);
      if (!known.has('online-' + tid)) {
        addMat.push(['online-' + tid, 'online', 'オンライン授業 ' + c.ja + ' 第' + no + '回', 'Kelas Online ' + c.idn.replace(/^Kelas /, '') + ' – Pertemuan ' + no,
                     'site', 'online.html?t=' + tid, false, (ci + 1) * 100 + no, '自動追加（オンライン授業）', c.ja + ' / ' + c.idn]);
      }
    }
  });
  if (addData.length) data.getRange(lastRow_(data) + 1, 1, addData.length, 3).setValues(addData);
  data.getRange('D:D').setWrap(false);
  if (addMat.length) { const sh = sheet_(SHEET.mat); sh.getRange(lastRow_(sh) + 1, 1, addMat.length, addMat[0].length).setValues(addMat); }
  CacheService.getScriptCache().remove('portal_GUEST');
  console.log('オンライン授業：問題シートに ' + addData.length + ' 行、教材リストに ' + addMat.length + ' 行を足しました');
}
// 動作確認用：入っている問題データが読めるか、問題の数・正解の番号がおかしくないかを見る（記録はしない）
function checkOnline() {
  const sh = SpreadsheetApp.getActive().getSheetByName(ONLINE_DATA_SHEET);
  if (!sh) { console.log('「' + ONLINE_DATA_SHEET + '」シートがありません。setupOnline を実行してください'); return; }
  const width = Math.max(sh.getLastColumn(), 4);
  sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), width).getValues().forEach(r => {
    const tid = onlineTid_(r[0]);
    // 指紋：入れたデータが作ったものと1文字もちがわないか確かめるための短い記号（MD5の最初の8文字）
    const raw = r.slice(3).map(v => v === null || v === undefined ? '' : String(v)).join('').trim();
    const fp = raw ? Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, raw, Utilities.Charset.UTF_8)
      .map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('').slice(0, 8) : '';
    if (!tid) return;
    CacheService.getScriptCache().remove('od_' + tid);
    const d = onlineData_(tid);
    if (!d) { console.log(tid + '：まだ入っていません'); return; }
    if (d.broken) { console.log(tid + '：❌ JSONが読めません（カッコ・カンマ・" を確かめてください）'); return; }
    const bad = [], secs = {};
    let q = 0;
    d.sections.forEach(s => s.items.forEach(it => {
      if (!it.n) return;
      q++; secs[s.name] = (secs[s.name] || 0) + 1;
      if (!(it.answer >= 1 && it.answer <= it.choices.length)) bad.push(it.n + '番（answer がおかしい）');
    }));
    d.sections.forEach(s => s.items.forEach(it => {
      if (it.n && it.cimg && it.cimg.some(u => !/^https:\/\//.test(u))) bad.push(it.n + '番（絵のURLがおかしい）');
    }));
    console.log(tid + '：' + q + '問 ' + JSON.stringify(secs) + '　版 ' + (d.ver || '（なし）')
      + (d.limit ? '　1回目 ' + d.limit + '分' : '　時間制限なし') + (d.goal ? '　目標 ' + d.goal + '%' : '')
      + '　指紋 ' + fp + (bad.length ? '　❌ ' + bad.join('、') : '　✓'));
  });
}

// =====================================================================
// オンライン授業名簿（出欠・宿題）2026-12-11〜
// ・書く先：スプレッドシート「12・13期 オンラインクラス名簿」（このスプレッドシートとは別）
//   「記録」シート：A クラス / F 生徒ID / H 状況 / I〜N 出席 第1〜6回 / O〜T 宿題 第1〜6回（3行目から生徒）
//   「集計」シート：授業日の表（「回数」の右が日付、クラスの行に「1回目」など）
//   「ポータル結果」シート：「オンライン授業 結果」から、そのクラスのコースの1回目の結果だけを写す（回はクラスの回）
// ・出席：先生がポータルの「オンライン授業名簿」で入れる。全員が全クラスを入れられる。入れた記録は「入力ログ」シートへ
// ・宿題：オンライン授業テスト第n回の1回目の受験から自動（期限＝次の授業の前日 23:59 ジャカルタ時間。
//   最後の回は授業の6日後 23:59）。期限内 ◎／期限をすぎてまだ ×／そのあと受けたら △／出席が － なら －。
//   自動で入れたセルにはメモ「自動：◎」がつく。先生が直したセル（メモが「手入力：…」やメモなし）は自動では変えない
// ・生徒が1回目を送信したとき＋1時間ごと（setupRoster で設定）に rosterSync を実行
// =====================================================================
const ROSTER_ID = '17wn3awkgKt2tZRocpy891G66O-GZgQryLxhxQ7Fo6pU';     // 12・13期 オンラインクラス名簿
const ROSTER_SHEET = '記録';
const ROSTER_PLAN_SHEET = '集計';
const ROSTER_TIMETABLE_SHEET = '時間割';
const ROSTER_RESULT_SHEET = 'ポータル結果';
const ROSTER_LOG_SHEET = '入力ログ';                                   // 先生が画面で入れた記録（なければ自動で作る）
const ROSTER_FIRST_ROW = 3;                                            // 記録シートの生徒は3行目から
const ROSTER_COL = { cls: 1, name: 5, id: 6, state: 8, att: 9, hw: 15 }; // 列の番号（A=1）
const ROSTER_TIMES = 6;                                                // 出席・宿題の欄は第1〜6回
const ROSTER_ATT = ['○', '遅', '連', '×', '－'];                       // 出席の記号（記録シートの入力規則と同じ）
const ROSTER_HW = ['◎', '△', '×', '－'];                               // 宿題の記号
const ROSTER_AUTO = '自動：';                                          // 自動で入れた宿題のセルのメモ（例「自動：◎」）
// クラスとポータルのコース。shift＝「テストの回 − クラスの回」（クラスの第1回にテスト第(1+shift)回）。
// null は「まだ決まっていない」：そのクラスはテスト結果・宿題を自動で入れない（先生の手入力はできる）
const ROSTER_CLASSES = [
  { name: '面接合格済みクラスA', course: 'pass', shift: 0 },
  { name: '面接合格済みクラスB', course: 'pass', shift: null },        // pass-01〜04 なら 0、pass-03〜06 なら 2 にする
  { name: '面接対策クラスA', course: 'mensetsu', shift: 0 },
  { name: '面接対策クラスB', course: 'mensetsu', shift: 0 },
  { name: '面接対策クラスC', course: 'mensetsu', shift: 0 },
  { name: 'JFT A2対策クラス', course: 'a2', shift: 0 }
];
const RESULT_HEAD = ['受験日時', '生徒ID', '期生', '名前', 'コース', '回', 'テスト名', '合計', '満点', '正解率', '内訳', 'かかった秒', '受付番号'];

function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }
function rosterClass_(name) { return ROSTER_CLASSES.find(c => c.name === name) || null; }
function rosterBook_() { return SpreadsheetApp.openById(ROSTER_ID); }
// 'yyyy-MM-dd'（ジャカルタの日付）→ その日の 0:00（ジャカルタ時間）
function wibDate_(ds) { return new Date(ds + 'T00:00:00+07:00'); }
function wibLabel_(ds) {
  if (!ds) return '';
  const d = new Date(ds + 'T12:00:00+07:00');
  return Utilities.formatDate(d, 'Asia/Jakarta', 'M/d') + '（' + '月火水木金土日'.charAt(Number(Utilities.formatDate(d, 'Asia/Jakarta', 'u')) - 1) + '）';
}

// 授業日の表（「集計」）と担当（「時間割」のクラス一覧）。10分覚えておく
// → { クラス名: { day, teacher, times, dates: ['2026-12-14', …] } }
function rosterPlan_(book) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('rost_plan');
  if (hit) return JSON.parse(hit);
  book = book || rosterBook_();
  const tz = book.getSpreadsheetTimeZone();
  const v = book.getSheetByName(ROSTER_PLAN_SHEET).getDataRange().getValues();
  const plan = {};
  // 「回数」と書いてあるセルの行が見出し。その右の日付が授業日
  let hr = -1, hc = -1;
  for (let r = 0; r < v.length && hr < 0; r++) for (let c = 0; c < v[r].length; c++) if (str_(v[r][c]) === '回数') { hr = r; hc = c; break; }
  if (hr < 0) throw new Error('「集計」シートに「回数」の見出しがありません');
  for (let r = hr + 1; r < v.length; r++) {
    const name = str_(v[r][0]);
    if (!rosterClass_(name)) continue;
    const dates = [];
    for (let c = hc + 1; c < v[r].length; c++) {
      // 「1回目」は数字 1 に「回目」の表示形式をつけたセル（文字の「1回目」でもよい）
      const x = v[r][c];
      const no = typeof x === 'number' ? x : Number((str_(x).match(/^(\d+)回目$/) || [])[1]);
      const d = v[hr][c];
      if (no >= 1 && no <= ROSTER_TIMES && no === Math.floor(no) && isDate_(d)) dates[no - 1] = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    }
    plan[name] = { day: '', teacher: '', times: Math.min(dates.length, ROSTER_TIMES), dates: dates.slice(0, ROSTER_TIMES).map(x => x || '') };
  }
  // 担当・曜日（時間割の「クラス一覧」の表。なくても動く）
  try {
    book.getSheetByName(ROSTER_TIMETABLE_SHEET).getDataRange().getValues().forEach(r => {
      const p = plan[str_(r[0])];
      if (p && str_(r[1]) && str_(r[2])) { p.day = str_(r[1]); p.teacher = str_(r[2]); }
    });
  } catch (e) {}
  try { cache.put('rost_plan', JSON.stringify(plan), 600); } catch (e) {}
  return plan;
}

// 第n回（1から）の宿題の期限。次の授業の前日 23:59（＝次の授業の日の 0:00）、最後の回は授業の7日後の 0:00
function rosterDeadline_(p, n) {
  const ds = p.dates[n - 1];
  if (!ds) return null;
  if (n < p.times && p.dates[n]) return wibDate_(p.dates[n]);
  return new Date(wibDate_(ds).getTime() + 7 * 86400000);
}

// 「記録」シートを読む → { sh, rows: [{ r(シートの行), cls, id, name, state, att[6], hw[6], hwNote[6] }] }
function rosterRead_(book) {
  const sh = book.getSheetByName(ROSTER_SHEET);
  const last = sh.getLastRow();
  const n = last - ROSTER_FIRST_ROW + 1;
  if (n < 1) return { sh: sh, rows: [] };
  const v = sh.getRange(ROSTER_FIRST_ROW, 1, n, ROSTER_COL.hw + ROSTER_TIMES - 1).getValues();
  const notes = sh.getRange(ROSTER_FIRST_ROW, ROSTER_COL.hw, n, ROSTER_TIMES).getNotes();
  const rows = [];
  v.forEach((x, i) => {
    const id = str_(x[ROSTER_COL.id - 1]).toUpperCase();
    if (!id) return;
    rows.push({ r: ROSTER_FIRST_ROW + i, cls: str_(x[ROSTER_COL.cls - 1]), id: id, name: str_(x[ROSTER_COL.name - 1]),
                state: str_(x[ROSTER_COL.state - 1]),
                att: x.slice(ROSTER_COL.att - 1, ROSTER_COL.att - 1 + ROSTER_TIMES).map(str_),
                hw: x.slice(ROSTER_COL.hw - 1, ROSTER_COL.hw - 1 + ROSTER_TIMES).map(str_),
                hwNote: notes[i].map(str_) });
  });
  return { sh: sh, rows: rows };
}
// 宿題のセルが自動で入れたもの（または空）か。先生が直したセルは false
function hwIsAuto_(val, note) { return val === '' || note === ROSTER_AUTO + val; }

// ---- 先生の「オンライン授業名簿」画面 ----
// POST action=troster k=先生キー [cls=クラス名]
//   cls なし → クラスの一覧。cls あり → そのクラスの生徒（名前・出席・宿題。テストの点は出さない）
function rosterView_(p) {
  const t = teacherFromKey_(p.k);
  if (!t) return { ok: false, reason: 'auth' };
  const book = rosterBook_();
  const plan = rosterPlan_(book);
  const data = rosterRead_(book);
  const classes = ROSTER_CLASSES.map(c => {
    const pl = plan[c.name] || { day: '', teacher: '', times: 0, dates: [] };
    return { name: c.name, day: pl.day, teacher: pl.teacher, times: pl.times,
             dates: pl.dates.map(wibLabel_), days: pl.dates, count: data.rows.filter(r => r.cls === c.name).length,
             autoHw: c.shift !== null };
  });
  const cls = str_(p.cls);
  if (!cls) return { ok: true, classes: classes };
  if (!rosterClass_(cls)) return { ok: false, reason: 'class' };
  const students = data.rows.filter(r => r.cls === cls).map(r => ({
    id: r.id, name: r.name, state: r.state, att: r.att, hw: r.hw,
    hwAuto: r.hw.map((v, i) => v !== '' && r.hwNote[i] === ROSTER_AUTO + v)
  }));
  return { ok: true, classes: classes, cls: cls, students: students };
}

// POST action=trsave k=先生キー cls=クラス名 changes=[{ id, k: 'att'|'hw', n: 1〜6, old: 読みこんだときの値, v: 新しい値 }]
//   読みこんだあとにシートが変わっていたセルは書かない（conflicts で返す）。宿題の v='' は「自動にもどす」
function rosterSave_(p) {
  const t = teacherFromKey_(p.k);
  if (!t) return { ok: false, reason: 'auth' };
  const cls = str_(p.cls);
  const cfg = rosterClass_(cls);
  if (!cfg) return { ok: false, reason: 'class' };
  let changes;
  try { changes = JSON.parse(str_(p.changes) || '[]'); } catch (e) { return { ok: false, reason: 'data' }; }
  if (!Array.isArray(changes) || changes.length > 300) return { ok: false, reason: 'data' };
  for (const c of changes) {
    const n = Number(c && c.n);
    const ok = c && (c.k === 'att' || c.k === 'hw') && n >= 1 && n <= ROSTER_TIMES &&
               (c.v === '' || (c.k === 'att' ? ROSTER_ATT : ROSTER_HW).indexOf(c.v) >= 0) && ID_RE.test(str_(c.id).toUpperCase());
    if (!ok) return { ok: false, reason: 'data' };
  }
  const stamp = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy/MM/dd HH:mm');
  const conflicts = [];
  let saved = 0, needSync = false;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const book = rosterBook_();
    const data = rosterRead_(book);
    const logs = [];
    changes.forEach(c => {
      const id = str_(c.id).toUpperCase(), n = Number(c.n);
      const row = data.rows.find(r => r.cls === cls && r.id === id);
      if (!row) { conflicts.push({ id: id, k: c.k, n: n, now: null }); return; }
      const now = (c.k === 'att' ? row.att : row.hw)[n - 1];
      if (now !== str_(c.old)) { conflicts.push({ id: id, k: c.k, n: n, now: now }); return; }
      if (now === c.v && c.k === 'att') return;
      const col = (c.k === 'att' ? ROSTER_COL.att : ROSTER_COL.hw) + n - 1;
      const cell = data.sh.getRange(row.r, col);
      cell.setValue(c.v);
      if (c.k === 'hw') {
        cell.setNote(c.v === '' ? '' : '手入力：' + t.name + ' ' + stamp);
        if (c.v === '') needSync = true;   // 自動にもどした → すぐ自動で入れなおす
      }
      logs.push([new Date(), t.name, t.email, cls, id, row.name, (c.k === 'att' ? '出席' : '宿題') + ' 第' + n + '回', now, c.v === '' ? '（自動にもどす）' : c.v]);
      saved++;
    });
    if (logs.length) {
      const log = book.getSheetByName(ROSTER_LOG_SHEET) || ensure_(book, ROSTER_LOG_SHEET,
        ['日時', '先生', 'メール', 'クラス', '生徒ID', '名前', '項目', '前', '後']);
      log.getRange(log.getLastRow() + 1, 1, logs.length, logs[0].length).setValues(logs.map(r => r.map(safeCell_)));
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  CacheService.getScriptCache().remove('rost_rows');
  if (needSync) { try { rosterSync_(false); } catch (e) { console.error(e); } }
  console.log('オンライン授業名簿: ' + t.email + ' ' + cls + ' ' + saved + 'セル' + (conflicts.length ? '（ぶつかり ' + conflicts.length + '）' : ''));
  const out = rosterView_({ k: p.k, cls: cls });
  out.saved = saved;
  out.conflicts = conflicts;
  return out;
}

// ---- 生徒のホームの「オンライン授業の出席」 ----
// POST action=sattend k=生徒キー → { ok, classes: [{ cls, items: [{ n, date, att, hw }] }] }（名簿にいなければ classes: []）
function studentAttend_(p) {
  const st = studentFromKey_(p.k);
  if (!st) return { ok: false, reason: 'auth' };
  const cache = CacheService.getScriptCache();
  let all = null;
  try { all = JSON.parse(cache.get('rost_rows') || 'null'); } catch (e) {}
  if (!all) {
    const book = rosterBook_();
    all = rosterRead_(book).rows.map(r => ({ cls: r.cls, id: r.id, att: r.att, hw: r.hw }));
    try { cache.put('rost_rows', JSON.stringify(all), 300); } catch (e) {}
  }
  const mine = all.filter(r => r.id === st.student.id && rosterClass_(r.cls));
  if (!mine.length) return { ok: true, classes: [] };
  const plan = rosterPlan_();
  return { ok: true, classes: mine.map(r => {
    const pl = plan[r.cls] || { times: ROSTER_TIMES, dates: [] };
    const items = [];
    for (let n = 1; n <= (pl.times || ROSTER_TIMES); n++) {
      if (r.att[n - 1] === '－' && (r.hw[n - 1] === '－' || r.hw[n - 1] === '')) continue;   // 対象外の回は出さない
      items.push({ n: n, date: wibLabel_(pl.dates[n - 1]), att: r.att[n - 1], hw: r.hw[n - 1] });
    }
    return { cls: r.cls, items: items };
  }) };
}

// ---- 自動：「ポータル結果」を写す＋宿題の ◎△× を入れる ----
// dry=true のときは数えるだけでシートは変えない
function rosterSync_(dry) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const book = rosterBook_();
    const plan = rosterPlan_(book);
    const data = rosterRead_(book);
    // 1回目の結果（このスプレッドシートの「オンライン授業 結果」）。生徒ID|コース|テストの回 → 行
    const resSh = SpreadsheetApp.getActive().getSheetByName(ONLINE_RESULT_SHEET);
    const first = {};
    if (resSh && resSh.getLastRow() > 1) {
      resSh.getRange(2, 1, resSh.getLastRow() - 1, RESULT_HEAD.length).getValues().forEach(r => {
        const course = ONLINE_COURSES.find(c => c.ja === str_(r[4]));
        const when = isDate_(r[0]) ? r[0] : null;
        if (!course || !when) return;
        const key = str_(r[1]).toUpperCase() + '|' + course.id + '|' + Number(r[5]);
        if (!first[key] || first[key][0] > when) first[key] = r;
      });
    }
    const now = new Date();
    const outRows = [];
    const hwSet = [];   // [シートの行, 列, 値, メモ]
    data.rows.forEach(row => {
      const cfg = rosterClass_(row.cls);
      const pl = plan[row.cls];
      if (!cfg || cfg.shift === null || !pl) return;
      for (let n = 1; n <= pl.times; n++) {
        const hit = first[row.id + '|' + cfg.course + '|' + (n + cfg.shift)];
        if (hit) { const c = hit.slice(); c[5] = n; outRows.push(c); }
        // 宿題
        const val = row.hw[n - 1], note = row.hwNote[n - 1];
        if (!hwIsAuto_(val, note)) continue;    // 先生が入れた・直したセルはそのまま
        let want = '';
        const dl = rosterDeadline_(pl, n);
        if (row.att[n - 1] === '－') want = '－';
        else if (hit) want = dl && hit[0] >= dl ? '△' : '◎';
        else if (dl && now >= dl) want = '×';
        if (want !== val || (want && note !== ROSTER_AUTO + want)) {
          hwSet.push([row.r, ROSTER_COL.hw + n - 1, want, want ? ROSTER_AUTO + want : '']);
        }
      }
    });
    outRows.sort((a, b) => a[0] - b[0]);
    // ポータル結果：中身がちがうときだけ書きなおす
    const out = book.getSheetByName(ROSTER_RESULT_SHEET) || (dry ? null : ensure_(book, ROSTER_RESULT_SHEET, RESULT_HEAD));
    const oldN = out ? Math.max(out.getLastRow() - 1, 0) : 0;
    const old = oldN ? out.getRange(2, 1, oldN, RESULT_HEAD.length).getValues() : [];
    const sameRes = JSON.stringify(old) === JSON.stringify(outRows);
    if (!dry) {
      if (!sameRes) {
        if (oldN) out.getRange(2, 1, oldN, RESULT_HEAD.length).clearContent();
        if (outRows.length) out.getRange(2, 1, outRows.length, RESULT_HEAD.length).setValues(outRows);
      }
      hwSet.forEach(x => { const c = data.sh.getRange(x[0], x[1]); c.setValue(x[2]); c.setNote(x[3]); });
      if (hwSet.length) CacheService.getScriptCache().remove('rost_rows');
    }
    const msg = 'オンライン授業名簿：ポータル結果 ' + outRows.length + '行' + (sameRes ? '（変更なし）' : '') + '、宿題 ' + hwSet.length + 'セル' + (dry ? '（ためし：書いていません）' : '');
    console.log(msg);
    return { results: outRows.length, hw: hwSet.length, sameRes: sameRes };
  } finally {
    lock.releaseLock();
  }
}
// 1時間ごとのトリガーから呼ばれる（手で実行してもよい）
function rosterSync() { rosterSync_(false); }

// 最初に1回だけ実行：1時間ごとの rosterSync を設定し、いまある結果を「ポータル結果」に写す
function setupRoster() {
  if (!ScriptApp.getProjectTriggers().some(tr => tr.getHandlerFunction() === 'rosterSync')) {
    ScriptApp.newTrigger('rosterSync').timeBased().everyHours(1).create();
    console.log('1時間ごとの rosterSync を設定しました');
  } else {
    console.log('1時間ごとの rosterSync はもう設定されています');
  }
  CacheService.getScriptCache().removeAll(['rost_plan', 'rost_rows']);
  rosterSync_(false);
}

// 動作確認用（シートは変えない）：クラス・授業日・宿題の期限・人数と、自動で入れる予定の数を出す
function testRoster() {
  CacheService.getScriptCache().removeAll(['rost_plan', 'rost_rows']);
  const book = rosterBook_();
  const plan = rosterPlan_(book);
  const rows = rosterRead_(book).rows;
  ROSTER_CLASSES.forEach(c => {
    const p = plan[c.name];
    if (!p) { console.log('❌ ' + c.name + '：「集計」シートにありません'); return; }
    const dl = [];
    for (let n = 1; n <= p.times; n++) {
      const d = rosterDeadline_(p, n);
      dl.push('第' + n + '回 ' + wibLabel_(p.dates[n - 1]) + '→期限 ' + (d ? Utilities.formatDate(new Date(d.getTime() - 60000), 'Asia/Jakarta', 'M/d HH:mm') : '？'));
    }
    console.log(c.name + '（' + p.day + '・' + p.teacher + '）' + rows.filter(r => r.cls === c.name).length + '人　' +
                (c.shift === null ? '※テスト・宿題の自動はまだ（どのテストか未定）' : 'テスト ' + c.course + '-' + ('0' + (1 + c.shift)).slice(-2) + '〜') + '\n  ' + dl.join('\n  '));
  });
  const other = rows.filter(r => !rosterClass_(r.cls));
  if (other.length) console.log('⚠ クラス名が6クラスのどれでもない行：' + other.map(r => r.r + '行目 ' + r.cls).join('、'));
  rosterSync_(true);
}

// ---- 先生の「宿題の結果」（オンライン授業名簿の「結果」タブ）2026-12-15〜 ----
// POST action=treview k=先生キー cls=クラス名 n=クラスの第何回
//   → そのクラスの生徒の「1回目」の解答と、問題（問題文・選択肢・正解・解説）。先生だけ。シートは変えない
//   返り値 { ok, tid, title, sub, ver, deadline, credit, ctxs: [文章], questions: [{ n, sec, text, ci, img, audio, choices, cimg, answer, exp }],
//            students: [{ id, name, state, att, done, late, at, total, max, old, me: [選んだ番号（データの並び。0＝答えなし）] }] }
//   ・何回目かは受験ログの「何回目」で決める（いちばん小さい行＝1回目）
//   ・問題を直したあと（版がちがう）の受験は、番号が今の問題と合わないので old: true にして me を返さない
function reviewView_(p) {
  const t = teacherFromKey_(p.k);
  if (!t) return { ok: false, reason: 'auth' };
  const cls = str_(p.cls);
  const cfg = rosterClass_(cls);
  if (!cfg) return { ok: false, reason: 'class' };
  const n = Number(p.n);
  if (!(n >= 1 && n <= ROSTER_TIMES && n === Math.floor(n))) return { ok: false, reason: 'data' };
  if (cfg.shift === null) return { ok: false, reason: 'undecided' };   // どのテストを受けるか、まだ決まっていない
  const tno = n + cfg.shift;
  if (tno > ONLINE_TIMES) return { ok: false, reason: 'notest' };
  const tid = cfg.course + '-' + ('0' + tno).slice(-2);
  const meta = onlineMeta_(tid);
  const d = onlineData_(tid);
  if (!meta || !d || d.broken) return { ok: false, reason: 'not_ready', tid: tid };

  // 問題（読解の文章は ctxs にまとめて、問題には番号 ci だけつける）
  const ctxs = [], questions = [];
  d.sections.forEach(sec => {
    let ci = -1;   // 文章だけの item のあとの問題に、その文章をつける（セクションが変わったら消す）
    sec.items.forEach(it => {
      if (!it.n) {
        if (it.ctx) { ctxs.push(it.ctx); ci = ctxs.length - 1; }
        return;
      }
      let qi = ci;
      if (it.ctx) { ctxs.push(it.ctx); qi = ctxs.length - 1; }
      questions.push({ n: it.n, sec: sec.name || '問題', text: it.text, ci: qi, img: it.img, audio: it.audio,
                       choices: it.choices, cimg: it.cimg || null, answer: it.answer, exp: it.exp });
    });
  });

  // 名簿（このクラスの生徒）と宿題の期限
  const book = rosterBook_();
  const pl = rosterPlan_(book)[cls];
  const dl = pl ? rosterDeadline_(pl, n) : null;
  const members = rosterRead_(book).rows.filter(r => r.cls === cls);
  const ids = {};
  members.forEach(r => { ids[r.id] = true; });

  // 受験ログ：このテストの、生徒ごとの1回目の行
  // 列：0 受験日時 / 1 生徒ID / 5 フォームID / 6 問題の版 / 7 合計 / 8 満点 / 10 何回目 / 14 解答
  const first = {};
  const log = SpreadsheetApp.getActive().getSheetByName(ITEST_LOG);
  if (log && log.getLastRow() > 1) {
    log.getRange(2, 1, log.getLastRow() - 1, 15).getValues().forEach(r => {
      if (str_(r[5]) !== 'online-' + tid) return;
      const id = str_(r[1]).toUpperCase();
      if (!ids[id]) return;
      const no = Number(r[10]) || 999;
      const when = isDate_(r[0]) ? r[0].getTime() : 0;
      const prev = first[id];
      if (!prev || no < prev.no || (no === prev.no && when < prev.when)) first[id] = { no: no, when: when, r: r };
    });
  }

  const students = members.map(m => {
    const s = { id: m.id, name: m.name, state: m.state, att: m.att[n - 1] || '', done: false };
    const f = first[m.id];
    if (!f) return s;
    const r = f.r;
    s.done = true;
    s.total = Number(r[7]) || 0;
    s.max = Number(r[8]) || 0;
    s.at = f.when ? Utilities.formatDate(new Date(f.when), 'Asia/Jakarta', 'M/d HH:mm') : '';
    s.late = !!(dl && f.when && f.when >= dl.getTime());
    s.old = str_(r[6]) !== d.ver;
    if (!s.old) {
      let ans = {};
      try { ans = JSON.parse(str_(r[14]) || '{}') || {}; } catch (e) {}
      s.me = questions.map(q => { const v = Number(ans[q.n]) || 0; return v >= 1 && v <= q.choices.length ? v : 0; });
    }
    return s;
  });
  console.log('宿題の結果: ' + t.email + ' ' + cls + ' 第' + n + '回（' + tid + '） 提出 ' + students.filter(s => s.done).length + '/' + students.length);
  return { ok: true, cls: cls, n: n, tid: tid, title: meta.nameJa, sub: d.title, ver: d.ver, credit: d.credit,
           deadline: dl ? Utilities.formatDate(new Date(dl.getTime() - 60000), 'Asia/Jakarta', 'M/d HH:mm') : '',
           ctxs: ctxs, questions: questions, students: students };
}
// 動作確認用（シートは変えない）：各クラスの第1回の「結果」タブに出る数を出す。先生キーなしで中を呼ぶ
function testReview() {
  const save = teacherFromKey_;
  teacherFromKey_ = function () { return { name: 'テスト', email: 'test' }; };
  try {
    ROSTER_CLASSES.forEach(c => {
      const r = reviewView_({ k: 'x', cls: c.name, n: 1 });
      if (!r.ok) { console.log(c.name + ' 第1回：' + r.reason + (r.tid ? '（' + r.tid + '）' : '')); return; }
      const done = r.students.filter(s => s.done);
      console.log(c.name + ' 第1回（' + r.tid + '）：問題 ' + r.questions.length + '問・提出 ' + done.length + '/' + r.students.length +
                  '人（期限後 ' + done.filter(s => s.late).length + '・古い版 ' + done.filter(s => s.old).length + '）　期限 ' + r.deadline);
    });
  } finally {
    teacherFromKey_ = save;
  }
}

// =====================================================================
// JFT-Basic 練習テスト：結果の記録（2026-12-07〜）
// JFTのページが採点した結果を、受験ログに1行足すだけ（結果シート・クラス管理には書かない）。
// r = { mode: exam/mini, set: A/B/R, ver, sec, est(目安の点), per:[{k,ok,n}], items:[[問題ID, 1/0/-1], …] }
// =====================================================================
const JFT_SEC = { moji: '文字と語彙', kai: '会話と表現', cho: '聴解', dok: '読解' };
function jftSubmit_(p) {
  const st = studentFromKey_(p.k);
  const teacher = st ? null : teacherFromKey_(p.k);
  if (!st && !teacher) return { ok: false, reason: 'auth' };
  const aid = str_(p.aid);
  if (!/^[0-9a-f-]{36}$/i.test(aid)) return { ok: false, reason: 'aid' };
  if (teacher) return { ok: true, teacher: true, attempt: 0, receipt: '' };   // 先生の確認は記録しない
  const cache = CacheService.getScriptCache();
  const again = cache.get('jsub_' + aid);
  if (again) return JSON.parse(again);   // 同じ受験を2回送った → 前の答えを返す
  let r;
  try { r = JSON.parse(str_(p.r) || '{}'); } catch (e) { return { ok: false, reason: 'data' }; }
  const mode = str_(r.mode), set = str_(r.set);
  if (['exam', 'mini'].indexOf(mode) < 0 || (mode === 'exam' && ['A', 'B', 'R'].indexOf(set) < 0)) return { ok: false, reason: 'data' };
  if (!Array.isArray(r.per) || !r.per.length || !Array.isArray(r.items)) return { ok: false, reason: 'data' };
  let total = 0, max = 0;
  const detail = [];
  for (const x of r.per) {
    const ok = Math.round(Number(x && x.ok)), n = Math.round(Number(x && x.n));
    if (!JFT_SEC[x && x.k] || !(n >= 1 && n <= 200) || !(ok >= 0 && ok <= n)) return { ok: false, reason: 'data' };
    total += ok; max += n; detail.push(JFT_SEC[x.k] + ' ' + ok + '/' + n);
  }
  const est = Number(r.est);
  if (mode === 'exam' && est >= 10 && est <= 250) detail.push('目安 ' + Math.round(est) + '点');
  const testId = 'jft-' + mode + (mode === 'exam' ? '-' + set : '');
  const title = 'JFT-Basic 練習 ' + (mode === 'exam' ? '模擬試験 ' + set + 'セット' : 'ミニ試験');
  const answers = r.items.map(a => (Array.isArray(a) ? a : []).map(x => [str_(x && x[0]).slice(0, 30), Number(x && x[1])]));
  const s = st.student;
  const receipt = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'MMdd-HHmm') + '-' + Utilities.getUuid().slice(0, 4).toUpperCase();

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let attempt = 1;
  try {
    const ss = SpreadsheetApp.getActive();
    const log = ss.getSheetByName(ITEST_LOG) || ensure_(ss, ITEST_LOG,
      ['受験日時', '生徒ID', '期生', '名前', 'テスト名', 'フォームID', '問題の版', '合計', '満点', '内訳', '何回目', '成績/練習', 'かかった秒', '受付番号', '解答']);
    attempt = 1 + (log.getLastRow() > 1 ? log.getRange(2, 2, log.getLastRow() - 1, 5).getValues()
      .filter(x => str_(x[0]) === s.id && str_(x[4]) === testId).length : 0);
    log.appendRow([new Date(), s.id, s.cohortKey, s.name, title, testId, str_(r.ver).slice(0, 40),
                   total, max, detail.join('、'), attempt, attempt === 1 ? '1回目' : '練習',
                   Math.max(0, Math.round(Number(r.sec) || 0)), receipt, JSON.stringify(answers).slice(0, 40000)]);
  } finally {
    lock.releaseLock();
  }
  const out = { ok: true, receipt: receipt, attempt: attempt, total: total, max: max };
  try { cache.put('jsub_' + aid, JSON.stringify(out), 21600); } catch (e) {}
  console.log('JFT練習: ' + s.id + ' ' + title + ' ' + total + '/' + max + '（' + attempt + '回目）');
  return out;
}

// ---- 先生の「パスワードを生年月日に戻す」 ----
// 生徒IDから、確認画面に出す名前・期生と、いまの状態（パスワードを変えているか・ロック中か）を返す
function teacherPwLook_(p) {
  const t = teacherFromKey_(p.k);
  if (!t) return { ok: false, reason: 'auth' };
  const id = str_(p.id).toUpperCase();
  const s = getStudent_(id);
  if (!s.found) return { ok: false, reason: 'notfound' };
  const row = loginRow_(id);
  const locked = Number(CacheService.getScriptCache().get('slf_' + id) || 0) >= LOGIN_MAX_FAIL;
  return { ok: true, student: s.student, changed: !!(row && row.hash), locked: locked, birth: !!births_()[id] };
}
// パスワードを生年月日にもどす：印・ソルトを消し、世代を1つ上げ（ほかのスマホもログアウト）、ロックを解除して、メモに記録する
function teacherPwReset_(p) {
  const t = teacherFromKey_(p.k);
  if (!t) return { ok: false, reason: 'auth' };
  const id = str_(p.id).toUpperCase();
  const s = getStudent_(id);
  if (!s.found) return { ok: false, reason: 'notfound' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(STUDENT_SHEET) || makeLoginSheet_();
    const row = loginRow_(id);
    const gen = (row ? row.gen : 0) + 1;
    const rowNo = row ? row.rowNo : lastRow_(sh) + 1;
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy/MM/dd HH:mm');
    sh.getRange(rowNo, 1, 1, 6).setValues([[id, '', '', new Date(), gen, safeCell_('リセット：' + t.name + ' ' + stamp)]]);
  } finally {
    lock.releaseLock();
  }
  CacheService.getScriptCache().remove('slf_' + id);   // ロック解除
  console.log('パスワードリセット: ' + id + ' ' + t.email);
  return { ok: true, student: s.student, birth: !!births_()[id] };
}

// パスワードが合っているか。シートに印があればそれと、なければ原本の生年月日8けたと比べる
function passwordMatches_(id, pw) {
  const row = loginRow_(id);
  if (row && row.hash && row.salt) return pwHash_(row.salt, pw) === row.hash;
  const b = births_()[id];
  return !!b && b === pw;
}

// 「生徒ログイン」シートのその生徒の行 { rowNo, hash, salt, gen }。なければ null
function loginRow_(id) {
  if (!SpreadsheetApp.getActive().getSheetByName(STUDENT_SHEET)) return null;
  const rows = values_(STUDENT_SHEET);
  for (let i = 0; i < rows.length; i++) {
    if (str_(rows[i][0]).toUpperCase() === id) {
      return { rowNo: i + 2, hash: str_(rows[i][1]), salt: str_(rows[i][2]), gen: Number(rows[i][4]) || 0 };
    }
  }
  return null;
}

// 印（ハッシュ）：ソルト＋パスワードを何回もまぜる。シートを見ても元のパスワードはわからない
function pwHash_(salt, pw) {
  let h = salt + ':' + pw;
  for (let i = 0; i < PW_ROUNDS; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h));
  }
  return h;
}

// 原本の生年月日を { 生徒ID: '20070415' } にする（10分だけ覚えておく。ポータルには出さない）
function births_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('births');
  if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.openById(DB_ID);
  const tz = ss.getSpreadsheetTimeZone();   // 原本の時間帯で日付を読む（1日ずれないように）
  const map = {};
  ss.getRange(DB_BIRTH_RANGE).getValues().forEach(r => {
    const id = str_(r[0]).toUpperCase();
    if (!ID_RE.test(id)) return;
    const b = toBirth8_(r[1], tz);
    if (b) map[id] = b;
  });
  cache.put('births', JSON.stringify(map), 600);
  return map;
}

// 生年月日のセル → '20070415'。日付でも文字（2007/04/15・15/04/2007・04/15/2007）でも読む。読めなければ ''
function toBirth8_(v, tz) {
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return '';
    const f = Utilities.formatDate(v, tz, 'yyyy-M-d').split('-');
    return ymd_(f[0], f[1], f[2]);
  }
  const s = str_(v);
  let m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (m) return ymd_(m[1], m[2], m[3]);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    // インドネシアの書き方（日/月/年）がふつう。2つめが13以上なら 月/日/年 と考える
    return Number(m[2]) > 12 ? ymd_(m[3], m[1], m[2]) : ymd_(m[3], m[2], m[1]);
  }
  if (/^\d{8}$/.test(s)) return ymd_(s.slice(0, 4), s.slice(4, 6), s.slice(6, 8));
  return '';
}
function ymd_(y, mo, d) {
  y = Number(y); mo = Number(mo); d = Number(d);
  if (y < 1950 || y > 2030 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';   // 3005年のような入力ミスは使わない
  return String(y) + ('0' + mo).slice(-2) + ('0' + d).slice(-2);
}

// ---- 生徒キー（合鍵） ----
function issueStudentKey_(id, gen) {
  const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const until = Date.now() + STUDENT_KEY_DAYS * 86400000;
  PropertiesService.getScriptProperties()
    .setProperty('sk_' + keyHash_(key), JSON.stringify({ id: id, gen: gen, until: until }));
  return { key: key, until: until };
}
// キーから生徒を確かめる。OKなら { student, until }、だめなら null
// （期限切れ・パスワードが変わって世代がちがう・名簿にいない、のどれかなら使えない）
function studentFromKey_(key) {
  if (!/^[0-9a-f]{64}$/.test(String(key || ''))) return null;
  const props = PropertiesService.getScriptProperties();
  const pk = 'sk_' + keyHash_(key);
  const raw = props.getProperty(pk);
  if (!raw) return null;
  const s = JSON.parse(raw);
  if (s.until < Date.now()) { props.deleteProperty(pk); return null; }
  const login = loginRow_(s.id);
  if ((login ? login.gen : 0) !== s.gen) { props.deleteProperty(pk); return null; }
  const st = getStudent_(s.id);
  return st.found ? { student: st.student, until: s.until } : null;
}
// 期限切れの生徒キーをそうじする（毎朝の syncForms で実行）
function cleanStudentKeys_() {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  Object.keys(all).filter(k => k.indexOf('sk_') === 0).forEach(k => {
    try { if (JSON.parse(all[k]).until < Date.now()) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
}

// 「生徒ログイン」シートを作る
function makeLoginSheet_() {
  const ss = SpreadsheetApp.getActive();
  const sh = ensure_(ss, STUDENT_SHEET, ['生徒ID', 'パスワードの印', 'ソルト', '変更日時', '世代', 'メモ']);
  sh.getRange('D2:D3000').setNumberFormat('yyyy/MM/dd HH:mm');
  sh.setColumnWidth(2, 200); sh.setColumnWidth(3, 120); sh.setColumnWidth(4, 130); sh.setColumnWidth(6, 260);
  sh.protect().setDescription('生徒のパスワード（印だけ）。忘れた生徒は B列・C列を消すと生年月日にもどる').setWarningOnly(true);
  return sh;
}

// 生徒のパスワードの準備：1回だけ実行。
// 「生徒ログイン」シートを作り、原本の生年月日が読めるか確かめて、読めない生徒を実行ログに出す
// （実行すると、原本を読むための許可を聞かれるので「許可」する）
function setupStudentLogin() {
  if (!SpreadsheetApp.getActive().getSheetByName(STUDENT_SHEET)) makeLoginSheet_();
  CacheService.getScriptCache().remove('births');
  const births = births_();
  const ids = values_(SHEET.roster).map(r => str_(r[0]).toUpperCase()).filter(id => ID_RE.test(id));
  const missing = ids.filter(id => !births[id]);
  console.log('生年月日で入れる生徒：' + (ids.length - missing.length) + '人 / 名簿 ' + ids.length + '人');
  console.log('生年月日が読めない生徒（原本の直しが必要）：' + (missing.length ? missing.join(', ') : 'なし'));
}

// 動作確認用：生徒IDを1つ入れて実行すると、そのIDでログインできるかが実行ログに出る（生年月日は出さない）
function testStudentLogin() {
  const id = 'JKT14001';
  console.log(id + '：生年月日 ' + (births_()[id] ? 'あり' : 'なし') + '／パスワード変更 ' + (loginRow_(id) && loginRow_(id).hash ? 'あり' : 'なし'));
}

// =====================================================================
// 意見・報告（ホームの「ご意見をお聞かせください」）
// 「報告・要望」シートに1行足す。状況（未対応／確認中／対応済み／見送り）は先生がシートで変える
// =====================================================================
const FEEDBACK_HEADERS = ['受付日時', '種類', '内容', 'いつも起きる？', '状況', '担当', 'メモ',
                          '名前', '生徒ID・メール', '区分', '端末', '画面サイズ', '送った画面', 'ブラウザ情報'];
const FEEDBACK_KINDS = { error: 'エラー・こまったこと', idea: 'こんな機能がほしい', other: 'その他' };
const FEEDBACK_FREQ = { always: 'いつも', sometimes: 'ときどき', once: '1回だけ' };

function saveFeedback_(p) {
  const kind = FEEDBACK_KINDS[str_(p.kind)];
  const text = str_(p.text).slice(0, FEEDBACK_MAX);
  if (!kind) return { ok: false, reason: 'kind' };
  if (text.length < 2) return { ok: false, reason: 'text' };

  // だれから？ 生徒は名簿で確かめて、名前は名簿のものを使う（ポータルから来た名前は使わない）
  const role = str_(p.role);
  let name = '', who = '', group = '';
  if (role === 'student') {
    const s = getStudent_(str_(p.id).toUpperCase());
    if (!s.found) return { ok: false, reason: 'id' };
    name = s.student.name; who = s.student.id; group = s.student.cohortKey;
  } else if (role === 'teacher') {
    name = str_(p.name).slice(0, 60); who = str_(p.email).slice(0, 100); group = '先生';
  } else {
    name = 'ゲスト'; group = 'ゲスト';
  }

  // 送りすぎよけ（1時間あたり）
  const cache = CacheService.getScriptCache();
  const key = 'fb_' + (who || 'guest');
  const count = Number(cache.get(key) || 0);
  if (count >= (who ? FEEDBACK_LIMIT : FEEDBACK_LIMIT * 3)) return { ok: false, reason: 'limit' };
  cache.put(key, String(count + 1), 3600);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = feedbackSheet_();
    const row = [new Date(), kind, text, FEEDBACK_FREQ[str_(p.freq)] || '', '未対応', '', '',
                 name, who, group, str_(p.device).slice(0, 30), str_(p.screen).slice(0, 20),
                 str_(p.view).slice(0, 30), str_(p.ua).slice(0, 300)];
    sh.getRange(lastRow_(sh) + 1, 1, 1, row.length).setValues([row.map(safeCell_)]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

// 「報告・要望」シート。なければ作る（見出し・状況のプルダウン・列の幅）
function feedbackSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FEEDBACK_SHEET);
  if (sh) return sh;
  sh = ensure_(ss, FEEDBACK_SHEET, FEEDBACK_HEADERS);
  sh.getRange('A2:A2000').setNumberFormat('yyyy/MM/dd HH:mm');
  sh.getRange('E2:E2000').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['未対応', '確認中', '対応済み', '見送り'], true).build());
  sh.getRange('C2:C2000').setWrap(true);
  sh.setColumnWidth(1, 130); sh.setColumnWidth(2, 150); sh.setColumnWidth(3, 360);
  sh.setColumnWidth(5, 90); sh.setColumnWidth(14, 200);
  return sh;
}

// = + - @ で始まる文字は、シートで計算式にならないように ' をつける
function safeCell_(v) {
  return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v;
}

// 動作確認用：「報告・要望」シートにテストの1行が入る（確かめたら行を消してOK）
function testFeedback() {
  console.log(JSON.stringify(saveFeedback_({ kind: 'other', text: 'テストです', role: 'guest', view: 'テスト' })));
}

// =====================================================================
// フォーム一覧の自動取り込み（毎日1回＋手動でも実行可）
// 「IJFA テストフォーム」フォルダの新しいフォームを教材リストに足す。
// 生徒ID欄が埋まった「事前入力URL」を作る。公開ONで追加し、グループ・表示順・インドネシア語名も自動で入れる
// =====================================================================
function syncForms() {
  try { syncMinna(); } catch (e) { console.error('みんなの日本語の取り込み: ' + e); }   // 課ごとのテストも毎日いっしょに確かめる
  try { cleanStudentKeys_(); } catch (e) { console.error('生徒キーのそうじ: ' + e); }    // 期限切れの生徒キーを消す
  const sh = sheet_(SHEET.mat);
  const known = new Set(values_(SHEET.mat).map(r => str_(r[0])));
  const files = listForms_(DriveApp.getFolderById(FORM_FOLDER_ID), []);
  const add = [];
  for (const f of files) {
    const fid = f.getId();
    if (known.has(fid)) continue;
    let url;
    try { url = prefillUrl_(FormApp.openById(fid)); }
    catch (e) { url = 'https://docs.google.com/forms/d/' + fid + '/viewform'; }
    const meta = formMeta_(f.getName());
    add.push([fid, 'nihongo', f.getName(), meta.nameId, 'form', url, true, meta.order, '自動追加', meta.group]);
  }
  if (add.length === 0) return;
  add.sort((a, b) => a[2].localeCompare(b[2], 'ja'));
  sh.getRange(lastRow_(sh) + 1, 1, add.length, add[0].length).setValues(add);
}

// =====================================================================
// みんなの日本語テストを「課ごと」に教材リストへ足す（先生が課ごとに指定できるように）
// ポータルの minna-course.json を見て、できている課・まとめテストのうち、まだない行だけ足す。
// カテゴリー「みんなの日本語」に、公開OFFで足す（生徒の一覧には今までどおり「みんなの日本語 テスト」1つだけが出る。指定したときだけホームに出る）
// 手で実行してもよい（何回実行しても同じ行は増えない）
// =====================================================================
function syncMinna() {
  const res = UrlFetchApp.fetch(PORTAL_URL + 'minna-course.json?t=' + Date.now(), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('minna-course.json が読めません（' + res.getResponseCode() + '）');
  const course = JSON.parse(res.getContentText());
  const sh = sheet_(SHEET.mat);
  const rows = values_(SHEET.mat);
  // カテゴリー「みんなの日本語」（ID minna）に入れる。なければ nihongo
  const cat = values_(SHEET.cat).some(r => str_(r[0]) === 'minna') ? 'minna' : 'nihongo';
  // 先生の画面で開く箱：N5段階（1〜25課）／N4段階（26〜50課）
  const groupOf = lastNo => lastNo <= 25 ? 'N5段階（1〜25課） / Tahap N5' : 'N4段階（26〜50課） / Tahap N4';

  // すでにある自動の行は、カテゴリーと箱だけそろえる（前の版で「いろどり」に入った行を直す）
  const want = {};
  (course.lessons || []).forEach(l => { want['minna-L' + ('0' + l.no).slice(-2)] = groupOf(l.no); });
  (course.matome || []).forEach(m => { want['minna-' + m.id] = groupOf((m.range || [0, 0])[1]); });
  let fixed = 0;
  rows.forEach((r, i) => {
    const g = want[str_(r[0])];
    if (!g) return;
    if (str_(r[1]) !== cat) { sh.getRange(i + 2, 2).setValue(cat); fixed++; }
    if (str_(r[9]) !== g) sh.getRange(i + 2, 10).setValue(g);
  });

  const known = new Set(rows.map(r => str_(r[0])));
  const add = [];
  (course.lessons || []).filter(l => l.ready).forEach(l => {
    const id = 'minna-L' + ('0' + l.no).slice(-2);
    if (known.has(id)) return;
    add.push([id, cat, 'みんなの日本語 ' + l.no + '課 テスト', 'Tes Minna no Nihongo Bab ' + l.no, 'site',
              'minna.html?id={ID}&L=' + l.no, false, l.no * 10, '自動追加（みんなの日本語）', groupOf(l.no)]);
  });
  (course.matome || []).filter(m => m.ready).forEach(m => {
    const id = 'minna-' + m.id;
    if (known.has(id)) return;
    const r = m.range || [0, 0];
    add.push([id, cat, 'みんなの日本語 ' + m.title + '（まとめテスト）', 'Tes Rangkuman Minna no Nihongo Bab ' + r[0] + '-' + r[1], 'site',
              'minna.html?id={ID}&M=' + m.id, false, r[1] * 10 + 5, '自動追加（みんなの日本語）', groupOf(r[1])]);
  });
  if (add.length) {
    add.sort((a, b) => a[7] - b[7]);
    sh.getRange(lastRow_(sh) + 1, 1, add.length, add[0].length).setValues(add);
  }
  console.log('みんなの日本語：' + add.length + '行を足しました／カテゴリーを直した行 ' + fixed);
}

// フォルダの中（入門・初級1などのサブフォルダも含む）のフォームを全部集める
function listForms_(folder, out) {
  const it = folder.getFilesByType(MimeType.GOOGLE_FORMS);
  while (it.hasNext()) out.push(it.next());
  const subs = folder.getFolders();
  while (subs.hasNext()) listForms_(subs.next(), out);
  return out;
}

// フォーム名からグループ・表示順・インドネシア語名を決める
//   入門5課 テスト → 表示頠50 / 入門1-6課 テスト → 65（6課のあと）/ 入門1-6課 言葉テスト → 66
function formMeta_(title) {
  const g = title.match(/^(入門|初級1)/);
  const groups = { '入門': 'いろどり入門 / Irodori Pemula', '初級1': 'いろどり初級1 / Irodori Dasar 1' };
  const group = g ? groups[g[1]] : '';
  let m = title.match(/(\d+)-(\d+)課/);
  if (m) {
    const word = /言葉|ことば/.test(title);
    return { group, order: Number(m[2]) * 10 + (word ? 6 : 5),
             nameId: (word ? 'Tes Kosakata Bab ' : 'Tes Rangkuman Bab ') + m[1] + '-' + m[2] };
  }
  m = title.match(/(\d+)課/);
  if (m) return { group, order: Number(m[1]) * 10, nameId: 'Tes Bab ' + m[1] };
  if (title.indexOf('教室のことば') >= 0) return { group, order: 1, nameId: 'Tes Bahasa Kelas' };
  return { group, order: 999, nameId: '' };
}

// 生徒ID欄を {ID} にした事前入力URL。ポータルが生徒IDに置きかえる
function prefillUrl_(form) {
  const PH = 'ZZZ99999';
  const item = form.getItems(FormApp.ItemType.TEXT).find(i => /ID/i.test(i.getTitle()));
  if (!item) return form.getPublishedUrl();
  const url = form.createResponse().withItemResponse(item.asTextItem().createResponse(PH)).toPrefilledUrl();
  return url.replace(PH, '{ID}');
}

// =====================================================================
// 最初に1回だけ実行
// =====================================================================
function setup() {
  const ss = SpreadsheetApp.getActive();
  const cb = SpreadsheetApp.newDataValidation().requireCheckbox().build();

  // 名簿：原本から 生徒ID・名前・出身TC・期生 の4列だけを自動で写す
  const roster = ensure_(ss, SHEET.roster, ['生徒ID', '名前', '出身TC', '期生']);
  roster.getRange('A2').setFormula(
    '=IFERROR(QUERY(IMPORTRANGE("' + DB_ID + '","' + DB_RANGE.replace(/"/g, '""') +
    '"),"select Col4, Col2, Col6, Col7 where Col4 is not null",0),"")');
  roster.protect().setDescription('原本から自動表示。直接編集しない').setWarningOnly(true);

  // カテゴリー
  const cat = ensure_(ss, SHEET.cat, ['カテゴリーID', '名前（日本語）', '名前（インドネシア語）', '表示順']);
  if (lastRow_(cat) < 2) {
    cat.getRange(2, 1, 5, 4).setValues([
      ['nihongo', '日本語を学ぶ', 'Belajar Bahasa Jepang', 1],
      ['shigoto', '仕事と生活', 'Kerja & Kehidupan', 2],
      ['kaiwa', '会話・面接', 'Percakapan & Wawancara', 3],
      ['math', '数学・IQ', 'Matematika & Tes IQ', 4],
      ['challenge', '記録に挑戦！', 'Tantangan Rekor', 5]
    ]);
  }
  cat.protect().setDescription('変更は坂井まで').setWarningOnly(true);

  // 教材リスト
  const mat = ensure_(ss, SHEET.mat,
    ['教材ID', 'カテゴリーID', '名前（日本語）', '名前（インドネシア語）', '種類', 'URL', '公開', '表示順', 'メモ', 'グループ']);
  if (lastRow_(mat) < 2) {
    mat.getRange(2, 1, 4, 9).setValues([
      ['moji', 'nihongo', 'もじ練習（ひらがな・カタカナ）', 'Latihan menulis huruf', 'site', 'https://ijfa-tc.github.io/hiragana/', true, 1, ''],
      ['jft', 'nihongo', 'JFT-Basic 練習', 'Latihan JFT-Basic', 'site', 'https://jft-ijfa-cbt.netlify.app/', true, 2, ''],
      ['ssw-kensetsu', 'shigoto', '特定技能 建設 練習', 'Latihan SSW Konstruksi', 'site', 'https://ijfa-ssw-kensetsu.netlify.app/', true, 1, ''],
      ['math-iq', 'math', '数学・IQ練習', 'Latihan Matematika & Tes IQ', 'site', 'https://ijfa-tc.github.io/math-iq/?id={ID}', true, 1, '']
    ]);
  }
  mat.getRange('G2:G1000').setDataValidation(cb);
  mat.getRange('B2:B1000').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(cat.getRange('A2:A50'), true).build());
  mat.getRange('E2:E1000').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['form', 'site'], true).build());

  // 指定テスト（先生が触るのはここだけ）
  const asg = ensure_(ss, SHEET.asg, ['期生（例 JKT16）', '教材（名前）', '指定', '表示順', 'メモ']);
  asg.getRange('B2:B1000').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(mat.getRange('C2:C1000'), true).build());
  asg.getRange('C2:C1000').setDataValidation(cb);
  if (lastRow_(asg) < 2) asg.getRange(2, 1, 1, 5).setValues([['JKT14', 'JFT-Basic 練習', true, 1, '例：14期は練習用']]);

  // 初回のフォーム取り込みと、毎日の自動更新
  syncForms();
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'syncForms')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncForms').timeBased().everyDays(1).atHour(6).create();

  const extra = ss.getSheetByName('シート1') || ss.getSheetByName('Sheet1');
  if (extra && ss.getSheets().length > 1 && lastRow_(extra) === 0) ss.deleteSheet(extra);
}

// 先生用ログインの準備：1回だけ実行。「先生」シートを作り、坂井を最初の1人として入れる。
// （実行すると「外部サービスへの接続」の許可を聞かれるので「許可」する）
function setupTeachers() {
  const ss = SpreadsheetApp.getActive();
  const sh = ensure_(ss, TEACHER_SHEET, ['メールアドレス', '名前', '有効', 'メモ']);
  sh.getRange('C2:C200').setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  if (lastRow_(sh) < 2) sh.getRange(2, 1, 1, 4).setValues([[Session.getEffectiveUser().getEmail(), '坂井', true, '管理者']]);
  sh.protect().setDescription('先生の許可リスト。変更は坂井まで').setWarningOnly(true);
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', { muteHttpExceptions: true });   // 許可をもらうための空の問い合わせ
  console.log('先生シートOK。期生：' + JSON.stringify(cohorts_()));
}

// 動作確認用：実行ログに結果が出る
function testApi() {
  console.log(JSON.stringify(getStudent_('JKT14001')));
  console.log(JSON.stringify(getPortal_('JKT14')).slice(0, 1000));
}

// =====================================================================
// 小さな道具
// =====================================================================
function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('シートがありません: ' + name);
  return sh;
}
function values_(name) {
  const sh = sheet_(name);
  const last = lastRow_(sh);
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
}
// A列で最後にデータがある行（チェックボックスだけの行は数えない）
function lastRow_(sh) {
  const n = sh.getMaxRows();
  const col = sh.getRange(1, 1, n, 1).getValues();
  for (let i = n - 1; i >= 0; i--) if (str_(col[i][0])) return i + 1;
  return 0;
}
function ensure_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  sh.setFrozenRows(1);
  return sh;
}
function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function num_(v) { const n = Number(v); return v === '' || isNaN(n) ? 999 : n; }
function byOrder_(a, b) { return a.order - b.order; }