// Build the offline fallback index of Chinese provinces / prefecture-level
// cities from Aliyun DataV.GeoAtlas. The desktop server still fetches the live
// dataset on demand; this bundle keeps the map and location pickers working
// offline and gives the public site city-centre fallback coordinates.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const BASE = 'https://geo.datav.aliyun.com/areas_v3/bound';
const UA = 'YujiAtlasStudio/1.0 (+https://github.com/Coordination7/yuji-bird-journal)';

const MUNICIPAL_OR_SAR = new Set([
  '北京市',
  '天津市',
  '上海市',
  '重庆市',
  '香港特别行政区',
  '澳门特别行政区',
  '台湾省',
]);

const PROVINCE_SHORT = {
  广西壮族自治区: '广西',
  宁夏回族自治区: '宁夏',
  新疆维吾尔自治区: '新疆',
  内蒙古自治区: '内蒙古',
  西藏自治区: '西藏',
  香港特别行政区: '香港',
  澳门特别行政区: '澳门',
};

// Names of ethnic groups that may form the middle part of an autonomous
// prefecture's full name (e.g. 大理白族自治州 → 大理).
const ETHNIC = [
  '土家族', '苗族', '侗族', '布依族', '彝族', '白族', '傣族', '景颇族', '藏族', '羌族',
  '回族', '蒙古族', '蒙古', '哈萨克族', '哈萨克', '柯尔克孜族', '柯尔克孜', '朝鲜族',
  '傈僳族', '哈尼族', '壮族', '黎族', '瑶族', '畲族', '满族', '锡伯族', '达斡尔族',
  '鄂温克族', '鄂伦春族', '裕固族', '保安族', '东乡族', '撒拉族', '土族', '仡佬族',
  '水族', '仫佬族', '毛南族', '拉祜族', '佤族', '纳西族', '普米族', '怒族', '独龙族',
  '基诺族', '德昂族', '阿昌族', '布朗族', '珞巴族', '门巴族',
];
const ETHNIC_RE = new RegExp(`(?:(?:${ETHNIC.join('|')})+)自治州$`);

function provinceShort(fullName) {
  return PROVINCE_SHORT[fullName] || fullName.replace(/(?:省|市|自治区|特别行政区)$/, '');
}

function cityShort(fullName) {
  let name = fullName;
  if (/自治[州县]$/.test(name)) {
    const stripped = name.replace(new RegExp(`${ETHNIC_RE.source.replace('自治州$', '自治[州县]$')}`), '');
    name = stripped !== name ? stripped : name.replace(/自治[州县]$/, '');
  }
  name = name.replace(/(?:自治旗|地区|林区|盟|市|县|特别行政区|省)$/, '');
  return name || fullName;
}

function centerOf(feature) {
  const c = feature?.properties?.center || feature?.properties?.centroid;
  if (!Array.isArray(c) || c.length < 2) return null;
  const lng = Number(c[0]);
  const lat = Number(c[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
}

async function getJson(url) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
    }
  }
}

const country = await getJson(`${BASE}/100000_full.json`);
const provinceFeatures = (country.features || []).filter(
  (f) => f?.properties?.name && f?.properties?.adcode,
);

const provinces = [];
for (const feature of provinceFeatures) {
  const p = feature.properties;
  const fullName = p.name;
  const name = provinceShort(fullName);
  const center = centerOf(feature) || [104, 35];
  let cities = [];
  if (!MUNICIPAL_OR_SAR.has(fullName) && Number(p.childrenNum || 0) > 0) {
    try {
      const data = await getJson(`${BASE}/${p.adcode}_full.json`);
      for (const child of data.features || []) {
        const cp = child?.properties || {};
        if (!cp.name || !cp.adcode) continue;
        if (/直辖县级|市辖区/.test(cp.name)) continue;
        const c = centerOf(child);
        if (!c) continue;
        cities.push({
          name: cityShort(cp.name),
          fullName: cp.name,
          adcode: String(cp.adcode),
          center: c,
        });
      }
    } catch (err) {
      console.warn(`city list failed for ${fullName}: ${err.message}`);
    }
  }
  if (!cities.length) {
    cities = [{ name, fullName, adcode: String(p.adcode), center }];
  }
  // Deduplicate short names (keep the first; e.g. rare direct-admin duplicates).
  const seen = new Set();
  cities = cities.filter((city) => {
    if (seen.has(city.name)) return false;
    seen.add(city.name);
    return true;
  });
  provinces.push({
    name,
    fullName,
    adcode: String(p.adcode),
    center,
    cities,
  });
  console.log(`${name}: ${cities.length} cities`);
}

const payload = {
  generatedAt: new Date().toISOString(),
  source: '阿里云 DataV.GeoAtlas 行政区划',
  sourceUrl: 'https://geo.datav.aliyun.com/areas_v3/bound/',
  provinces,
};

await mkdir(join(root, 'server', 'data'), { recursive: true });
await writeFile(join(root, 'src', 'data', 'china-cities.json'), `${JSON.stringify(payload)}\n`, 'utf8');
await writeFile(join(root, 'server', 'data', 'china-cities.json'), `${JSON.stringify(payload)}\n`, 'utf8');
console.log(`wrote ${provinces.length} provinces, ${provinces.reduce((n, p) => n + p.cities.length, 0)} cities`);

// Quick sanity check for the cities used by the bundled sample photos.
const wanted = [
  ['北京', '北京'], ['浙江', '杭州'], ['江苏', '苏州'], ['安徽', '黄山'], ['云南', '大理'],
  ['海南', '儋州'], ['四川', '成都'], ['陕西', '西安'], ['河北', '秦皇岛'], ['福建', '厦门'],
  ['广东', '深圳'], ['江苏', '盐城'], ['陕西', '汉中'],
];
for (const [province, city] of wanted) {
  const p = provinces.find((item) => item.name === province);
  const hit = p?.cities.find((item) => item.name === city);
  console.log(`sample ${province}/${city}:`, hit ? hit.center : 'MISSING');
}
