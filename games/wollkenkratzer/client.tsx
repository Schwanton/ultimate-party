/** Wollkenkratzer: Ansichten für TV (tv.tsx) und Handy (handy.tsx). */

import type { GameClientModule } from '@up/sdk';
import { Controller } from './handy';
import { Host } from './tv';
import texts from './erzaehler.json';
import { drawFilm, FILM_DEFS, FILM_SOUNDS } from './filmbild';

export default { Host, Controller, film: { texts, defs: FILM_DEFS, draw: drawFilm, sounds: FILM_SOUNDS } } satisfies GameClientModule;
