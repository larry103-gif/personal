// 全品牌 × 全車種資料庫 + 存檔系統
const VEHICLE_DB = [
  // --- 台灣品牌 ---
  { id: 'cmc_veryca', brand: 'CMC', name: '菱利 A180 發財車', country: 'TW', type: 'keivan', price: 0, color: '#1d4ed8', maxSpeed: 125, accel: 26, brake: 28, handling: 2.3, mass: 1150, w: 1.55, h: 1.82, l: 4.1, nos: 100 },
  { id: 'cmc_jspace', brand: 'CMC', name: 'J Space 廂型車', country: 'TW', type: 'keivan', price: 4500, color: '#e2e8f0', maxSpeed: 132, accel: 28, brake: 30, handling: 2.35, mass: 1250, w: 1.62, h: 1.88, l: 4.2, nos: 100 },
  { id: 'luxgen_n7', brand: 'Luxgen', name: 'n7 電動休旅', country: 'TW', type: 'suv', price: 12000, color: '#0ea5e9', maxSpeed: 175, accel: 46, brake: 36, handling: 2.45, mass: 1950, w: 1.89, h: 1.62, l: 4.65, nos: 120 },
  { id: 'luxgen_u6', brand: 'Luxgen', name: 'U6 NEO', country: 'TW', type: 'suv', price: 9500, color: '#dc2626', maxSpeed: 180, accel: 40, brake: 34, handling: 2.4, mass: 1560, w: 1.82, h: 1.6, l: 4.6, nos: 110 },

  // --- 日本品牌 ---
  { id: 'toyota_altis', brand: 'Toyota', name: 'Corolla Altis 台灣小黃', country: 'JP', type: 'taxi', price: 3000, color: '#facc15', maxSpeed: 170, accel: 36, brake: 32, handling: 2.55, mass: 1350, w: 1.78, h: 1.44, l: 4.63, nos: 100 },
  { id: 'toyota_rav4', brand: 'Toyota', name: 'RAV4 Hybrid', country: 'JP', type: 'suv', price: 11000, color: '#f8fafc', maxSpeed: 182, accel: 39, brake: 35, handling: 2.42, mass: 1720, w: 1.85, h: 1.68, l: 4.6, nos: 110 },
  { id: 'toyota_supra', brand: 'Toyota', name: 'GR Supra', country: 'JP', type: 'sports', price: 32000, color: '#ef4444', maxSpeed: 265, accel: 62, brake: 46, handling: 3.1, mass: 1520, w: 1.86, h: 1.29, l: 4.38, nos: 140 },
  { id: 'nissan_gtr', brand: 'Nissan', name: 'GT-R R35 戰神', country: 'JP', type: 'sports', price: 52000, color: '#94a3b8', maxSpeed: 315, accel: 74, brake: 52, handling: 3.25, mass: 1750, w: 1.89, h: 1.37, l: 4.71, nos: 160 },
  { id: 'honda_civic', brand: 'Honda', name: 'Civic Type R FL5', country: 'JP', type: 'sports', price: 28000, color: '#f1f5f9', maxSpeed: 260, accel: 58, brake: 45, handling: 3.18, mass: 1430, w: 1.89, h: 1.4, l: 4.59, nos: 135 },
  { id: 'mazda_mx5', brand: 'Mazda', name: 'MX-5 Miata', country: 'JP', type: 'sports', price: 18000, color: '#be123c', maxSpeed: 215, accel: 48, brake: 40, handling: 3.3, mass: 1080, w: 1.73, h: 1.23, l: 3.91, nos: 120 },

  // --- 德國品牌 ---
  { id: 'bmw_m3', brand: 'BMW', name: 'M3 Competition', country: 'DE', type: 'sports', price: 48000, color: '#10b981', maxSpeed: 290, accel: 68, brake: 50, handling: 3.2, mass: 1730, w: 1.9, h: 1.43, l: 4.79, nos: 150 },
  { id: 'benz_c300', brand: 'Mercedes-Benz', name: 'C300 AMG Line', country: 'DE', type: 'sedan', price: 26000, color: '#0f172a', maxSpeed: 245, accel: 52, brake: 42, handling: 2.85, mass: 1650, w: 1.82, h: 1.43, l: 4.75, nos: 130 },
  { id: 'benz_g63', brand: 'Mercedes-Benz', name: 'AMG G63 大 G', country: 'DE', type: 'suv', price: 65000, color: '#334155', maxSpeed: 225, accel: 56, brake: 44, handling: 2.35, mass: 2560, w: 1.98, h: 1.96, l: 4.87, nos: 145 },
  { id: 'porsche_911', brand: 'Porsche', name: '911 GT3 RS', country: 'DE', type: 'sports', price: 78000, color: '#f97316', maxSpeed: 310, accel: 76, brake: 58, handling: 3.45, mass: 1450, w: 1.9, h: 1.28, l: 4.57, nos: 165 },
  { id: 'audi_r8', brand: 'Audi', name: 'R8 V10 Performance', country: 'DE', type: 'sports', price: 82000, color: '#2563eb', maxSpeed: 325, accel: 78, brake: 56, handling: 3.35, mass: 1595, w: 1.94, h: 1.24, l: 4.43, nos: 165 },

  // --- 義大利超跑 ---
  { id: 'ferrari_f8', brand: 'Ferrari', name: 'F8 Tributo', country: 'IT', type: 'sports', price: 115000, color: '#dc2626', maxSpeed: 338, accel: 84, brake: 60, handling: 3.5, mass: 1435, w: 1.98, h: 1.2, l: 4.61, nos: 175 },
  { id: 'lambo_huracan', brand: 'Lamborghini', name: 'Huracán EVO', country: 'IT', type: 'sports', price: 120000, color: '#84cc16', maxSpeed: 335, accel: 86, brake: 60, handling: 3.48, mass: 1422, w: 1.93, h: 1.16, l: 4.52, nos: 175 },
  { id: 'lambo_revuelto', brand: 'Lamborghini', name: 'Revuelto', country: 'IT', type: 'sports', price: 185000, color: '#f59e0b', maxSpeed: 355, accel: 92, brake: 64, handling: 3.55, mass: 1772, w: 2.03, h: 1.16, l: 4.94, nos: 190 },

  // --- 美國品牌 ---
  { id: 'ford_mustang', brand: 'Ford', name: 'Mustang GT 5.0', country: 'US', type: 'sports', price: 24000, color: '#1d4ed8', maxSpeed: 255, accel: 58, brake: 43, handling: 2.75, mass: 1710, w: 1.92, h: 1.38, l: 4.78, nos: 135 },
  { id: 'tesla_m3', brand: 'Tesla', name: 'Model 3 Performance', country: 'US', type: 'sedan', price: 29000, color: '#f8fafc', maxSpeed: 262, accel: 72, brake: 48, handling: 3.0, mass: 1844, w: 1.85, h: 1.44, l: 4.72, nos: 145 },
  { id: 'dodge_charger', brand: 'Dodge', name: 'Charger Hellcat', country: 'US', type: 'sports', price: 42000, color: '#4c1d95', maxSpeed: 300, accel: 70, brake: 46, handling: 2.55, mass: 2075, w: 1.99, h: 1.47, l: 5.04, nos: 160 },

  // --- 韓國 / 其他 / 特殊大型車 ---
  { id: 'hyundai_ioniq5', brand: 'Hyundai', name: 'IONIQ 5 N', country: 'KR', type: 'suv', price: 34000, color: '#38bdf8', maxSpeed: 260, accel: 68, brake: 48, handling: 2.95, mass: 2150, w: 1.94, h: 1.58, l: 4.71, nos: 145 },
  { id: 'bugatti_chiron', brand: 'Bugatti', name: 'Chiron Super Sport', country: 'FR', type: 'sports', price: 320000, color: '#0284c7', maxSpeed: 400, accel: 98, brake: 68, handling: 3.4, mass: 1995, w: 2.04, h: 1.21, l: 4.54, nos: 220 },
  { id: 'taipei_bus', brand: 'TaipeiBus', name: '台北低地板公車', country: 'TW', type: 'bus', price: 15000, color: '#16a34a', maxSpeed: 110, accel: 22, brake: 26, handling: 1.75, mass: 11000, w: 2.45, h: 3.05, l: 10.5, nos: 100 }
];

const SAVE_KEY = 'taipei_car_sim_v2';

function loadSaveData() {
  const defaultData = {
    money: 15000,
    owned: ['cmc_veryca', 'toyota_altis'],
    selectedCar: 'cmc_veryca',
    tunes: {}
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultData;
    const parsed = JSON.parse(raw);
    return { ...defaultData, ...parsed };
  } catch (e) {
    return defaultData;
  }
}

function persistSaveData(data) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('無法寫入存檔', e);
  }
}

function getCarById(id) {
  return VEHICLE_DB.find(c => c.id === id) || VEHICLE_DB[0];
}

function getCarTune(saveData, carId) {
  const car = getCarById(carId);
  if (!saveData.tunes[carId]) {
    saveData.tunes[carId] = {
      color: car.color,
      finish: 'metallic',
      spoiler: false,
      engineLv: 1,
      brakeLv: 1,
      nosLv: 1
    };
  }
  return saveData.tunes[carId];
}
