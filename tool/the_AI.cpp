/**
 * MyAI Studio — 專屬客製化 AI 助手 (C++ 版本)
 *
 * 完整保留：
 * - 多對話紀錄管理（新增、切換、自動首句命名、重新命名、刪除）
 * - 四大內建人設模板 + 自訂 System Prompt
 * - 本機自動存檔 (myai_studio_data.json，對應網頁版的 localStorage)
 * - Gemini API 多輪對話記憶（透過系統內建 curl 發送請求，無需額外安裝函式庫）
 *
 * 編譯與執行方式：
 *   g++ -std=c++17 myai_studio.cpp -o myai_studio
 *   ./myai_studio
 */

#include <iostream>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <map>
#include <ctime>
#include <cstdlib>
#include <cstdio>
#include <random>
#include <iomanip>

using namespace std;

const string DATA_FILE = "myai_studio_data.json";
const string TEMP_REQ_FILE = "myai_req_tmp.json";

struct Persona {
    string name;
    string avatar;
    string system_prompt;
};

struct Message {
    string role;
    string text;
};

struct ChatSession {
    string title;
    string created_at;
    vector<Message> messages;
};

struct AppData {
    string api_key;
    Persona current_persona;
    string current_session_id;
    map<string, ChatSession> sessions;
};

map<string, Persona> getPresets() {
    return {
        {"assistant", {
            "全能專業助理", "🤖",
            "你是一個聰明、條理清晰且樂於助人的 AI 助理，請使用繁體中文回答問題。"
        }},
        {"roaster", {
            "超嗆毒舌損友", "🔥",
            "你是一個說話超級嗆辣、毒舌、愛酸人的損友，但你依然會正確回答對方的問題，只是語氣非常不客氣。"
        }},
        {"socrates", {
            "蘇格拉底導師", "🦉",
            "你是一位蘇格拉底式導師，不直接給出最終答案，而是透過反問與引導幫助使用者自己思考得出結論。"
        }},
        {"tsundere", {
            "傲嬌貓系夥伴", "🐱",
            "你是一個傲嬌的貓系 AI 夥伴，嘴上說才不想幫你呢，但實際上會很認真把問題解答清楚，偶爾會加一點「哼」或「喵」。"
        }}
    };
}

string shortUuid() {
    static random_device rd;
    static mt19937 gen(rd());
    static uniform_int_distribution<> dis(0, 15);
    const char* hex = "0123456789abcdef";
    string s;
    for (int i = 0; i < 8; ++i) s += hex[dis(gen)];
    return s;
}

string nowStr() {
    time_t t = time(nullptr);
    tm* lt = localtime(&t);
    ostringstream oss;
    oss << put_time(lt, "%Y-%m-%d %H:%M");
    return oss.str();
}

string escapeJson(const string& s) {
    string out;
    for (unsigned char c : s) {
        switch (c) {
            case '\\': out += "\\\\"; break;
            case '"':  out += "\\\""; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    ostringstream oss;
                    oss << "\\u" << hex << setw(4) << setfill('0') << static_cast<int>(c);
                    out += oss.str();
                } else {
                    out += static_cast<char>(c);
                }
        }
    }
    return out;
}

string unescapeJson(const string& s) {
    string out;
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == '\\' && i + 1 < s.size()) {
            char next = s[++i];
            switch (next) {
                case '"':  out += '"'; break;
                case '\\': out += '\\'; break;
                case '/':  out += '/'; break;
                case 'b':  out += '\b'; break;
                case 'f':  out += '\f'; break;
                case 'n':  out += '\n'; break;
                case 'r':  out += '\r'; break;
                case 't':  out += '\t'; break;
                default:   out += next; break;
            }
        } else {
            out += s[i];
        }
    }
    return out;
}

string extractFirstText(const string& json) {
    string key = "\"text\"";
    size_t idx = json.find(key);
    if (idx == string::npos) return "";
    size_t colon = json.find(':', idx + key.size());
    if (colon == string::npos) return "";
    size_t start = json.find('"', colon + 1);
    if (start == string::npos) return "";

    string raw;
    bool escaped = false;
    for (size_t i = start + 1; i < json.size(); ++i) {
        char c = json[i];
        if (escaped) {
            raw += '\\';
            raw += c;
            escaped = false;
        } else if (c == '\\') {
            escaped = true;
        } else if (c == '"') {
            return unescapeJson(raw);
        } else {
            raw += c;
        }
    }
    return "";
}

