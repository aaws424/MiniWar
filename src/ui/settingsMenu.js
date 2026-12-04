import { SCHEMA, Settings } from '../settings.js';

// Builds the settings panel from SCHEMA. `actions` maps action keys to callbacks.
export function buildSettingsMenu(root, actions = {}) {
  root.innerHTML = '';
  const panel = document.createElement('div');
  panel.className = 'settings-panel';
  root.appendChild(panel);
  const h = document.createElement('h2'); h.textContent = 'Settings'; panel.appendChild(h);
  let section = null;
  for (const s of SCHEMA) {
    if (s.group) {
      section = document.createElement('fieldset');
      const lg = document.createElement('legend'); lg.textContent = s.group;
      section.appendChild(lg); panel.appendChild(section);
      continue;
    }
    const row = document.createElement('div'); row.className = 'set-row';
    if (s.type === 'action') {
      const b = document.createElement('button'); b.className = 'small'; b.textContent = s.label;
      b.onclick = () => actions[s.key]?.();
      row.appendChild(b); section.appendChild(row); continue;
    }
    const label = document.createElement('span'); label.textContent = s.label; row.appendChild(label);
    let input;
    const v = Settings.get(s.key);
    if (s.type === 'range') {
      input = document.createElement('input'); input.type = 'range';
      Object.assign(input, { min: s.min, max: s.max, step: s.step, value: v });
      const out = document.createElement('output'); out.textContent = Math.round(v * 100) + '%';
      input.oninput = () => { Settings.set(s.key, Number(input.value)); out.textContent = Math.round(input.value * 100) + '%'; };
      row.appendChild(input); row.appendChild(out);
    } else if (s.type === 'bool') {
      input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!v;
      input.onchange = () => Settings.set(s.key, input.checked);
      row.appendChild(input);
    } else if (s.type === 'select') {
      input = document.createElement('select');
      for (const [val, text] of s.options) { const o = document.createElement('option'); o.value = val; o.textContent = text; input.appendChild(o); }
      input.value = v;
      input.onchange = () => Settings.set(s.key, input.value);
      row.appendChild(input);
    } else if (s.type === 'color') {
      input = document.createElement('input'); input.type = 'color'; input.value = v;
      input.oninput = () => Settings.set(s.key, input.value);
      row.appendChild(input);
    }
    section.appendChild(row);
  }
  const close = document.createElement('button'); close.textContent = 'Back';
  close.onclick = () => actions.close?.();
  panel.appendChild(close);
}
