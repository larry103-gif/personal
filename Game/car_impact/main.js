// 遊戲主迴圈與核心控制器
(function () {
  let scene, camera, renderer, envMap, sunLight, hemiLight;
  let player = null;
  let saveData = loadSaveData();

  // 遊戲狀態
  let state = {
    mode: 'free',
    running: false,
    speed: 0,
    steer: 0,
    angle: 0,
    posX: 0,
    posZ: 20,
    nos: 100,
    maxNos: 100,
    wanted: 0,
    timeScale: 1,
    weatherIdx: 0, // 0:晴天, 1:黃昏, 2:夜晚, 3:雨天
    camMode: 0,    // 0:追尾, 1:遠景, 2:車頭, 3:俯視
    signal: null,  // 'left' | 'right' | 'hazard' | null
    blinkTimer: 0,
    replayMode: false,
    photoMode: false,
    photoAngle: 0,
    filterIdx: 0
  };

  const keys = {};
  const touch = { left: false, right: false, gas: false, brake: false, handbrake: false, nos: false };
  const replayBuf = [];
  let replayIdx = 0;
  let replayPlaying = false;
  let rainPoints = null;
  let missionObj = null;
  let lastTime = performance.now();

  const WEATHERS = [
    { name: '☀️ 晴天', sky: 0x60a5fa, fog: 0x93c5fd, sun: 1.35, hemi: 0.9 },
    { name: '🌇 黃昏', sky: 0xfb923c, fog: 0xfdba74, sun: 1.05, hemi: 0.65 },
    { name: '🌙 夜晚', sky: 0x0f172a, fog: 0x0f172a, sun: 0.28, hemi: 0.35 },
    { name: '🌧️ 雨天', sky: 0x475569, fog: 0x64748b, sun: 0.55, hemi: 0.6 }
  ];
  const CAM_MODES = ['📷 追尾', '🎥 遠景', '🚘 車頭', '🚁 俯視'];
  const FILTERS = [
    { name: '自然', css: 'none' },
    { name: '電影冷調', css: 'contrast(1.15) saturate(0.85) hue-rotate(8deg)' },
    { name: '復古', css: 'sepia(0.45) contrast(1.08)' },
    { name: '黑白', css: 'grayscale(1) contrast(1.2)' }
  ];

  function initThree() {
    const container = document.getElementById('game-container');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(WEATHERS[0].sky);
    scene.fog = new THREE.FogExp2(WEATHERS[0].fog, 0.0042);

    camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 650);

    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    envMap = Textures.createEnvMap(renderer);

    hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, WEATHERS[0].hemi);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xfffbeb, WEATHERS[0].sun);
    sunLight.position.set(80, 140, 60);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    const d = 140;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);

    // 建立台北地圖與 AI 車流
    TaipeiMap.build(scene);
    PhysicsSys.spawnTraffic(scene, envMap);
    buildRain();
    spawnPlayerCar(saveData.selectedCar);

    window.addEventListener('resize', onResize);
  }

  function buildRain() {
    const count = 900;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 180;
      pos[i * 3 + 1] = Math.random() * 60;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 180;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.35, transparent: true, opacity: 0.7 });
    rainPoints = new THREE.Points(geo, mat);
    rainPoints.visible = false;
    scene.add(rainPoints);
  }

  function spawnPlayerCar(carId) {
    if (player && player.group) scene.remove(player.group);
    const spec = getCarById(carId);
    const tune = getCarTune(saveData, carId);
    player = PhysicsSys.createCarMesh(spec, tune, envMap, false);
    player.group.position.set(state.posX, 0, state.posZ);
    player.group.rotation.y = state.angle;
    scene.add(player.group);

    state.maxNos = spec.nos + (tune.nosLv - 1) * 30;
    state.nos = state.maxNos;
    updateDamageUI();
  }

  function startMode(mode) {
    AudioSys.init();
    state.mode = mode;
    state.running = true;
    state.speed = 0;
    state.posX = 0;
    state.posZ = 20;
    state.angle = 0;
    state.wanted = mode === 'police' ? 2 : 0;
    state.replayMode = false;
    state.photoMode = false;
    replayBuf.length = 0;

    if (player) {
      PhysicsSys.repairCar(player);
      player.group.position.set(0, 0, 20);
      player.group.rotation.y = 0;
    }

    PhysicsSys.clearPolice(scene);
    missionObj = null;

    const modeNames = {
      free: '自由開車',
      crash: '撞車模擬器',
      mission: '闖關模式',
      taxi: '載客 / 外送',
      police: '警匪追逐'
    };
    document.getElementById('hud-mode-label').textContent = modeNames[mode] || '自由開車';
    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');

    const wantedEl = document.getElementById('hud-wanted');
    const missionEl = document.getElementById('hud-mission');
    wantedEl.classList.toggle('hidden', mode !== 'police');

    if (mode === 'police') {
      PhysicsSys.spawnPolice(scene, envMap, 3);
      updateWantedUI();
      missionEl.classList.remove('hidden');
      document.getElementById('mission-title').textContent = '🚨 警匪追逐';
      document.getElementById('mission-desc').textContent = '閃避警車圍捕！撞擊警車可增加通緝星數';
    } else if (mode === 'mission' || mode === 'taxi') {
      setupMission(mode);
      missionEl.classList.remove('hidden');
    } else if (mode === 'crash') {
      missionEl.classList.remove('hidden');
      document.getElementById('mission-title').textContent = '💥 撞車模擬器';
      document.getElementById('mission-desc').textContent = '往北直衝撞擊橘色測試牆，按 [T] 開慢動作、[⏪] 看重播';
    } else {
      missionEl.classList.add('hidden');
    }

    checkMobileUI();
  }

  function setupMission(mode) {
    const targets = [
      { x: 50, z: -20, name: '台北 101 廣場' },
      { x: -100, z: -80, name: '中正區北口' },
      { x: 100, z: 80, name: '信義南段' },
      { x: -50, z: 100, name: '大安區站點' }
    ];
    const t = targets[Math.floor(Math.random() * targets.length)];
    missionObj = { x: t.x, z: t.z, name: t.name, reward: mode === 'taxi' ? 4500 : 6000 };
    document.getElementById('mission-title').textContent = mode === 'taxi' ? '🚕 載客 / 外送任務' : '🎯 限時抵達目標';
    document.getElementById('mission-desc').textContent = `前往：${t.name}（獎勵 $${missionObj.reward}）`;
  }

  function updateWantedUI() {
    const s = Math.min(5, Math.max(0, state.wanted));
    document.getElementById('wanted-stars').textContent = '★'.repeat(s) + '☆'.repeat(5 - s);
  }

  function updateDamageUI() {
    if (!player) return;
    const colorOf = dmg => dmg < 30 ? '#22c55e' : (dmg < 65 ? '#f59e0b' : '#ef4444');
    document.getElementById('dmg-front').setAttribute('fill', colorOf(player.damage.front));
    document.getElementById('dmg-mid').setAttribute('fill', colorOf(player.damage.mid));
    document.getElementById('dmg-rear').setAttribute('fill', colorOf(player.damage.rear));
    const avg = (player.damage.front + player.damage.mid + player.damage.rear) / 3;
    document.getElementById('dmg-text').textContent = `${Math.max(0, Math.round(100 - avg))}%`;
  }

  function updateMoneyUI() {
    document.getElementById('hud-money').textContent = saveData.money.toLocaleString();
    document.getElementById('menu-money').textContent = '$' + saveData.money.toLocaleString();
    document.getElementById('garage-money').textContent = saveData.money.toLocaleString();
  }

  function onResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    checkMobileUI();
  }

  function checkMobileUI() {
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth < 900;
    document.getElementById('touch-controls').classList.toggle('hidden', !isTouch || !state.running || state.photoMode || state.replayMode);
    const isPortrait = window.innerHeight > window.innerWidth && isTouch;
    document.getElementById('rotate-hint').classList.toggle('hidden', !isPortrait);
  }

  // 主更新迴圈
  function loop(now) {
    requestAnimationFrame(loop);
    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const dt = rawDt * state.timeScale;

    if (state.running && !state.replayMode && !state.photoMode) {
      updatePhysics(dt);
      PhysicsSys.updateTraffic(dt);
      PhysicsSys.updateDebris(scene, dt);
      updatePolice(dt);
      updateProps(dt);
      updateRain(dt);
      recordReplay();
      updateHUD(rawDt);
    } else if (state.replayMode) {
      updateReplay(rawDt);
    }

    updateCamera(rawDt);
    renderer.render(scene, camera);
  }

  function updatePhysics(dt) {
    if (!player) return;
    const spec = player.spec;
    const tune = getCarTune(saveData, spec.id);

    const gas = keys['KeyW'] || keys['ArrowUp'] || touch.gas;
    const brake = keys['KeyS'] || keys['ArrowDown'] || touch.brake;
    const left = keys['KeyA'] || keys['ArrowLeft'] || touch.left;
    const right = keys['KeyD'] || keys['ArrowRight'] || touch.right;
    const hb = keys['Space'] || touch.handbrake;
    const useNos = (keys['ShiftLeft'] || keys['ShiftRight'] || touch.nos) && state.nos > 1 && gas;

    const maxSpd = (spec.maxSpeed / 3.6) * (1 + (tune.engineLv - 1) * 0.12) * (useNos ? 1.28 : 1);
    const accel = spec.accel * 0.45 * (1 + (tune.engineLv - 1) * 0.15) * (useNos ? 1.65 : 1);
    const brakeForce = spec.brake * 0.65 * (1 + (tune.brakeLv - 1) * 0.15);

    if (gas) state.speed += accel * dt;
    if (brake) {
      if (state.speed > 0.5) state.speed -= brakeForce * dt;
      else state.speed -= accel * 0.55 * dt;
    }
    if (hb) {
      state.speed *= Math.max(0, 1 - 4.2 * dt);
    }

    // 阻力與速度限制
    state.speed *= Math.max(0, 1 - (gas ? 0.35 : 1.05) * dt);
    state.speed = Math.max(-maxSpd * 0.38, Math.min(maxSpd, state.speed));

    if (useNos) state.nos = Math.max(0, state.nos - 28 * dt);
    else state.nos = Math.min(state.maxNos, state.nos + 9 * dt);

    // 轉向
    const steerTarget = (left ? 1 : 0) - (right ? 1 : 0);
    state.steer += (steerTarget - state.steer) * Math.min(1, 9 * dt);
    if (Math.abs(state.speed) > 0.35) {
      const dirSign = state.speed >= 0 ? 1 : -1;
      const spdFactor = Math.min(1, Math.abs(state.speed) / 8);
      state.angle += state.steer * spec.handling * 0.78 * spdFactor * dirSign * dt * (hb ? 1.45 : 1);
    }

    const nextX = state.posX - Math.sin(state.angle) * state.speed * dt;
    const nextZ = state.posZ - Math.cos(state.angle) * state.speed * dt;

    // 邊界檢查
    const b = TaipeiMap.mapBound;
    let collided = false;
    let hitStrength = 0;

    if (Math.abs(nextX) > b || nextZ > b || nextZ < -144) {
      collided = true;
      hitStrength = Math.abs(state.speed) / 28;
      state.speed *= -0.35;
    } else {
      // 建築與牆面碰撞
      const r = Math.max(spec.w, spec.l) * 0.36;
      for (const col of TaipeiMap.colliders) {
        if (nextX + r > col.minX && nextX - r < col.maxX && nextZ + r > col.minZ && nextZ - r < col.maxZ) {
          collided = true;
          hitStrength = Math.abs(state.speed) / 22;
          state.speed *= -0.38;
          break;
        }
      }
    }

    if (collided && hitStrength > 0.25) {
      const localZ = state.speed < 0 ? -spec.l * 0.45 : spec.l * 0.45;
      PhysicsSys.applyDeformation(player, localZ, hitStrength);
      PhysicsSys.spawnDebris(scene, nextX, 0.9, nextZ, spec.color, Math.floor(8 + hitStrength * 14));
      AudioSys.playCrash(hitStrength);
      updateDamageUI();
    } else if (!collided) {
      state.posX = nextX;
      state.posZ = nextZ;
    }

    player.group.position.set(state.posX, 0, state.posZ);
    player.group.rotation.y = state.angle;

    // 輪胎轉動
    player.wheels.forEach((w, i) => {
      w.rotation.x -= state.speed * dt * 0.7;
      if (i < 2) w.rotation.y = state.steer * 0.42;
    });

    // 煞車燈
    const braking = brake || hb;
    player.tailLights.forEach(tl => {
      tl.material.color.setHex(braking ? 0xff2222 : 0x7f1d1d);
    });

    // 音效
    AudioSys.updateEngine(Math.min(1, Math.abs(state.speed) / 55), gas, useNos);
    AudioSys.updateScreech((hb || (Math.abs(state.steer) > 0.7 && Math.abs(state.speed) > 18)) ? 0.7 : 0);

    // 修車廠自動修復
    for (const rz of TaipeiMap.repairZones) {
      if (Math.hypot(state.posX - rz.x, state.posZ - rz.z) < rz.radius) {
        if (player.damage.front > 0 || player.damage.mid > 0 || player.damage.rear > 0) {
          PhysicsSys.repairCar(player);
          updateDamageUI();
        }
      }
    }

    // 任務抵達檢查
    if (missionObj && Math.hypot(state.posX - missionObj.x, state.posZ - missionObj.z) < 12) {
      saveData.money += missionObj.reward;
      persistSaveData(saveData);
      updateMoneyUI();
      setupMission(state.mode);
    }
  }

  function updatePolice(dt) {
    if (state.mode !== 'police' || PhysicsSys.policeCars.length === 0) {
      AudioSys.updateSiren(false, dt);
      return;
    }
    AudioSys.updateSiren(true, dt);

    PhysicsSys.policeCars.forEach((pc, idx) => {
      const dx = state.posX - pc.obj.group.position.x;
      const dz = state.posZ - pc.obj.group.position.z;
      const dist = Math.hypot(dx, dz);
      const targetAngle = Math.atan2(-dx, -dz);
      pc.obj.group.rotation.y = targetAngle;

      const chaseSpd = Math.min(26, 13 + state.wanted * 2.2);
      if (dist > 4.2) {
        pc.obj.group.position.x += (dx / dist) * chaseSpd * dt;
        pc.obj.group.position.z += (dz / dist) * chaseSpd * dt;
      } else {
        PhysicsSys.applyDeformation(player, 0, 0.25);
        AudioSys.playCrash(0.45);
        updateDamageUI();
        pc.obj.group.position.x -= (dx / Math.max(0.1, dist)) * 6;
        pc.obj.group.position.z -= (dz / Math.max(0.1, dist)) * 6;
      }

      // 紅藍燈閃爍
      pc.flashTimer += dt * 10;
      const flash = Math.sin(pc.flashTimer + idx) > 0;
      if (pc.obj.lightBarRed) pc.obj.lightBarRed.visible = flash;
      if (pc.obj.lightBarBlue) pc.obj.lightBarBlue.visible = !flash;
    });
  }

  function updateProps(dt) {
    TaipeiMap.props.forEach(p => {
      if (!p.active && Math.hypot(state.posX - p.mesh.position.x, state.posZ - p.mesh.position.z) < 2.2 && Math.abs(state.speed) > 1.5) {
        p.active = true;
        p.vx = -Math.sin(state.angle) * state.speed * 1.15 + (Math.random() - 0.5) * 4;
        p.vz = -Math.cos(state.angle) * state.speed * 1.15 + (Math.random() - 0.5) * 4;
        p.vy = 4 + Math.abs(state.speed) * 0.25;
        p.rx = (Math.random() - 0.5) * 12;
        p.rz = (Math.random() - 0.5) * 12;
      }
      if (p.active) {
        p.vy -= 18 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.z += p.rz * dt;
        if (p.mesh.position.y < 0.35) {
          p.mesh.position.y = 0.35;
          p.vy *= -0.35;
          p.vx *= 0.8;
          p.vz *= 0.8;
        }
      }
    });
  }

  function updateRain(dt) {
    if (!rainPoints || !rainPoints.visible) return;
    const pos = rainPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - 42 * dt;
      if (y < 0) y = 55;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    rainPoints.position.set(state.posX, 0, state.posZ);
  }

  function recordReplay() {
    replayBuf.push({ x: state.posX, z: state.posZ, a: state.angle, s: state.speed });
    if (replayBuf.length > 360) replayBuf.shift();
  }

  function updateReplay(dt) {
    if (!replayPlaying || replayBuf.length === 0) return;
    replayIdx = Math.min(replayBuf.length - 1, replayIdx + 1);
    const frame = replayBuf[replayIdx];
    player.group.position.set(frame.x, 0, frame.z);
    player.group.rotation.y = frame.a;
    document.getElementById('replay-slider').value = Math.round((replayIdx / Math.max(1, replayBuf.length - 1)) * 100);
    if (replayIdx >= replayBuf.length - 1) replayPlaying = false;
  }

  function updateCamera(dt) {
    if (!player) return;
    const px = player.group.position.x;
    const pz = player.group.position.z;
    const pa = player.group.rotation.y;

    if (state.photoMode) {
      const dist = 10;
      camera.position.set(px + Math.sin(state.photoAngle) * dist, 3.8, pz + Math.cos(state.photoAngle) * dist);
      camera.lookAt(px, 1.2, pz);
      return;
    }

    let targetPos = new THREE.Vector3();
    let lookTarget = new THREE.Vector3(px, 1.4, pz);

    if (state.camMode === 0) {
      targetPos.set(px + Math.sin(pa) * 9.5, 4.2, pz + Math.cos(pa) * 9.5);
    } else if (state.camMode === 1) {
      targetPos.set(px + Math.sin(pa) * 15, 7.5, pz + Math.cos(pa) * 15);
    } else if (state.camMode === 2) {
      targetPos.set(px - Math.sin(pa) * 0.6, 1.55, pz - Math.cos(pa) * 0.6);
      lookTarget.set(px - Math.sin(pa) * 18, 1.3, pz - Math.cos(pa) * 18);
    } else {
      targetPos.set(px, 32, pz + 6);
    }

    camera.position.lerp(targetPos, Math.min(1, 8 * dt));
    camera.lookAt(lookTarget);
  }

  function updateHUD(dt) {
    const kmh = Math.round(Math.abs(state.speed) * 3.6);
    document.getElementById('hud-speed').textContent = kmh;
    document.getElementById('hud-gear').textContent = state.speed < -0.5 ? 'R' : (kmh < 1 ? 'N' : 'D');
    document.getElementById('nos-bar').style.width = `${(state.nos / state.maxNos) * 100}%`;
    document.getElementById('hud-district').textContent = TaipeiMap.getDistrictName(state.posX, state.posZ);

    // 方向燈閃爍
    state.blinkTimer += dt * 4;
    const on = Math.sin(state.blinkTimer * Math.PI) > 0;
    document.getElementById('sig-left').classList.toggle('active', on && (state.signal === 'left' || state.signal === 'hazard'));
    document.getElementById('sig-right').classList.toggle('active', on && (state.signal === 'right' || state.signal === 'hazard'));
    document.getElementById('sig-hazard').classList.toggle('active', on && state.signal === 'hazard');

    drawMinimap();
  }

  function drawMinimap() {
    const cvs = document.getElementById('minimap');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    const w = cvs.width, h = cvs.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const toX = wx => w / 2 + wx * 0.35;
    const toY = wz => h / 2 + wz * 0.35;

    // 道路
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    [-100, 0, 100].forEach(c => {
      ctx.beginPath(); ctx.moveTo(toX(c), 0); ctx.lineTo(toX(c), h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, toY(c)); ctx.lineTo(w, toY(c)); ctx.stroke();
    });

    // 台北 101
    ctx.fillStyle = '#14b8a6';
    ctx.fillRect(toX(50) - 4, toY(-50) - 4, 8, 8);

    // 任務目標點
    if (missionObj) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(toX(missionObj.x), toY(missionObj.z), 5, 0, Math.PI * 2); ctx.fill();
    }

    // 警車
    ctx.fillStyle = '#ef4444';
    PhysicsSys.policeCars.forEach(pc => {
      ctx.beginPath(); ctx.arc(toX(pc.obj.group.position.x), toY(pc.obj.group.position.z), 3, 0, Math.PI * 2); ctx.fill();
    });

    // 玩家箭頭
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(toX(state.posX), toY(state.posZ), 4.5, 0, Math.PI * 2); ctx.fill();
  }

  // 車庫 UI
  function openGarage() {
    renderGarageList();
    syncTuneUI();
    updateMoneyUI();
    document.getElementById('modal-garage').classList.remove('hidden');
  }

  function renderGarageList() {
    const brandSel = document.getElementById('filter-brand');
    if (brandSel.options.length <= 1) {
      [...new Set(VEHICLE_DB.map(v => v.brand))].forEach(b => {
        const opt = document.createElement('option');
        opt.value = b; opt.textContent = b;
        brandSel.appendChild(opt);
      });
    }
    const fBrand = brandSel.value;
    const fType = document.getElementById('filter-type').value;
    const fSearch = document.getElementById('filter-search').value.trim().toLowerCase();

    const list = document.getElementById('car-list');
    list.innerHTML = '';

    VEHICLE_DB.filter(c => {
      if (fBrand !== 'all' && c.brand !== fBrand) return false;
      if (fType !== 'all' && c.type !== fType) return false;
      if (fSearch && !(c.brand + ' ' + c.name).toLowerCase().includes(fSearch)) return false;
      return true;
    }).forEach(car => {
      const owned = saveData.owned.includes(car.id);
      const selected = saveData.selectedCar === car.id;
      const card = document.createElement('div');
      card.className = 'car-card' + (selected ? ' selected' : '');
      card.innerHTML = `
        <div class="car-card-title">${car.name}</div>
        <div class="car-card-meta">${car.brand} · ${car.country}</div>
        <div class="car-card-stats">極速 ${car.maxSpeed} km/h · 加速 ${car.accel}<br>車重 ${car.mass} kg</div>
        <button class="car-card-btn ${selected ? 'owned' : (owned ? '' : 'locked')}">
          ${selected ? '使用中' : (owned ? '切換駕駛' : `購買 $${car.price.toLocaleString()}`)}
        </button>
      `;
      card.querySelector('button').addEventListener('click', () => {
        if (!owned) {
          if (saveData.money < car.price) { alert('金幣不足！去載客或闖關賺錢吧。'); return; }
          saveData.money -= car.price;
          saveData.owned.push(car.id);
        }
        saveData.selectedCar = car.id;
        persistSaveData(saveData);
        spawnPlayerCar(car.id);
        updateMoneyUI();
        renderGarageList();
        syncTuneUI();
      });
      list.appendChild(card);
    });
  }

  function syncTuneUI() {
    const tune = getCarTune(saveData, saveData.selectedCar);
    document.getElementById('tune-color').value = tune.color;
    document.getElementById('tune-finish').value = tune.finish;
    document.getElementById('tune-spoiler').checked = !!tune.spoiler;
    document.getElementById('lv-engine').textContent = tune.engineLv;
    document.getElementById('lv-brake').textContent = tune.brakeLv;
    document.getElementById('lv-nos').textContent = tune.nosLv;
  }

  // 事件綁定
  function bindEvents() {
    // 模式選擇
    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', () => startMode(btn.dataset.mode));
    });

    // HUD 按鈕
    document.getElementById('btn-cam').addEventListener('click', () => {
      state.camMode = (state.camMode + 1) % CAM_MODES.length;
      document.getElementById('btn-cam').textContent = CAM_MODES[state.camMode];
    });
    document.getElementById('btn-weather').addEventListener('click', () => {
      state.weatherIdx = (state.weatherIdx + 1) % WEATHERS.length;
      const w = WEATHERS[state.weatherIdx];
      scene.background = new THREE.Color(w.sky);
      scene.fog.color = new THREE.Color(w.fog);
      sunLight.intensity = w.sun;
      hemiLight.intensity = w.hemi;
      if (rainPoints) rainPoints.visible = (state.weatherIdx === 3);
      document.getElementById('btn-weather').textContent = w.name;
    });
    document.getElementById('btn-slowmo').addEventListener('click', () => {
      state.timeScale = state.timeScale === 1 ? 0.3 : 1;
      document.getElementById('btn-slowmo').textContent = state.timeScale === 1 ? '⏱️ 1x' : '⏱️ 0.3x';
    });
    document.getElementById('btn-repair').addEventListener('click', () => {
      if (player) { PhysicsSys.repairCar(player); updateDamageUI(); }
    });
    document.getElementById('btn-garage').addEventListener('click', openGarage);
    document.getElementById('btn-open-garage-menu').addEventListener('click', openGarage);
    document.getElementById('btn-close-garage').addEventListener('click', () => {
      document.getElementById('modal-garage').classList.add('hidden');
    });
    document.getElementById('btn-menu').addEventListener('click', () => {
      state.running = false;
      AudioSys.muteAll();
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('menu-overlay').classList.remove('hidden');
    });

    // 重播
    document.getElementById('btn-replay').addEventListener('click', () => {
      if (replayBuf.length < 5) return;
      state.replayMode = true;
      replayIdx = 0;
      replayPlaying = true;
      document.getElementById('replay-bar').classList.remove('hidden');
      checkMobileUI();
    });
    document.getElementById('replay-play').addEventListener('click', () => {
      replayPlaying = !replayPlaying;
      document.getElementById('replay-play').textContent = replayPlaying ? '⏸️' : '▶️';
    });
    document.getElementById('replay-slider').addEventListener('input', e => {
      replayIdx = Math.floor((e.target.value / 100) * Math.max(0, replayBuf.length - 1));
      const f = replayBuf[replayIdx];
      if (f && player) {
        player.group.position.set(f.x, 0, f.z);
        player.group.rotation.y = f.a;
      }
    });
    document.getElementById('replay-close').addEventListener('click', () => {
      state.replayMode = false;
      document.getElementById('replay-bar').classList.add('hidden');
      checkMobileUI();
    });

    // 拍照模式
    document.getElementById('btn-photo').addEventListener('click', () => {
      state.photoMode = true;
      state.photoAngle = state.angle;
      document.getElementById('photo-bar').classList.remove('hidden');
      checkMobileUI();
    });
    document.getElementById('photo-filter').addEventListener('click', () => {
      state.filterIdx = (state.filterIdx + 1) % FILTERS.length;
      const f = FILTERS[state.filterIdx];
      renderer.domElement.style.filter = f.css;
      document.getElementById('photo-filter').textContent = `濾鏡：${f.name}`;
    });
    document.getElementById('photo-save').addEventListener('click', () => {
      const a = document.createElement('a');
      a.download = `taipei_car_${Date.now()}.png`;
      a.href = renderer.domElement.toDataURL('image/png');
      a.click();
    });
    document.getElementById('photo-close').addEventListener('click', () => {
      state.photoMode = false;
      renderer.domElement.style.filter = 'none';
      document.getElementById('photo-bar').classList.add('hidden');
      checkMobileUI();
    });

    // 拖曳旋轉拍照鏡頭
    let dragging = false, lastX = 0;
    renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; });
    window.addEventListener('pointermove', e => {
      if (dragging && state.photoMode) {
        state.photoAngle -= (e.clientX - lastX) * 0.01;
        lastX = e.clientX;
      }
    });
    window.addEventListener('pointerup', () => { dragging = false; });

    // 車庫篩選與分頁
    ['filter-brand', 'filter-type', 'filter-search'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderGarageList);
    });
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('tab-cars').classList.toggle('hidden', btn.dataset.tab !== 'cars');
        document.getElementById('tab-tune').classList.toggle('hidden', btn.dataset.tab !== 'tune');
      });
    });

    // 改裝即時套用
    document.getElementById('tune-color').addEventListener('input', e => {
      const t = getCarTune(saveData, saveData.selectedCar);
      t.color = e.target.value;
      persistSaveData(saveData);
      spawnPlayerCar(saveData.selectedCar);
    });
    document.getElementById('tune-finish').addEventListener('change', e => {
      const t = getCarTune(saveData, saveData.selectedCar);
      t.finish = e.target.value;
      persistSaveData(saveData);
      spawnPlayerCar(saveData.selectedCar);
    });
    document.getElementById('tune-spoiler').addEventListener('change', e => {
      const t = getCarTune(saveData, saveData.selectedCar);
      t.spoiler = e.target.checked;
      persistSaveData(saveData);
      spawnPlayerCar(saveData.selectedCar);
    });
    const bindUpgrade = (btnId, key, cost) => {
      document.getElementById(btnId).addEventListener('click', () => {
        if (saveData.money < cost) { alert('金幣不足！'); return; }
        saveData.money -= cost;
        const t = getCarTune(saveData, saveData.selectedCar);
        t[key] = Math.min(5, (t[key] || 1) + 1);
        persistSaveData(saveData);
        updateMoneyUI();
        syncTuneUI();
        spawnPlayerCar(saveData.selectedCar);
      });
    };
    bindUpgrade('btn-up-engine', 'engineLv', 5000);
    bindUpgrade('btn-up-brake', 'brakeLv', 3000);
    bindUpgrade('btn-up-nos', 'nosLv', 4000);

    // 鍵盤
    window.addEventListener('keydown', e => {
      keys[e.code] = true;
      if (!state.running) return;
      if (e.code === 'KeyC') document.getElementById('btn-cam').click();
      if (e.code === 'KeyR') document.getElementById('btn-repair').click();
      if (e.code === 'KeyT') document.getElementById('btn-slowmo').click();
      if (e.code === 'KeyH') AudioSys.playHorn();
      if (e.code === 'KeyQ') state.signal = state.signal === 'left' ? null : 'left';
      if (e.code === 'KeyE') state.signal = state.signal === 'right' ? null : 'right';
      if (e.code === 'KeyZ') state.signal = state.signal === 'hazard' ? null : 'hazard';
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    // 手機觸控按鈕
    const bindTouch = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = e => { e.preventDefault(); touch[key] = true; el.classList.add('pressed'); };
      const up = e => { e.preventDefault(); touch[key] = false; el.classList.remove('pressed'); };
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('touchend', up, { passive: false });
      el.addEventListener('touchcancel', up, { passive: false });
      el.addEventListener('mousedown', down);
      el.addEventListener('mouseup', up);
      el.addEventListener('mouseleave', up);
    };
    bindTouch('t-left', 'left');
    bindTouch('t-right', 'right');
    bindTouch('t-gas', 'gas');
    bindTouch('t-brake', 'brake');
    bindTouch('t-handbrake', 'handbrake');
    bindTouch('t-nos', 'nos');
    document.getElementById('t-horn').addEventListener('touchstart', e => { e.preventDefault(); AudioSys.playHorn(); });
    document.getElementById('t-horn').addEventListener('click', () => AudioSys.playHorn());
  }

  // 啟動
  updateMoneyUI();
  initThree();
  bindEvents();
  checkMobileUI();
  requestAnimationFrame(loop);
})();
