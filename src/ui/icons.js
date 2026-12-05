// Inline SVG icon set (no image files). All icons use currentColor.
const s = (body, vb = 24) => `<svg class="ico" viewBox="0 0 ${vb} ${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICON = {
  deploy: s('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>'),
  online: s('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>'),
  soldier: s('<path d="M4 13c0-5 3.5-8 8-8s8 3 8 8"/><path d="M2 13h20"/><path d="M7 13v3a5 5 0 0 0 10 0v-3"/><path d="M10 9h4"/>'),
  stats: s('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  settings: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  bot: s('<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 4v4M9 13h.01M15 13h.01M9 16h6"/>'),
  skull: s('<path d="M12 3a8 8 0 0 0-5 14.2V20h10v-2.8A8 8 0 0 0 12 3z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10 20v-2M14 20v-2"/>'),
  trophy: s('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
  back: s('<path d="M15 5l-7 7 7 7"/>'),
  play: s('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  lock: s('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  check: s('<path d="M4 12l5 5L20 6"/>'),
  fire: s('<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"/>'),
  target: s('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
};

// Mode badges: bigger, two-tone, drawn on a coloured tile.
const m = (bg, body) => `<svg class="mode-ico" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="${bg}"/>${body}</svg>`;
const W = 'fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
export const MODE_ICON = {
  ffa: m('#8a2a1e', `<g ${W}><path d="M32 12a16 16 0 0 0-10 28.4V48h20v-7.6A16 16 0 0 0 32 12z"/><path d="M28 48v-4M36 48v-4"/></g><circle cx="26" cy="29" r="3.5" fill="#fff"/><circle cx="38" cy="29" r="3.5" fill="#fff"/>`),
  tdm: m('#24508a', `<path d="M14 14l14 4v14c0 9-6 14-14 18z" fill="#4da3ff"/><path d="M50 14l-14 4v14c0 9 6 14 14 18z" fill="#ff5a4a"/><path d="M24 30l16 0M32 22v16" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`),
  ctf: m('#2a6a3a', `<path d="M20 54V10" ${W}/><path d="M22 12h24l-6 9 6 9H22z" fill="#ffcc33"/><circle cx="20" cy="54" r="3" fill="#fff"/>`),
  bomb: m('#6a4a14', `<circle cx="28" cy="38" r="14" fill="#1a1612"/><circle cx="28" cy="38" r="14" ${W} stroke-width="3"/><path d="M38 26l6-6" ${W}/><path d="M46 12l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#ffcc33"/><circle cx="23" cy="33" r="3" fill="#fff" opacity=".5"/>`),
  koth: m('#7a5a10', `<path d="M12 46l4-24 10 10 6-16 6 16 10-10 4 24z" fill="#ffcc33" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M12 52h40" ${W}/>`),
  gungame: m('#5a2a6a', `<path d="M10 30h30v8H26l-2 10h-8l2-10h-8z" fill="#fff"/><path d="M40 30h6" ${W}/><path d="M44 12l8 8-8 8M52 20H34" fill="none" stroke="#ffcc33" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  zombies: m('#2e5a1a', `<path d="M20 56V36c0-3 2-5 4-5V18a3 3 0 0 1 6 0v10V14a3 3 0 0 1 6 0v14-10a3 3 0 0 1 6 0v14l2-4a3 3 0 0 1 5 3l-5 13v16" fill="#8fd16a" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>`),
  training: m('#4a4a52', `<circle cx="32" cy="32" r="20" ${W}/><circle cx="32" cy="32" r="11" ${W}/><circle cx="32" cy="32" r="4" fill="#ff5a4a"/>`),
};

export const MODE_INFO = {
  ffa: { desc: 'Everyone for themselves. First to the kill limit wins.', tag: 'Classic' },
  tdm: { desc: 'Two squads. Team kills add up — out-gun the other side.', tag: 'Teams' },
  ctf: { desc: 'Steal the enemy flag and bring it home. Defend yours.', tag: 'Objective' },
  bomb: { desc: 'Attackers plant at A or B, defenders defuse. One life per round.', tag: 'Rounds' },
  koth: { desc: 'Hold the hill to score. Contest it to stop the clock.', tag: 'Objective' },
  gungame: { desc: 'Every kill gives you the next gun. Knife kill with the last one wins.', tag: 'Arcade' },
  zombies: { desc: 'Survive waves of the undead with up to 3 squadmates.', tag: 'Co-op' },
  training: { desc: 'All weapons, moving targets, no pressure. Learn the controls.', tag: 'Practice' },
};
