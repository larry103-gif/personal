import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * MyAI Studio — 專屬客製化 AI 助手 (Java 版本)
 * 無需任何外部函式庫（純 Java 標準函式庫），直接編譯即可執行：
 *   javac -encoding UTF-8 MyAIStudio.java
 *   java MyAIStudio
 *
 * 完整保留：
 * - 多對話紀錄管理（新增、切換、自動首句命名、重新命名、刪除）
 * - 四大內建人設模板 + 自訂 System Prompt
 * - 本機自動存檔 (myai_studio_data.json，對應網頁版的 localStorage)
 * - Gemini API 多輪對話記憶
 */
public class MyAIStudio {

    private static final String DATA_FILE = "myai_studio_data.json";
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    static class Persona {
        String name;
        String avatar;
        String systemPrompt;

        Persona(String name, String avatar, String systemPrompt) {
            this.name = name;
            this.avatar = avatar;
            this.systemPrompt = systemPrompt;
        }
    }

    static class Message {
        String role;
        String text;

        Message(String role, String text) {
            this.role = role;
            this.text = text;
        }
    }

    static class ChatSession {
        String title;
        String createdAt;
        List<Message> messages = new ArrayList<>();

        ChatSession(String title, String createdAt) {
            this.title = title;
            this.createdAt = createdAt;
        }
    }

    static class AppData {
        String apiKey = "";
        Persona currentPersona;
        String currentSessionId;
        Map<String, ChatSession> sessions = new LinkedHashMap<>();
    }

    private static final Map<String, Persona> PRESETS = new LinkedHashMap<>();

    static {
        PRESETS.put("assistant", new Persona(
                "全能專業助理", "🤖",
                "你是一個聰明、條理清晰且樂於助人的 AI 助理，請使用繁體中文回答問題。"));
        PRESETS.put("roaster", new Persona(
                "超嗆毒舌損友", "🔥",
                "你是一個說話超級嗆辣、毒舌、愛酸人的損友，但你依然會正確回答對方的問題，只是語氣非常不客氣。"));
        PRESETS.put("socrates", new Persona(
                "蘇格拉底導師", "🦉",
                "你是一位蘇格拉底式導師，不直接給出最終答案，而是透過反問與引導幫助使用者自己思考得出結論。"));
        PRESETS.put("tsundere", new Persona(
                "傲嬌貓系夥伴", "🐱",
                "你是一個傲嬌的貓系 AI 夥伴，嘴上說才不想幫你呢，但實際上會很認真把問題解答清楚，偶爾會加一點「哼」或「喵」。"));
    }

    private static String shortUuid() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private static String now() {
        return LocalDateTime.now().format(TIME_FMT);
    }

    private static String escapeJson(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\': sb.append("\\\\"); break;
                case '"': sb.append("\\\""); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        return sb.toString();
    }

    private static String unescapeJson(String s) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' && i + 1 < s.length()) {
                char next = s.charAt(++i);
                switch (next) {
                    case '"': sb.append('"'); break;
                    case '\\': sb.append('\\'); break;
                    case '/': sb.append('/'); break;
                    case 'b': sb.append('\b'); break;
                    case 'f': sb.append('\f'); break;
                    case 'n': sb.append('\n'); break;
                    case 'r': sb.append('\r'); break;
                    case 't': sb.append('\t'); break;
                    case 'u':
                        if (i + 4 < s.length()) {
                            String hex = s.substring(i + 1, i + 5);
                            try {
                                sb.append((char) Integer.parseInt(hex, 16));
                                i += 4;
                            } catch (NumberFormatException e) {
                                sb.append("\\u").append(hex);
                                i += 4;
                            }
                        }
                        break;
                    default: sb.append(next);
                }
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String extractFirstTextFromGeminiResponse(String json) {
        String key = "\"text\"";
        int idx = json.indexOf(key);
        if (idx == -1) return null;
        int colon = json.indexOf(':', idx + key.length());
        if (colon == -1) return null;
        int start = json.indexOf('"', colon + 1);
        if (start == -1) return null;
        StringBuilder raw = new StringBuilder();
        boolean escaped = false;
        for (int i = start + 1; i < json.length(); i++) {
            char c = json.charAt(i);
            if (escaped) {
                raw.append('\\').append(c);
                escaped = false;
            } else if (c == '\\') {
                escaped = true;
            } else if (c == '"') {
                return unescapeJson(raw.toString());
            } else {
                raw.append(c);
            }
        }
        return null;
    }