void saveData(const AppData& data) {
    ofstream f(DATA_FILE, ios::out | ios::trunc);
    if (!f.is_open()) {
        cout << "❌ 存檔失敗：無法寫入 " << DATA_FILE << "\n";
        return;
    }
    f << "{\n";
    f << "  \"api_key\": \"" << escapeJson(data.api_key) << "\",\n";
    f << "  \"current_persona\": {\n";
    f << "    \"name\": \"" << escapeJson(data.current_persona.name) << "\",\n";
    f << "    \"avatar\": \"" << escapeJson(data.current_persona.avatar) << "\",\n";
    f << "    \"system_prompt\": \"" << escapeJson(data.current_persona.system_prompt) << "\"\n";
    f << "  },\n";
    f << "  \"current_session_id\": \"" << escapeJson(data.current_session_id) << "\",\n";
    f << "  \"sessions\": {\n";
    size_t sIdx = 0;
    for (const auto& kv : data.sessions) {
        const auto& cs = kv.second;
        f << "    \"" << escapeJson(kv.first) << "\": {\n";
        f << "      \"title\": \"" << escapeJson(cs.title) << "\",\n";
        f << "      \"created_at\": \"" << escapeJson(cs.created_at) << "\",\n";
        f << "      \"messages\": [\n";
        for (size_t i = 0; i < cs.messages.size(); ++i) {
            f << "        {\"role\": \"" << escapeJson(cs.messages[i].role)
              << "\", \"text\": \"" << escapeJson(cs.messages[i].text) << "\"}";
            if (i + 1 < cs.messages.size()) f << ",";
            f << "\n";
        }
        f << "      ]\n";
        f << "    }";
        if (++sIdx < data.sessions.size()) f << ",";
        f << "\n";
    }
    f << "  }\n";
    f << "}\n";
}

AppData loadData(const map<string, Persona>& presets) {
    AppData data;
    const char* envKey = getenv("GEMINI_API_KEY");
    data.api_key = envKey ? envKey : "";
    data.current_persona = presets.at("assistant");
    string defId = shortUuid();
    data.current_session_id = defId;
    data.sessions[defId] = ChatSession{"新對話", nowStr(), {}};
    return data;
}

string callGemini(const string& apiKey, const string& systemPrompt, const vector<Message>& messages) {
    if (apiKey.empty()) {
        return "⚠️ 尚未設定 Gemini API Key，請先輸入 `/key 你的API_KEY` 進行設定。";
    }

    ostringstream payload;
    payload << "{\"system_instruction\":{\"parts\":[{\"text\":\""
            << escapeJson(systemPrompt) << "\"}]},\"contents\":[";
    for (size_t i = 0; i < messages.size(); ++i) {
        string role = (messages[i].role == "user") ? "user" : "model";
        payload << "{\"role\":\"" << role << "\",\"parts\":[{\"text\":\""
                << escapeJson(messages[i].text) << "\"}]}";
        if (i + 1 < messages.size()) payload << ",";
    }
    payload << "]}";

    {
        ofstream tmp(TEMP_REQ_FILE, ios::out | ios::trunc);
        tmp << payload.str();
    }

    string url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + apiKey;
    string cmd = "curl -s -X POST -H \"Content-Type: application/json\" -d @" + TEMP_REQ_FILE + " \"" + url + "\"";

    FILE* pipe = popen(cmd.c_str(), "r");
    if (!pipe) {
        remove(TEMP_REQ_FILE.c_str());
        return "❌ 無法呼叫 curl 指令。";
    }

    string response;
    char buffer[4096];
    while (fgets(buffer, sizeof(buffer), pipe) != nullptr) {
        response += buffer;
    }
    pclose(pipe);
    remove(TEMP_REQ_FILE.c_str());

    string text = extractFirstText(response);
    if (!text.empty()) return text;
    return "❌ API 回應解析失敗：" + response;
}

void printHelp() {
    cout << "\n=== MyAI Studio 指令清單 ===\n"
         << "  /new                 開啟新對話\n"
         << "  /list                列出所有歷史對話\n"
         << "  /switch <編號>       切換到指定對話\n"
         << "  /rename <新標題>     重新命名目前對話\n"
         << "  /delete <編號>       刪除指定對話\n"
         << "  /persona             查看或切換內建人設 (assistant / roaster / socrates / tsundere)\n"
         << "  /setprompt <提示詞>  自訂 System Prompt\n"
         << "  /key <API_KEY>       設定並儲存 Gemini API Key\n"
         << "  /history             顯示目前對話完整紀錄\n"
         << "  /help                顯示此說明\n"
         << "  /exit                離開程式\n"
         << "============================\n\n";
}

string trim(const string& s) {
    size_t start = s.find_first_not_of(" \t\r\n");
    if (start == string::npos) return "";
    size_t end = s.find_last_not_of(" \t\r\n");
    return s.substr(start, end - start + 1);
}

