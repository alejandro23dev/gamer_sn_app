// Un icono que, relleno (el corazón con Me gusta), lleva un borde gris que asoma un poco más por debajo, como si tuviera grosor. Son dos iconos: el
// de atrás, con el trazo más ancho, hace de borde. Así se ve igual en Android y en iOS, que no sabe poner sombra a un dibujo.
import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

const RIM = '#6b7280';
/** El trazo del borde (el del icono es 2). Con más de 4 se saldría del dibujo */
const RIM_WIDTH = 4;
/** Lo que baja el borde */
const DEPTH = 1;

export function RaisedIcon({ icon: Icon, size, color, filled }: { icon: LucideIcon; size: number; color: string; filled?: boolean }) {
  return (
    <View style={{ width: size, height: size }}>
      {filled && <View style={styles.rim}><Icon size={size} color={RIM} strokeWidth={RIM_WIDTH} fill={RIM} /></View>}
      <Icon size={size} color={color} fill={filled ? color : 'none'} />
    </View>
  );
}

const styles = StyleSheet.create({
  rim: { position: 'absolute', top: DEPTH, left: 0 },
});
