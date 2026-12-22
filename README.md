# PapipuButton

**One Button. One World.** Project PapipupePopcorn の第一弾。世界共通の赤いボタンを一度押すと、確定後に世界累計が1増える。24桁のカウンターと1種類の音を使う。

[公開サイト](https://www.papipubutton.com/) · [Project PapipupePopcorn](https://4ppopcorn.com/)

## 1.1の動作

- 前に見た累計から増えている場合だけ、再訪時に差分を短く表示する。追加の定期通信は行わない。
- 押した本人に返された確定番号とサイトのURLを共有できる。OS共有に対応しない端末ではコピー、さらに手動選択用のテキストに切り替わる。
- ゾロ目などの節目で記念カードが開く。獲得画面は30秒で閉じ、最新の1枚は後から再表示できる。保存画像にもドメインを入れる。
- ブラウザには最後に見た数と最新の記念番号を保存する。カードのランクは番号から復元する。保存できない環境でもその場で遊べる。
- 画面表示は確認済みの最大値を維持し、記念カードは押下ごとの応答で判定する。確認できなかった加算は自動再送しない。再確認では累計の読み取りだけを行う。
- 日本語環境ではOFUSE、その他の環境ではBuy Me a Coffeeに案内する。案内と問い合わせは日英を手動で切り替えることもできる。

## ボタン音

ビルド時に `public/sounds/button-pop.m4a`（約3 KB）をトップページに埋め込み、最初の操作に先立ってデコードする。再生できるときは指を置いた瞬間に鳴らし、連打時は直前の音を3ミリ秒で消す。初回や画面復帰後に再生が制限されているときは、クリック時に再生を試みる。Web Audioが使えない場合も同じ音源のaudio要素を使う。

音は触れた合図で、加算の確定はカウンターで確認する。指を触れてから操作をキャンセルすると音だけ鳴ることがある。加算とその計測はクリック時の1回だけ。iPhoneでは初回、連打、消音スイッチ、別アプリからの復帰、概要から戻った後の音を確認する。

## 開発とPreview

Node.js 24で以下を実行する。

```sh
npm ci
npm run dev
```

[ローカル画面](http://localhost:3000/) とVercel Previewではカウンターは端末内だけで動作し、GA4を読み込まない。初回は775。1回押すと共有、2回で777の銅カードを確認できる。カードから戻って「再訪を試す ＋23」を押すと、他の人が23回押した場合の差分を再現する。テスト用データは本番の保存領域とは別で、共有文と画像にもPreviewと記載する。

Vercel Previewでは問い合わせをフォームとAPIの両方で無効化する。ローカルで同じ条件にする場合は `VERCEL_ENV=preview` を指定する。開発時に本番の認証情報をコピーしない。

```sh
npm test
npm run lint
VERCEL_ENV=preview npm run build
npm audit
npm audit --omit=dev
```

独立したPostgreSQLテストの手順は [Supabaseの移行手順](supabase/README.md) に記載。

## 公開前の確認

1. DB移行と公開の承認を確認し、[移行手順](supabase/README.md) に沿って既存累計を保全する。新旧双方の加算が共通の制限を通る。既存DBに初期SQLを再実行しない。
2. 本番の読み取り用関数の動作を確認する。公開用のSupabase URLと公開可能な匿名キー、任意のGA4測定IDは [.env.example](.env.example) を参照。問い合わせ転送用のサーバー設定は [.env.contact.example](.env.contact.example) を参照。秘密鍵をクライアントに渡さない。
3. 本番環境用にビルドする。Previewは本番と異なる静的ページを生成するため、検証用ビルドをそのまま本番に昇格させない。
4. iPhone Safariで音、通常共有、カード画像の共有、画面復帰、連打と通信復帰を検証する。問い合わせの送信確認にはテスト用の送信先を用いる。動作確認だけのために本番の世界累計を増やさない。

## 主要ファイル

| 対象 | 実装 |
| --- | --- |
| ボタンと記念画面 | [PapipuApp](src/app/components/PapipuApp.tsx)・[Milestone](src/app/components/Milestone.tsx) |
| 加算と再訪 | [counter.ts](src/lib/button/counter.ts) |
| 共有と画像 | [share.ts](src/lib/button/share.ts)・[artwork.js](src/lib/button/artwork.js) |
| 解析イベント | [papipu-analytics.js](public/papipu-analytics.js) |
| 音の単独確認 | [sound-test.html](public/sound-test.html) |
| 問い合わせ | [フォーム](src/components/contact-hub/contact-form.tsx)・[API](src/app/api/contact/route.ts) |

© Project PapipupePopcorn
