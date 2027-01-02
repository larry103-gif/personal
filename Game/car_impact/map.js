// 台北 3D 開放世界地圖建立器
const TaipeiMap = {
  colliders: [],      // 靜態建築與牆面碰撞盒 { minX, maxX, minZ, maxZ, type }
  props: [],          // 可撞飛的動態物件（三角錐等）
  repairZones: [],    // 修車廠 / 加油站座標
  roadHalfWidth: 9,
  mapBound: 260,

  build(scene) {
    this.colliders = [];
    this.props = [];
    this.repairZones = [];

    // 1. 基礎草地/地面
    const groundGeo = new THREE.PlaneGeometry(720, 720);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x3f6212,
      roughness: 0.95,
      metalness: 0.0
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    ground.receiveShadow = true;
    scene.add(ground);

    // 2. 基隆河濱水岸（地圖北側 Z = -185）
    const riverGeo = new THREE.PlaneGeometry(700, 68);
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.18,
      metalness: 0.65
    });
    const river = new THREE.Mesh(riverGeo, riverMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, -0.03, -185);
    scene.add(river);

    // 河濱堤防護欄
    this.addWall(scene, 0, -148, 520, 2, 1.4, 0x94a3b8);

    // 3. 棋盤式台北主要道路網（南北向 & 東西向）
    const roadCoords = [-100, 0, 100];
    const roadTexNS = Textures.createRoadTexture(1, 14, true);
    const roadTexEW = Textures.createRoadTexture(1, 14, true);
    const roadMatNS = new THREE.MeshStandardMaterial({ map: roadTexNS, roughness: 0.85 });
    const roadMatEW = new THREE.MeshStandardMaterial({ map: roadTexEW, roughness: 0.85 });
    const crosswalkTex = Textures.createCrosswalkTexture();
    const crosswalkMat = new THREE.MeshStandardMaterial({ map: crosswalkTex, roughness: 0.88 });
    const sidewalkTex = Textures.createSidewalkTexture();
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.9 });

    // 南北向大道
    roadCoords.forEach(x => {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(this.roadHalfWidth * 2, 420), roadMatNS);
      road.rotation.x = -Math.PI / 2;
      road.position.set(x, 0.01, 20);
      road.receiveShadow = true;
      scene.add(road);

      // 兩側人行道
      [-1, 1].forEach(side => {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 420), sidewalkMat);
        sw.position.set(x + side * (this.roadHalfWidth + 1.6), 0.09, 20);
        sw.receiveShadow = true;
        scene.add(sw);
      });
    });

    // 東西向大道
    roadCoords.forEach(z => {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(this.roadHalfWidth * 2, 420), roadMatEW);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = Math.PI / 2;
      road.position.set(0, 0.015, z);
      road.receiveShadow = true;
      scene.add(road);
    });

    // 十字路口斑馬線
    roadCoords.forEach(x => {
      roadCoords.forEach(z => {
        const cw = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ color: 0x2d333b, roughness: 0.85 }));
        cw.rotation.x = -Math.PI / 2;
        cw.position.set(x, 0.02, z);
        scene.add(cw);

        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), crosswalkMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(x, 0.025, z + 11);
        scene.add(stripe);
      });
    });

    // 4. 台北 101 地標（信義區中心偏東北 x=50, z=-50）
    this.buildTaipei101(scene, 50, -50);

    // 5. 周邊都市大樓群（自動避開道路）
    const dayTex1 = Textures.createBuildingTexture('#334155', '#fde68a', true);
    const dayTex2 = Textures.createBuildingTexture('#475569', '#bae6fd', true);
    const dayTex3 = Textures.createBuildingTexture('#1e293b', '#fef08a', true);
    const bMats = [
      new THREE.MeshStandardMaterial({ map: dayTex1, roughness: 0.45, metalness: 0.35 }),
      new THREE.MeshStandardMaterial({ map: dayTex2, roughness: 0.35, metalness: 0.45 }),
      new THREE.MeshStandardMaterial({ map: dayTex3, roughness: 0.5, metalness: 0.3 })
    ];

    const blocks = [
      { cx: -50, cz: -50 }, { cx: -50, cz: 50 },
      { cx: 50, cz: 50 }, { cx: -150, cz: -50 },
      { cx: -150, cz: 50 }, { cx: 150, cz: -50 },
      { cx: 150, cz: 50 }, { cx: 50, cz: 150 },
      { cx: -50, cz: 150 }
    ];

    blocks.forEach((blk, idx) => {
      // 在每個街區放 2~3 棟大樓
      const offsets = [
        { ox: -16, oz: -16, w: 22, d: 22, h: 28 + ((idx * 17) % 45) },
        { ox: 18, oz: 14, w: 20, d: 24, h: 22 + ((idx * 23) % 38) },
        { ox: -14, oz: 18, w: 18, d: 18, h: 18 + ((idx * 11) % 30) }
      ];
      offsets.forEach((o, i) => {
        const bx = blk.cx + o.ox;
        const bz = blk.cz + o.oz;
        // 預留一個修車廠空位在 (50, 50)
        if (blk.cx === 50 && blk.cz === 50 && i === 0) return;

        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(o.w, o.h, o.d),
          bMats[(idx + i) % bMats.length]
        );
        mesh.position.set(bx, o.h / 2, bz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);

        this.colliders.push({
          minX: bx - o.w / 2, maxX: bx + o.w / 2,
          minZ: bz - o.d / 2, maxZ: bz + o.d / 2,
          type: 'building'
        });
      });
    });

    // 6. 修車廠 / 加油站（位於 34, 34 綠色發光區域）
    this.buildRepairZone(scene, 34, 34);

    // 7. 路燈與行道樹
    this.buildTreesAndLamps(scene, roadCoords);

    // 8. 撞擊測試專用牆面（位於主幹道旁方便測試變形）
    this.addWall(scene, 0, -130, 26, 2.5, 4.5, 0xf97316);

    // 9. 可撞飛的交通三角錐
    const conePositions = [
      [-6, -40], [6, -40], [-6, -48], [6, -48],
      [40, 0], [45, 0], [50, 0],
      [-40, 100], [-46, 100], [-52, 100]
    ];
    conePositions.forEach(([x, z]) => this.addCone(scene, x, z));
  },

  buildTaipei101(scene, x, z) {
    const group = new THREE.Group();
    const tex = Textures.createTaipei101Texture();
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.25,
      metalness: 0.65
    });

    // 底座
    const base = new THREE.Mesh(new THREE.BoxGeometry(28, 22, 28), mat);
    base.position.y = 11;
    base.castShadow = true;
    group.add(base);

    // 八節竹節結構
    for (let i = 0; i < 8; i++) {
      const h = 14;
      const topR = 11.5 - i * 0.2;
      const botR = 9.5 - i * 0.2;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, h, 4), mat);
      seg.rotation.y = Math.PI / 4;
      seg.position.y = 22 + i * h + h / 2;
      seg.castShadow = true;
      group.add(seg);
    }

    // 尖塔
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 2.6, 28, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
    );
    spire.position.y = 22 + 8 * 14 + 14;
    group.add(spire);

    group.position.set(x, 0, z);
    scene.add(group);

    this.colliders.push({
      minX: x - 14, maxX: x + 14,
      minZ: z - 14, maxZ: z + 14,
      type: 'taipei101'
    });
  },

  buildRepairZone(scene, x, z) {
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.35 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, 0.04, z);
    scene.add(pad);

    // 棚架柱子與屋頂
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.8, 16),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.4, metalness: 0.5 })
    );
    roof.position.set(x, 5.5, z);
    roof.castShadow = true;
    scene.add(roof);

    this.repairZones.push({ x, z, radius: 10 });
  },

  buildTreesAndLamps(scene, roadCoords) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.35 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    roadCoords.forEach(rx => {
      for (let z = -120; z <= 140; z += 40) {
        if (roadCoords.some(rz => Math.abs(z - rz) < 16)) continue;

        // 路燈
        const px = rx + 11.2;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7.5, 6), poleMat);
        pole.position.set(px, 3.75, z);
        scene.add(pole);

        const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.45), bulbMat);
        bulb.position.set(px - 0.5, 7.4, z);
        scene.add(bulb);

        // 行道樹
        const tx = rx - 11.5;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 3.2, 6), trunkMat);
        trunk.position.set(tx, 1.6, z + 14);
        scene.add(trunk);

        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), leafMat);
        crown.position.set(tx, 4.4, z + 14);
        crown.castShadow = true;
        scene.add(crown);
      }
    });
  },

  addWall(scene, x, z, w, d, h, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.2 })
    );
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    this.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minZ: z - d / 2, maxZ: z + d / 2,
      type: 'wall'
    });
  },

  addCone(scene, x, z) {
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.95, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
    );
    mesh.position.set(x, 0.48, z);
    mesh.castShadow = true;
    scene.add(mesh);

    this.props.push({
      mesh,
      vx: 0, vy: 0, vz: 0,
      rx: 0, rz: 0,
      active: false,
      homeX: x, homeZ: z
    });
  },

  getDistrictName(x, z) {
    if (z < -140) return '基隆河濱公園';
    if (x > 10 && z < 10) return '信義計畫區 (台北 101)';
    if (x < -10 && z < 10) return '中正區';
    if (x < -10 && z >= 10) return '大安森林公園周邊';
    if (x >= 10 && z >= 10) return '信義區 / 修車廠';
    return '台北市中心大道';
  }
};
