// On-demand bird species lookup backed by iNaturalist's public taxonomy API.
// Only called by the desktop editors when the local field-guide catalog has no
// match. Network results are cached (memory + data/cache/species-online.json),
// restricted to Aves species, and never invent residency/protection/size data
// that the source does not provide.
import { existsSync, mkdirSync, readFileSync, promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';

const I_NAT = 'https://api.inaturalist.org/v1';
const UA = 'YujiAtlasStudio/1.0 (+https://github.com/Coordination7/yuji-bird-journal)';
const TTL = 24 * 60 * 60 * 1000;
const ALLOWED_IUCN = new Set(['LC', 'NT', 'VU', 'EN', 'CR', 'EW', 'EX', 'DD', 'NE']);

const FAMILY_GROUP = {
  鸥科: '游禽', 燕鸥科: '游禽', 海雀科: '游禽', 鹈鹕科: '游禽', 鸬鹚科: '游禽', 鲣鸟科: '游禽',
  军舰鸟科: '游禽', Laridae: '游禽', Sternidae: '游禽', Alcidae: '游禽', Pelecanidae: '游禽',
  Phalacrocoracidae: '游禽', Sulidae: '游禽', Fregatidae: '游禽',
  鹭科: '涉禽', 鹮科: '涉禽', 鹳科: '涉禽', 鹤科: '涉禽', 反嘴鹬科: '涉禽', 鸻科: '涉禽',
  鹬科: '涉禽', 秧鸡科: '涉禽', Ardeidae: '涉禽', Threskiornithidae: '涉禽', Ciconiidae: '涉禽',
  Gruidae: '涉禽', Recurvirostridae: '涉禽', Charadriidae: '涉禽', Scolopacidae: '涉禽', Rallidae: '涉禽',
};
const ORDER_RULES = [
  [/雀形目|Passeriformes/i, '鸣禽'],
  [/鸡形目|Galliformes|鸽形目|Columbiformes|沙鸡目|Pterocliformes|鸨形目|Otidiformes|鸵鸟目|Struthioniformes|䳍形目|Tinamiformes|鹤鸵目|Casuariiformes|无翼鸟目|Apterygiformes|美洲鸵目|Rheiformes/i, '陆禽'],
  [/隼形目|Falconiformes|鹰形目|Accipitriformes|鸮形目|Strigiformes|美洲鹫目|Cathartiformes/i, '猛禽'],
  [/佛法僧目|Coraciiformes|犀鸟目|Bucerotiformes|䴕形目|Piciformes|鹃形目|Cuculiformes|鹦形目|Psittaciformes|雨燕目|Apodiformes|夜鹰目|Caprimulgiformes|咬鹃目|Trogoniformes|鼠鸟目|Coliiformes/i, '攀禽'],
  [/雁形目|Anseriformes|䴙䴘目|Podicipediformes|潜鸟目|Gaviiformes|鹱形目|Procellariiformes|鹲形目|Phaethontiformes|企鹅目|Sphenisciformes/i, '游禽'],
  [/鹤形目|Gruiformes|鸻形目|Charadriiformes|鹈形目|Pelecaniformes|鹳形目|Ciconiiformes|红鹳目|Phoenicopteriformes|鲣鸟目|Suliformes/i, '涉禽'],
];

export function inferBirdGroup(orderName = '', familyName = '') {
  const family = String(familyName || '').trim();
  if (FAMILY_GROUP[family]) return FAMILY_GROUP[family];
  const order = String(orderName || '').trim();
  for (const [re, group] of ORDER_RULES) {
    if (re.test(order)) return group;
  }
  return '陆禽';
}

function cleanText(value) {
  return String(value || '')
    .replace(/\0/g, '')
    .trim();
}

function cleanSummary(html) {
  if (!html) return '';
  let text = String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s*\[\s*\d+(?:\s*[,，-]\s*\d+)*\s*\]/g, '')
    .replace(/\s+([，。；：、！？）】》”’])/g, '$1')
    .replace(/([（【《“‘])\s+/g, '$1')
    .replace(/\s+(?=[（【《“‘])/g, '')
    .replace(/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '')
    .replace(/([，。；：、！？])\1+/g, '$1')
    .replace(/([，。；：、])\s+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
  if (text.length > 480) text = `${text.slice(0, 478).trim()}…`;
  return text;
}

function pickAncestor(taxon, rank) {
  const list = Array.isArray(taxon?.ancestors) ? taxon.ancestors : [];
  return list.find((item) => item?.rank === rank) || null;
}

function iucnFromTaxon(taxon) {
  const statuses = [];
  if (taxon?.conservation_status) statuses.push(taxon.conservation_status);
  if (Array.isArray(taxon?.conservation_statuses)) statuses.push(...taxon.conservation_statuses);
  const iucn = statuses.find((item) => /iucn/i.test(String(item?.authority || '')));
  const code = String(iucn?.status || '').toUpperCase().trim();
  if (ALLOWED_IUCN.has(code)) return { code, authority: iucn.authority || 'IUCN Red List' };
  return { code: 'NE', authority: null };
}

function mapSuggestion(taxon) {
  return {
    taxonId: Number(taxon.id),
    name: taxon.preferred_common_name || taxon.english_common_name || taxon.name,
    englishName: taxon.english_common_name || taxon.preferred_common_name || taxon.name,
    latinName: taxon.name,
    observations: Number(taxon.observations_count || 0),
    rank: taxon.rank,
  };
}

async function fetchJson(url) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`iNaturalist HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw lastErr || new Error('network error');
}

export function createSpeciesOnlineService({ dataDir }) {
  const cacheFile = join(dataDir, 'cache', 'species-online.json');
  let cache = { suggest: {}, detail: {} };
  try {
    if (existsSync(cacheFile)) {
      const raw = JSON.parse(readFileSync(cacheFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        cache = {
          suggest: raw.suggest && typeof raw.suggest === 'object' ? raw.suggest : {},
          detail: raw.detail && typeof raw.detail === 'object' ? raw.detail : {},
        };
      }
    }
  } catch {
    // Ignore corrupt cache.
  }
  let saveTimer = null;
  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        mkdirSync(dirname(cacheFile), { recursive: true });
        // Keep the cache bounded.
        for (const bucket of ['suggest', 'detail']) {
          const entries = Object.entries(cache[bucket]).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0));
          cache[bucket] = Object.fromEntries(entries.slice(0, 200));
        }
        fs.writeFile(cacheFile, JSON.stringify(cache)).catch(() => undefined);
      } catch {
        // Cache persistence is best-effort.
      }
    }, 150);
    saveTimer.unref?.();
  }

  async function suggest(query) {
    const q = cleanText(query);
    if (q.length < 2) return { ok: false, error: '请至少输入 2 个字符再联网查询', candidates: [] };
    const key = q.toLowerCase();
    const cached = cache.suggest[key];
    if (cached && Date.now() - cached.at < TTL) {
      return { ok: true, source: 'iNaturalist', cached: true, query: q, candidates: cached.candidates };
    }
    try {
      const url = `${I_NAT}/taxa/autocomplete?q=${encodeURIComponent(q)}&locale=zh-CN&per_page=10`;
      const data = await fetchJson(url);
      const seen = new Set();
      const candidates = [];
      for (const taxon of data.results || []) {
        if (taxon?.iconic_taxon_name !== 'Aves' || taxon?.rank !== 'species') continue;
        if (seen.has(taxon.id)) continue;
        seen.add(taxon.id);
        candidates.push(mapSuggestion(taxon));
      }
      candidates.sort((a, b) => b.observations - a.observations);
      const result = candidates.slice(0, 5);
      cache.suggest[key] = { at: Date.now(), candidates: result };
      scheduleSave();
      return { ok: true, source: 'iNaturalist', cached: false, query: q, candidates: result };
    } catch (err) {
      return {
        ok: false,
        source: 'iNaturalist',
        error: `联网查询鸟种失败：${err instanceof Error ? err.message : '网络错误'}`,
        candidates: [],
      };
    }
  }

  async function detail(taxonIdInput) {
    const taxonId = Number(taxonIdInput);
    if (!Number.isInteger(taxonId) || taxonId <= 0) return { ok: false, error: '无效的鸟种编号' };
    const cached = cache.detail[String(taxonId)];
    if (cached && Date.now() - cached.at < TTL) {
      return { ...cached.payload, cached: true };
    }
    try {
      const url = `${I_NAT}/taxa/${taxonId}?locale=zh-CN`;
      const data = await fetchJson(url);
      const taxon = data?.results?.[0];
      if (!taxon) return { ok: false, error: 'iNaturalist 没有返回该鸟种资料' };
      if (taxon.iconic_taxon_name !== 'Aves' || taxon.rank !== 'species') {
        return { ok: false, error: '该网络词条不是鸟类物种，已忽略（仅接受鸟纲物种）' };
      }
      const orderTaxon = pickAncestor(taxon, 'order');
      const familyTaxon = pickAncestor(taxon, 'family');
      const orderName = orderTaxon?.preferred_common_name || orderTaxon?.name || '—';
      const familyName = familyTaxon?.preferred_common_name || familyTaxon?.name || '—';
      const name = taxon.preferred_common_name || taxon.english_common_name || taxon.name;
      const englishName = taxon.english_common_name || taxon.preferred_common_name || taxon.name;
      const iucn = iucnFromTaxon(taxon);
      const description = cleanSummary(taxon.wikipedia_summary);
      const sourceUrl = `https://www.inaturalist.org/taxa/${taxon.id}`;
      const bird = {
        name,
        englishName,
        latinName: taxon.name,
        group: inferBirdGroup(orderName, familyName),
        order: orderName,
        family: familyName,
        residency: '待核实',
        iucn: iucn.code,
        protection: '',
        endemic: false,
        length: '—',
        habitat: '—',
        description:
          description ||
          `来自 iNaturalist 的鸟种记录：${name}（${taxon.name}）。该来源暂未提供中文简介，可在保存前或之后到「物种词条」补充。`,
      };
      const retrievedAt = new Date().toISOString();
      const payload = {
        ok: true,
        source: 'iNaturalist',
        sourceUrl,
        taxonId: Number(taxon.id),
        bird,
        provenance: {
          provider: 'iNaturalist',
          url: sourceUrl,
          retrievedAt,
          wikipediaUrl: taxon.wikipedia_url || null,
          iucnAuthority: iucn.authority,
          iucnCode: iucn.code,
          observations: Number(taxon.observations_count || 0),
          commonNameSource: taxon.preferred_common_name ? 'iNaturalist 中文俗名' : 'iNaturalist 英文俗名',
          notes: [
            '分类、中文名、英文名、学名、生态类群与 IUCN 等级来自 iNaturalist / IUCN Red List。',
            '居留型、保护级别、体长与栖息地未被该来源完整提供，已留空/标为“待核实”，请在保存前或之后核对补充。',
          ],
        },
      };
      cache.detail[String(taxonId)] = { at: Date.now(), payload };
      scheduleSave();
      return { ...payload, cached: false };
    } catch (err) {
      return {
        ok: false,
        source: 'iNaturalist',
        error: `联网获取鸟种资料失败：${err instanceof Error ? err.message : '网络错误'}`,
      };
    }
  }

  return { suggest, detail };
}
