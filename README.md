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
作品のクラウド保存は、Pagesに同梱した `functions/api/[[path]].js`（Pages Functions）と D1 を使います。ログインはTsukuttaのトークンで確認します。
1. **D1を作る**: ダッシュボード → ストレージとデータベース → D1 → データベースを作成（名前は任意、例 `moss-terrarium`）。
2. **テーブルを作る**: 作ったD1の「コンソール」タブで、次のSQLを実行します。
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
3. **Pagesにつなぐ**: Workers & Pages → このPagesプロジェクト → 設定 → バインディング → 追加 → D1データベース。変数名は `DB`、データベースは1.で作ったものを選び、本番（必要ならプレビューも）に保存します。
4. **再デプロイ**: 「デプロイ」タブから最新のデプロイを再デプロイすると反映されます。

上限は、1作品300KBまで・1ユーザー100作品までです（`functions/api/[[path]].js` の先頭で変更できます）。
