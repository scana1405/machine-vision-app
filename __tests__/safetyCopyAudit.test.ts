/// <reference types="node" />
/**
 * Güvenlik metni, LLM yasağı, yerel DB yokluğu ve arayüz bütünlük denetimi.
 */
import * as fs from 'fs';
import * as path from 'path';
import { allergenSeverityColors, brand, categoryColors, decisionColors, surfaces } from '../src/theme/colors';
import { academicTransparencyTr, resultsDisclaimerTr } from '../src/theme/brand';
import { collect, findPhrases, findRegex, fmt, readRel, ROOT } from './helpers/fsScan';

const CODE_EXTS = ['.ts', '.tsx', '.json'] as const;
const allFiles = [...collect(['src'], CODE_EXTS), ...collect(['app'], ['.tsx'])];
const uiFiles = [...collect(['src/components', 'src/screens'], ['.ts', '.tsx']), ...collect(['app'], ['.tsx'])];
const copyFiles = [...uiFiles, ...collect(['src/theme'], ['.ts'])];

describe('tarama kapsamı ve yerel DB temizliği', () => {
  it('src/data klasörü ve yerel JSON veritabanı mevcut değil', () => {
    expect(fs.existsSync(path.join(ROOT, 'src/data'))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, 'src/services/allergen'))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, 'src/services/decision'))).toBe(false);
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
  it('"içermez" kelimesi UI/tema metinlerinde geçmez', () => {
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
    const bad = names.filter((n) =>
      /openai|anthropic|generative-ai|genai|mistral|cohere|replicate|huggingface|langchain/i.test(n),
    );
    expect(bad).toEqual([]);
  });
  it('academicTransparencyTr LLM kullanılmadığını belirtir', () => {
    expect(academicTransparencyTr).toMatch(/kullanılmaz/);
  });
});

describe('4. Emoji yasağı ve tema bütünlüğü', () => {
  const emoji = /\p{Extended_Pictographic}|✨|⚠|️|‍/u;
  it('UI ve tema dosyalarında emoji yok', () => {
    expect(fmt(findRegex(copyFiles, [emoji]))).toEqual([]);
  });
  it('canvas, marka rengi ve 5 üst kategori renkleri korunur', () => {
    expect(surfaces.canvas).toBe('#F6F2EA');
    expect(brand.primary).toBe('#8C232A');
    expect(Object.keys(categoryColors).sort()).toEqual(['ana_yemek', 'corba', 'tatli', 'yan_urun', 'yardimci_yemek']);
    expect(decisionColors.AMBIGUOUS.boxDash).toEqual([6, 4]);
    expect(decisionColors.UNKNOWN.boxDash).toEqual([2, 4]);
    expect(allergenSeverityColors.none_listed.bg).toBeTruthy();
  });
  it('ResultsScreen ve CatalogScreen DisclaimerFooter render eder', () => {
    expect(resultsDisclaimerTr).toContain('görüntüden doğrudan tespit edilmemiştir');
    for (const f of ['src/screens/ResultsScreen.tsx', 'src/screens/CatalogScreen.tsx']) {
      expect(readRel(f)).toMatch(/<DisclaimerFooter\b/);
    }
  });
  it('UnknownDishPanel AllergenBadge render etmez', () => {
    expect(/\bAllergenBadge\b/.test(readRel('src/components/detail/UnknownDishPanel.tsx'))).toBe(false);
  });
});