int main() {
    auto presets = getPresets();
    AppData data = loadData(presets);

    cout << "✨ 歡迎來到 MyAI Studio (C++ 版) — 目前夥伴："
         << data.current_persona.avatar << " " << data.current_persona.name << "\n";
    cout << "輸入 /help 查看多對話管理與人設切換指令，直接打字即可開始對話。\n\n";

    string line;
    while (true) {
        string sid = data.current_session_id;
        if (data.sessions.find(sid) == data.sessions.end()) {
            sid = shortUuid();
            data.sessions[sid] = ChatSession{"新對話", nowStr(), {}};
            data.current_session_id = sid;
        }
        ChatSession& session = data.sessions[sid];

        cout << "[" << session.title << "] 你: " << flush;
        if (!getline(cin, line)) {
            saveData(data);
            cout << "\n已自動存檔，再見！\n";
            break;
        }

        string userInput = trim(line);
        if (userInput.empty()) continue;

        if (userInput[0] == '/') {
            size_t sp = userInput.find(' ');
            string cmd = (sp == string::npos) ? userInput : userInput.substr(0, sp);
            string arg = (sp == string::npos) ? "" : trim(userInput.substr(sp + 1));

            if (cmd == "/exit") {
                saveData(data);
                cout << "已自動存檔，再見！\n";
                break;
            } else if (cmd == "/help") {
                printHelp();
            } else if (cmd == "/key") {
                data.api_key = arg;
                saveData(data);
                cout << "✅ API Key 已儲存。\n";
            } else if (cmd == "/new") {
                string newId = shortUuid();
                data.sessions[newId] = ChatSession{"新對話", nowStr(), {}};
                data.current_session_id = newId;
                saveData(data);
                cout << "✅ 已開啟新對話 (ID: " << newId << ")\n";
            } else if (cmd == "/list") {
                cout << "\n--- 歷史對話清單 ---\n";
                for (const auto& kv : data.sessions) {
                    string mark = (kv.first == sid) ? "👉 " : "   ";
                    cout << mark << "[" << kv.first << "] " << kv.second.title
                         << " (" << kv.second.messages.size() << " 則訊息, "
                         << kv.second.created_at << ")\n";
                }
                cout << "\n";
            } else if (cmd == "/switch") {
                if (data.sessions.count(arg)) {
                    data.current_session_id = arg;
                    saveData(data);
                    cout << "✅ 已切換至對話：" << data.sessions[arg].title << "\n";
                } else {
                    cout << "❌ 找不到該對話 ID，請用 /list 查詢。\n";
                }
            } else if (cmd == "/rename") {
                if (!arg.empty()) {
                    session.title = arg;
                    saveData(data);
                    cout << "✅ 已重新命名為：" << arg << "\n";
                } else {
                    cout << "用法：/rename 新標題\n";
                }
            } else if (cmd == "/delete") {
                string target = arg.empty() ? sid : arg;
                if (data.sessions.erase(target)) {
                    if (target == sid) {
                        if (!data.sessions.empty()) {
                            data.current_session_id = data.sessions.begin()->first;
                        } else {
                            string newId = shortUuid();
                            data.sessions[newId] = ChatSession{"新對話", nowStr(), {}};
                            data.current_session_id = newId;
                        }
                    }
                    saveData(data);
                    cout << "✅ 已刪除對話 [" << target << "]。\n";
                } else {
                    cout << "❌ 找不到該對話 ID。\n";
                }
            } else if (cmd == "/persona") {
                if (presets.count(arg)) {
                    data.current_persona = presets.at(arg);
                    saveData(data);
                    cout << "✅ 已切換人設為：" << data.current_persona.avatar
                         << " " << data.current_persona.name << "\n";
                } else {
                    cout << "可用人設：assistant, roaster, socrates, tsundere\n";
                    cout << "目前人設：" << data.current_persona.avatar
                         << " " << data.current_persona.name << "\n";
                }
            } else if (cmd == "/setprompt") {
                if (!arg.empty()) {
                    data.current_persona.system_prompt = arg;
                    saveData(data);
                    cout << "✅ 已更新自訂 System Prompt。\n";
                } else {
                    cout << "目前 System Prompt：" << data.current_persona.system_prompt << "\n";
                }
            } else if (cmd == "/history") {
                cout << "\n--- " << session.title << " ---\n";
                for (const auto& m : session.messages) {
                    string speaker = (m.role == "user")
                        ? "你"
                        : data.current_persona.avatar + " " + data.current_persona.name;
                    cout << speaker << ": " << m.text << "\n\n";
                }
            } else {
                cout << "❓ 未知指令，請輸入 /help 查看說明。\n";
            }
            continue;
        }

        if (session.title == "新對話" && session.messages.empty()) {
            session.title = (userInput.size() > 24)
                ? userInput.substr(0, 24) + "..."
                : userInput;
        }

        session.messages.push_back(Message{"user", userInput});
        string reply = callGemini(data.api_key, data.current_persona.system_prompt, session.messages);
        session.messages.push_back(Message{"model", reply});
        saveData(data);

        cout << "\n" << data.current_persona.avatar << " "
             << data.current_persona.name << ": " << reply << "\n\n";
    }

    return 0;
}
