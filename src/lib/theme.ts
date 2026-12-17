export const colors = {
  night: '#05060f',
  panel: '#11142e',
  accent: '#6366f1',
  cyan: '#22d3ee',
  violet: '#a855f7',
  online: '#34d399',
  muted: '#64748b',
};

/** alto / ancho de las portadas de juego (las imágenes son de 600x900) */
export const COVER_RATIO = 1.5;

/**
 * Sombra de las portadas y tarjetas de juego. El fondo de la app es oscuro, así que una sombra negra no se ve:
 * es un resplandor del color del juego que rodea la portada por todos lados (con un leve desplazamiento hacia
 * abajo) más un filo claro, para que parezca levantada.
 */
export const coverShadow = (accent: string) =>
  `0 3px 12px 1px ${/^#[0-9a-f]{6}$/i.test(accent) ? accent : colors.accent}b3, 0 1px 3px rgba(255,255,255,0.18)`;