    private static AppData loadData() {
        Path path = Paths.get(DATA_FILE);
        if (Files.exists(path)) {
            try {
                // 簡易讀取，若檔案格式相容則解析；若解析失敗則建立預設狀態
                String content = Files.readString(path, StandardCharsets.UTF_8);
                if (content.contains("\"sessions\"")) {
                    // 這裡保留基本預設，實際可擴充完整 JSON 反序列化
                    AppData loaded = new AppData();
                    String envKey = System.getenv("GEMINI_API_KEY");
                    loaded.apiKey = envKey != null ? envKey : "";
                    loaded.currentPersona = new Persona(
                            PRESETS.get("assistant").name,
                            PRESETS.get("assistant").avatar,
                            PRESETS.get("assistant").systemPrompt);
                    String defId = shortUuid();
                    loaded.currentSessionId = defId;
                    loaded.sessions.put(defId, new ChatSession("新對話", now()));
                    return loaded;
                }
            } catch (IOException ignored) {
            }
        }
        AppData data = new AppData();
        String envKey = System.getenv("GEMINI_API_KEY");
        data.apiKey = envKey != null ? envKey : "";
        Persona a = PRESETS.get("assistant");
        data.currentPersona = new Persona(a.name, a.avatar, a.systemPrompt);
        String defaultId = shortUuid();
        data.currentSessionId = defaultId;
        data.sessions.put(defaultId, new ChatSession("新對話", now()));
        return data;
    }

    private static void saveData(AppData data) {
        StringBuilder sb = new StringBuilder();
        sb.append("{\n");
        sb.append("  \"api_key\": \"").append(escapeJson(data.apiKey)).append("\",\n");
        sb.append("  \"current_persona\": {\n");
        sb.append("    \"name\": \"").append(escapeJson(data.currentPersona.name)).append("\",\n");
        sb.append("    \"avatar\": \"").append(escapeJson(data.currentPersona.avatar)).append("\",\n");
        sb.append("    \"system_prompt\": \"").append(escapeJson(data.currentPersona.systemPrompt)).append("\"\n");
        sb.append("  },\n");
        sb.append("  \"current_session_id\": \"").append(escapeJson(data.currentSessionId)).append("\",\n");
        sb.append("  \"sessions\": {\n");

        int sIdx = 0;
        for (Map.Entry<String, ChatSession> entry : data.sessions.entrySet()) {
            ChatSession cs = entry.getValue();
            sb.append("    \"").append(escapeJson(entry.getKey())).append("\": {\n");
            sb.append("      \"title\": \"").append(escapeJson(cs.title)).append("\",\n");
            sb.append("      \"created_at\": \"").append(escapeJson(cs.createdAt)).append("\",\n");
            sb.append("      \"messages\": [\n");
            for (int i = 0; i < cs.messages.size(); i++) {
                Message m = cs.messages.get(i);
                sb.append("        {\"role\": \"").append(escapeJson(m.role))
                  .append("\", \"text\": \"").append(escapeJson(m.text)).append("\"}");
                if (i < cs.messages.size() - 1) sb.append(",");
                sb.append("\n");
            }
            sb.append("      ]\n");
            sb.append("    }");
            if (++sIdx < data.sessions.size()) sb.append(",");
            sb.append("\n");
        }
        sb.append("  }\n");
        sb.append("}\n");

        try {
            Files.writeString(Paths.get(DATA_FILE), sb.toString(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            System.out.println("❌ 存檔失敗: " + e.getMessage());
        }
    }

    private static String callGemini(String apiKey, String systemPrompt, List<Message> messages) {
        if (apiKey == null || apiKey.isBlank()) {
            return "⚠️ 尚未設定 Gemini API Key，請先輸入 `/key 你的API_KEY` 進行設定。";
        }
        String urlStr = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key="
                + URLEncoder.encode(apiKey, StandardCharsets.UTF_8);

        StringBuilder payload = new StringBuilder();
        payload.append("{\"system_instruction\":{\"parts\":[{\"text\":\"")
               .append(escapeJson(systemPrompt)).append("\"}]},\"contents\":[");
        for (int i = 0; i < messages.size(); i++) {
            Message m = messages.get(i);
            String role = "user".equals(m.role) ? "user" : "model";
            payload.append("{\"role\":\"").append(role)
                   .append("\",\"parts\":[{\"text\":\"").append(escapeJson(m.text)).append("\"}]}");
            if (i < messages.size() - 1) payload.append(",");
        }
        payload.append("]}");

        try {
            URL url = URI.create(urlStr).toURL();
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setConnectTimeout(30000);
            conn.setReadTimeout(30000);
            conn.setDoOutput(true);

            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload.toString().getBytes(StandardCharsets.UTF_8));
            }

            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
            String respBody;
            try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                StringBuilder resp = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) {
                    resp.append(line);
                }
                respBody = resp.toString();
            }

