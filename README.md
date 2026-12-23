# 光熱費トラッカー · utility-tracker

[![Keyway Secrets](https://www.keyway.sh/badge.svg?repo=tktk7l9/utility-tracker)](https://www.keyway.sh/vaults/tktk7l9/utility-tracker)

電気 (TEPCO)・ガス (LPIO)・水道 (東京都水道局) の**料金と使用量**を1か所に集約し、
月別推移・使用量/実効単価・前年同月比をグラフで可視化する個人用ダッシュボード。
CSV 取込＋手入力で登録し、Supabase にクラウド同期（PC/スマホから閲覧・入力）。

> メール自動取得は不可（TEPCO の通知メールに金額が載らず、ガス・水道はメール自体が届かない）ため、
> 入力は **CSV 取込 + 手入力** を主軸にしている。

## スタック

Next.js 16 (App Router) / React 19 / TypeScript / Tailwind 4 / shadcn(Radix) /
recharts / Supabase (Postgres + Auth) / Vitest。デプロイは Cloudflare Workers（OpenNext・`X-Robots-Tag: noindex`）。

## セキュリティヘッダー（CSP）

- CSP の正本は `src/lib/csp.ts`。`next.config.ts` の `headers()` が Next の全応答に付ける。
- 本番の HTML はすべて Worker を通る。`wrangler.jsonc` の `main` は `worker.ts` で、`.open-next/worker.js` を包み、
  `text/html` の応答だけ `script-src` の `'unsafe-inline'` を毎リクエストの `'nonce-…'` に置き換え、
  インライン `<script>` に同じ nonce を付ける（`src/lib/csp-nonce.ts`・HTMLRewriter でストリーミング）。
  CSP ヘッダーは置き換えで常に1本。本文が毎回変わるので ETag は外す。
- `main` を `.open-next/worker.js` に戻すと、画面は動いたまま `'unsafe-inline'` に戻る（`src/lib/worker-entry.test.ts` が落ちる）。
  `public/` の HTML は Worker を通らずに配信されるので置かない（同じテストが見張る）。
- `'strict-dynamic'` は付けない。付けると `'self'`（`/_next/static` のチャンク）とビーコンのホスト許可が無視される。
- Cloudflare Web Analytics のビーコンは HTML に書かず、ハイドレーション後に追加する（`src/components/Analytics.tsx`）。
  Cloudflare が同じ URL のまま中身を差し替えるため `integrity` は付けない。
- `next dev` / `next start` は Worker を通らないので、静的な CSP（`'unsafe-inline'`）のまま。

## セットアップ

1. 依存インストール

   ```bash
   npm install
   ```

2. Supabase プロジェクトを作成し、Dashboard → SQL Editor で以下を順に実行

   1. `supabase/schema.sql` — `buildings` / `readings` テーブル作成
   2. Authentication → Providers で **Email を有効化**し、「Allow new users to sign up」を **OFF**
   3. Authentication → Users → Add user で自分のアカウントを作成
   4. `supabase/rls.sql` — RLS を有効化（**実行するまで匿名で誰でも読み書き可能**。必須）

3. 環境変数（ローカルは `.env.local`）

   ```bash
   cp .env.example .env.local
   # NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY を記入
   ```

   `NEXT_PUBLIC_*` はビルド時にクライアントのバンドルへ埋め込まれる。本番は Workers Builds
   （main への push でビルド・デプロイ）なので、Cloudflare ダッシュボードの Worker →
   Settings → Build → Variables and secrets（ビルド時の変数）に同じ 2 つを設定する。
   Worker の実行時の変数（`wrangler secret`）に入れてもクライアントには届かない。

4. 起動

   ```bash
   npm run dev       # http://localhost:3000
   ```

## スクリプト

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発サーバ |
| `npm run build` | 本番ビルド（型チェック込み） |
| `npm run lint` | ESLint |
| `npm run test` | Vitest |
| `npm run test:coverage` | カバレッジ（`src/lib/**` は 100% ゲート） |

## データモデル（`buildings` / `readings`）

`buildings` は住まい（建物）のマスタで、1行 = 1つの居住期間（入居日〜退去日。退去日 null = 現住）。
同じ建物への出戻りは別行として登録する。画面上部の建物セレクタで「すべて（合算）/ 各建物」を切替できる。

`readings` は 1行 = 1社・1検針期間の請求で、`building_id` で建物に紐づく。水道は隔月請求のため
`period_start`〜`period_end` を保持し、月次グラフではカレンダー月へ**日割り按分**して合算する。
`unique(user_id, building_id, utility, period_start, period_end)` により CSV の再取込・重複入力は
冪等（`bulkUpsert` が上書きマージ）。レコードが残る建物は削除できない（FK restrict）。

| 列 | 説明 |
| --- | --- |
| `utility` | `electricity` / `gas` / `water` |
| `provider` | 事業者名（種別から既定） |
| `period_start` / `period_end` | 検針期間 |
| `amount_yen` | 税込請求額（円） |
| `usage_value` / `usage_unit` | 使用量（kWh / m³）・単位 |
| `source` | `manual` / `csv` |
| `building_id` | 建物（`buildings.id`）。手入力・CSV 取込では検針期間から自動推定も可 |

「料金・総評」の一番上には、まだ登録していない請求の目安を出す（`src/lib/missing.ts`）。建物と種別ごとに、
記録と記録のあいだの空き（10日以上）と、最後の記録からいまごろ届いているはずの請求を、ふだんの検針期間の長さから数える。
1年以上記録のない種別は、契約が終わったものとして出さない。

「前年同月比」では、前年との差を「使った量が変わった分」と「単価が変わった分」に分けて出す（`src/lib/causes.ts`）。
月ごとに両年の中間の値で分けるので、2つの合計は必ず差額と一致する。使用量のない請求がかかる月は計算に入れない。

JSON エクスポートは `{ buildings, readings }` 形状（居住期間まで含めてバックアップが自己完結する）。

## CSV 取込

「入力・管理」タブから CSV をアップロード（文字コードは UTF-8 / Shift_JIS を選択可）。
1行目ヘッダの有無、検針日/期間・金額・使用量の列をマッピングしてプレビュー→取込。
既存と重複する期間は自動でスキップする。主に TEPCO の CSV を想定しているが、
列マッピングにより任意フォーマットに対応できる。ガス・水道は手入力が既定。
