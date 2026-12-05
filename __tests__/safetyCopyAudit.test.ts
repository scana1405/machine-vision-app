/**
 * Güvenlik metni, LLM yasağı ve anti-slop denetimi (CLAUDE.md §2, DESIGN.md §1 ve §6).
 * Dosya sistemi taraması yapar; ihlaller dosya:satır ile listelenir.
 */
import { allergenSeverityColors, brand, categoryColors, decisionColors, surfaces } from '../src/theme/colors';
import { academicTransparencyTr, resultsDisclaimerTr } from '../src/theme/brand';
import { collect, findPhrases, findRegex, fmt, readRel, ROOT } from './helpers/fsScan';
import * as fs from 'fs';
import * as path from 'path';

const CODE_EXTS = ['.ts', '.tsx', '.json'] as const;
const allFiles = [...collect(['src'], CODE_EXTS), ...collect(['app'], ['.tsx'])];
const uiFiles = [...collect(['src/components', 'src/screens'], ['.ts', '.tsx']), ...collect(['app'], ['.tsx'])];
const copyFiles = [
  ...uiFiles,
  ...collect(['src/data'], ['.json', '.ts']),
  ...collect(['src/theme'], ['.ts']),
];
const emojiFiles = [...uiFiles, ...collect(['src/theme', 'src/data'], ['.ts', '.json'])];

describe('tarama kapsamı', () => {
  it('dosyalar bulunuyor (boş tarama yanlış PASS vermesin)', () => {
    expect(allFiles.length).toBeGreaterThan(40);
    expect(uiFiles.length).toBeGreaterThan(20);
    expect(allFiles.some((f) => f.rel === 'src/data/dishes.json')).toBe(true);
    expect(allFiles.some((f) => f.rel === 'app/results.tsx')).toBe(true);
  });
});

describe('1. Yasak güvence ifadeleri', () => {
  const forbidden = [
    'alerjen içermez',
    'alerjensiz',
    'güvenle yiyebilirsiniz',
    'güvenle tüketebilirsiniz',
    'yapay zeka kesin',
    'kesin olarak doğrulandı',
    'doğrulanmış reçete',
  ];
  it('src/ ve app/ içinde yasak güvence ifadesi yok', () => {
    expect(fmt(findPhrases(allFiles, forbidden))).toEqual([]);
  });
  it('"içermez" kelimesi data/UI/tema metinlerinde hiç geçmiyor (Gate #1)', () => {
    expect(fmt(findPhrases(copyFiles, ['içermez']))).toEqual([]);
  });
});

describe('2. Görüntüden alerjen tespiti iması', () => {
  it('"görüntüden/fotoğrafta ... tespit edildi/bulundu" ve "alerjen ... tespit edildi" yok', () => {
    const patterns = [
      /(görüntü|fotoğraf)(de|da|ta|te)n?\s+[^.\n]{0,40}(tespit edildi|bulundu)/i,
      /alerjen[^.\n]{0,30}tespit edildi/i,
    ];
    expect(fmt(findRegex(allFiles, patterns))).toEqual([]);
  });
});

describe('3. LLM yasağı', () => {
  const banned = [
    'openai',
    '@anthropic-ai',
    'anthropic',
    'generativelanguage.googleapis.com',
    '@google/generative-ai',
    '@google/genai',
    'api.mistral',
    'replicate.com',
    'huggingface.co',
    'langchain',
  ];
  it('kaynakta LLM sağlayıcı/SDK izi yok', () => {
    const v = [...findPhrases(allFiles, banned), ...findRegex(allFiles, [/\bcohere\b/i])];
    expect(fmt(v)).toEqual([]);
  });
  it('package.json bağımlılıklarında LLM paketi yok', () => {
    const pkg = JSON.parse(readRel('package.json')) as Record<string, Record<string, string> | undefined>;
    const names = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ];
    const bad = names.filter((n) => /openai|anthropic|generative-ai|genai|mistral|cohere|replicate|huggingface|langchain/i.test(n));
    expect(bad).toEqual([]);
  });
  it('"LLM" ifadesi yalnızca brand.academicTransparencyTr içinde (kullanılmadığını belirtmek için) geçer', () => {
    // İstisna: src/theme/brand.ts içinde academicTransparencyTr değeri. Kod yorumları (src/types, services) kapsam dışı.
    const scope = [...uiFiles, ...collect(['src/data'], ['.json', '.ts'])];
    expect(fmt(findRegex(scope, [/\bLLM\b/, /dil modeli/i]))).toEqual([]);
    const brandLines = readRel('src/theme/brand.ts')
      .split('\n')
      .map((l, i) => ({ l, n: i + 1 }))
      .filter(({ l }) => /\bLLM\b/.test(l));
    const outside = brandLines.filter(({ l }) => !academicTransparencyTr.includes('LLM') || !l.includes('LLM)'));
    expect(outside.map((x) => `src/theme/brand.ts:${x.n} ${x.l.trim()}`)).toEqual([]);
    expect(academicTransparencyTr).toMatch(/kullanılmaz/);
  });
});

