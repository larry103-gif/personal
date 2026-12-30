import threading
import time
import tkinter as tk
from tkinter import messagebox
import winsound
import mss
import numpy as np
import pyperclip
import pyttsx3
from rapidocr_onnxruntime import RapidOCR


class RegionSelector:
    """讓使用者用滑鼠框選聊天室區域"""
    def __init__(self, master, callback):
        self.callback = callback
        self.top = tk.Toplevel(master)
        self.top.attributes("-fullscreen", True)
        self.top.attributes("-alpha", 0.3)
        self.top.attributes("-topmost", True)
        self.top.configure(bg="black")

        self.canvas = tk.Canvas(self.top, cursor="cross", bg="black", highlightthickness=0)
        self.canvas.pack(fill=tk.BOTH, expand=True)

        self.start_x = None
        self.start_y = None
        self.rect = None

        self.canvas.bind("<ButtonPress-1>", self.on_press)
        self.canvas.bind("<B1-Motion>", self.on_drag)
        self.canvas.bind("<ButtonRelease-1>", self.on_release)
        self.top.bind("<Escape>", lambda e: self.top.destroy())

    def on_press(self, event):
        self.start_x = self.top.winfo_pointerx()
        self.start_y = self.top.winfo_pointery()
        self.rect = self.canvas.create_rectangle(
            event.x, event.y, event.x, event.y, outline="red", width=3
        )

    def on_drag(self, event):
        cur_x = self.canvas.canvasx(event.x)
        cur_y = self.canvas.canvasy(event.y)
        self.canvas.coords(
            self.rect,
            self.start_x - self.top.winfo_rootx(),
            self.start_y - self.top.winfo_rooty(),
            cur_x,
            cur_y,
        )

    def on_release(self, event):
        end_x = self.top.winfo_pointerx()
        end_y = self.top.winfo_pointery()
        self.top.destroy()

        left = min(self.start_x, end_x)
        top = min(self.start_y, end_y)
        width = abs(end_x - self.start_x)
        height = abs(end_y - self.start_y)

        if width > 20 and height > 20:
            self.callback({"left": left, "top": top, "width": width, "height": height})


