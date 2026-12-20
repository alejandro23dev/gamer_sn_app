// El administrador ha regalado PRO (db.sql, admin_gift_pro) y deja una notificación 'pro_gift'. La sincronización
// (pull.ts) es quien la descubre, llegue el aviso por tiempo real, por push con la app abierta o al volver a la app;
// useProGift actualiza la cuenta y enseña la ventana.
type Handlers = {
  /** hay un regalo nuevo: actualizar la cuenta y enseñar la ventana */
  show: () => void;
  /** ha llegado un push de regalo: sincronizar para descubrirlo */
  check: () => void;
};

let handlers: Handlers | null = null;

export function onProGift(next: Handlers) {
  handlers = next;
  return () => {
    if (handlers === next) handlers = null;
  };
}

export const announceProGift = () => handlers?.show();
export const checkProGift = () => handlers?.check();