describe('4. Emoji yasağı', () => {
  const emoji = /\p{Extended_Pictographic}|✨|⚠|️|‍/u;
  it('UI, tema ve data dosyalarında emoji yok', () => {
    expect(fmt(findRegex(emojiFiles, [emoji]))).toEqual([]);
  });
  it('tipografik karakterler emoji sayılmıyor (yanlış pozitif koruması)', () => {
    for (const ch of ['≤', '·', '—', 'τ', 'δ', '→', 'İ', 'ş']) expect(emoji.test(ch)).toBe(false);
    expect(emoji.test('✨')).toBe(true);
  });
});

describe('5. Anti-slop UI kalıpları', () => {
  it('hardcoded hex renk yok (yalnızca src/theme/colors.ts)', () => {
    const hex = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z])/;
    expect(fmt(findRegex(uiFiles, [hex]))).toEqual([]);
  });
  it('gradyan / blur kütüphaneleri ve kalıpları yok', () => {
    const v = findPhrases(uiFiles, ['linear-gradient', 'LinearGradient', 'expo-linear-gradient', 'expo-blur', 'BlurView']);
    expect(fmt(v)).toEqual([]);
  });
  it('gölge / elevation stilleri yok', () => {
    expect(fmt(findRegex(uiFiles, [/shadowColor|shadowOpacity|shadowRadius|shadowOffset|\belevation\s*:/]))).toEqual([]);
  });
  it('mor/indigo neon hexleri tüm projede yok', () => {
    expect(fmt(findPhrases(allFiles, ['#6366F1', '#8B5CF6', '#06B6D4', '#A855F7']))).toEqual([]);
  });
  it('yasak ikonlar import edilmiyor', () => {
    const icons = '(?:Sparkles|Sparkle|Bot|Wand|WandSparkles|Stars|BrainCircuit|Cpu)';
    const re = new RegExp(`\\b${icons}\\b`);
    const bad = findRegex(allFiles, [re]).filter((v) => !/^\s*(\/\/|\*|\/\*)/.test(v.match.split('| ')[1] ?? ''));
    expect(fmt(bad)).toEqual([]);
  });
  it("textTransform: 'uppercase' yok (Türkçe i/İ)", () => {
    expect(fmt(findRegex(uiFiles, [/textTransform\s*:\s*['"]uppercase['"]/]))).toEqual([]);
  });
});

describe('6. Tema bütünlüğü (DESIGN.md §2)', () => {
  it('canvas ve marka rengi birebir', () => {
    expect(surfaces.canvas).toBe('#F6F2EA');
    expect(brand.primary).toBe('#8C232A');
  });
  it('5 üst kategori stroke değerleri', () => {
    expect(Object.keys(categoryColors).sort()).toEqual(['ana_yemek', 'corba', 'tatli', 'yan_urun', 'yardimci_yemek']);
    expect(categoryColors.corba.stroke).toBe('#C2591A');
    expect(categoryColors.ana_yemek.stroke).toBe('#8C232A');
    expect(categoryColors.yardimci_yemek.stroke).toBe('#A67414');
    expect(categoryColors.tatli.stroke).toBe('#6B3A6E');
    expect(categoryColors.yan_urun.stroke).toBe('#3B6B4B');
  });
  it('karar durumu çizgi stilleri', () => {
    expect(decisionColors.CONFIDENT.boxDash).toBeUndefined();
    expect(decisionColors.AMBIGUOUS.boxDash).toEqual([6, 4]);
    expect(decisionColors.UNKNOWN_WITH_CATEGORY.boxDash).toEqual([2, 4]);
    expect(decisionColors.UNKNOWN.boxDash).toEqual([2, 4]);
  });
  it('none_listed yeşil tonlu değil (yeşil güvence rozeti yasağı)', () => {
    for (const hex of Object.values(allergenSeverityColors.none_listed)) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      const greenDominant = g - Math.max(r, b) >= 8;
      expect({ hex, greenDominant }).toEqual({ hex, greenDominant: false });
    }
  });
});

describe('7. Zorunlu metinlerin varlığı', () => {
  it('resultsDisclaimerTr doğru ifadeyi içerir', () => {
    expect(resultsDisclaimerTr).toContain('görüntüden doğrudan tespit edilmemiştir');
  });
  it('ResultsScreen ve CatalogScreen DisclaimerFooter render eder', () => {
    for (const f of ['src/screens/ResultsScreen.tsx', 'src/screens/CatalogScreen.tsx']) {
      const t = readRel(f);
      expect({ f, imp: /import\s*\{[^}]*DisclaimerFooter[^}]*\}\s*from/.test(t) }).toEqual({ f, imp: true });
      expect({ f, use: /<DisclaimerFooter\b/.test(t) }).toEqual({ f, use: true });
    }
  });
  it('DisclaimerFooter resultsDisclaimerTr kullanır', () => {
    expect(readRel('src/components/common/DisclaimerFooter.tsx')).toMatch(/resultsDisclaimerTr/);
  });
  it('UnknownDishPanel AllergenBadge import etmez / render etmez', () => {
    const t = readRel('src/components/detail/UnknownDishPanel.tsx');
    expect(/\bAllergenBadge\b/.test(t)).toBe(false);
  });
  it('AmbiguousDishPanel ambiguousStaffConsultationTr kullanır, staffConsultationTr kullanmaz', () => {
    const t = readRel('src/components/detail/AmbiguousDishPanel.tsx');
    expect(/\bambiguousStaffConsultationTr\b/.test(t)).toBe(true);
    expect(/(?<![A-Za-z])staffConsultationTr\b/.test(t)).toBe(false);
  });
  it('AnnotatedTrayCanvas strokeDasharray ve decisionColors kullanır; kesik stiller [6,4] / [2,4]', () => {
    const t = readRel('src/components/tray/AnnotatedTrayCanvas.tsx');
    expect(t).toMatch(/strokeDasharray/);
    expect(t).toMatch(/decisionColors/);
    expect(decisionColors.AMBIGUOUS.boxDash.join(' ')).toBe('6 4');
    expect(decisionColors.UNKNOWN.boxDash.join(' ')).toBe('2 4');
  });
});

