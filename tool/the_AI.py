#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MyAI Studio — 專屬客製化 AI 助手 (Python 版本)
完整保留：
- 多對話紀錄管理（新增、切換、自動首句命名、重新命名、刪除）
- 四大內建人設模板 + 自訂 AI 名稱、頭像、System Prompt
- 本機自動存檔 (myai_studio_data.json，對應網頁版的 localStorage)
- Gemini API 多輪對話記憶
"""

import json
import os
import uuid
import urllib.request
import urllib.error
from datetime import datetime

DATA_FILE = "myai_studio_data.json"

PRESETS = {
    "assistant": {
        "name": "全能專業助理",
        "avatar": "🤖",
        "system_prompt": "你是一個聰明、條理清晰且樂於助人的 AI 助理，請使用繁體中文回答問題。"
    },
    "roaster": {
        "name": "超嗆毒舌損友",
        "avatar": "🔥",
        "system_prompt": "你是一個說話超級嗆辣、毒舌、愛酸人的損友，但你依然會正確回答對方的問題，只是語氣非常不客氣。"
    },
    "socrates": {
        "name": "蘇格拉底導師",
        "avatar": "🦉",
        "system_prompt": "你是一位蘇格拉底式導師，不直接給出最終答案，而是透過反問與引導幫助使用者自己思考得出結論。"
    },
    "tsundere": {
        "name": "傲嬌貓系夥伴",
        "avatar": "🐱",
        "system_prompt": "你是一個傲嬌的貓系 AI 夥伴，嘴上說才不想幫你呢，但實際上會很認真把問題解答清楚，偶爾會加一點「哼」或「喵」。"
    }
}

def load_data():
    if os.path.exists(DATA_FILE):
        try:
            with open(DATA_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    default_id = str(uuid.uuid4())[:8]
    return {
        "api_key": os.environ.get("GEMINI_API_KEY", ""),
        "current_persona": dict(PRESETS["assistant"]),
        "current_session_id": default_id,
        "sessions": {
            default_id: {
                "title": "新對話",
                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
                "messages": []
            }
        }
    }

def save_data(data):
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def call_gemini(api_key, system_prompt, messages):
    if not api_key:
        return "⚠️ 尚未設定 Gemini API Key，請先輸入 `/key 你的API_KEY` 進行設定。"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    contents = []
    for m in messages:
        role = "user" if m["role"] == "user" else "model"
        contents.append({"role": role, "parts": [{"text": m["text"]}]})
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": contents
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            return result["candidates"][0]["content"]["parts"][0]["text"]
    except urllib.error.HTTPError as e:
        return f"❌ API 錯誤 ({e.code}): {e.read().decode('utf-8', errors='ignore')}"
    except Exception as e:
        return f"❌ 連線失敗: {e}"

def print_help():
    print("""
=== MyAI Studio 指令清單 ===
  /new                 開啟新對話
  /list                列出所有歷史對話
  /switch <編號>       切換到指定對話
  /rename <新標題>     重新命名目前對話
  /delete <編號>       刪除指定對話
  /persona             查看或切換內建人設 (assistant / roaster / socrates / tsundere)
  /setprompt <提示詞>  自訂 System Prompt
  /key <API_KEY>       設定並儲存 Gemini API Key
  /history             顯示目前對話完整紀錄
  /help                顯示此說明
  /exit                離開程式
