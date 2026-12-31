// Personajes originales dibujados en SVG (lienzo 100x100). Se ven nítidos a cualquier tamaño.
import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { tr } from '@/lib/i18n';

const INK = '#14152b';

/** Hombros que asoman por abajo */
const Body = ({ fill }: { fill: string }) => (
  <Path d="M14 104 C14 82 30 72 50 72 C70 72 86 82 86 104 Z" fill={fill} />
);

const Eye = ({ x, y, r = 4 }: { x: number; y: number; r?: number }) => (
  <>
    <Circle cx={x} cy={y} r={r} fill={INK} stroke="none" />
    <Circle cx={x + r * 0.35} cy={y - r * 0.35} r={r * 0.35} fill="#fff" stroke="none" />
  </>
);

const Line = ({ d, color = INK, width = 2.5 }: { d: string; color?: string; width?: number }) => (
  <Path d={d} fill="none" stroke={color} strokeWidth={width} />
);

const art = {
  robot: (
    <>
      <Body fill="#64748b" />
      <Circle cx={50} cy={90} r={5} fill="#facc15" />
      <Line d="M50 24 L50 15" />
      <Circle cx={50} cy={12} r={5} fill="#ef4444" />
      <Rect x={17} y={40} width={10} height={18} rx={4} fill="#94a3b8" />
      <Rect x={73} y={40} width={10} height={18} rx={4} fill="#94a3b8" />
      <Rect x={24} y={22} width={52} height={50} rx={15} fill="#e2e8f0" />
      <Rect x={31} y={31} width={38} height={27} rx={10} fill="#1e293b" />
      <Circle cx={41} cy={42} r={5} fill="#22d3ee" stroke="none" />
      <Circle cx={59} cy={42} r={5} fill="#22d3ee" stroke="none" />
      <Line d="M43 50 Q50 55 57 50" color="#22d3ee" />
      <Line d="M42 65 L58 65" />
    </>
  ),
  ninja: (
    <>
      <Body fill="#272b45" />
      <Line d="M34 80 L50 96 L66 80" color="#ef4444" width={4} />
      <Path d="M75 36 L94 27 L86 39 L96 48 L74 43 Z" fill="#ef4444" />
      <Circle cx={50} cy={47} r={29} fill="#272b45" />
      <Rect x={27} y={37} width={46} height={21} rx={10} fill="#f2c29b" />
      <Eye x={40} y={49} />
      <Eye x={60} y={49} />
      <Line d="M34 42 L45 45" />
      <Line d="M66 42 L55 45" />
      <Path d="M22 36 Q50 24 78 36 L77 43 Q50 33 23 43 Z" fill="#ef4444" />
      <Rect x={41} y={27} width={18} height={9} rx={2} fill="#cbd5e1" />
    </>
  ),
  astronaut: (
    <>
      <Body fill="#e2e8f0" />
      <Rect x={38} y={84} width={24} height={12} rx={3} fill="#94a3b8" />
      <Circle cx={44} cy={90} r={2.5} fill="#ef4444" stroke="none" />
      <Circle cx={56} cy={90} r={2.5} fill="#22c55e" stroke="none" />
      <Rect x={13} y={38} width={9} height={18} rx={4} fill="#f97316" />
      <Rect x={78} y={38} width={9} height={18} rx={4} fill="#f97316" />
      <Circle cx={50} cy={46} r={32} fill="#f8fafc" />
      <Rect x={27} y={27} width={46} height={39} rx={19} fill="#3b4a8c" />
      <Ellipse cx={50} cy={50} rx={15} ry={15} fill="#a86b45" />
      <Path d="M35 47 Q36 33 50 34 Q64 33 65 47 Q56 40 50 41 Q42 40 35 47 Z" fill="#3a2418" />
      <Eye x={44} y={50} r={3} />
      <Eye x={56} y={50} r={3} />
      <Line d="M44 57 Q50 61 56 57" />
      <Line d="M32 42 Q34 33 42 31" color="#ffffff" width={3} />
    </>
  ),
  alien: (
    <>
      <Body fill="#7c3aed" />
      <Line d="M36 22 L27 9" />
      <Line d="M64 22 L73 9" />
      <Circle cx={27} cy={9} r={4.5} fill="#f472b6" />
      <Circle cx={73} cy={9} r={4.5} fill="#f472b6" />
      <Path d="M50 16 C76 16 85 33 82 47 C79 64 63 77 50 77 C37 77 21 64 18 47 C15 33 24 16 50 16 Z" fill="#8ee664" />
      <Ellipse cx={37} cy={47} rx={9} ry={13} fill={INK} transform="rotate(-28 37 47)" />
      <Ellipse cx={63} cy={47} rx={9} ry={13} fill={INK} transform="rotate(28 63 47)" />
      <Circle cx={40} cy={42} r={3} fill="#fff" stroke="none" />
      <Circle cx={60} cy={42} r={3} fill="#fff" stroke="none" />
      <Line d="M43 66 Q50 71 57 66" />
    </>
  ),
  wizard: (
    <>
      <Body fill="#4c1d95" />
      <Circle cx={50} cy={51} r={21} fill="#f2c29b" />
      <Path d="M29 54 Q27 84 50 96 Q73 84 71 54 Q62 66 50 61 Q38 66 29 54 Z" fill="#f1f5f9" />
      <Eye x={42} y={49} r={3.5} />
      <Eye x={58} y={49} r={3.5} />
      <Circle cx={50} cy={56} r={4.5} fill="#e8a87c" />
      <Path d="M50 61 Q42 59 36 66 Q45 70 50 64 Q55 70 64 66 Q58 59 50 61 Z" fill="#fff" />
      <Path d="M30 39 Q40 20 62 4 Q60 20 70 39 Z" fill="#4f46e5" />
      <Path d="M17 41 Q50 28 83 41 Q50 49 17 41 Z" fill="#4338ca" />
      <Path d="M50 17 L52.5 23 L59 23.5 L54 27.5 L55.5 34 L50 30.5 L44.5 34 L46 27.5 L41 23.5 L47.5 23 Z" fill="#facc15" />
    </>
  ),
  knight: (
    <>
      <Body fill="#94a3b8" />
      <Path d="M50 76 L62 82 L58 96 L50 100 L42 96 L38 82 Z" fill="#2563eb" />
      <Path d="M48 18 C44 3 66 0 80 11 C68 10 64 15 59 20 Z" fill="#ef4444" />
      <Path d="M23 48 C23 27 35 17 50 17 C65 17 77 27 77 48 L77 68 Q50 84 23 68 Z" fill="#d5dde8" />
      <Rect x={29} y={41} width={42} height={12} rx={5} fill={INK} />
      <Circle cx={41} cy={47} r={3} fill="#fde047" stroke="none" />
      <Circle cx={59} cy={47} r={3} fill="#fde047" stroke="none" />
      <Line d="M50 22 L50 41" />
      <Line d="M50 53 L50 75" />
      <Line d="M36 60 L36 66" />
      <Line d="M43 62 L43 69" />
      <Line d="M57 62 L57 69" />
      <Line d="M64 60 L64 66" />
    </>
  ),
  cat: (
    <>
      <Body fill="#374151" />
      <Path d="M25 42 L24 13 L47 27 Z" fill="#b6bfd0" />
      <Path d="M75 42 L76 13 L53 27 Z" fill="#b6bfd0" />
      <Path d="M29 31 L29 20 L39 27 Z" fill="#f9a8d4" stroke="none" />
      <Path d="M71 31 L71 20 L61 27 Z" fill="#f9a8d4" stroke="none" />
      <Ellipse cx={50} cy={51} rx={29} ry={26} fill="#b6bfd0" />
      <Ellipse cx={39} cy={48} rx={7} ry={8} fill="#a3e635" />
      <Ellipse cx={61} cy={48} rx={7} ry={8} fill="#a3e635" />
      <Ellipse cx={39} cy={48} rx={2.5} ry={6.5} fill={INK} stroke="none" />
      <Ellipse cx={61} cy={48} rx={2.5} ry={6.5} fill={INK} stroke="none" />
      <Path d="M46 58 L54 58 L50 63 Z" fill="#f472b6" />
      <Line d="M43 66 Q47 70 50 64 Q53 70 57 66" />
      <Line d="M20 58 L33 60" width={1.8} />
      <Line d="M22 66 L34 64" width={1.8} />
      <Line d="M80 58 L67 60" width={1.8} />
      <Line d="M78 66 L66 64" width={1.8} />
      <Line d="M19 48 C17 10 83 10 81 48" width={8} />
      <Line d="M19 48 C17 10 83 10 81 48" color="#22d3ee" width={3.5} />
      <Rect x={12} y={43} width={13} height={22} rx={6} fill="#22d3ee" />
      <Rect x={75} y={43} width={13} height={22} rx={6} fill="#22d3ee" />
    </>
  ),
  fox: (
    <>
      <Body fill="#ea580c" />
      <Path d="M36 80 Q50 74 64 80 Q60 96 50 104 Q40 96 36 80 Z" fill="#fff7ed" />
      <Path d="M17 14 L40 28 Q50 25 60 28 L83 14 L80 48 Q78 62 50 79 Q22 62 20 48 Z" fill="#fb7a24" />
      <Path d="M22 20 L33 28 L23 36 Z" fill="#7c2d12" stroke="none" />
      <Path d="M78 20 L67 28 L77 36 Z" fill="#7c2d12" stroke="none" />
      <Path d="M20 48 Q38 49 47 62 L50 79 Q26 66 20 48 Z" fill="#fff7ed" />
      <Path d="M80 48 Q62 49 53 62 L50 79 Q74 66 80 48 Z" fill="#fff7ed" />
      <Eye x={38} y={47} r={4.5} />
      <Eye x={62} y={47} r={4.5} />
      <Line d="M32 40 L44 42" />
      <Line d="M68 40 L56 42" />
      <Ellipse cx={50} cy={69} rx={5.5} ry={4.5} fill={INK} />
    </>
  ),
  dragon: (
    <>
      <Body fill="#b91c1c" />
      <Path d="M40 80 Q50 76 60 80 L58 104 L42 104 Z" fill="#fde68a" />
      <Line d="M42 87 L58 87" width={1.8} />
      <Line d="M42 94 L58 94" width={1.8} />
      <Path d="M33 30 L19 7 L45 22 Z" fill="#fde68a" />
      <Path d="M67 30 L81 7 L55 22 Z" fill="#fde68a" />
      <Path d="M23 44 L10 38 L24 56 Z" fill="#f97316" />
      <Path d="M77 44 L90 38 L76 56 Z" fill="#f97316" />
      <Path d="M22 48 C22 28 34 19 50 19 C66 19 78 28 78 48 C78 68 66 78 50 78 C34 78 22 68 22 48 Z" fill="#ef4444" />
      <Path d="M44 20 L50 9 L56 20 Z" fill="#f97316" />
      <Ellipse cx={37} cy={43} rx={8} ry={7} fill="#fde047" />
      <Ellipse cx={63} cy={43} rx={8} ry={7} fill="#fde047" />
      <Ellipse cx={38} cy={43} rx={2.2} ry={6} fill={INK} stroke="none" />
      <Ellipse cx={62} cy={43} rx={2.2} ry={6} fill={INK} stroke="none" />
      <Line d="M27 33 L45 38" width={3.5} />
      <Line d="M73 33 L55 38" width={3.5} />
      <Ellipse cx={50} cy={63} rx={21} ry={14} fill="#f87171" />
      <Circle cx={43} cy={59} r={2.5} fill={INK} stroke="none" />
      <Circle cx={57} cy={59} r={2.5} fill={INK} stroke="none" />
      <Line d="M36 68 Q50 74 64 68" />
      <Path d="M40 69.5 L43 76 L46 71 Z" fill="#fff" />
      <Path d="M60 69.5 L57 76 L54 71 Z" fill="#fff" />
    </>
  ),
  panda: (
    <>
      <Body fill="#23253d" />
      <Circle cx={26} cy={26} r={12} fill="#23253d" />
      <Circle cx={74} cy={26} r={12} fill="#23253d" />
      <Circle cx={50} cy={50} r={30} fill="#f8fafc" />
      <Ellipse cx={37} cy={48} rx={8} ry={11} fill="#23253d" transform="rotate(35 37 48)" />
      <Ellipse cx={63} cy={48} rx={8} ry={11} fill="#23253d" transform="rotate(-35 63 48)" />
      <Circle cx={39} cy={47} r={3.8} fill="#fff" stroke="none" />
      <Circle cx={61} cy={47} r={3.8} fill="#fff" stroke="none" />
      <Circle cx={39.5} cy={47.5} r={2} fill={INK} stroke="none" />
      <Circle cx={60.5} cy={47.5} r={2} fill={INK} stroke="none" />
      <Ellipse cx={50} cy={61} rx={5.5} ry={4} fill={INK} />
      <Line d="M43 68 Q47 72 50 66 Q53 72 57 68" />
      <Path d="M22 36 Q50 22 78 36 L77 30 Q50 16 23 30 Z" fill="#ef4444" />
    </>
  ),
  ghost: (
    <>
      <Path d="M21 52 C21 26 34 13 50 13 C66 13 79 26 79 52 L79 90 L69 81 L60 91 L50 81 L40 91 L31 81 L21 90 Z" fill="#f8fafc" />
      <Ellipse cx={39} cy={44} rx={6} ry={9} fill={INK} />
      <Ellipse cx={61} cy={44} rx={6} ry={9} fill={INK} />
      <Circle cx={41} cy={40} r={2.5} fill="#fff" stroke="none" />
      <Circle cx={63} cy={40} r={2.5} fill="#fff" stroke="none" />
      <Ellipse cx={31} cy={58} rx={5} ry={3} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={69} cy={58} rx={5} ry={3} fill="#f9a8d4" stroke="none" />
      <Path d="M42 59 Q50 56 58 59 Q57 71 50 71 Q43 71 42 59 Z" fill={INK} />
      <Path d="M46 68 Q50 63 54 68 Q50 71 46 68 Z" fill="#f472b6" stroke="none" />
    </>
  ),
  pirate: (
    <>
      <Body fill="#7f1d1d" />
      <Path d="M38 76 L50 94 L62 76 Z" fill="#f8fafc" />
      <Circle cx={50} cy={50} r={25} fill="#d99a6c" />
      <Path d="M26 54 Q28 82 50 82 Q72 82 74 54 Q64 64 50 62 Q36 64 26 54 Z" fill="#3f2a1d" />
      <Path d="M40 66 Q50 74 60 66 Z" fill="#fff" />
      <Rect x={52} y={66} width={4} height={4} fill="#facc15" stroke="none" />
      <Eye x={60} y={48} />
      <Line d="M25 37 L74 55" />
      <Circle cx={39} cy={47} r={7} fill={INK} />
      <Circle cx={77} cy={60} r={4} fill="none" stroke="#facc15" />
      <Path d="M12 38 Q28 32 32 18 Q50 6 68 18 Q72 32 88 38 Q50 27 12 38 Z" fill="#23253d" />
      <Circle cx={50} cy={20} r={5} fill="#f8fafc" stroke="none" />
      <Rect x={47} y={23} width={6} height={4} fill="#f8fafc" stroke="none" />
      <Circle cx={48} cy={20} r={1.3} fill={INK} stroke="none" />
      <Circle cx={52} cy={20} r={1.3} fill={INK} stroke="none" />
    </>
  ),
  viking: (
    <>
      <Body fill="#78350f" />
      <Circle cx={50} cy={50} r={24} fill="#f6cba8" />
      <Path d="M26 44 Q16 62 24 70 Q18 78 25 86 L31 92 L35 84 Q41 76 33 69 Q40 60 33 46 Z" fill="#f59e0b" />
      <Path d="M74 44 Q84 62 76 70 Q82 78 75 86 L69 92 L65 84 Q59 76 67 69 Q60 60 67 46 Z" fill="#f59e0b" />
      <Rect x={24} y={80} width={11} height={5} rx={2} fill="#22d3ee" />
      <Rect x={65} y={80} width={11} height={5} rx={2} fill="#22d3ee" />
      <Eye x={42} y={51} />
      <Eye x={58} y={51} />
      <Line d="M36 48 L39 49.5" />
      <Line d="M64 48 L61 49.5" />
      <Circle cx={38} cy={59} r={1.3} fill="#c2703f" stroke="none" />
      <Circle cx={62} cy={59} r={1.3} fill="#c2703f" stroke="none" />
      <Line d="M43 63 Q50 69 57 63" />
      <Path d="M28 30 Q9 28 11 8 Q18 19 33 20 Z" fill="#fef3c7" />
      <Path d="M72 30 Q91 28 89 8 Q82 19 67 20 Z" fill="#fef3c7" />
      <Path d="M24 42 C24 22 36 14 50 14 C64 14 76 22 76 42 Z" fill="#a8b4c6" />
      <Rect x={23} y={37} width={54} height={8} rx={3} fill="#64748b" />
      <Circle cx={50} cy={25} r={4} fill="#facc15" />
    </>
  ),
  streamer: (
    <>
      <Path d="M22 50 C16 14 84 14 78 50 L82 80 Q66 76 66 66 L34 66 Q34 76 18 80 Z" fill="#ec4899" />
      <Body fill="#23253d" />
      <Line d="M43 79 L42 92" color="#22d3ee" />
      <Line d="M57 79 L58 92" color="#22d3ee" />
      <Ellipse cx={50} cy={50} rx={23} ry={25} fill="#c68660" />
      <Path d="M27 46 C25 20 75 18 74 46 Q66 42 62 32 Q50 46 27 46 Z" fill="#ec4899" />
      <Eye x={41} y={52} r={4.5} />
      <Line d="M54 52 Q59 47 64 52" />
      <Ellipse cx={35} cy={60} rx={4} ry={2.5} fill="#f472b6" stroke="none" />
      <Ellipse cx={65} cy={60} rx={4} ry={2.5} fill="#f472b6" stroke="none" />
      <Path d="M43 63 Q50 72 57 63 Z" fill="#fff" />
      <Line d="M23 48 C21 8 79 8 77 48" width={7} />
      <Line d="M23 48 C21 8 79 8 77 48" color="#a78bfa" width={3} />
      <Rect x={16} y={43} width={11} height={21} rx={5} fill="#a78bfa" />
      <Rect x={73} y={43} width={11} height={21} rx={5} fill="#a78bfa" />
      <Line d="M22 63 Q24 74 38 73" />
      <Circle cx={40} cy={73} r={3.5} fill="#22d3ee" />
    </>
  ),
  frog: (
    <>
      <Body fill="#16a34a" />
      <Ellipse cx={50} cy={56} rx={34} ry={24} fill="#5ee08a" />
      <Circle cx={32} cy={34} r={13} fill="#5ee08a" />
      <Circle cx={68} cy={34} r={13} fill="#5ee08a" />
      <Circle cx={32} cy={34} r={8} fill="#fff" />
      <Circle cx={68} cy={34} r={8} fill="#fff" />
      <Eye x={33} y={35} r={4.5} />
      <Eye x={67} y={35} r={4.5} />
      <Path d="M40 32 L39 14 L45 21 L50 11 L55 21 L61 14 L60 32 Q50 28 40 32 Z" fill="#facc15" />
      <Circle cx={45} cy={50} r={1.5} fill={INK} stroke="none" />
      <Circle cx={55} cy={50} r={1.5} fill={INK} stroke="none" />
      <Line d="M28 60 Q50 76 72 60" />
      <Ellipse cx={25} cy={58} rx={5} ry={3} fill="#fb7185" stroke="none" />
      <Ellipse cx={75} cy={58} rx={5} ry={3} fill="#fb7185" stroke="none" />
    </>
  ),
  bear: (
    <>
      <Body fill="#92400e" />
      <Circle cx={27} cy={28} r={11} fill="#a8672c" />
      <Circle cx={73} cy={28} r={11} fill="#a8672c" />
      <Circle cx={27} cy={28} r={5} fill="#fcd9b6" stroke="none" />
      <Circle cx={73} cy={28} r={5} fill="#fcd9b6" stroke="none" />
      <Circle cx={50} cy={50} r={29} fill="#c2884a" />
      <Ellipse cx={50} cy={61} rx={14} ry={11} fill="#f3d3a8" />
      <Eye x={38} y={45} />
      <Eye x={62} y={45} />
      <Ellipse cx={50} cy={55} rx={5} ry={3.5} fill={INK} />
      <Line d="M50 58 L50 63 M43 66 Q50 71 57 66" />
      <Ellipse cx={30} cy={56} rx={4.5} ry={3} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={70} cy={56} rx={4.5} ry={3} fill="#f9a8d4" stroke="none" />
    </>
  ),
  bunny: (
    <>
      <Body fill="#f472b6" />
      <Ellipse cx={36} cy={21} rx={9} ry={20} fill="#f1f5f9" />
      <Ellipse cx={64} cy={21} rx={9} ry={20} fill="#f1f5f9" />
      <Ellipse cx={36} cy={22} rx={4} ry={13} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={64} cy={22} rx={4} ry={13} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={50} cy={57} rx={27} ry={24} fill="#f8fafc" />
      <Eye x={40} y={53} />
      <Eye x={60} y={53} />
      <Ellipse cx={32} cy={62} rx={4.5} ry={3} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={68} cy={62} rx={4.5} ry={3} fill="#f9a8d4" stroke="none" />
      <Rect x={46} y={66} width={8} height={9} rx={2} fill="#fff" />
      <Path d="M46 59 L54 59 L50 64 Z" fill="#f472b6" />
      <Line d="M50 64 L50 67 M43 68 Q50 72 50 67 Q50 72 57 68" />
    </>
  ),
  owl: (
    <>
      <Body fill="#78350f" />
      <Path d="M22 32 L28 12 L44 26 Z" fill="#a16207" />
      <Path d="M78 32 L72 12 L56 26 Z" fill="#a16207" />
      <Ellipse cx={50} cy={53} rx={30} ry={28} fill="#b4793c" />
      <Circle cx={36} cy={47} r={14} fill="#fef3c7" />
      <Circle cx={64} cy={47} r={14} fill="#fef3c7" />
      <Circle cx={36} cy={47} r={8} fill="#fbbf24" />
      <Circle cx={64} cy={47} r={8} fill="#fbbf24" />
      <Circle cx={37} cy={47} r={4.5} fill={INK} stroke="none" />
      <Circle cx={63} cy={47} r={4.5} fill={INK} stroke="none" />
      <Circle cx={38.6} cy={45.4} r={1.5} fill="#fff" stroke="none" />
      <Circle cx={64.6} cy={45.4} r={1.5} fill="#fff" stroke="none" />
      <Path d="M44 56 L56 56 L50 68 Z" fill="#f97316" />
      <Line d="M40 76 Q42 80 44 76 M48 78 Q50 82 52 78 M56 76 Q58 80 60 76" width={2} />
    </>
  ),
  penguin: (
    <>
      <Body fill="#1e293b" />
      <Ellipse cx={50} cy={48} rx={28} ry={30} fill="#334155" />
      <Path d="M30 40 Q37 30 50 44 Q63 30 70 40 Q73 62 50 72 Q27 62 30 40 Z" fill="#f8fafc" />
      <Eye x={41} y={49} r={3.5} />
      <Eye x={59} y={49} r={3.5} />
      <Ellipse cx={34} cy={58} rx={4} ry={2.5} fill="#fda4af" stroke="none" />
      <Ellipse cx={66} cy={58} rx={4} ry={2.5} fill="#fda4af" stroke="none" />
      <Path d="M43 57 L57 57 L50 66 Z" fill="#fb923c" />
      <Path d="M28 78 Q50 92 72 78 L74 87 Q50 101 26 87 Z" fill="#ef4444" />
      <Line d="M36 84 L36 92 M44 88 L44 96" color="#fecaca" width={2} />
    </>
  ),
  unicorn: (
    <>
      <Body fill="#a78bfa" />
      <Path d="M27 30 Q8 46 18 68 Q12 78 25 86 Q28 64 33 52 Z" fill="#f472b6" />
      <Path d="M73 30 Q92 46 82 68 Q88 78 75 86 Q72 64 67 52 Z" fill="#818cf8" />
      <Path d="M31 32 L25 12 L42 25 Z" fill="#f8fafc" />
      <Path d="M69 32 L75 12 L58 25 Z" fill="#f8fafc" />
      <Ellipse cx={50} cy={54} rx={25} ry={27} fill="#f8fafc" />
      <Path d="M50 3 L43 29 L57 29 Z" fill="#fde047" />
      <Line d="M46 19 L54 16 M45 25 L55 22" width={1.8} />
      <Path d="M28 40 Q34 24 50 30 Q42 36 38 48 Z" fill="#f472b6" />
      <Eye x={41} y={54} />
      <Eye x={59} y={54} />
      <Ellipse cx={34} cy={64} rx={4.5} ry={3} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={66} cy={64} rx={4.5} ry={3} fill="#f9a8d4" stroke="none" />
      <Line d="M43 68 Q50 74 57 68" />
    </>
  ),
  skull: (
    <>
      <Body fill="#3f3f46" />
      <Path d="M22 46 C22 22 36 14 50 14 C64 14 78 22 78 46 C78 56 72 60 68 64 L68 78 L32 78 L32 64 C28 60 22 56 22 46 Z" fill="#f1f5f9" />
      <Line d="M64 16 L59 27 L65 33" width={1.8} />
      <Ellipse cx={38} cy={46} rx={9} ry={10} fill={INK} />
      <Ellipse cx={62} cy={46} rx={9} ry={10} fill={INK} />
      <Circle cx={38} cy={46} r={3} fill="#ef4444" stroke="none" />
      <Circle cx={62} cy={46} r={3} fill="#ef4444" stroke="none" />
      <Path d="M50 55 L45 65 L55 65 Z" fill={INK} />
      <Line d="M32 70 L68 70 M41 70 L41 78 M50 70 L50 78 M59 70 L59 78" width={2} />
    </>
  ),
  zombie: (
    <>
      <Body fill="#4b5563" />
      <Rect x={25} y={20} width={50} height={56} rx={20} fill="#9ccc65" />
      <Path d="M27 36 Q29 18 45 21 Q39 28 42 34 Z" fill="#3f3f46" />
      <Circle cx={38} cy={47} r={8} fill="#fff" />
      <Circle cx={63} cy={45} r={6} fill="#fff" />
      <Circle cx={39} cy={48} r={3} fill={INK} stroke="none" />
      <Circle cx={62} cy={46} r={2.2} fill={INK} stroke="none" />
      <Line d="M29 38 L46 41 M58 38 L70 40" />
      <Line d="M58 56 L72 64 M62 55 L63 62 M67 59 L68 66" width={1.8} />
      <Path d="M36 65 Q50 71 66 64 L64 72 Q50 78 38 72 Z" fill={INK} />
      <Rect x={44} y={67} width={5} height={5} fill="#fef9c3" stroke="none" />
    </>
  ),
  vampire: (
    <>
      <Body fill="#1e1b4b" />
      <Path d="M16 68 L24 48 L42 80 Z" fill="#dc2626" />
      <Path d="M84 68 L76 48 L58 80 Z" fill="#dc2626" />
      <Ellipse cx={50} cy={49} rx={23} ry={27} fill="#e9e3ee" />
      <Path d="M26 47 C22 17 78 17 74 47 Q66 39 62 31 Q58 41 50 37 Q42 41 38 31 Q34 39 26 47 Z" fill="#14152b" />
      <Circle cx={41} cy={51} r={4.5} fill="#ef4444" />
      <Circle cx={59} cy={51} r={4.5} fill="#ef4444" />
      <Circle cx={41} cy={51} r={1.8} fill={INK} stroke="none" />
      <Circle cx={59} cy={51} r={1.8} fill={INK} stroke="none" />
      <Line d="M34 44 L46 47 M66 44 L54 47" />
      <Line d="M41 63 Q50 67 59 63" />
      <Path d="M44 63.5 L46 70 L48.5 64.5 Z" fill="#fff" />
      <Path d="M56 63.5 L54 70 L51.5 64.5 Z" fill="#fff" />
    </>
  ),
  hero: (
    <>
      <Path d="M10 100 C8 76 24 70 34 72 L66 72 C76 70 92 76 90 100 Z" fill="#dc2626" />
      <Body fill="#2563eb" />
      <Path d="M50 79 L52.5 85 L59 85.5 L54 89.5 L55.5 96 L50 92.5 L44.5 96 L46 89.5 L41 85.5 L47.5 85 Z" fill="#facc15" />
      <Circle cx={50} cy={48} r={25} fill="#f2c29b" />
      <Path d="M25 46 C22 18 78 18 75 46 Q66 36 60 30 Q50 38 40 30 Q34 36 25 46 Z" fill="#1f2937" />
      <Path d="M25 46 Q50 36 75 46 L73 58 Q64 52 57 56 L43 56 Q36 52 27 58 Z" fill="#dc2626" />
      <Ellipse cx={40} cy={50} rx={6} ry={4} fill="#fff" />
      <Ellipse cx={60} cy={50} rx={6} ry={4} fill="#fff" />
      <Circle cx={41} cy={50} r={2.4} fill={INK} stroke="none" />
      <Circle cx={59} cy={50} r={2.4} fill={INK} stroke="none" />
      <Line d="M42 64 Q50 71 58 64" />
    </>
  ),
  cowboy: (
    <>
      <Body fill="#92400e" />
      <Path d="M36 76 L50 92 L64 76 Z" fill="#ef4444" />
      <Circle cx={50} cy={55} r={22} fill="#e0a77a" />
      <Eye x={42} y={56} />
      <Eye x={58} y={56} />
      <Path d="M50 64 Q44 60 36 65 Q42 70 50 66 Q58 70 64 65 Q56 60 50 64 Z" fill="#5b3a1e" />
      <Line d="M44 72 Q50 75 56 72" />
      <Path d="M28 38 L30 14 Q50 8 70 14 L72 38 Z" fill="#c2701f" />
      <Rect x={29} y={29} width={42} height={7} fill="#451a03" />
      <Circle cx={50} cy={32.5} r={2.6} fill="#facc15" stroke="none" />
      <Path d="M6 42 Q22 52 50 48 Q78 52 94 42 Q80 40 74 36 L26 36 Q20 40 6 42 Z" fill="#b45309" />
    </>
  ),
  samurai: (
    <>
      <Body fill="#991b1b" />
      <Path d="M34 78 L50 96 L66 78 Z" fill="#f1f5f9" />
      <Circle cx={50} cy={53} r={22} fill="#f2c29b" />
      <Path d="M17 46 L30 42 L32 60 L22 64 Z" fill="#b91c1c" />
      <Path d="M83 46 L70 42 L68 60 L78 64 Z" fill="#b91c1c" />
      <Path d="M22 50 C20 22 36 14 50 14 C64 14 80 22 78 50 L70 44 Q50 34 30 44 Z" fill="#7f1d1d" />
      <Path d="M50 18 L35 1 Q44 14 50 22 Q56 14 65 1 Z" fill="#facc15" />
      <Rect x={44} y={27} width={12} height={5} rx={2} fill="#facc15" />
      <Eye x={41} y={54} r={3} />
      <Eye x={59} y={54} r={3} />
      <Line d="M34 48 L46 52 M66 48 L54 52" />
      <Path d="M30 63 Q50 86 70 63 Q50 58 30 63 Z" fill="#374151" />
      <Line d="M40 70 L60 70" color="#e5e7eb" width={1.6} />
    </>
  ),
  pilot: (
    <>
      <Body fill="#78716c" />
      <Path d="M30 78 Q50 92 70 78 L72 86 Q50 100 28 86 Z" fill="#f8fafc" />
      <Circle cx={50} cy={56} r={22} fill="#e0a77a" />
      <Path d="M24 54 C21 20 79 20 76 54 L69 46 Q50 36 31 46 Z" fill="#8b5a2b" />
      <Path d="M22 48 L32 46 L33 66 Q24 68 21 60 Z" fill="#8b5a2b" />
      <Path d="M78 48 L68 46 L67 66 Q76 68 79 60 Z" fill="#8b5a2b" />
      <Rect x={29} y={28} width={42} height={16} rx={8} fill="#fbbf24" />
      <Circle cx={39} cy={36} r={7} fill="#38bdf8" />
      <Circle cx={61} cy={36} r={7} fill="#38bdf8" />
      <Circle cx={37} cy={33.5} r={2} fill="#fff" stroke="none" />
      <Circle cx={59} cy={33.5} r={2} fill="#fff" stroke="none" />
      <Eye x={42} y={58} />
      <Eye x={58} y={58} />
      <Line d="M42 67 Q50 73 58 67" />
    </>
  ),
  hacker: (
    <>
      <Path d="M10 100 C10 78 28 70 50 70 C72 70 90 78 90 100 Z" fill="#1f2937" />
      <Line d="M44 85 L38 90 L44 95 M56 85 L62 90 L56 95" color="#22c55e" width={2.6} />
      <Path d="M20 56 C20 22 36 12 50 12 C64 12 80 22 80 56 C80 72 68 79 50 79 C32 79 20 72 20 56 Z" fill="#111827" />
      <Ellipse cx={50} cy={52} rx={22} ry={22} fill="#05060f" />
      <Rect x={33} y={46} width={12} height={7} rx={3.5} fill="#22c55e" stroke="none" />
      <Rect x={55} y={46} width={12} height={7} rx={3.5} fill="#22c55e" stroke="none" />
      <Line d="M38 63 Q50 72 62 63" color="#22c55e" />
    </>
  ),
  dino: (
    <>
      <Body fill="#15803d" />
      <Path d="M34 26 L37 10 L44 22 L50 7 L56 22 L63 10 L66 26 Z" fill="#f97316" />
      <Path d="M20 52 C20 28 34 20 50 20 C66 20 80 28 80 52 C80 70 68 80 50 80 C32 80 20 70 20 52 Z" fill="#4ade80" />
      <Ellipse cx={50} cy={62} rx={20} ry={14} fill="#86efac" />
      <Circle cx={43} cy={58} r={2} fill={INK} stroke="none" />
      <Circle cx={57} cy={58} r={2} fill={INK} stroke="none" />
      <Circle cx={29} cy={58} r={3} fill="#22c55e" stroke="none" />
      <Circle cx={72} cy={53} r={3} fill="#22c55e" stroke="none" />
      <Eye x={36} y={44} r={4.5} />
      <Eye x={64} y={44} r={4.5} />
      <Line d="M30 37 L42 40 M70 37 L58 40" />
      <Line d="M34 68 Q50 76 66 68" />
      <Path d="M38 70.5 L40.5 76 L43 72.5 Z" fill="#fff" />
      <Path d="M62 70.5 L59.5 76 L57 72.5 Z" fill="#fff" />
    </>
  ),
  shark: (
    <>
      <Body fill="#475569" />
      <Path d="M43 24 L56 0 L67 28 Z" fill="#64748b" />
      <Path d="M20 50 C20 26 34 18 50 18 C66 18 80 26 80 50 C80 68 68 80 50 80 C32 80 20 68 20 50 Z" fill="#64748b" />
      <Path d="M22 55 Q50 49 78 55 C76 72 66 80 50 80 C34 80 24 72 22 55 Z" fill="#e2e8f0" />
      <Eye x={36} y={42} r={4} />
      <Eye x={64} y={42} r={4} />
      <Path d="M30 58 Q50 76 70 58 Q50 64 30 58 Z" fill={INK} />
      <Path d="M35 59.5 L37.5 65 L40 60.5 Z M44 62 L46.5 67 L49 62.5 Z M51 62.5 L53.5 67 L56 62 Z M60 60.5 L62.5 65 L65 59.5 Z" fill="#fff" stroke="none" />
      <Line d="M25 48 L29 55 M29 47 L33 54" width={1.8} />
      <Line d="M75 48 L71 55 M71 47 L67 54" width={1.8} />
    </>
  ),
  octopus: (
    <>
      <Path d="M14 98 Q10 80 28 70 L72 70 Q90 80 86 98 Q78 90 70 98 Q62 90 54 98 Q46 90 38 98 Q30 90 22 98 Z" fill="#c026d3" />
      <Path d="M18 56 C18 24 34 12 50 12 C66 12 82 24 82 56 C82 66 76 72 70 74 L30 74 C24 72 18 66 18 56 Z" fill="#e879f9" />
      <Circle cx={30} cy={30} r={3} fill="#f5d0fe" stroke="none" />
      <Circle cx={68} cy={25} r={2.5} fill="#f5d0fe" stroke="none" />
      <Circle cx={74} cy={38} r={2} fill="#f5d0fe" stroke="none" />
      <Circle cx={37} cy={50} r={9} fill="#fff" />
      <Circle cx={63} cy={50} r={9} fill="#fff" />
      <Eye x={38} y={51} r={5} />
      <Eye x={62} y={51} r={5} />
      <Ellipse cx={26} cy={62} rx={4} ry={2.5} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={74} cy={62} rx={4} ry={2.5} fill="#f9a8d4" stroke="none" />
      <Line d="M43 65 Q50 71 57 65" />
    </>
  ),
  elf: (
    <>
      <Body fill="#166534" />
      <Path d="M24 50 C20 20 80 20 76 50 L79 86 Q64 82 62 62 L38 62 Q36 82 21 86 Z" fill="#fde68a" />
      <Path d="M29 50 L7 38 L31 64 Z" fill="#f6d2b0" />
      <Path d="M71 50 L93 38 L69 64 Z" fill="#f6d2b0" />
      <Ellipse cx={50} cy={53} rx={21} ry={24} fill="#f6d2b0" />
      <Path d="M29 49 C28 25 72 25 71 49 Q62 37 56 31 Q50 41 40 35 Q34 41 29 49 Z" fill="#fde68a" />
      <Line d="M30 39 Q50 31 70 39" color="#facc15" width={3} />
      <Circle cx={50} cy={35} r={3} fill="#22d3ee" />
      <Eye x={42} y={53} r={3.5} />
      <Eye x={58} y={53} r={3.5} />
      <Line d="M44 64 Q50 69 56 64" />
    </>
  ),
  witch: (
    <>
      <Body fill="#581c87" />
      <Path d="M21 50 L16 86 Q30 80 34 64 L66 64 Q70 80 84 86 L79 50 Z" fill="#312e81" />
      <Circle cx={50} cy={53} r={21} fill="#a3e635" />
      <Eye x={42} y={53} />
      <Eye x={58} y={53} />
      <Path d="M50 55 L46 64 L54 63 Z" fill="#84cc16" />
      <Circle cx={55} cy={58} r={1.4} fill="#4d7c0f" stroke="none" />
      <Line d="M42 69 Q50 73 58 69" />
      <Path d="M32 36 Q42 20 56 2 Q56 20 68 36 Z" fill="#7c3aed" />
      <Path d="M33 34 Q50 41 67 34 L68 28 Q50 35 32 28 Z" fill="#facc15" />
      <Path d="M12 40 Q50 52 88 40 Q70 38 66 34 L34 34 Q30 38 12 40 Z" fill="#6d28d9" />
    </>
  ),
  king: (
    <>
      <Body fill="#7c2d12" />
      <Path d="M24 82 Q50 96 76 82 L80 96 Q50 110 20 96 Z" fill="#f8fafc" />
      <Circle cx={39} cy={92} r={1.6} fill={INK} stroke="none" />
      <Circle cx={50} cy={95} r={1.6} fill={INK} stroke="none" />
      <Circle cx={61} cy={92} r={1.6} fill={INK} stroke="none" />
      <Circle cx={50} cy={52} r={23} fill="#f2c29b" />
      <Path d="M27 55 Q28 85 50 89 Q72 85 73 55 Q64 67 50 64 Q36 67 27 55 Z" fill="#9ca3af" />
      <Eye x={42} y={51} />
      <Eye x={58} y={51} />
      <Line d="M36 45 L46 47 M64 45 L54 47" />
      <Path d="M50 61 Q42 58 36 63 Q43 68 50 64 Q57 68 64 63 Q58 58 50 61 Z" fill="#d1d5db" />
      <Path d="M26 38 L24 11 L38 23 L50 6 L62 23 L76 11 L74 38 Z" fill="#facc15" />
      <Rect x={26} y={31} width={48} height={7} rx={2} fill="#eab308" />
      <Circle cx={50} cy={26} r={3.5} fill="#ef4444" />
      <Circle cx={36} cy={34.5} r={2} fill="#22d3ee" stroke="none" />
      <Circle cx={64} cy={34.5} r={2} fill="#22d3ee" stroke="none" />
    </>
  ),
  cyclops: (
    <>
      <Body fill="#0f766e" />
      <Path d="M31 30 L22 8 L43 23 Z" fill="#fde68a" />
      <Path d="M69 30 L78 8 L57 23 Z" fill="#fde68a" />
      <Path d="M20 50 C20 26 34 18 50 18 C66 18 80 26 80 50 C80 68 68 78 50 78 C32 78 20 68 20 50 Z" fill="#2dd4bf" />
      <Circle cx={50} cy={44} r={16} fill="#fff" />
      <Circle cx={50} cy={44} r={9} fill="#f59e0b" />
      <Circle cx={50} cy={44} r={5} fill={INK} stroke="none" />
      <Circle cx={53} cy={41} r={2} fill="#fff" stroke="none" />
      <Line d="M33 28 Q50 20 67 28" width={3.5} />
      <Path d="M32 62 Q50 80 68 62 Z" fill={INK} />
      <Path d="M38 63.5 L41 69 L44 64.5 Z M56 64.5 L59 69 L62 63.5 Z" fill="#fff" stroke="none" />
    </>
  ),
  // ---- Premium: solo para PRO Player. Su nombre empieza por 'pro-' (así los reconoce db.sql) ----
  'pro-phoenix': (
    <>
      <Path d="M50 96 C20 90 4 66 8 40 C18 54 24 56 30 56 C20 44 20 28 24 18 C32 34 40 38 46 40 L54 40 C60 38 68 34 76 18 C80 28 80 44 70 56 C76 56 82 54 92 40 C96 66 80 90 50 96 Z" fill="#ea580c" />
      <Path d="M50 90 C34 84 24 70 24 58 C34 66 42 64 50 70 C58 64 66 66 76 58 C76 70 66 84 50 90 Z" fill="#f59e0b" />
      <Path d="M42 18 Q44 6 52 2 Q50 10 56 12 Q60 6 66 7 Q58 14 60 22 Z" fill="#facc15" />
      <Circle cx={50} cy={42} r={22} fill="#f97316" />
      <Path d="M30 36 Q38 28 47 38 L46 44 Q36 42 30 36 Z M70 36 Q62 28 53 38 L54 44 Q64 42 70 36 Z" fill="#fef08a" />
      <Eye x={40} y={40} r={3.5} />
      <Eye x={60} y={40} r={3.5} />
      <Path d="M42 48 Q50 44 58 48 Q56 58 50 66 Q44 58 42 48 Z" fill="#facc15" />
      <Line d="M43 50 Q50 54 57 50" />
    </>
  ),
  'pro-cyborg': (
    <>
      <Body fill="#334155" />
      <Line d="M30 86 L40 96 M70 86 L60 96" color="#22d3ee" width={3} />
      <Ellipse cx={50} cy={50} rx={27} ry={29} fill="#d9a07a" />
      <Path d="M50 21 C68 21 77 35 77 50 C77 66 66 79 50 79 L50 62 L56 54 L50 46 Z" fill="#94a3b8" />
      <Path d="M23 46 C20 22 36 14 50 16 C66 14 80 22 78 44 Q66 30 50 34 Q34 30 23 46 Z" fill="#111827" />
      <Eye x={39} y={50} r={4} />
      <Circle cx={63} cy={50} r={8} fill="#111827" />
      <Circle cx={63} cy={50} r={4} fill="#ef4444" stroke="none" />
      <Circle cx={64.5} cy={48.5} r={1.4} fill="#fff" stroke="none" />
      <Circle cx={71} cy={64} r={1.8} fill={INK} stroke="none" />
      <Line d="M70 38 L76 34" color="#22d3ee" />
      <Line d="M40 65 Q50 70 60 65" />
      <Rect x={74} y={44} width={9} height={16} rx={3} fill="#22d3ee" />
    </>
  ),
  'pro-demon': (
    <>
      <Body fill="#450a0a" />
      <Path d="M26 40 C10 34 8 14 20 4 C18 18 28 24 40 28 Z" fill="#1f2937" />
      <Path d="M74 40 C90 34 92 14 80 4 C82 18 72 24 60 28 Z" fill="#1f2937" />
      <Path d="M20 50 C20 28 34 22 50 22 C66 22 80 28 80 50 C80 68 64 82 50 84 C36 82 20 68 20 50 Z" fill="#dc2626" />
      <Path d="M30 42 L46 50 Q40 56 33 52 Z M70 42 L54 50 Q60 56 67 52 Z" fill="#fde047" />
      <Circle cx={40} cy={50} r={1.8} fill={INK} stroke="none" />
      <Circle cx={60} cy={50} r={1.8} fill={INK} stroke="none" />
      <Path d="M34 64 Q50 70 66 64 Q60 78 50 78 Q40 78 34 64 Z" fill={INK} />
      <Path d="M38 66 L41 73 L44 67.5 Z M62 66 L59 73 L56 67.5 Z" fill="#fff" stroke="none" />
      <Path d="M47 28 L50 38 L53 28 Z" fill="#7f1d1d" />
    </>
  ),
  'pro-angel': (
    <>
      <Path d="M32 74 C14 74 4 60 2 42 C10 50 16 50 20 49 C12 44 10 36 10 30 C22 40 34 46 36 62 Z" fill="#f8fafc" />
      <Path d="M68 74 C86 74 96 60 98 42 C90 50 84 50 80 49 C88 44 90 36 90 30 C78 40 66 46 64 62 Z" fill="#f8fafc" />
      <Body fill="#e0e7ff" />
      <Ellipse cx={50} cy={14} rx={19} ry={6} fill="none" stroke="#facc15" strokeWidth={4} />
      <Circle cx={50} cy={52} r={23} fill="#f6d2b0" />
      <Path d="M27 52 C24 24 76 24 73 52 Q68 40 58 36 Q50 46 36 42 Q30 46 27 52 Z" fill="#fbbf24" />
      <Line d="M37 53 Q42 49 46 53 M54 53 Q58 49 63 53" />
      <Ellipse cx={35} cy={61} rx={4} ry={2.5} fill="#f9a8d4" stroke="none" />
      <Ellipse cx={65} cy={61} rx={4} ry={2.5} fill="#f9a8d4" stroke="none" />
      <Line d="M43 63 Q50 69 57 63" />
    </>
  ),
  'pro-tiger': (
    <>
      <Body fill="#c2410c" />
      <Path d="M38 76 L50 96 L62 76 Z" fill="#fff7ed" />
      <Circle cx={27} cy={25} r={11} fill="#f97316" />
      <Circle cx={73} cy={25} r={11} fill="#f97316" />
      <Circle cx={27} cy={25} r={5} fill="#fecaca" stroke="none" />
      <Circle cx={73} cy={25} r={5} fill="#fecaca" stroke="none" />
      <Path d="M18 50 C18 28 34 20 50 20 C66 20 82 28 82 50 C82 68 68 80 50 80 C32 80 18 68 18 50 Z" fill="#fb923c" />
      <Path d="M30 62 Q50 50 70 62 Q68 78 50 78 Q32 78 30 62 Z" fill="#fff7ed" />
      <Path d="M44 20 L50 36 L56 20 Z M30 24 L40 36 L36 22 Z M70 24 L60 36 L64 22 Z" fill={INK} stroke="none" />
      <Line d="M18 46 L29 49 M19 57 L29 56 M82 46 L71 49 M81 57 L71 56" width={3.5} />
      <Eye x={38} y={48} r={4.5} />
      <Eye x={62} y={48} r={4.5} />
      <Path d="M45 60 L55 60 L50 66 Z" fill="#be185d" />
      <Line d="M50 66 L50 70 M42 71 Q46 74 50 70 Q54 74 58 71" />
    </>
  ),
  'pro-wolf': (
    <>
      <Body fill="#1e293b" />
      <Path d="M34 76 L42 96 L50 82 L58 96 L66 76 Z" fill="#cbd5e1" />
      <Path d="M22 42 L18 6 L42 26 Z" fill="#475569" />
      <Path d="M78 42 L82 6 L58 26 Z" fill="#475569" />
      <Path d="M25 32 L24 16 L35 26 Z M75 32 L76 16 L65 26 Z" fill="#1e293b" stroke="none" />
      <Path d="M18 48 C18 28 34 22 50 22 C66 22 82 28 82 48 L90 58 L78 60 Q72 74 58 78 L50 82 L42 78 Q28 74 22 60 L10 58 Z" fill="#64748b" />
      <Path d="M34 56 L50 44 L66 56 Q64 74 50 78 Q36 74 34 56 Z" fill="#e2e8f0" />
      <Path d="M30 42 L45 47 Q38 54 31 49 Z M70 42 L55 47 Q62 54 69 49 Z" fill="#38bdf8" />
      <Circle cx={39} cy={48} r={1.8} fill={INK} stroke="none" />
      <Circle cx={61} cy={48} r={1.8} fill={INK} stroke="none" />
      <Path d="M44 60 L56 60 L50 67 Z" fill={INK} />
      <Line d="M50 67 L50 71 M43 71 Q50 75 57 71" />
    </>
  ),
  'pro-mecha': (
    <>
      <Body fill="#92400e" />
      <Path d="M38 82 L50 78 L62 82 L58 96 L42 96 Z" fill="#fde047" />
      <Path d="M30 30 L4 6 L20 40 Z M70 30 L96 6 L80 40 Z" fill="#fbbf24" />
      <Path d="M22 36 L36 18 L64 18 L78 36 L76 64 L62 80 L38 80 L24 64 Z" fill="#f59e0b" />
      <Path d="M44 18 L50 4 L56 18 L53 38 L47 38 Z" fill="#fde047" />
      <Path d="M28 42 L46 48 L50 44 L54 48 L72 42 L68 56 L54 58 L50 52 L46 58 L32 56 Z" fill="#0f172a" />
      <Path d="M33 47 L44 51 L42 54 L35 53 Z M67 47 L56 51 L58 54 L65 53 Z" fill="#22d3ee" stroke="none" />
      <Path d="M38 64 L62 64 L58 76 L42 76 Z" fill="#b45309" />
      <Line d="M44 66 L44 74 M50 66 L50 74 M56 66 L56 74" width={1.8} />
    </>
  ),
  'pro-pharaoh': (
    <>
      <Body fill="#a16207" />
      <Path d="M28 82 Q50 98 72 82 L76 92 Q50 108 24 92 Z" fill="#facc15" />
      <Path d="M20 44 C22 20 36 12 50 12 C64 12 78 20 80 44 L90 82 L70 80 L66 50 L34 50 L30 80 L10 82 Z" fill="#facc15" />
      <Line d="M26 30 L36 34 M22 42 L32 44 M17 58 L31 58 M14 70 L30 70 M74 30 L64 34 M78 42 L68 44 M83 58 L69 58 M86 70 L70 70" color="#1d4ed8" width={4} />
      <Ellipse cx={50} cy={53} rx={19} ry={23} fill="#c68a5e" />
      <Rect x={30} y={30} width={40} height={8} rx={3} fill="#1d4ed8" />
      <Path d="M47 30 Q44 18 50 16 Q56 18 53 30 Z" fill="#facc15" />
      <Circle cx={50} cy={22} r={2} fill="#ef4444" stroke="none" />
      <Eye x={42} y={50} r={3} />
      <Eye x={58} y={50} r={3} />
      <Line d="M36 49 Q42 45 47 49 L50 49 M64 49 Q58 45 53 49 M36 50 L31 53 M64 50 L69 53" width={2} />
      <Line d="M44 63 Q50 66 56 63" />
      <Path d="M46 74 L54 74 L52 86 L48 86 Z" fill="#1d4ed8" />
    </>
  ),
  'pro-kitsune': (
    <>
      <Body fill="#be123c" />
      <Path d="M36 76 L50 94 L64 76 Z" fill="#fff" />
      <Circle cx={12} cy={66} r={6} fill="#38bdf8" stroke="none" />
      <Circle cx={90} cy={58} r={4.5} fill="#38bdf8" stroke="none" />
      <Path d="M22 44 L16 6 L44 26 Z" fill="#f8fafc" />
      <Path d="M78 44 L84 6 L56 26 Z" fill="#f8fafc" />
      <Path d="M24 34 L22 16 L36 27 Z M76 34 L78 16 L64 27 Z" fill="#ef4444" stroke="none" />
      <Path d="M18 46 C18 28 34 22 50 22 C66 22 82 28 82 46 C82 62 62 74 50 84 C38 74 18 62 18 46 Z" fill="#f8fafc" />
      <Path d="M50 24 Q44 34 50 42 Q56 34 50 24 Z" fill="#ef4444" stroke="none" />
      <Line d="M29 44 Q36 40 45 50 M71 44 Q64 40 55 50" color="#ef4444" width={4} />
      <Line d="M33 49 Q39 47 44 53 M67 49 Q61 47 56 53" />
      <Line d="M24 58 L34 60 M24 65 L34 64 M76 58 L66 60 M76 65 L66 64" color="#ef4444" width={2} />
      <Path d="M46 66 L54 66 L50 71 Z" fill={INK} />
    </>
  ),
  'pro-lion': (
    <>
      <Body fill="#92400e" />
      <Path d="M50 6 L62 14 L76 12 L80 26 L92 34 L86 48 L94 60 L82 68 L82 82 L68 80 L60 92 L50 84 L40 92 L32 80 L18 82 L18 68 L6 60 L14 48 L8 34 L20 26 L24 12 L38 14 Z" fill="#c2410c" />
      <Circle cx={31} cy={30} r={8} fill="#f59e0b" />
      <Circle cx={69} cy={30} r={8} fill="#f59e0b" />
      <Path d="M25 50 C25 32 37 25 50 25 C63 25 75 32 75 50 C75 66 64 77 50 77 C36 77 25 66 25 50 Z" fill="#fbbf24" />
      <Path d="M35 62 Q50 52 65 62 Q64 76 50 76 Q36 76 35 62 Z" fill="#fef3c7" />
      <Eye x={40} y={47} r={4} />
      <Eye x={60} y={47} r={4} />
      <Line d="M33 40 L45 43 M67 40 L55 43" />
      <Path d="M44 59 L56 59 L50 66 Z" fill="#7c2d12" />
      <Line d="M50 66 L50 69 M43 70 Q47 73 50 69 Q53 73 57 70" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type AvatarKey = keyof typeof art;

const NAMES: Record<AvatarKey, string> = {
  robot: 'Robot', ninja: 'Ninja', astronaut: tr('Astronauta'), alien: tr('Alienígena'), wizard: tr('Mago'),
  knight: tr('Caballero'), cat: tr('Gata gamer'), fox: tr('Zorro'), dragon: tr('Dragón'), panda: 'Panda',
  ghost: tr('Fantasma'), pirate: tr('Pirata'), viking: tr('Vikinga'), streamer: 'Streamer', frog: tr('Rana rey'),
  bear: tr('Oso'), bunny: tr('Conejo'), owl: tr('Búho'), penguin: tr('Pingüino'), unicorn: tr('Unicornio'),
  skull: tr('Calavera'), zombie: tr('Zombi'), vampire: tr('Vampiro'), hero: tr('Superhéroe'), cowboy: tr('Vaquero'),
  samurai: tr('Samurái'), pilot: tr('Piloto'), hacker: 'Hacker', dino: tr('Dinosaurio'), shark: tr('Tiburón'),
  octopus: tr('Pulpo'), elf: tr('Elfa'), witch: tr('Bruja'), king: tr('Rey'), cyclops: tr('Cíclope'),
  'pro-phoenix': tr('Fénix'), 'pro-cyborg': tr('Cíborg'), 'pro-demon': tr('Demonio'), 'pro-angel': tr('Ángel'),
  'pro-tiger': tr('Tigre'), 'pro-wolf': tr('Lobo'), 'pro-mecha': tr('Mecha dorado'), 'pro-pharaoh': tr('Faraón'),
  'pro-kitsune': 'Kitsune', 'pro-lion': tr('León'),
};

// Quien tenía uno de los iconos antiguos ve el personaje más parecido
const OLD_ICONS: Record<string, AvatarKey> = {
  gamepad: 'robot', sword: 'knight', skull: 'pirate', rocket: 'astronaut', crown: 'frog',
  flame: 'dragon', zap: 'streamer', shield: 'viking', target: 'ninja', bot: 'robot',
};

export function avatarKey(value: string): AvatarKey {
  return value in NAMES ? (value as AvatarKey) : (OLD_ICONS[value] ?? 'robot');
}

/** Los únicos que puede llevar cualquiera; los demás son de PRO. Los mismos que en guard_avatar (db.sql) */
const FREE: AvatarKey[] = ['robot', 'ninja', 'astronaut', 'alien', 'wizard'];

export const isPremiumAvatar = (icon: string) => !FREE.includes(avatarKey(icon)); // sin dato es el robot

/** Entre los de PRO, primero los que se dibujaron para PRO: son los más vistosos */
export const avatarList = (Object.keys(art) as AvatarKey[])
  .map((key) => ({ key, name: NAMES[key], premium: isPremiumAvatar(key) }))
  .sort((a, b) => Number(b.key.startsWith('pro-')) - Number(a.key.startsWith('pro-')));

export const FREE_AVATARS = FREE.length;
export const PRO_AVATARS = avatarList.length - FREE.length;

export function AvatarArt({ name }: { name: AvatarKey }) {
  return (
    <G stroke={INK} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round">
      {art[name]}
    </G>
  );
}
