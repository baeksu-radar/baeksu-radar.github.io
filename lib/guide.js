import { liveOffers } from './core.js';
import { amountLabel } from './components.js';
import { activate, measure } from './metrics.js';
activate();
measure('guide_read', 'guide');
for (const node of document.querySelectorAll('main a'))
  node.addEventListener('click', () => measure('guide_follow', 'guide', node.dataset.for || ''));
if (document.querySelector('.guidePairs')) {
  fetch('../../affiliates.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => {
      const rows = liveOffers(data);
      document.querySelectorAll('[data-for]').forEach((a) => {
        const row = rows.find((r) => r.id === a.dataset.for);
        if (!row) {
          a.hidden = true;
          return;
        }
        const line = document.createElement('small');
        line.className = 'checkedReward';
        line.textContent = amountLabel(row) + ' · ' + (row.checkedAt || '확인일 미정') + ' 기준';
        a.before(line);
      });
    })
    .catch(() => {});
}
