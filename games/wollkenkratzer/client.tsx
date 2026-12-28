/** Wollkenkratzer: Ansichten für TV (tv.tsx) und Handy (handy.tsx). */

import type { GameClientModule } from '@up/sdk';
import { Controller } from './handy';
import { Host } from './tv';

export default { Host, Controller } satisfies GameClientModule;
