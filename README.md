# 苔テラリウムメーカー

ブラウザで苔テラリウムを作るWebアプリ。2Dで編集し、3Dで完成イメージを確認できます。

- ビルド不要の静的サイト（`index.html` / `style.css` / `app.js`、3Dは three.js r128 をCDNから読み込み）
- 作品はブラウザ内（localStorage）に自動保存
- Cloudflare Pages: ビルドコマンドなし、出力ディレクトリは `/`
- コードスキャン: GitHub CodeQL（`.github/workflows/codeql.yml`）

## 現在のバージョン（MVP）
2D編集（ブラシ・素材配置・Undo/Redo）、3D表示（回転・拡大縮小・昼夜・照明・品質3段階・PNG保存）、作品管理（新規・名前変更・複製・削除）、ブラウザ内保存。

## 未実装
ログイン・クラウド保存・お知らせ（Tsukutta連携。仕様確認待ち）、初回チュートリアル。
