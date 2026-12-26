# 苔テラリウムメーカー

ブラウザで苔テラリウムを作るWebアプリ。2Dで編集し、3Dで完成イメージを確認できます。

- ビルド不要の静的サイト。`index.html` がランディングページ、アプリ本体は `app/`（`app/index.html` / `app/style.css` / `app/app.js`）。3Dは three.js r128 をCDNから読み込み
- 作品はブラウザ内（localStorage）に自動保存。Tsukuttaでログインするとクラウド（Tsukutta storage）にも保存
- お知らせは `app/notices.json` を編集して追加（既読管理は端末ごと）
- 容器: 四角・丸・ボウル型。底の砂利・土の層（厚さと砂利の色を選択）
- Cloudflare Pages: ビルドコマンドなし、出力ディレクトリは `/`
- コードスキャン: GitHub CodeQL（`.github/workflows/codeql.yml`）

## 現在のバージョン（MVP）
2D編集（ブラシ・素材配置・Undo/Redo）、3D表示（回転・拡大縮小・昼夜・照明・品質3段階・PNG保存）、作品管理（新規・名前変更・複製・削除）、ブラウザ内保存。

## 未実装
初回チュートリアル。

## Tsukutta連携の注意
Tsukuttaのマイページで、このアプリの「許可サイト」に公開ドメイン（例: `https://〇〇.pages.dev`）と開発用URLを登録してください。

## クラウド保存（自前）のセットアップ
作品のクラウド保存は、専用のWorker（`server/api-worker.js`）とD1を使います。ログインはTsukuttaのトークンで確認します。サイト本体（静的アセットのWorker）とは別のWorkerで、同じリポジトリからGitHub連携でデプロイします。

1. **D1を作る**（ダッシュボード → ストレージとデータベース → D1）。名前は `moss-db`。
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
3. **APIのWorkerをGitHubにつなぐ**
   - 新規: Workers & Pages → 作成 → Workers → 「リポジトリをインポート」でこのリポジトリを選び、プロジェクト名を `moss-api` にします。
   - すでに `moss-api` がある場合: そのWorker → 設定 → ビルド → Gitリポジトリを接続します。
   - どちらも「ルートディレクトリ」は `server`、ビルドコマンドは空、デプロイコマンドは `npx wrangler deploy` のままにします。
4. **D1の接続**: `server/wrangler.jsonc` に `DB` という名前のD1を宣言してあります。すでに作ったD1につなぐ場合は、`database_id` を追加してください。
5. **サイトに教える**: `moss-api` のURL（`https://moss-api.〇〇.workers.dev`）を、`app/index.html` の `<meta name="api-base" content="">` の `content` に入れます。

以降、`server/` を変更してGitHubにpushすると、APIのWorkerも自動で更新されます。ダッシュボードの「コードを編集」で直接書き換えると、次のデプロイで上書きされるので避けてください。

サイト本体のビルドが `server/` の変更で無駄に動かないようにするには、サイト側のWorkerの設定 → ビルド →「ビルドの監視パス」で、`server/*` を除外します（任意）。

上限は、1作品300KBまで・1ユーザー100作品までです（`server/api-worker.js` の先頭で変更できます）。
