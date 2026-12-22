// Calendar days, in the same local time as the story list. Step by date across daylight saving.
function dayKey(d) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

function activityDays(stories, count, end) {
  const days = new Map();
  for (let n = count - 1; n >= 0; n--) {
    const date = new Date(end.getFullYear(), end.getMonth(), end.getDate() - n);
    const key = dayKey(date);
    days.set(key, { key, date, news: 0, count: 0, sections: {} });
  }
  for (const story of stories) {
    const day = days.get(dayKey(new Date(story.publishedAt)));
    if (!day) continue;
    day.count++;
    if (story.kind === 'news') {
      day.news++;
      day.sections[story.section] = (day.sections[story.section] || 0) + 1;
    }
  }
  return [...days.values()];
}

const dayLabel = date => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
let period = 14;
function displayActivity(stories) {
  const now = new Date();
  const newest = new Date(stories[0]?.publishedAt);
  const old = now - newest > 48 * 3600000;
  // A paused or unsynced workspace opens on its last recorded period, clearly dated.
  const days = activityDays(stories, period, old ? newest : now);
  const start = days[0], end = days.at(-1);
  const range = dayLabel(start.date) + ' – ' + dayLabel(end.date) + ' ' + end.date.getFullYear();
  byId('period-label').textContent = range + (old ? ' · archive' : '');
  byId('mix-dates').textContent = range;
  byId('archive-note').textContent = LAST_STATE.startupNote || (old ? 'Newest local story from ' + dayLabel(newest) + '. ' : '');
  if (old || LAST_STATE.startupNote) {
    const sync = document.createElement('a');
    sync.href = '#tools';
    sync.textContent = 'Sync options →';
    byId('archive-note').append(' ', sync);
  }
  const total = days.reduce((sum, d) => sum + d.count, 0);
  byId('total').textContent = total + (total === 1 ? ' story' : ' stories');
  const scale = Math.max(1, Math.ceil(Math.max(...days.map(d => d.count)) / 4));
  const pct = n => (n * 25 / scale) + '%';
  const ticks = [0, 1, 2, 3, 4].map(i =>
    `<div class="tick" style="bottom:${25*i}%"><span>${scale*i}</span></div>`).join('');
  const columns = days.map((d,i) => {
    const other = d.count - d.news;
    const label = `${dayLabel(d.date)} · ${d.news} news · ${other} other`;
    const step = period === 30 ? 5 : period === 14 ? 2 : 1;
    return `<button data-day="${d.key}" aria-label="${label}" ${!d.count ? 'disabled' : ''}>
      <span class="tip">${label}</span>
      <span class="other" style="height:${pct(other)}"></span>
      <span class="news" style="height:${pct(d.news)}"></span>
      <span class="day">${i % step === 0 ? dayLabel(d.date) : ''}</span>
    </button>`;
  }).join('');
  setHtml(byId('activity'), total ? ticks + columns : '<p class="empty">No stories in this period.</p>');
  const rows = NEWS.map(id => ({ id, count: days.reduce((sum,d) => sum + (d.sections[id] || 0), 0) }))
    .sort((a,b) => b.count - a.count);
  const high = rows[0].count || 1;
  setHtml(byId('distribution'), rows.map(row =>
    `<button data-section="${row.id}" ${row.count ? '' : 'disabled'}>
      <span lang="ar" dir="rtl">${esc(SECTION[row.id])}</span>
      <span class="meter"><i style="width:${100 * row.count / high}%"></i></span>
      <strong>${row.count}</strong></button>`).join(''));
}

function setupActivity() {
  document.querySelectorAll('[data-period]').forEach(button => {
    button.onclick = () => {
      period = Number(button.dataset.period);
      document.querySelectorAll('[data-period]').forEach(b => b.setAttribute('aria-pressed', b === button));
      if (LAST_STATE) displayActivity(LIVE);
    };
  });
  byId('activity').onclick = e => {
    const day = e.target.closest('[data-day]')?.dataset.day;
    if (day) inspectStories(day, day);
  };
  byId('distribution').onclick = e => {
    const section = e.target.closest('[data-section]')?.dataset.section;
    const bars = byId('activity').querySelectorAll('[data-day]');
    if (section && bars.length) inspectStories(bars[0].dataset.day, bars[bars.length - 1].dataset.day, section);
  };
}
