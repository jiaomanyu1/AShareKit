# AShareKit

[简体中文](../../README.md) | [English](README.en-US.md) | [すべての言語](README.md)

A株市場の過去データをダウンロードするWindowsデスクトップツールです。

AShareKitはBaoStockを使用して日足および分足のK-lineデータをダウンロードします。タスクごとの独立ログ、再開と再試行、ウォッチリスト、日付のカスタマイズ、CSV出力に対応します。

**[最新版をダウンロード](https://github.com/jiaomanyu1/AShareKit/releases/latest/download/AShareKit-v0.2.0-win64-portable.zip)** | **[GitHub](https://github.com/jiaomanyu1/AShareKit)**

## 主な機能

- BaoStockデータソースを使用し、日足と5分足、15分足、30分足、60分足に対応。
- 各タスクに独立したログを生成し、再開、失敗データの再試行、名前変更、削除が可能。
- ウォッチリスト、カスタム日付範囲、UTF-8 BOMのCSV出力、31言語のインターフェース。

## データソース

BaoStock と Sina Finance は独立したデータソースです。BaoStock は日足および 5、15、30、60 分足の K-line に対応し、Sina Finance は現在、日足 K-line のみを提供し、リクエストを直列化してレート制限を処理します。

## ライセンスと注意事項

AShareKit はソースコードを公開していますが、無料利用は非商業的な学習、研究、個人利用に限られます。販売、有償配布、商用製品への統合には事前の書面による許可が必要です。

[PolyForm Noncommercial License 1.0.0](../../LICENSE) · [Third-party notices](../../THIRD_PARTY_NOTICES.md)

> 学習および技術研究のみを目的としています。投資助言ではありません。取引所およびデータ提供元の公式情報が優先されます。

[簡体字中国語の完全なドキュメントを読む](../../README.md)
