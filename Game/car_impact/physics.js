// 車體 3D 建模、GLTFLoader + Meshopt 真實模型支援、頂點皺折變形、碎片粒子、AI 車流與警車系統
const PhysicsSys = {
  debris: [],     // 噴飛的烤漆碎片與火花
  aiCars: [],     // AI 交通車
  policeCars: [], // 警車
  gltfLoader: null,
  modelCache: {}, // 快取已載入的 .glb 場景，避免重複下載

  // 車款 ID 對應的外部 .glb 檔案路徑（已對齊 -v2 檔名）
  MODEL_PATHS: {
    porsche_911: {
      url: 'models/2023_porsche_mission_x_concept-v2.glb',
      rotY: Math.PI // 若車頭方向相反，可改成 0 或 Math.PI / 2 或 -Math.PI / 2
    }
  },

  getLoader() {
    if (!this.gltfLoader && typeof THREE.GLTFLoader === 'function') {
      this.gltfLoader = new THREE.GLTFLoader();
      if (typeof MeshoptDecoder !== 'undefined') {
        this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
      }
    }
    return this.gltfLoader;
  },

  // 載入並替換為真實 .glb 模型
  attachGLTFModel(carObj, spec, envMap) {
    const cfg = this.MODEL_PATHS[spec.id];
    const loader = this.getLoader();
    if (!cfg || !loader) return;

    const applyModel = (gltfScene) => {
      const model = gltfScene.clone(true);

      // 套用反光與陰影
      model.traverse(child => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          if (child.material && envMap) {
            child.material = child.material.clone();
            child.material.envMap = envMap;
            child.material.envMapIntensity = 1.2;
            child.material.needsUpdate = true;
          }
        }
      });

      // 先旋轉對齊車頭方向
      model.rotation.y = cfg.rotY || 0;
      model.updateMatrixWorld(true);

      // 計算包圍盒，等比例縮放到符合遊戲車長並貼齊地面
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.z) || 1;
      const targetLen = spec.l || 4.6;
      const scale = targetLen / maxDim;
      model.scale.setScalar(scale);

      model.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);

      model.position.x -= center.x;
      model.position.z -= center.z;
      model.position.y -= scaledBox.min.y;

      // 隱藏原本的佔位方塊，保留陰影與燈光群組
      carObj.lowerMesh.visible = false;
      carObj.cabinMesh.visible = false;
      if (carObj.glassMesh) carObj.glassMesh.visible = false;
      if (carObj.fBumper) carObj.fBumper.visible = false;
      if (carObj.rBumper) carObj.rBumper.visible = false;
      if (carObj.spoiler) carObj.spoiler.visible = false;
      carObj.wheels.forEach(w => { w.visible = false; });

      carObj.group.add(model);
      carObj.gltfModel = model;
    };

    if (this.modelCache[cfg.url]) {
      applyModel(this.modelCache[cfg.url]);
      return;
    }

    loader.load(
      cfg.url,
      (gltf) => {
        this.modelCache[cfg.url] = gltf.scene;
        applyModel(gltf.scene);
      },
      undefined,
      (err) => {
        console.warn('無法載入 .glb 模型，將保留預設車身：', cfg.url, err);
      }
    );
  },

  // 建立流線型 3D 車輛模型（支援頂點變形與 GLTF 外部模型）
  createCarMesh(spec, tune = {}, envMap = null, isPolice = false) {
    const group = new THREE.Group();
    const w = spec.w || 1.85;
    const h = spec.h || 1.45;
    const l = spec.l || 4.5;

    const paintColor = isPolice ? 0xf8fafc : new THREE.Color(tune.color || spec.color || '#ef4444');
    const finish = tune.finish || 'metallic';
    const metalness = finish === 'chrome' ? 0.92 : (finish === 'matte' ? 0.1 : 0.65);
    const roughness = finish === 'chrome' ? 0.12 : (finish === 'matte' ? 0.8 : 0.25);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: paintColor,
      metalness,
      roughness,
      envMap: envMap || null,
      envMapIntensity: 1.15
    });

    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.9,
      roughness: 0.08,
      transparent: true,
      opacity: 0.82,
      envMap: envMap || null
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });

    // 高細分主車身（方便撞擊時產生真實頂點皺折）
    const lowerGeo = new THREE.BoxGeometry(w, h * 0.44, l, 6, 3, 10);
    const lowerMesh = new THREE.Mesh(lowerGeo, bodyMat);
    lowerMesh.position.y = h * 0.36;
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    group.add(lowerMesh);

    // 紀錄原始頂點以便修復還原
    lowerMesh.userData.origPos = new Float32Array(lowerGeo.attributes.position.array);

    // 車廂／駕駛艙（依車種調整比例）
    const isVanOrBus = spec.type === 'bus' || spec.type === 'keivan';
    const cabinL = isVanOrBus ? l * 0.88 : l * 0.52;
    const cabinH = isVanOrBus ? h * 0.58 : h * 0.38;
    const cabinZ = isVanOrBus ? 0 : -l * 0.06;

    const cabinGeo = new THREE.BoxGeometry(w * 0.88, cabinH, cabinL, 4, 2, 6);
    const cabinMat = isPolice
      ? new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 })
      : bodyMat;
    const cabinMesh = new THREE.Mesh(cabinGeo, cabinMat);
    cabinMesh.position.set(0, h * 0.58 + cabinH * 0.42, cabinZ);
    cabinMesh.castShadow = true;
    group.add(cabinMesh);
    cabinMesh.userData.origPos = new Float32Array(cabinGeo.attributes.position.array);

    // 前後擋風玻璃與側窗
    const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, cabinH * 0.72, cabinL * 0.92), glassMat);
    glassMesh.position.set(0, cabinMesh.position.y - cabinH * 0.04, cabinZ);
    group.add(glassMesh);

    // 前後保桿
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 0.16, 0.28), darkMat);
    fBumper.position.set(0, h * 0.22, -l / 2 - 0.05);
    group.add(fBumper);

    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 0.16, 0.28), darkMat);
    rBumper.position.set(0, h * 0.22, l / 2 + 0.05);
    group.add(rBumper);

    // 後照鏡
    [-1, 1].forEach(side => {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.22), bodyMat);
      mirror.position.set(side * (w * 0.54), h * 0.62, -l * 0.18);
      group.add(mirror);
    });

    // 選配尾翼
    let spoiler = null;
    if (tune.spoiler && !isVanOrBus) {
      spoiler = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.08, 0.34), darkMat);
      spoiler.position.set(0, h * 0.78, l * 0.42);
      spoiler.castShadow = true;
      group.add(spoiler);
    }

    // 頭燈
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    [-1, 1].forEach(side => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.14, 0.1), hlMat);
      hl.position.set(side * (w * 0.32), h * 0.38, -l / 2 - 0.01);
      group.add(hl);
    });

    // 尾燈 / 煞車燈（踩煞車時會變亮）
    const tailMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
    const tailLights = [];
    [-1, 1].forEach(side => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(w * 0.24, 0.14, 0.1), tailMat.clone());
      tl.position.set(side * (w * 0.32), h * 0.4, l / 2 + 0.01);
      group.add(tl);
      tailLights.push(tl);
    });

    // 警車警示燈條
    let lightBarRed = null, lightBarBlue = null;
    if (isPolice) {
      lightBarRed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      lightBarRed.position.set(-0.24, cabinMesh.position.y + cabinH / 2 + 0.12, 0);
      group.add(lightBarRed);

      lightBarBlue = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      lightBarBlue.position.set(0.24, cabinMesh.position.y + cabinH / 2 + 0.12, 0);
      group.add(lightBarBlue);
    }

    // 4 個立體輪胎與輪框
    const wheels = [];
    const wheelR = spec.type === 'bus' ? 0.52 : 0.38;
    const wheelW = 0.28;
    const wheelPositions = [
      [-w * 0.48, wheelR, -l * 0.32],
      [w * 0.48, wheelR, -l * 0.32],
      [-w * 0.48, wheelR, l * 0.32],
      [w * 0.48, wheelR, l * 0.32]
    ];
    wheelPositions.forEach(([wx, wy, wz]) => {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wg.add(tire);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, wheelW + 0.02, 8), rimMat);
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);

      wg.position.set(wx, wy, wz);
      group.add(wg);
      wheels.push(wg);
    });

    // 車底柔和陰影
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.15, l * 1.08),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.03;
    group.add(shadowPlane);

    const carObj = {
      group,
      lowerMesh,
      cabinMesh,
      glassMesh,
      fBumper,
      rBumper,
      spoiler,
      wheels,
      tailLights,
      lightBarRed,
      lightBarBlue,
      gltfModel: null,
      damage: { front: 0, mid: 0, rear: 0 },
      spec
    };

    // 若此車款有對應 .glb 檔案且不是警車，自動載入替換
    if (!isPolice) {
      this.attachGLTFModel(carObj, spec, envMap);
    }

    return carObj;
  },

  // BeamNG 風格：依撞擊區域進行頂點皺折變形
  applyDeformation(carObj, localHitZ, strength) {
    // 外部 GLTF 模型時只記錄損壞與輕微晃動，避免破壞複雜網格效能
    if (carObj.gltfModel) {
      const tilt = Math.min(0.18, strength * 0.14);
      carObj.gltfModel.rotation.z = (Math.random() - 0.5) * tilt;
      carObj.gltfModel.rotation.x = (localHitZ < 0 ? 1 : -1) * tilt * 0.6;
    } else {
      const meshes = [carObj.lowerMesh, carObj.cabinMesh];
      const amt = Math.min(0.45, strength * 0.35);

      meshes.forEach(mesh => {
        const pos = mesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const vz = pos.getZ(i);
          const distZ = Math.abs(vz - localHitZ);
          if (distZ < 1.8) {
            const factor = (1 - distZ / 1.8) * amt;
            const dirZ = vz > 0 ? -1 : 1;
            pos.setXYZ(
              i,
              vx + (Math.random() - 0.5) * factor * 0.6,
              vy + (Math.random() - 0.3) * factor * 0.5,
              vz + dirZ * factor * 1.4
            );
          }
        }
        pos.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      });
    }

    // 紀錄分區損壞百分比
    const dmgAdd = Math.min(45, strength * 35);
    if (localHitZ < -0.8) carObj.damage.front = Math.min(100, carObj.damage.front + dmgAdd);
    else if (localHitZ > 0.8) carObj.damage.rear = Math.min(100, carObj.damage.rear + dmgAdd);
    else carObj.damage.mid = Math.min(100, carObj.damage.mid + dmgAdd);
  },

  // 修復車輛（還原所有皺折頂點與 GLTF 傾角）
  repairCar(carObj) {
    if (carObj.gltfModel) {
      carObj.gltfModel.rotation.x = 0;
      carObj.gltfModel.rotation.z = 0;
    }
    [carObj.lowerMesh, carObj.cabinMesh].forEach(mesh => {
      const orig = mesh.userData.origPos;
      if (orig) {
        mesh.geometry.attributes.position.array.set(orig);
        mesh.geometry.attributes.position.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }
    });
    carObj.damage = { front: 0, mid: 0, rear: 0 };
  },

  // 噴飛烤漆碎片與火花
  spawnDebris(scene, x, y, z, color = 0xf97316, count = 14) {
    for (let i = 0; i < count; i++) {
      const isSpark = i % 3 === 0;
      const geo = isSpark
        ? new THREE.BoxGeometry(0.12, 0.12, 0.12)
        : new THREE.BoxGeometry(0.28, 0.08, 0.28);
      const mat = new THREE.MeshBasicMaterial({ color: isSpark ? 0xfef08a : color });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      scene.add(mesh);

      this.debris.push({
        mesh,
        vx: (Math.random() - 0.5) * 14,
        vy: 3 + Math.random() * 8,
        vz: (Math.random() - 0.5) * 14,
        rx: Math.random() * 8,
        rz: Math.random() * 8,
        life: 1.4 + Math.random() * 1.2
      });
    }
  },

  updateDebris(scene, dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vy -= 18 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.z += d.rz * dt;

      if (d.mesh.position.y < 0.08) {
        d.mesh.position.y = 0.08;
        d.vy *= -0.35;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      if (d.life <= 0) {
        scene.remove(d.mesh);
        this.debris.splice(i, 1);
      }
    }
  },

  // 初始化 AI 交通車流
  spawnTraffic(scene, envMap) {
    this.aiCars.forEach(c => scene.remove(c.obj.group));
    this.aiCars = [];

    const specs = [
      VEHICLE_DB.find(v => v.id === 'toyota_altis'),
      VEHICLE_DB.find(v => v.id === 'luxgen_n7'),
      VEHICLE_DB.find(v => v.id === 'cmc_veryca'),
      VEHICLE_DB.find(v => v.id === 'benz_c300')
    ];

    const routes = [
      { axis: 'z', lane: 4.5, pos: -80, dir: 1, fixed: 0 },
      { axis: 'z', lane: -4.5, pos: 60, dir: -1, fixed: 0 },
      { axis: 'x', lane: 4.5, pos: -70, dir: 1, fixed: 0 },
      { axis: 'x', lane: -4.5, pos: 70, dir: -1, fixed: 0 },
      { axis: 'z', lane: 4.5, pos: 20, dir: 1, fixed: 100 },
      { axis: 'z', lane: -4.5, pos: -20, dir: -1, fixed: -100 }
    ];

    routes.forEach((rt, idx) => {
      const spec = specs[idx % specs.length];
      const obj = this.createCarMesh(spec, { color: spec.color }, envMap, false);
      if (rt.axis === 'z') {
        obj.group.position.set(rt.fixed + rt.lane, 0, rt.pos);
        obj.group.rotation.y = rt.dir > 0 ? Math.PI : 0;
      } else {
        obj.group.position.set(rt.pos, 0, rt.fixed + rt.lane);
        obj.group.rotation.y = rt.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
      scene.add(obj.group);
      this.aiCars.push({ obj, rt, speed: 10 + (idx % 3) * 3 });
    });
  },

  updateTraffic(dt) {
    this.aiCars.forEach(ai => {
      const p = ai.obj.group.position;
      if (ai.rt.axis === 'z') {
        p.z += ai.rt.dir * ai.speed * dt;
        if (p.z > 140) p.z = -120;
        if (p.z < -120) p.z = 140;
      } else {
        p.x += ai.rt.dir * ai.speed * dt;
        if (p.x > 160) p.x = -160;
        if (p.x < -160) p.x = 160;
      }
      ai.obj.wheels.forEach(w => { w.rotation.x -= ai.speed * dt * 0.6; });
    });
  },

  // 產生警車（警匪追逐模式用）
  spawnPolice(scene, envMap, count = 2) {
    this.clearPolice(scene);
    const spec = VEHICLE_DB.find(v => v.id === 'bmw_m3') || VEHICLE_DB[0];
    for (let i = 0; i < count; i++) {
      const obj = this.createCarMesh(spec, {}, envMap, true);
      obj.group.position.set((i === 0 ? 1 : -1) * 35, 0, -65 - i * 18);
      scene.add(obj.group);
      this.policeCars.push({ obj, speed: 0, angle: 0, flashTimer: 0 });
    }
  },

  clearPolice(scene) {
    this.policeCars.forEach(pc => scene.remove(pc.obj.group));
    this.policeCars = [];
  }
};
