import { useMemo } from 'react';
import Svg, { Circle, Ellipse, G, Rect } from 'react-native-svg';
import { categoryColors, ink, surfaces } from '../../theme/colors';
import { DEMO_TRAY_DIMENSIONS } from '../../services/pipeline/TrayAnalysisPipeline';
import { DEMO_TRAY_LAYOUT } from '../../services/inference/mockScenarios';
import type { NormalizedBoundingBox } from '../../types/inference';

const W = DEMO_TRAY_DIMENSIONS.width;
const H = DEMO_TRAY_DIMENSIONS.height;

interface DemoTrayArtworkProps {
  width: number;
  /** Verilirse viewBox bu bölgeye daralır (küçük görsel kırpması). */
  crop?: NormalizedBoundingBox;
  /** Verilirse kutuyu doldurur (slice); verilmezse en-boy oranı korunur. */
  height?: number;
}

/** Deterministik sözde rastgele (görünüm her render'da aynı kalsın). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function px(b: NormalizedBoundingBox) {
  return { x: b.x * W, y: b.y * H, w: b.width * W, h: b.height * H, cx: (b.x + b.width / 2) * W, cy: (b.y + b.height / 2) * H };
}

interface Dot { x: number; y: number; r: number; k: number }

function scatter(cx: number, cy: number, radius: number, count: number, seed: number, rMin: number, rMax: number): Dot[] {
  const rnd = seeded(seed);
  const out: Dot[] = [];
  for (let i = 0; i < count; i += 1) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * radius;
    out.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: rMin + rnd() * (rMax - rMin), k: Math.floor(rnd() * 3) });
  }
  return out;
}

/**
 * Demo tepsisinin sade, düz renkli (gradyansız) çizimi. Gerçek fotoğraf değildir.
 * DEMO_TRAY_LAYOUT bölmeleriyle hizalıdır.
 */
