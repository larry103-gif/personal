import threading
import time
import tkinter as tk
from tkinter import messagebox
import winsound
import pyperclip
import pyttsx3


class BattleAnnouncerApp:

  def __init__(self, root):
    self.root = root
    self.root.title("戰況語音播報器 v1.0")
    self.root.geometry("360x420")
    self.root.resizable(False, False)
    self.root.attributes("-topmost", True)

    self.monitoring = False
    self.running = True
    self.last_clipboard = ""

    # 標題
    tk.Label(
        root, text="戰況語音 / 警報播報器", font=("Microsoft JhengHei", 13, "bold")
    ).pack(pady=10)

    # 1. 即時播報區
    frame_say = tk.LabelFrame(root, text="即時測試 / 手動播報", padx=10, pady=8)
    frame_say.pack(fill="x", padx=15, pady=5)

    self.msg_entry = tk.Entry(frame_say, font=("Microsoft JhengHei", 10))
    self.msg_entry.insert(0, "警告，目標國家遭到攻擊，請立即支援")
    self.msg_entry.pack(fill="x", pady=4)

    btn_frame = tk.Frame(frame_say)
    btn_frame.pack(fill="x", pady=2)
    tk.Button(
        btn_frame,
        text="播放警報＋語音",
        bg="#f44336",
        fg="white",
        command=self.manual_announce,
    ).pack(side=tk.LEFT, expand=True, fill="x", padx=2)
    tk.Button(
        btn_frame,
        text="純語音播報",
        bg="#2196F3",
        fg="white",
        command=lambda: self.speak_async(self.msg_entry.get()),
    ).pack(side=tk.LEFT, expand=True, fill="x", padx=2)

    # 2. 關鍵字自動監聽（監聽剪貼簿）
    frame_watch = tk.LabelFrame(
        root, text="剪貼簿戰報自動偵測（用逗號隔開）", padx=10, pady=8
    )
    frame_watch.pack(fill="x", padx=15, pady=8)

    self.keyword_entry = tk.Entry(frame_watch, font=("Microsoft JhengHei", 10))
    self.keyword_entry.insert(0, "告急,偷襲,集結,開打,支援")
    self.keyword_entry.pack(fill="x", pady=4)

    self.status_label = tk.Label(
        frame_watch,
        text="監聽狀態：已關閉",
        fg="gray",
        font=("Microsoft JhengHei", 9),
    )
    self.status_label.pack(pady=2)

    self.toggle_btn = tk.Button(
        frame_watch,
        text="開啟自動監聽",
        bg="#4CAF50",
        fg="white",
        command=self.toggle_monitoring,
    )
    self.toggle_btn.pack(fill="x", pady=4)

    # 3. 快速倒數提醒（例如保護期快到了）
    frame_timer = tk.LabelFrame(root, text="保護期 / 集結倒數提醒", padx=10, pady=8)
    frame_timer.pack(fill="x", padx=15, pady=5)

    t_row = tk.Frame(frame_timer)
    t_row.pack(fill="x")
    tk.Label(t_row, text="幾分鐘後提醒：").pack(side=tk.LEFT)
    self.min_entry = tk.Entry(t_row, width=6, justify="center")
    self.min_entry.insert(0, "5")
    self.min_entry.pack(side=tk.LEFT, padx=5)
    tk.Button(
        t_row, text="啟動倒數", command=self.start_timer, bg="#FF9800", fg="white"
    ).pack(side=tk.RIGHT)

    # 啟動背景監聽執行緒
    self.watch_thread = threading.Thread(target=self.clipboard_loop, daemon=True)
    self.watch_thread.start()

    self.root.protocol("WM_DELETE_WINDOW", self.on_close)

  def play_alert_sound(self):
    """發出兩聲急促的警報音效（Windows 內建）"""
    winsound.Beep(1200, 180)
    time.sleep(0.05)
    winsound.Beep(1500, 220)

  def speak_worker(self, text, with_alarm=False):
    if with_alarm:
      self.play_alert_sound()
    try:
      engine = pyttsx3.init()
      engine.setProperty("rate", 175)  # 語速，數字越大唸越快
      engine.setProperty("volume", 1.0)  # 音量 0.0 ~ 1.0
      engine.say(text)
      engine.runAndWait()
      engine.stop()
    except Exception as e:
      print("語音播放失敗：", e)

  def speak_async(self, text, with_alarm=False):
    if not text.strip():
      return
    threading.Thread(
        target=self.speak_worker, args=(text, with_alarm), daemon=True
    ).start()

  def manual_announce(self):
    self.speak_async(self.msg_entry.get(), with_alarm=True)

  def toggle_monitoring(self):
    self.monitoring = not self.monitoring
    if self.monitoring:
      self.last_clipboard = pyperclip.paste()
      self.status_label.config(text="監聽狀態：運作中...", fg="green")
      self.toggle_btn.config(text="停止自動監聽", bg="#f44336")
    else:
      self.status_label.config(text="監聽狀態：已關閉", fg="gray")
      self.toggle_btn.config(text="開啟自動監聽", bg="#4CAF50")

  def clipboard_loop(self):
    while self.running:
      if self.monitoring:
        try:
          current = pyperclip.paste().strip()
          if current and current != self.last_clipboard:
            self.last_clipboard = current
            keywords = [
                k.strip() for k in self.keyword_entry.get().split(",") if k.strip()
            ]
            if any(k in current for k in keywords):
              # 避免唸太長的一整篇文章，限制前 60 個字
              short_text = current[:60]
              self.speak_async(f"收到緊急戰報：{short_text}", with_alarm=True)
        except Exception:
          pass
      time.sleep(0.5)

  def start_timer(self):
    try:
      mins = float(self.min_entry.get())
      if mins <= 0:
        raise ValueError
    except ValueError:
      messagebox.showerror("錯誤", "請輸入大於 0 的分鐘數")
      return

    def timer_task():
      time.sleep(mins * 60)
      if self.running:
        self.speak_async(
            f"時間到，你設定的 {mins:g} 分鐘倒數已經結束，請注意戰況",
            with_alarm=True,
        )

    threading.Thread(target=timer_task, daemon=True).start()
    messagebox.showinfo("已啟動", f"將於 {mins:g} 分鐘後發出語音與警報提醒！")

  def on_close(self):
    self.running = False
    self.monitoring = False
    self.root.destroy()


if __name__ == "__main__":
  root = tk.Tk()
  app = BattleAnnouncerApp(root)
  root.mainloop()

