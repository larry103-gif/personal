import threading
import time
from pynput.keyboard import Key, Listener
from pynput.mouse import Button, Controller

# 設定點擊間隔（秒），例如 0.1 代表每秒點 10 下
# 預設一秒八下
# 警告：設太小（如 0.001）可能會讓電腦當機或程式卡住
CLICK_INTERVAL = 0.125

mouse = Controller()
clicking = False
running = True


def click_loop():
  """負責在背景執行點擊的迴圈"""
  while running:
    if clicking:
      mouse.click(Button.left, 1)
      time.sleep(CLICK_INTERVAL)
    else:
      # 沒在點擊時稍微休息，避免佔用 CPU 資源
      time.sleep(0.05)


def on_press(key):
  """監聽鍵盤按鍵"""
  global clicking, running

  # 按 F6 切換「開始 / 暫停」
  if key == Key.f6:
    clicking = not clicking
    status = "已啟動" if clicking else "已暫停"
    print(f"[狀態] 連點器 {status}")

  # 按 Esc 徹底結束程式
  elif key == Key.esc:
    print("[狀態] 正在結束程式...")
    running = False
    return False  # 停止監聽器


# 啟動背景點擊執行緒
click_thread = threading.Thread(target=click_loop)
click_thread.start()

print("=== Python 簡易連點器 ===")
print("按 [F6] 開始 / 暫停連點")
print("按 [Esc] 結束程式")

# 啟動鍵盤監聽
with Listener(on_press=on_press) as listener:
  listener.join()
