# 苔テラリウムメーカー

ブラウザで苔テラリウムを作るWebアプリ。2Dで編集し、3Dで完成イメージを確認できます。

- ビルド不要の静的サイト（`index.html` / `style.css` / `app.js`、3Dは three.js r128 をCDNから読み込み）
- 作品はブラウザ内（localStorage）に自動保存。Tsukuttaでログインするとクラウド（Tsukutta storage）にも保存
- お知らせは `notices.json` を編集して追加（既読管理は端末ごと）
- 容器: 四角・丸・ボウル型。底の砂利・土の層（厚さと砂利の色を選択）
- Cloudflare Pages: ビルドコマンドなし、出力ディレクトリは `/`
- コードスキャン: GitHub CodeQL（`.github/workflows/codeql.yml`）

## 現在のバージョン（MVP）
2D編集（ブラシ・素材配置・Undo/Redo）、3D表示（回転・拡大縮小・昼夜・照明・品質3段階・PNG保存）、作品管理（新規・名前変更・複製・削除）、ブラウザ内保存。

## 未実装
初回チュートリアル。

## Tsukutta連携の注意
Tsukuttaのマイページで、このアプリの「許可サイト」に公開ドメイン（例: `https://〇〇.pages.dev`）と開発用URLを登録してください。

## クラウド保存（自前）のセットアップ（Cloudflareダッシュボードだけで完了）
作品のクラウド保存は、専用のWorker（`server/api-worker.js`）とD1を使います。ログインはTsukuttaのトークンで確認します。サイト本体（静的アセットのWorker）とは別のWorkerです。
1. **D1を作る**: ダッシュボード → ストレージとデータベース → D1 → データベースを作成（例 `moss-terrarium`）。
2. **テーブルを作る**: そのD1の「コンソール」で次のSQLを実行します。
```sql
CREATE TABLE IF NOT EXISTS projects (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT,
  t INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
```
3. **APIのWorkerを作る**: Workers & Pages → 作成 → Workers → 「Hello World」で `moss-api` という名前で作成 → 「コードを編集」で中身をすべて消し、`server/api-worker.js` の内容を貼り付けてデプロイ。
4. **D1をつなぐ**: `moss-api` → 設定 → バインディング → 追加 → D1データベース。変数名は `DB`、1.で作ったものを選んで保存。
5. **サイトに教える**: `moss-api` のURL（`https://moss-api.〇〇.workers.dev`）を、`index.html` の `<meta name="api-base" content="">` の `content` に入れます。

上限は、1作品300KBまで・1ユーザー100作品までです（`server/api-worker.js` の先頭で変更できます）。
