// Start the CrazyGames SDK first (it restores cloud saves), then the game.
import { Crazy } from './src/platform/crazy.js';
await Crazy.init();
await import('./src/main.js');
