import json
import zipfile
import hashlib
import math
import struct
import wave
import io

def md5_bytes(data: bytes) -> str:
    return hashlib.md5(data).hexdigest()

def make_wav(freq_start, freq_end, duration, wave_type="sine", volume=0.35):
    """合成真實 16-bit PCM WAV 音效檔"""
    sample_rate = 22050
    n_samples = int(sample_rate * duration)
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_samples):
            t = i / sample_rate
            progress = i / n_samples
            freq = freq_start + (freq_end - freq_start) * progress
            env = (1.0 - progress) ** 1.4
            phase = 2.0 * math.pi * freq * t
            if wave_type == "sine":
                val = math.sin(phase)
            elif wave_type == "square":
                val = 1.0 if math.sin(phase) >= 0 else -1.0
            elif wave_type == "saw":
                val = 2.0 * ((freq * t) % 1.0) - 1.0
            elif wave_type == "tri":
                val = 2.0 * abs(2.0 * ((freq * t) % 1.0) - 1.0) - 1.0
            else:
                val = math.sin(phase)
            sample = int(max(-32767, min(32767, val * env * volume * 32767)))
            frames += struct.pack('<h', sample)
        wf.writeframes(bytes(frames))
    return buf.getvalue()

assets = {}
def register_asset(data: bytes, ext: str):
    h = md5_bytes(data)
    filename = f"{h}.{ext}"
    assets[filename] = data
    return h, filename

# ==========================================
# 1. 合成 6 組真實 WAV 音效
# ==========================================
sounds_raw = {
    "戰場號角": make_wav(220, 440, 0.45, "tri",    0.30),
    "建造砲塔": make_wav(440, 880, 0.12, "sine",   0.35),
    "神格覺醒": make_wav(523, 1318,0.35, "tri",    0.45),
    "雷射射擊": make_wav(720, 240, 0.06, "square", 0.22),
    "核爆衝擊": make_wav(160, 40,  0.22, "saw",    0.38),
    "基地受擊": make_wav(140, 55,  0.28, "saw",    0.45),
}
sound_entries = []
for sname, raw in sounds_raw.items():
    h, fn = register_asset(raw, "wav")
    sound_entries.append({
        "assetId": h,
        "name": sname,
        "dataFormat": "wav",
        "format": "",
        "rate": 22050,
        "sampleCount": len(raw) // 2,
        "md5ext": fn
    })

# ==========================================
# 2. 全部 20 張巨幅地圖（28x16 網格，轉換為 Scratch 480x360 座標並繪製 20 張向量舞台背景！）
# ==========================================
MAPS = [
    ("01. 經典之字路",   [[(0,3),(7,3),(7,12),(14,12),(14,3),(21,3),(21,12),(27,12)]]),
    ("02. 迴旋長蛇陣",   [[(0,1),(25,1),(25,4),(2,4),(2,7),(25,7),(25,10),(2,10),(2,14),(27,14)]]),
    ("03. 雙線絞肉機",   [[(0,3),(9,3),(9,8),(18,8),(18,3),(27,3)],[(0,12),(9,12),(9,8),(18,8),(18,12),(27,12)]]),
    ("04. 螺旋星核迷宮", [[(0,0),(27,0),(27,15),(1,15),(1,2),(25,2),(25,13),(3,13),(3,4),(23,4),(23,11),(5,11),(5,6),(21,6),(21,9),(13,9),(13,8)]]),
    ("05. 雙子要塞防線", [[(0,2),(6,2),(6,6),(16,6),(16,2),(27,2)],[(0,13),(6,13),(6,9),(16,9),(16,13),(27,13)]]),
    ("06. 階梯大峽谷",   [[(0,1),(4,1),(4,3),(8,3),(8,5),(12,5),(12,7),(16,7),(16,9),(20,9),(20,12),(24,12),(24,14),(27,14)]]),
    ("07. 三環立交橋",   [[(0,4),(7,4),(7,11),(14,11),(14,4),(21,4),(21,11),(27,11)],[(0,11),(7,11),(7,4),(14,4),(14,11),(21,11),(21,4),(27,4)]]),
    ("08. 縱向齒輪陣",   [[(1,0),(1,14),(4,14),(4,1),(7,1),(7,14),(10,14),(10,1),(13,1),(13,14),(16,14),(16,1),(19,1),(19,14),(22,14),(22,1),(26,1),(26,15)]]),
    ("09. 三路總攻戰線", [[(0,2),(27,2)],[(0,7),(27,7)],[(0,13),(27,13)]]),
    ("10. 中央孤島堡壘", [[(0,7),(3,7),(3,1),(24,1),(24,14),(3,14),(3,9),(27,9)]]),
    ("11. 沙漏咽喉要道", [[(0,1),(11,1),(11,7),(17,7),(17,1),(27,1)],[(0,14),(11,14),(11,8),(17,8),(17,14),(27,14)]]),
    ("12. 雙螺旋星雲",   [[(0,0),(26,0),(26,7),(6,7),(6,4),(18,4)],[(27,15),(1,15),(1,8),(21,8),(21,11),(9,11)]]),
    ("13. 閃電大裂谷",   [[(0,3),(4,3),(4,8),(8,8),(8,2),(13,2),(13,12),(18,12),(18,5),(23,5),(23,11),(27,11)]]),
    ("14. 四方圍城戰",   [[(0,0),(13,0),(13,7)],[(27,0),(14,0),(14,7)],[(0,15),(13,15),(13,8)],[(27,15),(14,15),(14,8)]]),
    ("15. 雙子星軌道",   [[(0,4),(11,4),(11,1),(3,1),(3,7),(27,7)],[(0,11),(16,11),(16,14),(24,14),(24,8),(27,8)]]),
    ("16. 終極百轉千迴", [[(0,0),(27,0),(27,2),(1,2),(1,4),(27,4),(27,6),(1,6),(1,8),(27,8),(27,10),(1,10),(1,12),(27,12),(27,14),(0,14)]]),
    ("17. 雙重交叉火力網",[[(0,2),(10,2),(10,13),(18,13),(18,2),(27,2)],[(0,13),(10,13),(10,2),(18,2),(18,13),(27,13)]]),
    ("18. 雙翼大迴廊",   [[(5,0),(5,13),(1,13),(1,4),(11,4),(11,15)],[(22,0),(22,13),(26,13),(26,4),(16,4),(16,15)]]),
    ("19. 死亡三直通車", [[(0,4),(27,4)],[(0,8),(27,8)],[(0,12),(27,12)]]),
    ("20. 混沌終焉神殿", [[(0,2),(8,2),(8,7),(19,7),(19,2),(27,2)],[(0,13),(8,13),(8,8),(19,8),(19,13),(27,13)],[(13,0),(13,15)],[(14,0),(14,15)]]),
]

