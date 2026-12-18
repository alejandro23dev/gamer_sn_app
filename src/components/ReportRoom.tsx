// Reportar una sala: el reporte es de la sala, no de quien la administra
import { Flag } from 'lucide-react-native';
import { useState } from 'react';

import { showDialog } from './Dialog';
import { ReportSheet } from './ReportSheet';
import { Button, Pressy } from './ui';
import { ROOM_REPORT_REASONS, reportRoom } from '@/lib/moderation';
import type { Room } from '@/lib/types';
import { tr } from '@/lib/i18n';

/** Un botón (pantalla de la sala) o, con `compact`, un icono para la cabecera de su chat */
export function ReportRoom({ room, compact }: { room: Pick<Room, 'id' | 'title'>; compact?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {compact ? (
        <Pressy label={tr('Reportar sala')} onPress={() => setOpen(true)}
          className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
          <Flag size={18} color="#fff" />
        </Pressy>
      ) : (
        <Button title={tr('Reportar sala')} icon={Flag} variant="ghost" onPress={() => setOpen(true)} />
      )}
      {open && (
        <ReportSheet title={tr('Reportar la sala «{room}»', { room: room.title })} reasons={ROOM_REPORT_REASONS}
          hint={tr('Se enviará junto con los últimos mensajes del chat de la sala para poder revisarlo.')}
          send={(reason, details) => reportRoom(room.id, reason, details)}
          onClose={() => setOpen(false)}
          onSent={() => showDialog({ title: tr('Reporte enviado'), message: tr('Lo revisaremos.'), icon: Flag })} />
      )}
    </>
  );
}
