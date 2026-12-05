import { View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';
import { categoryColors, ink, surfaces } from '../../theme/colors';

export interface TrayIllustrationSvgProps {
  /** Çizim genişliği (px); yükseklik 240:170 oranıyla hesaplanır. */
  width?: number;
}

const VIEW_W = 240;
const VIEW_H = 170;

/** Sade, çizgisel, 4 bölmeli yemekhane tepsisi diyagramı (fotoğraf veya görsel üretim yok). */
export function TrayIllustrationSvg({ width = 280 }: TrayIllustrationSvgProps) {
  const height = (width * VIEW_H) / VIEW_W;
  const stroke = ink.secondary;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Dört bölmeli yemekhane tepsisi çizimi"
    >
    <Svg width={width} height={height} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
      {/* Tepsi gövdesi */}
      <Rect x={3} y={3} width={234} height={164} rx={16} fill={surfaces.cardSubtle} stroke={ink.primary} strokeWidth={1.5} />
      {/* Büyük kâse bölmesi (çorba) */}
      <Rect x={14} y={14} width={108} height={94} rx={18} fill={categoryColors.corba.bg} stroke={stroke} strokeWidth={1.25} />
      <Circle cx={68} cy={61} r={34} fill="none" stroke={categoryColors.corba.stroke} strokeWidth={1.25} />
      <Circle cx={68} cy={61} r={24} fill="none" stroke={categoryColors.corba.stroke} strokeWidth={1} strokeDasharray="2 4" />
      {/* Sağ üst bölme (yardımcı yemek) */}
      <Rect x={132} y={14} width={94} height={46} rx={10} fill={categoryColors.yardimci_yemek.bg} stroke={stroke} strokeWidth={1.25} />
      <Ellipse cx={179} cy={37} rx={26} ry={14} fill="none" stroke={categoryColors.yardimci_yemek.stroke} strokeWidth={1.25} />
      {/* Sağ orta bölme (tatlı) */}
      <Rect x={132} y={68} width={94} height={40} rx={10} fill={categoryColors.tatli.bg} stroke={stroke} strokeWidth={1.25} />
      <Circle cx={179} cy={88} r={13} fill="none" stroke={categoryColors.tatli.stroke} strokeWidth={1.25} />
      {/* Alt geniş bölme (ana yemek) */}
      <Rect x={14} y={116} width={148} height={42} rx={10} fill={categoryColors.ana_yemek.bg} stroke={stroke} strokeWidth={1.25} />
      <Ellipse cx={88} cy={137} rx={44} ry={13} fill="none" stroke={categoryColors.ana_yemek.stroke} strokeWidth={1.25} />
      {/* Kaşık / çatal yuvası */}
      <Rect x={170} y={116} width={56} height={42} rx={10} fill={surfaces.card} stroke={stroke} strokeWidth={1.25} />
      <Ellipse cx={188} cy={128} rx={4.5} ry={6} fill="none" stroke={stroke} strokeWidth={1.25} />
      <Line x1={188} y1={134} x2={188} y2={152} stroke={stroke} strokeWidth={1.25} strokeLinecap="round" />
      <Path d="M206 122 V130 M210 122 V130 M214 122 V130 M206 130 Q210 135 214 130 M210 135 V152" fill="none" stroke={stroke} strokeWidth={1.25} strokeLinecap="round" />
    </Svg>
    </View>
  );
}