class BattleAnnouncerApp:
    def __init__(self, root):
        self.root = root
        self.root.title("戰況語音播報器 v2.0 (自動掃描版)")
        self.root.geometry("380x500")
        self.root.resizable(False, False)
        self.root.attributes("-topmost", True)

        self.running = True
        self.ocr_monitoring = False
        self.clip_monitoring = False
        self.last_clipboard = ""
        self.scan_region = None
        self.last_hit_time = {}  # 避免同一個關鍵字連續狂叫
        self.ocr_engine = None   # 延遲載入，開啟介面比較快

        tk.Label(
            root, text="戰況語音 / 警報播報器 v2.0", font=("Microsoft JhengHei", 13, "bold")
        ).pack(pady=8)

        # 1. 關鍵字設定（共用）
        frame_kw = tk.LabelFrame(root, text="監聽關鍵字（用半形逗號隔開）", padx=10, pady=6)
        frame_kw.pack(fill="x", padx=15, pady=4)
        self.keyword_entry = tk.Entry(frame_kw, font=("Microsoft JhengHei", 10))
        self.keyword_entry.insert(0, "要守,受保護,保護,修整,狂熱,獎賞,禮物,守,佔領,台灣,臺灣")
        self.keyword_entry.pack(fill="x", pady=2)

        # 2. 自動掃描聊天室（OCR）
        frame_ocr = tk.LabelFrame(root, text="自動掃描聊天室（不用複製）", padx=10, pady=8)
        frame_ocr.pack(fill="x", padx=15, pady=6)

        self.region_label = tk.Label(
            frame_ocr, text="掃描區域：尚未設定", fg="gray", font=("Microsoft JhengHei", 9)
        )
        self.region_label.pack(pady=2)

        ocr_btn_row = tk.Frame(frame_ocr)
        ocr_btn_row.pack(fill="x", pady=4)
        tk.Button(
            ocr_btn_row, text="1. 框選聊天室", bg="#607D8B", fg="white", command=self.select_region
        ).pack(side=tk.LEFT, expand=True, fill="x", padx=2)
        self.ocr_toggle_btn = tk.Button(
            ocr_btn_row, text="2. 開始自動掃描", bg="#4CAF50", fg="white", command=self.toggle_ocr
        )
        self.ocr_toggle_btn.pack(side=tk.LEFT, expand=True, fill="x", padx=2)

        self.ocr_status_label = tk.Label(
            frame_ocr, text="狀態：已關閉（冷卻時間 15 秒，避免狂叫）", fg="gray", font=("Microsoft JhengHei", 8)
        )
        self.ocr_status_label.pack()

        # 3. 剪貼簿偵測（保留原本功能）
        frame_clip = tk.LabelFrame(root, text="剪貼簿偵測（按 Ctrl+C 時觸發）", padx=10, pady=6)
        frame_clip.pack(fill="x", padx=15, pady=4)
        self.clip_toggle_btn = tk.Button(
            frame_clip, text="開啟剪貼簿監聽", bg="#2196F3", fg="white", command=self.toggle_clip
        )
        self.clip_toggle_btn.pack(fill="x", pady=2)

        # 4. 即時測試
        frame_say = tk.LabelFrame(root, text="即時測試 / 手動播報", padx=10, pady=6)
        frame_say.pack(fill="x", padx=15, pady=4)
        self.msg_entry = tk.Entry(frame_say, font=("Microsoft JhengHei", 10))
        self.msg_entry.insert(0, "警告，目標國家遭到攻擊，請立即支援")
        self.msg_entry.pack(fill="x", pady=2)
        tk.Button(
            frame_say, text="播放警報＋語音測試", bg="#f44336", fg="white", command=self.manual_announce
        ).pack(fill="x", pady=2)

        # 5. 快速倒數
        frame_timer = tk.LabelFrame(root, text="保護期 / 集結倒數提醒", padx=10, pady=6)
        frame_timer.pack(fill="x", padx=15, pady=4)
        t_row = tk.Frame(frame_timer)
        t_row.pack(fill="x")
        tk.Label(t_row, text="幾分鐘後提醒：").pack(side=tk.LEFT)
        self.min_entry = tk.Entry(t_row, width=6, justify="center")
        self.min_entry.insert(0, "5")
        self.min_entry.pack(side=tk.LEFT, padx=5)
        tk.Button(
            t_row, text="啟動倒數", command=self.start_timer, bg="#FF9800", fg="white"
        ).pack(side=tk.RIGHT)

        # 啟動背景執行緒
        threading.Thread(target=self.ocr_loop, daemon=True).start()
        threading.Thread(target=self.clipboard_loop, daemon=True).start()
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)

    def get_keywords(self):
        return [k.strip() for k in self.keyword_entry.get().split(",") if k.strip()]

    def select_region(self):
        self.root.withdraw()
        self.root.after(150, lambda: RegionSelector(self.root, self.on_region_selected))

    def on_region_selected(self, region):
        self.scan_region = region
        self.region_label.config(
            text=f"掃描區域：{region['width']}x{region['height']} (已設定)", fg="green"
        )
        self.root.deiconify()

    def toggle_ocr(self):
        if not self.ocr_monitoring:
            if not self.scan_region:
                messagebox.showwarning("尚未框選", "請先點「1. 框選聊天室」，用滑鼠圈出右邊的聊天室範圍！")
                return
            if self.ocr_engine is None:
                self.ocr_status_label.config(text="狀態：正在初始化辨識引擎...", fg="orange")
                self.root.update()
                self.ocr_engine = RapidOCR()
            self.ocr_monitoring = True
            self.ocr_toggle_btn.config(text="2. 停止自動掃描", bg="#f44336")
            self.ocr_status_label.config(text="狀態：自動掃描運作中（每 2 秒掃一次）", fg="green")
        else:
            self.ocr_monitoring = False
            self.ocr_toggle_btn.config(text="2. 開始自動掃描", bg="#4CAF50")
            self.ocr_status_label.config(text="狀態：已關閉", fg="gray")

    def toggle_clip(self):
        self.clip_monitoring = not self.clip_monitoring
        if self.clip_monitoring:
            self.last_clipboard = pyperclip.paste()
            self.clip_toggle_btn.config(text="停止剪貼簿監聽（運作中）", bg="#f44336")
        else:
            self.clip_toggle_btn.config(text="開啟剪貼簿監聽", bg="#2196F3")

    def play_alert_sound(self):
        winsound.Beep(1200, 180)
        time.sleep(0.05)
        winsound.Beep(1500, 220)

    def speak_worker(self, text, with_alarm=False):
        if with_alarm:
            self.play_alert_sound()
        try:
            engine = pyttsx3.init()
            engine.setProperty("rate", 175)
            engine.setProperty("volume", 1.0)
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

    def ocr_loop(self):
        with mss.mss() as sct:
            while self.running:
                if self.ocr_monitoring and self.scan_region and self.ocr_engine:
                    try:
                        img = np.array(sct.grab(self.scan_region))[:, :, :3]  # 去除 alpha 通道
                        result, _ = self.ocr_engine(img)
                        if result:
                            full_text = " ".join([item[1] for item in result])
                            now = time.time()
                            for kw in self.get_keywords():
                                if kw in full_text:
                                    # 同一關鍵字 15 秒內不重複叫
                                    if now - self.last_hit_time.get(kw, 0) > 15:
                                        self.last_hit_time[kw] = now
                                        self.speak_async(
                                            f"聊天室偵測到關鍵字：{kw}", with_alarm=True
                                        )
                                        break
                    except Exception as e:
                        print("OCR 錯誤：", e)
                time.sleep(2.0)

    def clipboard_loop(self):
        while self.running:
            if self.clip_monitoring:
                try:
                    current = pyperclip.paste().strip()
                    if current and current != self.last_clipboard:
                        self.last_clipboard = current
                        if any(k in current for k in self.get_keywords()):
                            self.speak_async(f"收到戰報：{current[:60]}", with_alarm=True)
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
                    f"時間到，你設定的 {mins:g} 分鐘倒數已經結束，請注意戰況", with_alarm=True
                )

        threading.Thread(target=timer_task, daemon=True).start()
        messagebox.showinfo("已啟動", f"將於 {mins:g} 分鐘後發出語音與警報提醒！")

    def on_close(self):
        self.running = False
        self.ocr_monitoring = False
        self.clip_monitoring = False
        self.root.destroy()


if __name__ == "__main__":
    root = tk.Tk()
    app = BattleAnnouncerApp(root)
    root.mainloop()
