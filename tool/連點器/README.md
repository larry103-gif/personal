# Python 簡易滑鼠連點器 (Auto Clicker)

這是一個用 Python 撰寫的輕量級滑鼠自動連點器，支援鍵盤快速鍵隨時啟動、暫停與安全結束，適合用於網頁按鈕測試或重複性點擊作業。

## ✨ 功能特色
- 可自由調整點擊間隔（預設每秒 10 下）
- 支援全域快速鍵控制（`F6` 開始/暫停、`Esc` 結束）
- 使用獨立執行緒運作，不卡死介面

## 🛠️ 環境需求與安裝

1. **安裝 Python**
   請確認電腦已安裝 Python 3（可至 [Python 官網](https://www.python.org/) 下載）。

2. **安裝必要套件**
   打開終端機（CMD / Terminal），輸入以下指令安裝 `pynput`：
   ```bash
   pip install pynput