============================
""")

def main():
    data = load_data()
    p = data["current_persona"]
    print(f"✨ 歡迎來到 MyAI Studio (Python 版) — 目前夥伴：{p['avatar']} {p['name']}")
    print("輸入 /help 查看多對話管理與人設切換指令，直接打字即可開始對話。\n")

    while True:
        sid = data["current_session_id"]
        if sid not in data["sessions"]:
            sid = str(uuid.uuid4())[:8]
            data["sessions"][sid] = {
                "title": "新對話",
                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
                "messages": []
            }
            data["current_session_id"] = sid
        session = data["sessions"][sid]

        try:
            user_input = input(f"[{session['title']}] 你: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\n已自動存檔，再見！")
            save_data(data)
            break

        if not user_input:
            continue

        if user_input.startswith("/"):
            parts = user_input.split(" ", 1)
            cmd = parts[0].lower()
            arg = parts[1].strip() if len(parts) > 1 else ""

            if cmd == "/exit":
                save_data(data)
                print("已自動存檔，再見！")
                break
            elif cmd == "/help":
                print_help()
            elif cmd == "/key":
                data["api_key"] = arg
                save_data(data)
                print("✅ API Key 已儲存。")
            elif cmd == "/new":
                new_id = str(uuid.uuid4())[:8]
                data["sessions"][new_id] = {
                    "title": "新對話",
                    "created_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
                    "messages": []
                }
                data["current_session_id"] = new_id
                save_data(data)
                print(f"✅ 已開啟新對話 (ID: {new_id})")
            elif cmd == "/list":
                print("\n--- 歷史對話清單 ---")
                for k, v in data["sessions"].items():
                    mark = "👉 " if k == sid else "   "
                    print(f"{mark}[{k}] {v['title']} ({len(v['messages'])} 則訊息, {v['created_at']})")
                print()
            elif cmd == "/switch":
                if arg in data["sessions"]:
                    data["current_session_id"] = arg
                    save_data(data)
                    print(f"✅ 已切換至對話：{data['sessions'][arg]['title']}")
                else:
                    print("❌ 找不到該對話 ID，請用 /list 查詢。")
            elif cmd == "/rename":
                if arg:
                    session["title"] = arg
                    save_data(data)
                    print(f"✅ 已重新命名為：{arg}")
                else:
                    print("用法：/rename 新標題")
            elif cmd == "/delete":
                target = arg or sid
                if target in data["sessions"]:
                    del data["sessions"][target]
                    if target == sid:
                        if data["sessions"]:
                            data["current_session_id"] = next(iter(data["sessions"]))
                        else:
                            new_id = str(uuid.uuid4())[:8]
                            data["sessions"][new_id] = {
                                "title": "新對話",
                                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
                                "messages": []
                            }
                            data["current_session_id"] = new_id
                    save_data(data)
                    print(f"✅ 已刪除對話 [{target}]。")
                else:
                    print("❌ 找不到該對話 ID。")
            elif cmd == "/persona":
                if arg in PRESETS:
                    data["current_persona"] = dict(PRESETS[arg])
                    save_data(data)
                    p = data["current_persona"]
                    print(f"✅ 已切換人設為：{p['avatar']} {p['name']}")
                else:
                    print("可用人設：", ", ".join(PRESETS.keys()))
                    print(f"目前人設：{data['current_persona']['avatar']} {data['current_persona']['name']}")
            elif cmd == "/setprompt":
                if arg:
                    data["current_persona"]["system_prompt"] = arg
                    save_data(data)
                    print("✅ 已更新自訂 System Prompt。")
                else:
                    print(f"目前 System Prompt：{data['current_persona']['system_prompt']}")
            elif cmd == "/history":
                print(f"\n--- {session['title']} ---")
                for m in session["messages"]:
                    speaker = "你" if m["role"] == "user" else f"{data['current_persona']['avatar']} {data['current_persona']['name']}"
                    print(f"{speaker}: {m['text']}\n")
            else:
                print("❓ 未知指令，請輸入 /help 查看說明。")
            continue

        if session["title"] == "新對話" and not session["messages"]:
            session["title"] = user_input[:16] + ("..." if len(user_input) > 16 else "")

        session["messages"].append({"role": "user", "text": user_input})
        p = data["current_persona"]
        reply = call_gemini(data["api_key"], p["system_prompt"], session["messages"])
        session["messages"].append({"role": "model", "text": reply})
        save_data(data)
        print(f"\n{p['avatar']} {p['name']}: {reply}\n")

if __name__ == "__main__":
    main()
```[cite: 1]

### 執行方式
```bash
python myai_studio.py
