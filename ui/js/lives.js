/* Health-related parts: the daily checks (30+ min workout, journaling), answered yes or no and
   shown as rows of the quest log (a yes heals HP), and the graveyard of characters that hit 0 HP.
   Answers are sent as source "check" with the INGEST token, like manual edits, and only for
   today and yesterday. */
(function (LockIn) {
  'use strict';

  const fmt = LockIn.fmt;
  const $ = (id) => document.getElementById(id);
  const el = (...args) => LockIn.render.el(...args);
  const iconEl = (...args) => LockIn.render.iconEl(...args);

  const HABIT_NAMES = { exercise: 'Exercise', sleep: 'Sleep', phone: 'Phone', laptop: 'Laptop' };
  const ANSWER_TEXT = { yes: 'Yes', no: 'No' };
  let busy = false;

  /* ---------- Daily checks ---------- */

  /** 'yes', 'no' or null. Older API answers carry only `done`: read that as yes or not answered. */
  function answerOf(day) {
    if (day.answer === 'yes' || day.answer === 'no' || day.answer === null) return day.answer;
    return day.done ? 'yes' : null;
  }

  function checkHabits(state) {
    return state.checks && Array.isArray(state.checks.habits) ? state.checks.habits : [];
  }

  function isCheckKey(state, key) {
    return checkHabits(state).some((h) => h.key === key);
  }

  function checkHead(state, habit) {
    const head = el('div', 'row-head check-head');
    head.appendChild(iconEl('span', 'habit-ico check', 'check'));
    const text = el('div', 'row-text');
    text.appendChild(el('div', 'habit-name', habit.label));
    const active = habit.days.filter((d) => d.active);
    const yes = active.filter((d) => answerOf(d) === 'yes').length;
    text.appendChild(el('div', 'habit-meta', `${yes}/${active.length} yes · +${state.checks.heal} HP`));
    head.appendChild(text);
    return head;
  }

  function fillCheckCell(cell, state, day, answer, editable) {
    if (answer === 'yes') {
      cell.appendChild(iconEl('span', 'mark', 'check'));
      cell.appendChild(el('span', '', 'Yes'));
      cell.appendChild(el('span', 'pts', `+${state.checks.heal} HP`));
    } else if (answer === 'no') {
      cell.appendChild(iconEl('span', 'mark', 'cross'));
      cell.appendChild(el('span', '', 'No'));
    } else {
      cell.appendChild(el('span', 'mark', editable ? '?' : '—'));
      cell.appendChild(el('span', '', editable ? 'Tap' : 'No answer'));
    }
  }

  /** Today and yesterday: a tap flips the answer (not answered or no → yes, yes → no). */
  function checkCell(state, habit, day, onSelect) {
    if (!day.active) return blankCell(habit, day); // before the checks started: nothing, no heal
    const answer = answerOf(day);
    const editable = LockIn.edit.isEditable(state, day.date);
    const cell = el('button', `cell check-cell ${answer || 'open'}${editable ? ' editable' : ''}${editable && !answer ? ' ask' : ''}`);
    cell.type = 'button';
    cell.dataset.habit = habit.key;
    cell.dataset.date = day.date;
    fillCheckCell(cell, state, day, answer, editable);
    const what = answer ? ANSWER_TEXT[answer] : 'not answered';
    const next = answer === 'yes' ? 'no' : 'yes';
    cell.setAttribute('aria-label', `${habit.label}, ${fmt.longDay(day.date)}: ${what}${editable ? `. Tap to mark ${next}` : ''}`);
    cell.addEventListener('click', () => {
      onSelect(habit.key, day.date, false);
      if (editable) saveAnswer(habit, day, next === 'yes', cell);
    });
    return cell;
  }

  function blankCell(habit, day) {
    const cell = el('div', 'check-blank');
    cell.setAttribute('aria-label', `${habit.label}, ${fmt.longDay(day.date)}: not tracked yet`);
    return cell;
  }

  /** Quest grid nodes for the checks: a divider row, then one row per check habit. */
  function checkRows(state, onSelect) {
    const habits = checkHabits(state);
    if (!habits.length) return [];
    const sep = el('div', 'grid-sep');
    const label = el('div', 'grid-sep-in'); // sticky, so it stays in view when the grid is scrolled
    label.appendChild(el('span', 'pixel grid-sep-title', 'Daily checks'));
    label.appendChild(el('span', 'grid-sep-note', `Tap today or yesterday to switch yes / no. Yes heals ${state.checks.heal} HP · no XP`));
    sep.appendChild(label);
    const nodes = [sep];
    habits.forEach((habit) => {
      nodes.push(checkHead(state, habit));
      const byDate = new Map(habit.days.map((d) => [d.date, d]));
      state.dates.forEach((date) => {
        const day = byDate.get(date) || { date, done: false, answer: null, active: false };
        nodes.push(checkCell(state, habit, day, onSelect));
      });
    });
    return nodes;
  }

  /** Detail panel for a check square, with Yes / No buttons for today and yesterday. */
  function renderCheckDetail(state, key, date) {
    const habit = checkHabits(state).find((h) => h.key === key);
    const day = habit && habit.days.find((d) => d.date === date);
    if (!day) return false;
    const answer = answerOf(day);
    const heal = state.checks.heal;
    const editable = day.active && LockIn.edit.isEditable(state, day.date);
    const inner = el('div', 'detail-inner');
    inner.appendChild(el('div', 'detail-date', fmt.longDay(day.date)));
    const title = el('div', 'detail-title');
    title.appendChild(el('h2', 'pixel', habit.label));
    const badgeCls = !day.active ? 'missing' : { yes: 'green', no: 'red' }[answer] || 'pending';
    title.appendChild(el('span', `badge ${badgeCls}`, !day.active ? 'Not tracked' : ANSWER_TEXT[answer] || 'No answer'));
    inner.appendChild(title);
    inner.appendChild(el('div', 'detail-value', !day.active ? '—' : { yes: 'Done', no: 'Not done' }[answer] || '?'));
    const from = state.checks.start_date ? `Tracked from ${fmt.longDay(state.checks.start_date)}` : 'Not tracked yet';
    inner.appendChild(el('div', 'detail-sub', !day.active ? from : (editable && !answer ? 'Did you do it? Tap the square or answer below.' : '')));
    inner.appendChild(el('hr'));
    const dl = el('dl');
    [['HP', answer === 'yes' && day.active ? `+${heal} HP` : 'No heal', ''],
      ['Rule', `Yes heals ${heal} HP. No heals nothing and costs nothing. No XP either way.`, 'rule']]
      .forEach(([k, v, cls]) => { dl.appendChild(el('dt', '', k)); dl.appendChild(el('dd', cls, v)); });
    inner.appendChild(dl);
    if (editable) inner.appendChild(answerBar(habit, day, answer));
    else if (day.active) inner.appendChild(el('p', 'edit-hint check-hint', 'Only today and yesterday can be answered.'));
    $('detail').replaceChildren(inner);
    return true;
  }

  function answerBar(habit, day, answer) {
    const bar = el('div', 'edit-bar check-answer');
    [['yes', 'Yes, did it'], ['no', 'No']].forEach(([value, text]) => {
      const btn = el('button', `btn answer-${value}${answer === value ? ' chosen' : ''}`, text);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', answer === value ? 'true' : 'false');
      btn.addEventListener('click', () => { if (answer !== value) saveAnswer(habit, day, value === 'yes'); });
      bar.appendChild(btn);
    });
    return bar;
  }

  function setAnswerButtons(disabled) {
    document.querySelectorAll('#detail .check-answer .btn').forEach((b) => { b.disabled = disabled; });
  }

  /** Returns false when the answer can't be sent yet (and says why). */
  function readyToSave(habit, day, done) {
    const app = LockIn.app;
    if (busy) { app.showStatus('Still saving the last answer…'); return false; }
    if (app.source === 'mock') { app.showStatus('Sample data: answers are not sent anywhere.'); return false; }
    if (!LockIn.edit.isEditable(app.state(), day.date)) {
      app.showStatus('Only today and yesterday can be answered. Refresh the page.', true);
      return false;
    }
    if (!LockIn.store.get(LockIn.store.KEYS.ingestToken)) {
      app.askIngestToken(() => saveAnswer(habit, day, done));
      return false;
    }
    return true;
  }

  async function saveAnswer(habit, day, done, cell) {
    if (!readyToSave(habit, day, done)) return;
    const app = LockIn.app;
    busy = true;
    setAnswerButtons(true);
    if (cell) cell.classList.add('saving');
    app.showStatus(`Saving: ${habit.label}, ${done ? 'yes' : 'no'}…`);
    try {
      await LockIn.edit.postEdit({ source: 'check', date: day.date, habit: habit.key, done });
      await app.reload();
      const dayText = day.date === app.state().today ? 'today' : 'yesterday';
      app.showStatus(`Saved: ${habit.label}, ${dayText}: ${done ? 'yes' : 'no'}.`);
    } catch (err) {
      if (err instanceof LockIn.edit.EditAuthError) {
        LockIn.store.remove(LockIn.store.KEYS.ingestToken);
        app.askIngestToken(() => saveAnswer(habit, day, done), err.message);
      } else {
        app.showStatus(`Not saved: ${err.message}`, true);
      }
    } finally {
      busy = false;
      setAnswerButtons(false);
      if (cell) cell.classList.remove('saving'); // a reload replaces the cell anyway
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

  LockIn.lives = { checkRows, renderCheckDetail, isCheckKey, renderGraveyard };
})(window.LockIn = window.LockIn || {});
