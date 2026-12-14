# Smooth Scroll for Google Calendar

Google カレンダーの4週間表示で1週間ずつ縦にスクロールできる Chrome 拡張機能です。

## 使い方

1. Google カレンダーの「設定」→「ビューの設定」でカスタムビューを「4週間」に設定する
2. カレンダー右上で「4週間」を選ぶ

## 補足
- 左側のミニカレンダーを表示した状態でないと機能しません
- ツールバーのアイコンをクリックすると有効・無効が切り替わります

## リンク
- [Chrome 拡張機能 - Smooth Scroll for Google Calendar]()
- [プライバシーポリシー](https://kagomen.github.io/smooth-scroll-for-google-calendar/)

Scroll through Google Calendar’s four-week view one week at a time. Three weeks stay in view as you cross month boundaries. This is an independent Chrome extension, unaffiliated with Google.

1. In Google Calendar, go to Settings → View options and set your custom view to 4 weeks.
2. Select **4 weeks** in the view menu and keep the mini calendar open on the left.
3. Scroll over the calendar grid. Click the toolbar icon to toggle the extension on (teal) or off (gray).

The standard Month view is unchanged. Calendar must be able to display its mini calendar. Date detection supports Japanese and English. Chrome selects the extension language, with English as the fallback. Changes to Google Calendar may affect navigation.

## Development

Load the `extension` directory as an unpacked extension at `chrome://extensions/`, then reload Calendar. No build tools, API key, remote scripts or additional Google authorization are required. For the Chrome Web Store, zip the contents of `extension` with manifest.json at the archive root.

## Privacy

The extension processes the visible grid locally for animations. Only the on/off preference is stored in chrome.storage.local. [Privacy policy / プライバシーポリシー](https://kagomen.github.io/smooth-scroll-for-google-calendar/)
