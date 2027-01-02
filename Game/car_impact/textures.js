// 程序化 PBR 貼圖與環境反光貼圖生成器
const Textures = {
  // 柏油路面貼圖（含顆粒質感與車道標線）
  createRoadTexture(repeatX = 1, repeatY = 1, hasCenterLine = true) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // 柏油底色
    ctx.fillStyle = '#2d333b';
    ctx.fillRect(0, 0, 512, 512);

    // 細顆粒雜訊（增加真實柏油質感）
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.floor(32 + Math.random() * 44);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // 兩側白線
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(18, 0, 10, 512);
    ctx.fillRect(484, 0, 10, 512);

    if (hasCenterLine) {
      // 中央雙黃線
      ctx.fillStyle = '#facc15';
      ctx.fillRect(246, 0, 7, 512);
      ctx.fillRect(259, 0, 7, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    return tex;
  },

  // 斑馬線貼圖
  createCrosswalkTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#2d333b';
    ctx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = '#f1f5f9';
    for (let x = 16; x < 248; x += 34) {
      ctx.fillRect(x, 24, 18, 208);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
  },

  // 人行道地磚貼圖
  createSidewalkTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  },

  // 台北大樓玻璃帷幕貼圖
  createBuildingTexture(baseColor = '#1e293b', litColor = '#fde68a', isDay = true) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 512);

    const cols = 6;
    const rows = 14;
    const w = 256 / cols;
    const h = 512 / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (isDay) {
          const shade = 150 + Math.floor(Math.random() * 65);
          ctx.fillStyle = `rgba(${shade - 20}, ${shade}, ${shade + 35}, 0.85)`;
        } else {
          ctx.fillStyle = Math.random() > 0.42 ? litColor : '#0f172a';
        }
        ctx.fillRect(c * w + 5, r * h + 6, w - 10, h - 12);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  },

  // 台北 101 專用青綠色玻璃帷幕
  createTaipei101Texture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  },

  // 車體烤漆反光用環境貼圖（模擬藍天白雲與都市地平線）
  createEnvMap(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();

    const skyGeo = new THREE.SphereGeometry(50, 16, 12);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 256;
    skyCanvas.height = 128;
    const ctx = skyCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#1d4ed8');
    grad.addColorStop(0.42, '#60a5fa');
    grad.addColorStop(0.52, '#f8fafc');
    grad.addColorStop(0.56, '#475569');
    grad.addColorStop(1.0, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // 太陽亮點
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(180, 28, 14, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(skyCanvas);
    const skyMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    const envRT = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return envRT.texture;
  }
};