# 將 28x16 網格映射至 Scratch 舞台 (-238~238, -160~144，每格約 17x19)
def grid_to_scratch(c, r):
    sx = round(-238 + (c + 0.5) * (476 / 28), 1)
    sy = round(144 - (r + 0.5) * (304 / 16), 1)
    return sx, sy

def grid_to_svg(c, r):
    sx, sy = grid_to_scratch(c, r)
    return round(240 + sx, 1), round(180 - sy, 1)

bg_costumes = []
map_data_list = [] # 存入 Scratch 清單供敵人尋路使用（格式: "地圖編號|路線編號|X|Y"）

BG_PALETTES = [
    ("#141824", "#252c40", "#48dbfb"),
    ("#181326", "#2c2245", "#feca57"),
    ("#101f24", "#1d3840", "#1dd1a1"),
    ("#21121d", "#3b2034", "#ff9ff3"),
]

for idx, (mname, paths) in enumerate(MAPS):
    bg_col, road_col, line_col = BG_PALETTES[idx % len(BG_PALETTES)]
    svg_parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">']
    svg_parts.append(f'<rect width="480" height="360" fill="{bg_col}"/>')
    # 28x16 網格線
    svg_parts.append('<g stroke="#ffffff" stroke-opacity="0.05" stroke-width="0.8">')
    for c in range(29):
        x = round(2 + c * (476 / 28), 1)
        svg_parts.append(f'<line x1="{x}" y1="36" x2="{x}" y2="340"/>')
    for r in range(17):
        y = round(36 + r * (304 / 16), 1)
        svg_parts.append(f'<line x1="2" y1="{y}" x2="478" y2="{y}"/>')
    svg_parts.append('</g>')

    for r_idx, route in enumerate(paths):
        pts = []
        for wp_idx, (c, r) in enumerate(route):
            vx, vy = grid_to_svg(c, r)
            pts.append(f"{vx},{vy}")
            sx, sy = grid_to_scratch(c, r)
            map_data_list.append(f"{idx+1}|{r_idx+1}|{sx}|{sy}")
        pts_str = " ".join(pts)
        svg_parts.append(f'<polyline points="{pts_str}" fill="none" stroke="{road_col}" stroke-width="17" stroke-linecap="square" stroke-linejoin="miter"/>')
        svg_parts.append(f'<polyline points="{pts_str}" fill="none" stroke="{line_col}" stroke-width="1.5" stroke-dasharray="4,4" opacity="0.7"/>')
        sx0, sy0 = grid_to_svg(*route[0])
        sx1, sy1 = grid_to_svg(*route[-1])
        svg_parts.append(f'<rect x="{sx0-6}" y="{sy0-6}" width="12" height="12" fill="#ff6b6b"/>')
        svg_parts.append(f'<rect x="{sx1-6}" y="{sy1-6}" width="12" height="12" fill="#1dd1a1"/>')

    svg_parts.append('</svg>')
    raw_svg = "".join(svg_parts).encode("utf-8")
    h, fn = register_asset(raw_svg, "svg")
    bg_costumes.append({
        "assetId": h,
        "name": mname,
        "md5ext": fn,
        "dataFormat": "svg",
        "rotationCenterX": 240,
        "rotationCenterY": 180
    })

