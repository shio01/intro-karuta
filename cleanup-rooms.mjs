// 古い部屋の自動掃除（GitHub Actions から毎日実行）
// 環境変数: FIREBASE_SERVICE_ACCOUNT（サービスアカウントJSON）, FIREBASE_DATABASE_URL
import admin from "firebase-admin";
const DAYS = +(process.env.KEEP_DAYS || 7);          // 何日放置された部屋を消すか
const DRY = process.env.DRY_RUN === "1";              // 1なら削除せず一覧だけ
admin.initializeApp({credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: process.env.FIREBASE_DATABASE_URL});
const db = admin.database(), now = Date.now(), LIM = DAYS * 86400000;
const [rs, ks, seenS] = await Promise.all([db.ref("rooms").get(), db.ref("ranking").get(), db.ref("_cleanup/seen").get()]);
// ランキングに載っている記録の元部屋は、不正検証に使うので消さない
const keep = new Set();
ks.forEach(w => w.forEach(m => m.forEach(u => { const rc = u.child("rc").val(); if (rc) keep.add(String(rc)); })));
const seen = seenS.val() || {}, upd = {}; let del = 0, kept = 0;
rs.forEach(r => {
  const code = r.key, v = r.val() || {};
  let last = Math.max(+v.startAt || 0, ...Object.values(v.win || {}).map(w => +(w && w.t) || 0));
  if (!last) { last = seen[code] || 0; if (!last) { upd["_cleanup/seen/" + code] = now; return; } } // 初めて見た部屋は今日を起点にする
  if (now - last < LIM) return;
  if (keep.has(code)) { kept++; return; }
  del++; console.log((DRY ? "[dry] " : "") + "delete rooms/" + code, new Date(last).toISOString());
  upd["rooms/" + code] = null; upd["stamps/" + code] = null; upd["_cleanup/seen/" + code] = null;
});
console.log(`削除 ${del} 件 / ランキング記録のため保持 ${kept} 件 / 全 ${rs.numChildren()} 件`);
if (!DRY && Object.keys(upd).length) await db.ref().update(upd);
process.exit(0);