export function DemoTrayArtwork({ width, crop, height }: DemoTrayArtworkProps) {
  const art = useMemo(() => {
    const soup = px(DEMO_TRAY_LAYOUT.soup.bbox);
    const main = px(DEMO_TRAY_LAYOUT.main.bbox);
    const side = px(DEMO_TRAY_LAYOUT.side.bbox);
    const dessert = px(DEMO_TRAY_LAYOUT.dessert.bbox);
    const crumb = px(DEMO_TRAY_LAYOUT.crumb.bbox);
    const mainR = Math.min(main.w, main.h) / 2 - 10;
    const sideR = Math.min(side.w, side.h) / 2 - 10;
    return {
      soup, main, side, dessert, crumb, mainR, sideR,
      soupR: Math.min(soup.w, soup.h) / 2 - 12,
      dessertR: Math.min(dessert.w, dessert.h) / 2 - 8,
      chickpeas: scatter(main.cx, main.cy + 6, mainR - 48, 26, 11, 16, 24),
      rice: scatter(side.cx, side.cy, sideR - 36, 150, 7, 7, 11),
      lentils: scatter(soup.cx, soup.cy, Math.min(soup.w, soup.h) / 2 - 64, 14, 3, 5, 8),
    };
  }, []);

  const vb = crop
    ? { x: crop.x * W, y: crop.y * H, w: crop.width * W, h: crop.height * H }
    : { x: 0, y: 0, w: W, h: H };
  const outH = height ?? (width * vb.h) / vb.w;
  const { soup, main, side, dessert, crumb } = art;

  return (
    <Svg
      width={width}
      height={outH}
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      preserveAspectRatio={height ? 'xMidYMid slice' : 'xMidYMid meet'}
    >
      {/* Tepsi zemini */}
      <Rect x={0} y={0} width={W} height={H} fill={surfaces.cardSubtle} />
      <Rect x={16} y={16} width={W - 32} height={H - 32} rx={28} fill={surfaces.borderStrong} />
      <Rect x={30} y={30} width={W - 60} height={H - 60} rx={20} fill={surfaces.cardSubtle} />
      {/* Bölme çizgileri */}
      <Rect x={W / 2 - 3} y={44} width={6} height={H - 88} fill={surfaces.border} />
      <Rect x={44} y={H / 2 - 3} width={W - 88} height={6} fill={surfaces.border} />

      {/* Çorba kâsesi */}
      <Circle cx={soup.cx} cy={soup.cy} r={art.soupR} fill={surfaces.card} stroke={surfaces.borderStrong} strokeWidth={6} />
      <Circle cx={soup.cx} cy={soup.cy} r={art.soupR - 30} fill={categoryColors.corba.bg} stroke={categoryColors.corba.stroke} strokeWidth={4} />
      <Circle cx={soup.cx} cy={soup.cy} r={art.soupR - 52} fill={categoryColors.corba.stroke} opacity={0.5} />
      <G>
        {art.lentils.map((d, i) => (
          <Circle key={`l${i}`} cx={d.x} cy={d.y} r={d.r} fill={categoryColors.corba.text} opacity={0.55} />
        ))}
      </G>

      {/* Ana yemek tabağı: nohut / et parçaları */}
      <Circle cx={main.cx} cy={main.cy} r={art.mainR} fill={surfaces.card} stroke={surfaces.borderStrong} strokeWidth={6} />
      <Circle cx={main.cx} cy={main.cy} r={art.mainR - 34} fill={categoryColors.ana_yemek.bg} stroke={categoryColors.ana_yemek.stroke} strokeWidth={3} opacity={0.9} />
      <G>
        {art.chickpeas.map((d, i) => (
          <Circle key={`c${i}`} cx={d.x} cy={d.y} r={d.r} fill={d.k === 0 ? categoryColors.yardimci_yemek.bg : surfaces.card} stroke={categoryColors.yardimci_yemek.stroke} strokeWidth={3} />
        ))}
        {art.chickpeas.filter((_, i) => i % 5 === 0).map((d, i) => (
          <Rect key={`m${i}`} x={d.x - 22} y={d.y - 14} width={44} height={28} rx={10} fill={categoryColors.ana_yemek.stroke} opacity={0.8} />
        ))}
      </G>

      {/* Pilav tabağı: tane dokusu */}
      <Circle cx={side.cx} cy={side.cy} r={art.sideR} fill={surfaces.card} stroke={surfaces.borderStrong} strokeWidth={6} />
      <Circle cx={side.cx} cy={side.cy} r={art.sideR - 26} fill={categoryColors.yardimci_yemek.bg} />
      <G>
        {art.rice.map((d, i) => (
          <Ellipse
            key={`r${i}`}
            cx={d.x}
            cy={d.y}
            rx={d.r * 1.6}
            ry={d.r * 0.7}
            transform={`rotate(${(i * 37) % 180} ${d.x} ${d.y})`}
            fill={d.k === 0 ? categoryColors.yardimci_yemek.stroke : surfaces.card}
            stroke={categoryColors.yardimci_yemek.stroke}
            strokeWidth={1.5}
            opacity={0.9}
          />
        ))}
      </G>

      {/* Tatlı kasesi */}
      <Circle cx={dessert.cx} cy={dessert.cy} r={art.dessertR} fill={surfaces.card} stroke={categoryColors.tatli.stroke} strokeWidth={6} />
      <Circle cx={dessert.cx} cy={dessert.cy} r={art.dessertR - 22} fill={categoryColors.tatli.bg} />
      <Circle cx={dessert.cx} cy={dessert.cy} r={art.dessertR - 52} fill={surfaces.card} stroke={categoryColors.tatli.stroke} strokeWidth={2} />
      <Circle cx={dessert.cx - 22} cy={dessert.cy - 14} r={7} fill={categoryColors.tatli.stroke} opacity={0.6} />
      <Circle cx={dessert.cx + 20} cy={dessert.cy + 10} r={6} fill={categoryColors.tatli.stroke} opacity={0.6} />

      {/* Küçük kırıntı */}
      <Ellipse cx={crumb.cx} cy={crumb.cy} rx={crumb.w / 2.4} ry={crumb.h / 2.4} fill={ink.muted} opacity={0.5} />
    </Svg>
  );
}