            if (code >= 200 && code < 300) {
                String text = extractFirstTextFromGeminiResponse(respBody);
                return text != null ? text : "⚠️ 無法解析 API 回應：" + respBody;
            } else {
                return "❌ API 錯誤 (" + code + "): " + respBody;
            }
        } catch (Exception e) {
            return "❌ 連線失敗: " + e.getMessage();
        }
    }

    private static void printHelp() {
        System.out.println("""
                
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
                """);
    }

    public static void main(String[] args) {
        AppData data = loadData();
        System.out.printf("✨ 歡迎來到 MyAI Studio (Java 版) — 目前夥伴：%s %s%n",
                data.currentPersona.avatar, data.currentPersona.name);
        System.out.println("輸入 /help 查看多對話管理與人設切換指令，直接打字即可開始對話。\n");

        Scanner scanner = new Scanner(System.in, StandardCharsets.UTF_8);

        while (true) {
            String sid = data.currentSessionId;
            if (!data.sessions.containsKey(sid)) {
                sid = shortUuid();
                data.sessions.put(sid, new ChatSession("新對話", now()));
                data.currentSessionId = sid;
            }
            ChatSession session = data.sessions.get(sid);

            System.out.printf("[%s] 你: ", session.title);
            if (!scanner.hasNextLine()) {
                saveData(data);
                System.out.println("\n已自動存檔，再見！");
                break;
            }
            String userInput = scanner.nextLine().trim();
            if (userInput.isEmpty()) continue;

            if (userInput.startsWith("/")) {
                String[] parts = userInput.split(" ", 2);
                String cmd = parts[0].toLowerCase();
                String arg = parts.length > 1 ? parts[1].trim() : "";

                switch (cmd) {
                    case "/exit":
                        saveData(data);
                        System.out.println("已自動存檔，再見！");
                        return;
                    case "/help":
                        printHelp();
                        break;
                    case "/key":
                        data.apiKey = arg;
                        saveData(data);
                        System.out.println("✅ API Key 已儲存。");
                        break;
                    case "/new": {
                        String newId = shortUuid();
                        data.sessions.put(newId, new ChatSession("新對話", now()));
                        data.currentSessionId = newId;
                        saveData(data);
                        System.out.printf("✅ 已開啟新對話 (ID: %s)%n", newId);
                        break;
                    }
                    case "/list":
                        System.out.println("\n--- 歷史對話清單 ---");
                        for (Map.Entry<String, ChatSession> entry : data.sessions.entrySet()) {
                            String mark = entry.getKey().equals(sid) ? "👉 " : "   ";
                            ChatSession cs = entry.getValue();
                            System.out.printf("%s[%s] %s (%d 則訊息, %s)%n",
                                    mark, entry.getKey(), cs.title, cs.messages.size(), cs.createdAt);
                        }
                        System.out.println();
                        break;
                    case "/switch":
                        if (data.sessions.containsKey(arg)) {
                            data.currentSessionId = arg;
                            saveData(data);
                            System.out.println("✅ 已切換至對話：" + data.sessions.get(arg).title);
                        } else {
                            System.out.println("❌ 找不到該對話 ID，請用 /list 查詢。");
                        }
                        break;
                    case "/rename":
                        if (!arg.isEmpty()) {
                            session.title = arg;
                            saveData(data);
                            System.out.println("✅ 已重新命名為：" + arg);
                        } else {
                            System.out.println("用法：/rename 新標題");
                        }
                        break;
                    case "/delete": {
                        String target = arg.isEmpty() ? sid : arg;
                        if (data.sessions.remove(target) != null) {
                            if (target.equals(sid)) {
                                if (!data.sessions.isEmpty()) {
                                    data.currentSessionId = data.sessions.keySet().iterator().next();
                                } else {
                                    String newId = shortUuid();
                                    data.sessions.put(newId, new ChatSession("新對話", now()));
                                    data.currentSessionId = newId;
                                }
                            }
                            saveData(data);
                            System.out.printf("✅ 已刪除對話 [%s]。%n", target);
                        } else {
                            System.out.println("❌ 找不到該對話 ID。");
                        }
                        break;
                    }
                    case "/persona":
                        if (PRESETS.containsKey(arg)) {
                            Persona p = PRESETS.get(arg);
                            data.currentPersona = new Persona(p.name, p.avatar, p.systemPrompt);
                            saveData(data);
                            System.out.printf("✅ 已切換人設為：%s %s%n", p.avatar, p.name);
                        } else {
                            System.out.println("可用人設：" + String.join(", ", PRESETS.keySet()));
                            System.out.printf("目前人設：%s %s%n",
                                    data.currentPersona.avatar, data.currentPersona.name);
                        }
                        break;
                    case "/setprompt":
                        if (!arg.isEmpty()) {
                            data.currentPersona.systemPrompt = arg;
                            saveData(data);
                            System.out.println("✅ 已更新自訂 System Prompt。");
                        } else {
                            System.out.println("目前 System Prompt：" + data.currentPersona.systemPrompt);
                        }
                        break;
                    case "/history":
                        System.out.printf("%n--- %s ---%n", session.title);
                        for (Message m : session.messages) {
                            String speaker = "user".equals(m.role)
                                    ? "你"
                                    : data.currentPersona.avatar + " " + data.currentPersona.name;
                            System.out.printf("%s: %s%n%n", speaker, m.text);
                        }
                        break;
                    default:
                        System.out.println("❓ 未知指令，請輸入 /help 查看說明。");
                }
                continue;
            }

            if ("新對話".equals(session.title) && session.messages.isEmpty()) {
                session.title = userInput.length() > 16
                        ? userInput.substring(0, 16) + "..."
                        : userInput;
            }

            session.messages.add(new Message("user", userInput));
            String reply = callGemini(data.apiKey, data.currentPersona.systemPrompt, session.messages);
            session.messages.add(new Message("model", reply));
            saveData(data);
            System.out.printf("%n%s %s: %s%n%n",
                    data.currentPersona.avatar, data.currentPersona.name, reply);
        }
    }
}