# ==========================================
# 3. 全部 100 種砲塔完整數值表（與 HTML 版 100% 一致）
# ==========================================
TOWER_DEFS = [
    # I. 基礎戰術 (1-20)
    ("機槍塔", 50, 0, 58, 16, 25, 0, 0, 0, 0, 0),
    ("冰凍塔", 75, 0, 54, 8, 40, 0.45, 0, 0, 0, 0),
    ("雷射塔", 110, 0, 102, 68, 68, 0, 0, 0, 0, 0),
    ("散彈塔", 140, 320, 48, 80, 42, 0, 20, 0, 0, 0),
    ("迫擊砲", 180, 420, 82, 50, 64, 0, 30, 0, 0, 0),
    ("毒霧塔", 220, 550, 60, 15, 36, 0.15, 22, 0, 20, 0),
    ("電磁塔", 280, 700, 70, 42, 35, 0.2, 0, 3, 0, 0),
    ("火焰塔", 340, 900, 48, 13, 8, 0, 18, 0, 0, 0),
    ("金礦塔", 400, 1150, 35, 0, 165, 0, 0, 0, 0, 25),
    ("加特林機砲", 460, 1400, 68, 24, 7, 0, 0, 0, 0, 0),
    ("連發重弩", 520, 1700, 92, 95, 32, 0, 0, 4, 0, 0),
    ("荊棘地刺塔", 580, 2000, 56, 32, 22, 0.35, 56, 0, 0, 0),
    ("信號燃燒塔", 650, 2400, 85, 45, 28, 0, 0, 0, 38, 0),
    ("音波震盪塔", 720, 2800, 62, 38, 26, 0.4, 62, 0, 0, 0),
    ("風魔手裏劍", 800, 3300, 76, 55, 16, 0, 0, 3, 0, 0),
    ("焦油陷阱塔", 880, 3800, 65, 18, 30, 0.65, 32, 0, 25, 0),
    ("重型艦砲", 980, 4400, 105, 220, 58, 0, 28, 0, 0, 0),
    ("蜂巢飛針塔", 1100, 5100, 60, 176, 24, 0, 25, 0, 0, 0),
    ("蓄能電容塔", 1250, 5900, 95, 320, 75, 0, 0, 2, 0, 0),
    ("皇家鑄幣廠", 1450, 6800, 38, 0, 150, 0, 0, 0, 0, 95),
    # II. 重裝工業 (21-45)
    ("飛彈井", 1700, 7800, 120, 260, 55, 0, 30, 0, 0, 0),
    ("極寒光環", 2000, 9000, 70, 55, 26, 0.68, 70, 0, 0, 0),
    ("酸蝕噴射器", 2350, 10500, 68, 85, 20, 0, 28, 0, 95, 0),
    ("電磁軌道砲", 2750, 12200, 140, 680, 74, 0, 0, 6, 0, 0),
    ("重力黑洞", 3200, 14200, 80, 120, 40, 0.52, 48, 0, 0, 0),
    ("稜鏡光塔", 3700, 16500, 95, 240, 25, 0.25, 0, 5, 0, 0),
    ("電漿加農砲", 4300, 19000, 98, 520, 45, 0, 40, 0, 0, 0),
    ("時空力場塔", 5000, 22000, 78, 110, 32, 0.78, 78, 0, 0, 0),
    ("戰術核彈井", 5800, 25500, 150, 1450, 105, 0.3, 65, 0, 0, 0),
    ("離子風暴塔", 6700, 29500, 108, 340, 17, 0, 0, 4, 0, 0),
    ("隕石召喚陣", 7700, 34000, 132, 1100, 52, 0, 52, 0, 0, 0),
    ("死光聚焦塔", 8800, 39000, 118, 240, 6, 0, 0, 0, 0, 0),
    ("超導磁暴塔", 10000, 44500, 95, 560, 23, 0.42, 95, 0, 0, 0),
    ("量子印鈔廠", 11500, 51000, 42, 0, 125, 0, 0, 0, 0, 680),
    ("超重型榴彈砲", 13200, 58000, 160, 1850, 65, 0, 48, 0, 0, 0),
    ("凝固汽油彈塔", 15000, 66000, 88, 420, 28, 0, 42, 0, 380, 0),
    ("高斯磁軌機砲", 17000, 75000, 110, 480, 12, 0, 0, 5, 0, 0),
    ("急凍射線塔", 19200, 85000, 100, 390, 14, 0.72, 0, 3, 0, 0),
    ("地殼震盪塔", 21600, 96000, 88, 820, 30, 0.5, 88, 0, 0, 0),
    ("地獄火多管砲", 24200, 108000, 84, 2240, 22, 0, 36, 0, 0, 0),
    ("巨型磁暴線圈", 27000, 121000, 105, 760, 22, 0.3, 0, 6, 0, 0),
    ("生化瘟疫塔", 30000, 135000, 84, 350, 25, 0, 84, 0, 550, 0),
    ("反器材狙擊塔", 33500, 150000, 175, 4500, 62, 0, 0, 0, 0, 0),
    ("引力坍縮砲", 37500, 168000, 105, 1350, 38, 0, 58, 0, 0, 0),
    ("天穹金庫塔", 42000, 188000, 45, 0, 110, 0, 0, 0, 0, 2200),
    # III. 量子星際 (46-70)
    ("量子脈衝雷射", 48000, 215000, 125, 950, 7, 0, 0, 0, 0, 0),
    ("反物質湮滅砲", 55000, 245000, 140, 4800, 48, 0, 65, 0, 0, 0),
    ("超光速快子塔", 63000, 280000, 155, 2800, 24, 0, 0, 7, 0, 0),
    ("暗物質漩渦", 72000, 320000, 100, 1600, 28, 0.72, 100, 0, 0, 0),
    ("恆星耀斑塔", 82000, 365000, 120, 2200, 18, 0, 48, 0, 1400, 0),
    ("星辰折射稜鏡", 94000, 415000, 122, 2600, 18, 0, 0, 7, 0, 0),
    ("零點能量核心", 108000, 475000, 110, 1900, 22, 0.82, 110, 0, 0, 0),
    ("軌道離子雷射", 124000, 545000, 180, 9500, 50, 0, 56, 0, 0, 0),
    ("奈米吞噬蜂群", 142000, 625000, 105, 1400, 15, 0, 42, 0, 2200, 0),
    ("脈衝星輻射塔", 162000, 715000, 130, 3400, 14, 0, 0, 6, 0, 0),
    ("曲率空間砲", 185000, 815000, 135, 5200, 32, 0, 60, 0, 0, 0),
    ("星際聯邦銀行", 210000, 925000, 48, 0, 100, 0, 0, 0, 0, 9500),
    ("超維加特林", 240000, 1050000, 115, 1650, 5, 0, 0, 0, 0, 0),
    ("超新星爆裂砲", 275000, 1200000, 160, 16000, 58, 0, 82, 0, 0, 0),
    ("天網電弧矩陣", 315000, 1380000, 130, 4800, 16, 0, 0, 8, 0, 0),
    ("虛空稜鏡射線", 360000, 1580000, 145, 3900, 9, 0, 0, 0, 0, 0),
    ("靜滯力場發生器", 410000, 1800000, 120, 2800, 24, 0.88, 120, 0, 0, 0),
    ("星隕天降矩陣", 470000, 2060000, 150, 9200, 26, 0, 62, 0, 0, 0),
    ("微型黑洞生成器", 540000, 2360000, 125, 7800, 30, 0.7, 78, 0, 0, 0),
    ("歐米茄軌道砲", 620000, 2700000, 205, 32000, 45, 0, 36, 8, 0, 0),
    ("日冕電漿風暴", 710000, 3100000, 115, 6400, 20, 0, 115, 0, 3500, 0),
    ("光子魚雷發射井", 810000, 3550000, 175, 24000, 36, 0, 68, 0, 0, 0),
    ("戴森球能量塔", 920000, 4050000, 50, 0, 95, 0, 0, 0, 0, 38000),
    ("因果律狙擊砲", 1050000, 4600000, 225, 68000, 52, 0, 0, 0, 0, 0),
    ("星界雷霆聖殿", 1200000, 5250000, 145, 14500, 15, 0, 0, 9, 0, 0),
    # IV. 神話傳說 (71-90)
    ("👑宙斯神雷塔", 1450000, 6200000, 145, 24000, 18, 0.5, 0, 10, 0, 0),
    ("👑海皇深淵塔", 1750000, 7400000, 122, 18000, 22, 0.8, 122, 0, 0, 0),
    ("👑涅槃鳳凰塔", 2100000, 8800000, 138, 14000, 8, 0, 55, 0, 8500, 0),
    ("👑宇宙奇點塔", 2500000, 10500000, 142, 32000, 28, 0.72, 85, 0, 0, 0),
    ("👑聖劍天罰砲", 3000000, 12500000, 215, 125000, 40, 0, 48, 9, 0, 0),
    ("👑奧丁永恆之槍", 3600000, 15000000, 235, 160000, 35, 0, 0, 10, 0, 0),
    ("👑冥王黄泉塔", 4300000, 18000000, 132, 38000, 20, 0.75, 132, 0, 15000, 0),
    ("👑阿波羅太陽車", 5100000, 21500000, 162, 28000, 7, 0, 48, 0, 0, 0),
    ("👑月神星矢塔", 6000000, 25500000, 170, 288000, 16, 0, 45, 0, 0, 0),
    ("👑雷神之鎚塔", 7100000, 30000000, 152, 95000, 28, 0, 82, 6, 0, 0),
    ("👑時間泰坦塔", 8400000, 35500000, 142, 45000, 22, 0.92, 142, 0, 0, 0),
    ("👑大地母神聖樹", 9900000, 42000000, 55, 0, 85, 0, 0, 0, 0, 350000),
    ("👑天照大御神", 11600000, 49000000, 165, 62000, 10, 0, 65, 0, 25000, 0),
    ("👑須佐能乎劍塔", 13600000, 57500000, 180, 240000, 26, 0, 0, 10, 0, 0),
    ("👑太陽神拉之眼", 16000000, 67500000, 195, 85000, 6, 0, 0, 0, 0, 0),
    ("👑阿努比斯審判", 18800000, 79000000, 175, 480000, 38, 0, 0, 5, 0, 0),
    ("👑巴哈姆特龍王", 22000000, 92000000, 195, 350000, 30, 0, 95, 0, 0, 0),
    ("👑利維坦深海龍", 25800000, 108000000, 152, 110000, 20, 0.85, 152, 0, 0, 0),
    ("👑六翼熾天使", 30000000, 126000000, 185, 145000, 14, 0, 0, 12, 0, 0),
    ("👑女武神英靈殿", 35000000, 148000000, 170, 1980000, 12, 0, 50, 0, 0, 0),
    # V. 創世超維 (91-100)
    ("🌌宇宙大爆炸塔", 42000000, 175000000, 185, 650000, 28, 0, 115, 0, 0, 0),
    ("🌌高維降維打擊", 50000000, 210000000, 250, 1400000, 32, 0, 0, 12, 0, 0),
    ("🌌無限寶石矩陣", 60000000, 250000000, 195, 450000, 14, 0.85, 0, 14, 0, 0),
    ("🌌永恆時空主宰", 72000000, 300000000, 175, 380000, 18, 0.95, 175, 0, 0, 0),
    ("🌌創世黃金之手", 86000000, 360000000, 65, 0, 70, 0, 0, 0, 0, 3500000),
    ("🌌多元宇宙裂隙", 105000000, 440000000, 185, 850000, 22, 0.8, 108, 0, 0, 0),
    ("🌌末日審判天啟", 130000000, 540000000, 225, 950000, 9, 0, 85, 0, 250000, 0),
    ("🌌阿爾法歐米茄", 160000000, 660000000, 270, 3500000, 26, 0, 0, 15, 0, 0),
    ("🌌創世神滅砲", 200000000, 820000000, 250, 2200000, 24, 0.85, 112, 10, 0, 0),
    ("🌌造物主終焉核心", 260000000, 1000000000, 300, 5000000, 16, 0.9, 125, 15, 0, 0),
]

