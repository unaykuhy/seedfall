// SEEDFALL — HUD and screens: seed counts, beacon progress, Blight bar,
// crosshair, title / win / lose overlays. Pure DOM, no canvas text.

import { BLOCK_NAMES, PALETTES } from './world.js';

export class UI {
  constructor(root) {
    this.root = root;
    this.seedsEl = root.querySelector('#seeds');
    this.beaconEl = root.querySelector('#beacon');
    this.blightEl = root.querySelector('#blight');
    this.blightFill = root.querySelector('#blightfill');
    this.blightLabel = root.querySelector('#blight-label');
    this.crossEl = root.querySelector('#crosshair');
    this.titleEl = root.querySelector('#title-card');
    this.endEl = root.querySelector('#endcard');
    this.endTitle = root.querySelector('#end-title');
    this.endWhy = root.querySelector('#end-why');
    this.muted = false;
    this.seedEls = null;
  }

  setMuted(m) { this.muted = m; }

  _buildSeedRows() {
    this.seedsEl.innerHTML = '';
    this.seedEls = [];
    for (let i = 0; i < 4; i++) {
      const row = document.createElement('div');
      row.className = 'seed-row';
      const chip = document.createElement('span');
      chip.className = 'seed-chip';
      const label = document.createElement('span');
      row.appendChild(chip); row.appendChild(label);
      this.seedsEl.appendChild(row);
      this.seedEls.push({ row, chip, label });
    }
  }

  render(s) {
    // seed counts, 1-4 selection highlight
    if (!this.seedEls) this._buildSeedRows();
    s.seeds.forEach((sd, i) => {
      const el = this.seedEls[i];
      el.row.classList.toggle('sel', i === s.selected);
      el.chip.style.background = PALETTES[sd.type].mid;
      el.label.textContent = `${i + 1} ${BLOCK_NAMES[sd.type]} ×${sd.count}`;
    });

    // beacon progress x/5
    this.beaconEl.innerHTML = '';
    const bTitle = document.createElement('div');
    bTitle.textContent = `BEACON ${s.beacons}/5`;
    this.beaconEl.appendChild(bTitle);
    for (let i = 0; i < 5; i++) {
      const dot = document.createElement('span');
      dot.style.cssText = 'display:inline-block;width:14px;height:14px;border-radius:50%;' +
        'margin:3px 0 0 4px;border:2px solid #fff8;';
      if (i < s.beacons) dot.style.background = '#ffd257';
      dot.style.borderColor = i < s.beacons ? '#ffd257' : '#fff5';
      this.beaconEl.appendChild(dot);
    }

    // blight proximity bar + timer-ish ring count
    const pct = Math.round(s.blight * 100);
    this.blightFill.style.width = pct + '%';
    this.blightLabel.textContent = `BLIGHT ${pct}%${s.blightRings ? ' · wave ' + s.blightRings : ''}`;

    // crosshair + overlays per state
    const playing = s.state === 'playing';
    this.crossEl.classList.toggle('hidden', !playing);
    this.titleEl.classList.toggle('hidden', s.state !== 'title');
    this.endEl.classList.toggle('hidden', playing || s.state === 'title');
    if (!playing && s.state !== 'title') {
      if (s.state === 'won') {
        this.endTitle.textContent = 'THE SEEDS HOLD';
        this.endTitle.style.color = '#ffe9a8';
        this.endWhy.textContent = 'All five beacons burn. The islands are one garden.';
      } else {
        this.endTitle.textContent = 'FALLEN';
        this.endTitle.style.color = '#c46bff';
        this.endWhy.textContent = s.loseReason || 'The void takes all.';
      }
    }
  }
}
