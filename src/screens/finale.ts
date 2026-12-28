import type { RoomSnapshot } from '@up/sdk';
import { useServerNow } from '../ui';

/** Läuft die Enthüllung am Spielende noch? winner = bis der Sieger feststeht, total = bis alles steht */
export function useFinaleRunning(room: RoomSnapshot, until: 'winner' | 'total'): boolean {
  const now = useServerNow(250);
  const f = room.finale;
  if (!f || f.skipped || !room.finished) return false;
  return now < f.startAt + (until === 'winner' ? f.winnerMs : f.totalMs);
}