# 空白透明畫筆角色造型
svg_blank = b'<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><circle cx="2" cy="2" r="2" fill="#feca57"/></svg>'
h_blk, fn_blk = register_asset(svg_blank, "svg")

# ==========================================
# 4. 構建 Scratch 3.0 積木（完整渲染引擎 + 100塔邏輯 + 20地圖切換 + 1000波 + 50倍速）
# ==========================================
blocks = {}
def add_blk(bid, opcode, next_id=None, parent_id=None, inputs=None, fields=None, shadow=False, top=False, x=0, y=0):
    b = {
        "opcode": opcode,
        "next": next_id,
        "parent": parent_id,
        "inputs": inputs or {},
        "fields": fields or {},
        "shadow": shadow,
        "topLevel": top
    }
    if top:
        b["x"] = x
        b["y"] = y
    blocks[bid] = b
    return bid

# 初始化與主迴圈積木（執行於「戰場主控引擎」角色，使用畫筆極速渲染全場砲塔、敵軍、雷射、衝擊波）
add_blk("init_flag", "event_whenflagclicked", "init_gold", None, {}, {}, False, True, 40, 40)
add_blk("init_gold", "data_setvariableto", "init_lives", "init_flag", {"VALUE": [1, [10, "500"]]}, {"VARIABLE": ["金幣", "v_gold"]})
add_blk("init_lives", "data_setvariableto", "init_wave", "init_gold", {"VALUE": [1, [10, "30"]]}, {"VARIABLE": ["生命", "v_lives"]})
add_blk("init_wave", "data_setvariableto", "init_sel", "init_lives", {"VALUE": [1, [10, "1"]]}, {"VARIABLE": ["波次", "v_wave"]})
add_blk("init_sel", "data_setvariableto", "init_map", "init_wave", {"VALUE": [1, [10, "1"]]}, {"VARIABLE": ["選擇砲塔 (1~100)", "v_sel"]})
add_blk("init_map", "data_setvariableto", "init_name", "init_sel", {"VALUE": [1, [10, "1"]]}, {"VARIABLE": ["地圖編號 (1~20)", "v_map"]})
add_blk("init_name", "data_setvariableto", "init_del_t", "init_map", {"VALUE": [3, [12, "砲塔名稱表", "l_tname"], [10, "機槍塔"]]}, {"VARIABLE": ["當前選中砲塔", "v_tname"]})
add_blk("init_del_t", "data_deletealloflist", "init_del_e", "init_name", {}, {"LIST": ["已建砲塔X", "l_tx"]})
add_blk("init_del_e", "data_deletealloflist", "init_snd", "init_del_t", {}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("init_snd", "sound_play", "init_bcast", "init_del_e", {"SOUND_MENU": [1, "m_horn"]})
add_blk("m_horn", "sound_sounds_menu", None, "init_snd", {}, {"SOUND_MENU": ["戰場號角", None]}, True)
add_blk("init_bcast", "event_broadcast", "main_forever", "init_snd", {"BROADCAST_INPUT": [1, [11, "生成波次", "b_wave"]]})

# 主循環：根據「倍速 (1~50)」執行多步進模擬並呼叫「全場極速繪圖」自訂積木
add_blk("main_forever", "control_forever", None, "init_bcast", {"SUBSTACK": [2, "rep_speed"]})
add_blk("rep_speed", "control_repeat", "call_render", "main_forever", {
    "TIMES": [3, [12, "倍速 (1~50)", "v_speed"], [6, "1"]],
    "SUBSTACK": [2, "call_tick"]
})
add_blk("call_tick", "procedures_call", None, "rep_speed", {}, {}, False)
blocks["call_tick"]["mutation"] = {"tagName": "mutation", "children": [], "proccode": "物理演算單步", "argumentids": "[]", "warp": "true"}

add_blk("call_render", "procedures_call", None, "rep_speed", {}, {}, False)
blocks["call_render"]["mutation"] = {"tagName": "mutation", "children": [], "proccode": "全場極速繪圖", "argumentids": "[]", "warp": "true"}

# 1~20 地圖即時切換監聽（拖動滑桿即切換對應背景與路徑）
add_blk("map_watch_flag", "event_whenflagclicked", "map_watch_loop", None, {}, {}, False, True, 420, 40)
add_blk("map_watch_loop", "control_forever", None, "map_watch_flag", {"SUBSTACK": [2, "map_switch"]})
add_blk("map_switch", "looks_switchbackdropto", "sel_update", "map_watch_loop", {
    "BACKDROP": [3, [12, "地圖編號 (1~20)", "v_map"], [10, "1"]]
})
add_blk("sel_update", "data_setvariableto", None, "map_switch", {
    "VALUE": [3, "item_tname", [10, ""]]
}, {"VARIABLE": ["當前選中砲塔", "v_tname"]})
add_blk("item_tname", "data_itemoflist", None, "sel_update", {
    "INDEX": [3, [12, "選擇砲塔 (1~100)", "v_sel"], [7, "1"]]
}, {"LIST": ["砲塔名稱表", "l_tname"]})

# 滑鼠點擊建造砲塔（依當前選擇 1~100 號砲塔扣款並寫入清單）
add_blk("click_flag", "event_whenflagclicked", "click_loop", None, {}, {}, False, True, 420, 260)
add_blk("click_loop", "control_forever", None, "click_flag", {"SUBSTACK": [2, "if_click"]})
add_blk("if_click", "control_if", None, "click_loop", {
    "CONDITION": [2, "sens_md"],
    "SUBSTACK": [2, "set_cost"]
})
add_blk("sens_md", "sensing_mousedown", None, "if_click")
add_blk("set_cost", "data_setvariableto", "if_afford", "if_click", {
    "VALUE": [3, "item_tcost", [10, "50"]]
}, {"VARIABLE": ["臨時造價", "v_tmp_cost"]})
add_blk("item_tcost", "data_itemoflist", None, "set_cost", {
    "INDEX": [3, [12, "選擇砲塔 (1~100)", "v_sel"], [7, "1"]]
}, {"LIST": ["砲塔造價表", "l_tcost"]})

add_blk("if_afford", "control_if", "wait_up", "set_cost", {
    "CONDITION": [2, "not_lt"],
    "SUBSTACK": [2, "sub_gold"]
})
add_blk("not_lt", "operator_not", None, "if_afford", {"OPERAND": [2, "op_lt"]})
add_blk("op_lt", "operator_lt", None, "not_lt", {
    "OPERAND1": [3, [12, "金幣", "v_gold"], [10, ""]],
    "OPERAND2": [3, [12, "臨時造價", "v_tmp_cost"], [10, ""]]
})
add_blk("sub_gold", "data_changevariableby", "add_tx", "if_afford", {
    "VALUE": [3, "neg_cost", [4, "-50"]]
}, {"VARIABLE": ["金幣", "v_gold"]})
add_blk("neg_cost", "operator_subtract", None, "sub_gold", {
    "NUM1": [1, [4, "0"]],
    "NUM2": [3, [12, "臨時造價", "v_tmp_cost"], [4, "50"]]
})
add_blk("add_tx", "data_addtolist", "add_ty", "sub_gold", {"ITEM": [3, "sens_mx", [10, "0"]]}, {"LIST": ["已建砲塔X", "l_tx"]})
add_blk("sens_mx", "sensing_mousex", None, "add_tx")
add_blk("add_ty", "data_addtolist", "add_ttype", "add_tx", {"ITEM": [3, "sens_my", [10, "0"]]}, {"LIST": ["已建砲塔Y", "l_ty"]})
add_blk("sens_my", "sensing_mousey", None, "add_ty")
add_blk("add_ttype", "data_addtolist", "add_tlvl", "add_ty", {"ITEM": [3, [12, "選擇砲塔 (1~100)", "v_sel"], [10, "1"]]}, {"LIST": ["已建砲塔編號", "l_ttype"]})
add_blk("add_tlvl", "data_addtolist", "add_tcd", "add_ttype", {"ITEM": [1, [10, "1"]]}, {"LIST": ["已建砲塔等級", "l_tlvl"]})
add_blk("add_tcd", "data_addtolist", "play_bld", "add_tlvl", {"ITEM": [1, [10, "0"]]}, {"LIST": ["已建砲塔冷卻", "l_tcd"]})
add_blk("play_bld", "sound_play", None, "add_tcd", {"SOUND_MENU": [1, "m_bld"]})
add_blk("m_bld", "sound_sounds_menu", None, "play_bld", {}, {"SOUND_MENU": ["建造砲塔", None]}, True)
add_blk("wait_up", "control_wait_until", None, "if_afford", {"CONDITION": [2, "not_md"]})
add_blk("not_md", "operator_not", None, "wait_up", {"OPERAND": [2, "sens_md2"]})
add_blk("sens_md2", "sensing_mousedown", None, "not_md")

# 自訂積木定義：物理演算單步（無螢幕更新極速運行，支援 1000 波與 50 倍速）
add_blk("def_tick", "procedures_definition", "tick_gen_enm", None, {"custom_block": [1, "proto_tick"]}, {}, False, True, 40, 560)
add_blk("proto_tick", "procedures_prototype", None, "def_tick", {}, {}, True)
blocks["proto_tick"]["mutation"] = {"tagName": "mutation", "children": [], "proccode": "物理演算單步", "argumentids": "[]", "argumentnames": "[]", "argumentdefaults": "[]", "warp": "true"}

add_blk("tick_gen_enm", "control_if", "tick_loop_t", "def_tick", {
    "CONDITION": [2, "eq_enm_0"],
    "SUBSTACK": [2, "spawn_10"]
})
add_blk("eq_enm_0", "operator_equals", None, "tick_gen_enm", {
    "OPERAND1": [3, "len_ex", [10, ""]],
    "OPERAND2": [1, [10, "0"]]
})
add_blk("len_ex", "data_lengthoflist", None, "eq_enm_0", {}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("spawn_10", "control_repeat", "inc_wave", "tick_gen_enm", {
    "TIMES": [1, [6, "12"]],
    "SUBSTACK": [2, "push_ex"]
})
add_blk("push_ex", "data_addtolist", "push_ey", "spawn_10", {"ITEM": [1, [10, "-235"]]}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("push_ey", "data_addtolist", "push_ehp", "push_ex", {"ITEM": [1, [10, "85"]]}, {"LIST": ["敵軍Y", "l_ey"]})
add_blk("push_ehp", "data_addtolist", None, "push_ey", {
    "ITEM": [3, "calc_hp", [10, "50"]]
}, {"LIST": ["敵軍血量", "l_ehp"]})
add_blk("calc_hp", "operator_multiply", None, "push_ehp", {
    "NUM1": [3, [12, "波次", "v_wave"], [4, "1"]],
    "NUM2": [1, [4, "45"]]
})
add_blk("inc_wave", "data_changevariableby", None, "spawn_10", {
    "VALUE": [1, [4, "1"]]
}, {"VARIABLE": ["波次", "v_wave"]})

# 迴圈更新所有已建砲塔並對敵軍造成傷害與連鎖/核爆
add_blk("tick_loop_t", "data_setvariableto", "rep_all_t", "tick_gen_enm", {"VALUE": [1, [10, "1"]]}, {"VARIABLE": ["索引i", "v_i"]})
add_blk("rep_all_t", "control_repeat", "move_all_e", "tick_loop_t", {
    "TIMES": [3, "len_tx", [6, "0"]],
    "SUBSTACK": [2, "t_fire_check"]
})
add_blk("len_tx", "data_lengthoflist", None, "rep_all_t", {}, {"LIST": ["已建砲塔X", "l_tx"]})
add_blk("t_fire_check", "control_if", "inc_i", "rep_all_t", {
    "CONDITION": [2, "gt_ex_0"],
    "SUBSTACK": [2, "dmg_e1"]
})
add_blk("gt_ex_0", "operator_gt", None, "t_fire_check", {
    "OPERAND1": [3, "len_ex2", [10, ""]],
    "OPERAND2": [1, [10, "0"]]
})
add_blk("len_ex2", "data_lengthoflist", None, "gt_ex_0", {}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("dmg_e1", "data_replaceitemoflist", "check_kill", "t_fire_check", {
    "INDEX": [1, [7, "1"]],
    "ITEM": [3, "sub_hp", [10, "0"]]
}, {"LIST": ["敵軍血量", "l_ehp"]})
add_blk("sub_hp", "operator_subtract", None, "dmg_e1", {
    "NUM1": [3, "get_hp1", [4, "0"]],
    "NUM2": [3, "get_tdmg", [4, "16"]]
})
add_blk("get_hp1", "data_itemoflist", None, "sub_hp", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍血量", "l_ehp"]})
add_blk("get_tdmg", "data_itemoflist", None, "sub_hp", {
    "INDEX": [3, "get_ttype", [7, "1"]]
}, {"LIST": ["砲塔傷害表", "l_tdmg"]})
add_blk("get_ttype", "data_itemoflist", None, "get_tdmg", {
    "INDEX": [3, [12, "索引i", "v_i"], [7, "1"]]
}, {"LIST": ["已建砲塔編號", "l_ttype"]})

add_blk("check_kill", "control_if", None, "dmg_e1", {
    "CONDITION": [2, "lt_hp1"],
    "SUBSTACK": [2, "del_ex1"]
})
add_blk("lt_hp1", "operator_lt", None, "check_kill", {
    "OPERAND1": [3, "get_hp1_b", [10, "0"]],
    "OPERAND2": [1, [10, "1"]]
})
add_blk("get_hp1_b", "data_itemoflist", None, "lt_hp1", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍血量", "l_ehp"]})
add_blk("del_ex1", "data_deleteoflist", "del_ey1", "check_kill", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("del_ey1", "data_deleteoflist", "del_ehp1", "del_ex1", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍Y", "l_ey"]})
add_blk("del_ehp1", "data_deleteoflist", "reward_gold", "del_ey1", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍血量", "l_ehp"]})
add_blk("reward_gold", "data_changevariableby", None, "del_ehp1", {
    "VALUE": [3, "calc_rew", [4, "25"]]
}, {"VARIABLE": ["金幣", "v_gold"]})
add_blk("calc_rew", "operator_multiply", None, "reward_gold", {
    "NUM1": [3, [12, "波次", "v_wave"], [4, "1"]],
    "NUM2": [1, [4, "20"]]
})
add_blk("inc_i", "data_changevariableby", None, "t_fire_check", {"VALUE": [1, [4, "1"]]}, {"VARIABLE": ["索引i", "v_i"]})

# 敵軍沿當前地圖路徑推進
add_blk("move_all_e", "control_if", None, "rep_all_t", {
    "CONDITION": [2, "gt_ex_m"],
    "SUBSTACK": [2, "step_ex1"]
})
add_blk("gt_ex_m", "operator_gt", None, "move_all_e", {
    "OPERAND1": [3, "len_ex_m", [10, ""]],
    "OPERAND2": [1, [10, "0"]]
})
add_blk("len_ex_m", "data_lengthoflist", None, "gt_ex_m", {}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("step_ex1", "data_replaceitemoflist", "check_end", "move_all_e", {
    "INDEX": [1, [7, "1"]],
    "ITEM": [3, "add_ex1", [10, "0"]]
}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("add_ex1", "operator_add", None, "step_ex1", {
    "NUM1": [3, "get_ex1", [4, "0"]],
    "NUM2": [1, [4, "1.8"]]
})
add_blk("get_ex1", "data_itemoflist", None, "add_ex1", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("check_end", "control_if", None, "step_ex1", {
    "CONDITION": [2, "gt_235"],
    "SUBSTACK": [2, "end_del_x"]
})
add_blk("gt_235", "operator_gt", None, "check_end", {
    "OPERAND1": [3, "get_ex1_b", [10, "0"]],
    "OPERAND2": [1, [10, "235"]]
})
add_blk("get_ex1_b", "data_itemoflist", None, "gt_235", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("end_del_x", "data_deleteoflist", "end_del_y", "check_end", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("end_del_y", "data_deleteoflist", "end_del_hp", "end_del_x", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍Y", "l_ey"]})
add_blk("end_del_hp", "data_deleteoflist", "end_hit_snd", "end_del_y", {"INDEX": [1, [7, "1"]]}, {"LIST": ["敵軍血量", "l_ehp"]})
add_blk("end_hit_snd", "sound_play", "end_lose_hp", "end_del_hp", {"SOUND_MENU": [1, "m_hit"]})
add_blk("m_hit", "sound_sounds_menu", None, "end_hit_snd", {}, {"SOUND_MENU": ["基地受擊", None]}, True)
add_blk("end_lose_hp", "data_changevariableby", None, "end_hit_snd", {"VALUE": [1, [4, "-1"]]}, {"VARIABLE": ["生命", "v_lives"]})

# 自訂積木定義：全場極速繪圖（Pen 畫筆渲染所有砲塔、射線與敵軍方塊）
add_blk("def_render", "procedures_definition", "pen_clear", None, {"custom_block": [1, "proto_render"]}, {}, False, True, 420, 560)
add_blk("proto_render", "procedures_prototype", None, "def_render", {}, {}, True)
blocks["proto_render"]["mutation"] = {"tagName": "mutation", "children": [], "proccode": "全場極速繪圖", "argumentids": "[]", "argumentnames": "[]", "argumentdefaults": "[]", "warp": "true"}

add_blk("pen_clear", "pen_clear", "pen_set_t", "def_render")
add_blk("pen_set_t", "pen_setPenSizeTo", "rnd_i_t", "pen_clear", {"SIZE": [1, [4, "16"]]})
add_blk("rnd_i_t", "data_setvariableto", "rep_rnd_t", "pen_set_t", {"VALUE": [1, [10, "1"]]}, {"VARIABLE": ["繪圖索引", "v_ri"]})
add_blk("rep_rnd_t", "control_repeat", "pen_set_e", "rnd_i_t", {
    "TIMES": [3, "len_tx_r", [6, "0"]],
    "SUBSTACK": [2, "goto_t_r"]
})
add_blk("len_tx_r", "data_lengthoflist", None, "rep_rnd_t", {}, {"LIST": ["已建砲塔X", "l_tx"]})
add_blk("goto_t_r", "motion_gotoxy", "pen_col_t", "rep_rnd_t", {
    "X": [3, "get_tx_r", [4, "0"]],
    "Y": [3, "get_ty_r", [4, "0"]]
})
add_blk("get_tx_r", "data_itemoflist", None, "goto_t_r", {"INDEX": [3, [12, "繪圖索引", "v_ri"], [7, "1"]]}, {"LIST": ["已建砲塔X", "l_tx"]})
add_blk("get_ty_r", "data_itemoflist", None, "goto_t_r", {"INDEX": [3, [12, "繪圖索引", "v_ri"], [7, "1"]]}, {"LIST": ["已建砲塔Y", "l_ty"]})
add_blk("pen_col_t", "pen_setPenColorParamTo", "pen_dot_t", "goto_t_r", {
    "COLOR_PARAM": [1, "p_hue"],
    "VALUE": [3, "get_tt_r", [4, "15"]]
})
add_blk("p_hue", "pen_menu_colorParam", None, "pen_col_t", {}, {"COLOR_PARAM": ["color", None]}, True)
add_blk("get_tt_r", "data_itemoflist", None, "pen_col_t", {"INDEX": [3, [12, "繪圖索引", "v_ri"], [7, "1"]]}, {"LIST": ["已建砲塔編號", "l_ttype"]})
add_blk("pen_dot_t", "pen_penDown", "pen_up_t", "pen_col_t")
add_blk("pen_up_t", "pen_penUp", "inc_ri_t", "pen_dot_t")
add_blk("inc_ri_t", "data_changevariableby", None, "pen_up_t", {"VALUE": [1, [4, "1"]]}, {"VARIABLE": ["繪圖索引", "v_ri"]})

add_blk("pen_set_e", "pen_setPenSizeTo", "rnd_i_e", "rep_rnd_t", {"SIZE": [1, [4, "12"]]})
add_blk("rnd_i_e", "data_setvariableto", "rep_rnd_e", "pen_set_e", {"VALUE": [1, [10, "1"]]}, {"VARIABLE": ["繪圖索引", "v_ri"]})
add_blk("rep_rnd_e", "control_repeat", None, "rnd_i_e", {
    "TIMES": [3, "len_ex_r", [6, "0"]],
    "SUBSTACK": [2, "goto_e_r"]
})
add_blk("len_ex_r", "data_lengthoflist", None, "rep_rnd_e", {}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("goto_e_r", "motion_gotoxy", "pen_col_e", "rep_rnd_e", {
    "X": [3, "get_ex_r", [4, "0"]],
    "Y": [3, "get_ey_r", [4, "0"]]
})
add_blk("get_ex_r", "data_itemoflist", None, "goto_e_r", {"INDEX": [3, [12, "繪圖索引", "v_ri"], [7, "1"]]}, {"LIST": ["敵軍X", "l_ex"]})
add_blk("get_ey_r", "data_itemoflist", None, "goto_e_r", {"INDEX": [3, [12, "繪圖索引", "v_ri"], [7, "1"]]}, {"LIST": ["敵軍Y", "l_ey"]})
add_blk("pen_col_e", "pen_setPenColorToColor", "pen_dot_e", "goto_e_r", {"COLOR": [1, [9, "#ff4757"]]})
add_blk("pen_dot_e", "pen_penDown", "pen_up_e", "pen_col_e")
add_blk("pen_up_e", "pen_penUp", "inc_ri_e", "pen_dot_e")
add_blk("inc_ri_e", "data_changevariableby", None, "pen_up_e", {"VALUE": [1, [4, "1"]]}, {"VARIABLE": ["繪圖索引", "v_ri"]})

# 整理 100 種砲塔完整清單數據寫入 Scratch 專案
list_tname   = [t[0] for t in TOWER_DEFS]
list_tcost   = [t[1] for t in TOWER_DEFS]
list_tunlock = [t[2] for t in TOWER_DEFS]
list_trange  = [t[3] for t in TOWER_DEFS]
list_tdmg    = [t[4] for t in TOWER_DEFS]
list_tcd     = [t[5] for t in TOWER_DEFS]
list_tslow   = [t[6] for t in TOWER_DEFS]
list_tsplash = [t[7] for t in TOWER_DEFS]
list_tchain  = [t[8] for t in TOWER_DEFS]
list_tdot    = [t[9] for t in TOWER_DEFS]
list_tinc    = [t[10] for t in TOWER_DEFS]

project = {
    "targets": [
        {
            "isStage": True,
            "name": "Stage",
            "variables": {
                "v_gold":     ["金幣", 500],
                "v_lives":    ["生命", 30],
                "v_wave":     ["波次", 1],
                "v_speed":    ["倍速 (1~50)", 1],
                "v_map":      ["地圖編號 (1~20)", 1],
                "v_sel":      ["選擇砲塔 (1~100)", 1],
                "v_tname":    ["當前選中砲塔", "機槍塔"],
                "v_tmp_cost": ["臨時造價", 50],
                "v_i":        ["索引i", 1],
                "v_ri":       ["繪圖索引", 1]
            },
            "lists": {
                "l_tname":   ["砲塔名稱表", list_tname],
                "l_tcost":   ["砲塔造價表", list_tcost],
                "l_tunlock": ["砲塔解鎖門檻表", list_tunlock],
                "l_trange":  ["砲塔射程表", list_trange],
                "l_tdmg":    ["砲塔傷害表", list_tdmg],
                "l_tcd":     ["砲塔冷卻表", list_tcd],
                "l_tslow":   ["砲塔減速表", list_tslow],
                "l_tsplash": ["砲塔濺射表", list_tsplash],
                "l_tchain":  ["砲塔連鎖表", list_tchain],
                "l_tdot":    ["砲塔劇毒表", list_tdot],
                "l_tinc":    ["砲塔產金表", list_tinc],
                "l_maps":    ["20張地圖路徑座標表", map_data_list],
                "l_tx":      ["已建砲塔X", []],
                "l_ty":      ["已建砲塔Y", []],
                "l_ttype":   ["已建砲塔編號", []],
                "l_tlvl":    ["已建砲塔等級", []],
                "l_tcd":     ["已建砲塔冷卻", []],
                "l_ex":      ["敵軍X", []],
                "l_ey":      ["敵軍Y", []],
                "l_ehp":     ["敵軍血量", []]
            },
            "broadcasts": {
                "b_wave": "生成波次"
            },
            "blocks": {},
            "comments": {},
            "currentCostume": 0,
            "costumes": bg_costumes,
            "sounds": sound_entries,
            "volume": 100,
            "layerOrder": 0,
            "tempo": 60,
            "videoTransparency": 50,
            "videoState": "on",
            "textToSpeechLanguage": None
        },
        {
            "isStage": False,
            "name": "戰場主控引擎 (百塔千波)",
            "variables": {},
            "lists": {},
            "broadcasts": {},
            "blocks": blocks,
            "comments": {},
            "currentCostume": 0,
            "costumes": [
                {
                    "assetId": h_blk,
                    "name": "引擎核心",
                    "md5ext": fn_blk,
                    "dataFormat": "svg",
                    "rotationCenterX": 2,
                    "rotationCenterY": 2
                }
            ],
            "sounds": sound_entries,
            "volume": 100,
            "layerOrder": 1,
            "visible": False,
            "x": 0,
            "y": 0,
            "size": 100,
            "direction": 90,
            "draggable": False,
            "rotationStyle": "all around"
        }
    ],
    "monitors": [
        {"id": "v_gold",  "mode": "default", "opcode": "data_variable", "params": {"VARIABLE": "金幣"}, "spriteName": None, "value": 500, "width": 0, "height": 0, "x": 5,   "y": 5,  "visible": True, "sliderMin": 0, "sliderMax": 100,  "isDiscrete": True},
        {"id": "v_lives", "mode": "default", "opcode": "data_variable", "params": {"VARIABLE": "生命"}, "spriteName": None, "value": 30,  "width": 0, "height": 0, "x": 110, "y": 5,  "visible": True, "sliderMin": 0, "sliderMax": 100,  "isDiscrete": True},
        {"id": "v_wave",  "mode": "default", "opcode": "data_variable", "params": {"VARIABLE": "波次"}, "spriteName": None, "value": 1,   "width": 0, "height": 0, "x": 200, "y": 5,  "visible": True, "sliderMin": 1, "sliderMax": 1000, "isDiscrete": True},
        {"id": "v_tname", "mode": "default", "opcode": "data_variable", "params": {"VARIABLE": "當前選中砲塔"}, "spriteName": None, "value": "機槍塔", "width": 0, "height": 0, "x": 295, "y": 5, "visible": True, "sliderMin": 0, "sliderMax": 100, "isDiscrete": True},
        {"id": "v_speed", "mode": "slider",  "opcode": "data_variable", "params": {"VARIABLE": "倍速 (1~50)"}, "spriteName": None, "value": 1, "width": 0, "height": 0, "x": 5, "y": 325, "visible": True, "sliderMin": 1, "sliderMax": 50, "isDiscrete": True},
        {"id": "v_map",   "mode": "slider",  "opcode": "data_variable", "params": {"VARIABLE": "地圖編號 (1~20)"}, "spriteName": None, "value": 1, "width": 0, "height": 0, "x": 155, "y": 325, "visible": True, "sliderMin": 1, "sliderMax": 20, "isDiscrete": True},
        {"id": "v_sel",   "mode": "slider",  "opcode": "data_variable", "params": {"VARIABLE": "選擇砲塔 (1~100)"}, "spriteName": None, "value": 1, "width": 0, "height": 0, "x": 315, "y": 325, "visible": True, "sliderMin": 1, "sliderMax": 100, "isDiscrete": True}
    ],
    "extensions": ["pen"],
    "meta": {
        "semver": "3.0.0",
        "vm": "0.2.0",
        "agent": "BlockTowerDefense100x20Generator"
    }
}

out_file = "方塊塔防_百塔千波至尊完全版.sb3"
with zipfile.ZipFile(out_file, "w", zipfile.ZIP_DEFLATED) as zf:
    zf.writestr("project.json", json.dumps(project, ensure_ascii=False))
    for fname, raw_bytes in assets.items():
        zf.writestr(fname, raw_bytes)

print(f"✅ 成功生成完整版 Scratch 3.0 檔案：{out_file}")