describe('8. Mimari sınır', () => {
  it('UI katmanı somut adapter sınıflarını import etmez', () => {
    const re = /MockInferenceAdapter|RestApiInferenceAdapter|OnDeviceInferenceAdapter/;
    expect(fmt(findRegex(uiFiles, [re]))).toEqual([]);
  });
  it('RawTrayInferenceResponse / RawDetectedRegion tipinde alerjen alanı yok', () => {
    const t = readRel('src/types/inference.ts');
    const block = (name: string): string => {
      const m = new RegExp(`export interface ${name}\\s*\\{[\\s\\S]*?\\n\\}`).exec(t);
      return m ? m[0] : '';
    };
    for (const name of ['RawTrayInferenceResponse', 'RawDetectedRegion', 'CategoryPrediction', 'DishPrediction']) {
      const b = block(name);
      expect({ name, found: b.length > 0 }).toEqual({ name, found: true });
      const keys = b.split('\n').filter((l) => /^\s+\w+\??\s*:/.test(l) && /allergen|alerjen/i.test(l));
      expect({ name, keys }).toEqual({ name, keys: [] });
    }
  });
  it('schemas.ts çıkış şemasında alerjen anahtarı tanımlı değil', () => {
    const t = readRel('src/services/inference/schemas.ts');
    const keys = t.split('\n').filter((l) => /^\s+\w+\s*:\s*z\./.test(l) && /allergen|alerjen/i.test(l.split(':')[0] ?? ''));
    expect(keys).toEqual([]);
    expect(fs.existsSync(path.join(ROOT, 'src/services/inference/schemas.ts'))).toBe(true);
  });
});

describe('9. Gate #2: "alerjen yok" ifadesi ve çizim kuralları', () => {
  it('src/ ve app/ (tsx, ts, json; yorumlar dahil) içinde /alerjen yok\\b/i geçmez', () => {
    expect(fmt(findRegex(allFiles, [/alerjen yok\b/i]))).toEqual([]);
  });
  it('TrayAllergenSummaryBar boş özet için brand.noRecognizedDishSummaryTr kullanır', () => {
    const t = readRel('src/components/tray/TrayAllergenSummaryBar.tsx');
    expect(t).toMatch(/noRecognizedDishSummaryTr/);
    expect(t).toMatch(/from\s+['"][^'"]*theme\/brand['"]/);
  });
  it('AnnotatedTrayCanvas: kesikli/noktalı stroke\'larda strokeLinecap "round" yok', () => {
    const t = readRel('src/components/tray/AnnotatedTrayCanvas.tsx');
    expect(t).toMatch(/strokeDasharray/);
    const bad = t
      .split('\n')
      .map((l, i) => ({ l, n: i + 1 }))
      .filter(({ l }) => /strokeLinecap\s*=\s*["{'`]*round/.test(l));
    expect(bad.map((b) => `AnnotatedTrayCanvas.tsx:${b.n} ${b.l.trim()}`)).toEqual([]);
  });
});
