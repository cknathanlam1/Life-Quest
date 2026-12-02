/* Health-related cards: the daily checks (30+ min workout, journaling), which heal HP when ticked,
   and the graveyard of characters that hit 0 HP. Ticks are sent as source "check" with the
   INGEST token, like manual edits, and only for today and yesterday. */
(function (LockIn) {
  'use strict';

  const fmt = LockIn.fmt;
  const $ = (id) => document.getElementById(id);
  const el = (...args) => LockIn.render.el(...args);

  const HABIT_NAMES = { exercise: 'Exercise', sleep: 'Sleep', phone: 'Phone', laptop: 'Laptop' };
  let busy = false;

  /* ---------- Daily checks ---------- */
  function checkCell(state, habit, day) {
    const editable = day.active && LockIn.edit.isEditable(state, day.date);
    const cls = `check ${day.done ? 'done' : 'open'}${day.active ? '' : ' inactive'}${editable ? ' editable' : ''}`;
    const cell = el(editable ? 'button' : 'div', cls);
    const when = fmt.longDay(day.date);
    if (!day.active) {
      cell.appendChild(el('span', 'mark', '—'));
      cell.setAttribute('aria-label', `${habit.label}, ${when}: not tracked yet`);
      return cell;
    }
    cell.appendChild(el('span', 'mark', day.done ? '✓' : ''));
    if (day.done) cell.appendChild(el('span', 'pts', `+${state.checks.heal} HP`));
    const label = `${habit.label}, ${when}: ${day.done ? 'done' : 'not done'}`;
    if (!editable) {
      cell.setAttribute('aria-label', label);
      return cell;
    }
    cell.type = 'button';
    cell.setAttribute('aria-pressed', day.done ? 'true' : 'false');
    cell.setAttribute('aria-label', `${label}. Tap to ${day.done ? 'untick' : 'tick'}`);
    cell.addEventListener('click', () => toggle(habit, day));
    return cell;
  }

  function renderChecks(state) {
    const checks = state.checks;
    const card = $('checksCard');
    card.hidden = !checks || !Array.isArray(checks.habits);
    if (card.hidden) return;
    const nodes = [el('div', 'row-head corner')];
    state.dates.forEach((d) => {
      const isToday = d === state.today;
      nodes.push(el('div', `col-head${isToday ? ' today' : ''}`, isToday ? 'Today' : fmt.dayColumn(d)));
    });
    checks.habits.forEach((habit) => {
      const head = el('div', 'row-head');
      const text = el('div', 'row-text');
      text.appendChild(el('div', 'habit-name', habit.label));
      const done = habit.days.filter((d) => d.active && d.done).length;
      text.appendChild(el('div', 'habit-meta', `${done}/${state.dates.length} · +${checks.heal} HP`));
      head.appendChild(text);
      nodes.push(head);
      habit.days.forEach((day) => nodes.push(checkCell(state, habit, day)));
    });
    $('checksGrid').replaceChildren(...nodes);
    const from = checks.start_date && checks.start_date > state.dates[0] ? ` Tracked from ${fmt.longDay(checks.start_date)}.` : '';
    $('checksHint').textContent = `Tap today or yesterday to tick. Each tick heals ${checks.heal} HP. No XP.${from}`;
  }

  async function toggle(habit, day) {
    const app = LockIn.app;
    if (busy) {
      app.showStatus('Still saving the last tick…');
      return;
    }
    if (app.source === 'mock') {
      app.showStatus('Sample data: ticks are not sent anywhere.');
      return;
    }
    if (!LockIn.edit.isEditable(app.state(), day.date)) {
      app.showStatus('Only today and yesterday can be ticked. Refresh the page.', true);
      return;
    }
    if (!LockIn.store.get(LockIn.store.KEYS.ingestToken)) {
      app.askIngestToken(() => toggle(habit, day));
      return;
    }
    busy = true;
    document.querySelectorAll('#checksGrid button.check').forEach((b) => { b.disabled = true; });
    const done = !day.done;
    const payload = { source: 'check', date: day.date, habit: habit.key, done };
    try {
      await LockIn.edit.postEdit(payload);
      await app.reload();
      const dayText = day.date === app.state().today ? 'today' : 'yesterday';
      app.showStatus(`${done ? 'Ticked' : 'Unticked'}: ${habit.label}, ${dayText}.`);
    } catch (err) {
      if (err instanceof LockIn.edit.EditAuthError) {
        LockIn.store.remove(LockIn.store.KEYS.ingestToken);
        app.askIngestToken(() => toggle(habit, day), err.message);
      } else {
        app.showStatus(`Not saved: ${err.message}`, true);
      }
    } finally {
      busy = false;
      document.querySelectorAll('#checksGrid button.check').forEach((b) => { b.disabled = false; });
    }
  }

  /* ---------- Graveyard ---------- */
  function grave(entry) {
    const card = el('div', 'grave');
    const pic = el('div', 'grave-sprite');
    pic.appendChild(LockIn.sprite.build('drained', LockIn.progress.lookFor(entry.level), entry.life));
    card.appendChild(pic);
    const text = el('div', 'grave-text');
    text.appendChild(el('div', 'grave-name pixel', entry.name));
    text.appendChild(el('div', 'grave-meta', `Lv ${entry.level} · ${entry.xp} XP`));
    const span = entry.born === entry.died ? fmt.longDay(entry.died) : `${shortDay(entry.born)} – ${shortDay(entry.died)}`;
    text.appendChild(el('div', 'grave-meta', span));
    if (entry.cause) text.appendChild(el('div', 'grave-meta', `Last blow: ${HABIT_NAMES[entry.cause] || entry.cause}`));
    card.appendChild(text);
    return card;
  }

  function shortDay(iso) {
    return fmt.parseDay(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function renderGraveyard(state) {
    const graves = Array.isArray(state.graveyard) ? state.graveyard : null;
    const card = $('graveCard');
    card.hidden = !graves;
    if (!graves) return;
    $('graves').replaceChildren(...(graves.length ? graves.map(grave)
      : [el('p', 'hint', 'Empty so far. Keep HP above 0 to keep it that way.')]));
    const ch = state.character;
    const since = ch.born > state.today ? 'starts tomorrow' : `has been going since ${fmt.longDay(ch.born)}`;
    $('graveHint').textContent = graves.length
      ? `${fmt.plural(graves.length, 'character')} lost. ${ch.name} ${since}.`
      : 'At 0 HP your character ends up here and a new one starts at Lv 1.';
  }

  LockIn.lives = { renderChecks, renderGraveyard };
})(window.LockIn = window.LockIn || {});
