// Shared Plate app. Plain JavaScript, no build step (same approach as sfsp-wgroup).
// - Live data: Firebase Auth + Firestore (compat SDK from Google's CDN), with Firestore's offline cache.
// - Preview mode (?preview): sample household kept in memory, no sign-in. Used by the automated tests.
(function () {
  'use strict';
  const C = self.SP_CONFIG || {};
  const L = self.SP_LOGIC;
  const Hb = self.SP_HEBREW;
  const Hr = self.Hours;
  const $ = s => document.querySelector(s);
  const app = $('#app'), sheetRoot = $('#sheet-root'), toastEl = $('#toast');
  const params = new URLSearchParams(location.search);
  const PREVIEW = params.has('preview');
  const H = 3600e3, DAYMS = 86400e3;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  const S = window.SP = {
    preview: PREVIEW, uid: null, email: '', profile: {}, gid: null, group: null,
    open: [], done: [], view: 'home', loaded: false, unsub: []
  };
  let B = null; // data backend (Firebase or preview)

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = () => Date.now();
  const ICON = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12.5a7.5 7.5 0 0 1-10.9 6.7L4 20.5l1.4-4.4A7.5 7.5 0 1 1 20 12.5z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.5 4.6 2.9 7 7.5 7.5v.1c-4.6.5-7 2.9-7.5 7.5h-.1C11.4 13 9 10.6 4.4 10.1V10C9 9.5 11.4 7.1 11.9 2.5z"/><path d="M19 15.5c.2 1.8 1.2 2.8 3 3-1.8.2-2.8 1.2-3 3-.2-1.8-1.2-2.8-3-3 1.8-.2 2.8-1.2 3-3z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13l2.5-7.5h11L20 13v5.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M4 13h4.5l1.5 2.5h4l1.5-2.5H20"/></svg>',
    cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2.2l2.3 11.2a1.6 1.6 0 0 0 1.6 1.3h8.1a1.6 1.6 0 0 0 1.6-1.2L20.5 8H6.1"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    grip: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>'
  };

  // ---------- Names and lanes ----------
  const members = () => Object.keys(S.group?.members || {});
  const others = () => members().filter(u => u !== S.uid);
  const nameOf = uid => uid === S.uid ? 'You' : (S.group?.names?.[uid] || 'Someone');
  const myName = () => S.group?.names?.[S.uid] || S.profile.displayName || (S.email || '').split('@')[0] || 'Me';
  function theirsTitle() {
    const o = others();
    return o.length === 1 ? `${S.group.names?.[o[0]] || 'Their'}’s` : 'Theirs';
  }
  const isOwner = () => S.group?.members?.[S.uid] === 'owner';

  // ---------- Colors ----------
  // Household-wide: group.colors maps a uid (or 'shared') to a hex color, so a person looks the same on every phone.
  // Without a choice, the person signed in is teal, the other person plum and shared ochre (with dark-mode variants).
  const PALETTE = ['#1e6f6a', '#2f5fa8', '#7a4e7e', '#b0473a', '#a8741a', '#4f7a2a', '#c2577e', '#4a5560'];
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const customColor = key => { const c = S.group?.colors?.[key]; return HEX.test(c || '') ? c : null; };
  // A CSS color for whoever is responsible: a uid, or 'shared' for an unclaimed shared task.
  function personColor(key) {
    if (key === 'shared') return 'var(--shared)';
    if (key === 'family') return 'var(--family)';
    if (key === S.uid) return 'var(--mine)';
    if (key === others()[0]) return 'var(--theirs)';
    return customColor(key) || PALETTE[(members().indexOf(key) + 5) % PALETTE.length];
  }
  function applyColors() {
    const root = document.documentElement.style;
    const set = (lane, key) => {
      const c = customColor(key);
      if (c) { root.setProperty(`--${lane}`, c); root.setProperty(`--${lane}-soft`, `color-mix(in srgb, ${c} 22%, var(--surface))`); }
      else { root.removeProperty(`--${lane}`); root.removeProperty(`--${lane}-soft`); }
    };
    set('mine', S.uid); set('theirs', others()[0] || '-'); set('shared', 'shared');
  }

  // ---------- Priority and categories ----------
  // A priority is a short code (up to 3 characters) shown in small before the title. 1/2/3 (or A/B/C) get colors.
  function prio(x) {
    const p = String(x.priority || '').trim();
    if (!p) return '';
    const level = { '1': 1, a: 1, '2': 2, b: 2, '3': 3, c: 3 }[p.toLowerCase()] || 0;
    return `<span class="prio p${level}" title="Priority ${esc(p)}">${esc(p)}</span>`;
  }
  const DEFAULT_CATS = ['Work', 'Car', 'House'];
  // Tasks that repeat every day are shown smaller. (Hiding them until an hour before they're due is on hold.)
  const isDaily = x => { const r = L.normRepeat(x.repeat); return !!r && r.unit === 'day' && r.every === 1; };
  // Daily tasks come onto the tile 3 hours before they're due (and stay while overdue); the "Daily list" always has them.
  const DAILY_LEAD = 3 * H;
  // Weekly tasks come onto the tile a day before they're due; until then they're only on the calendar.
  const isWeekly = x => { const r = L.normRepeat(x.repeat); return !!r && r.unit === 'week'; };
  const WEEKLY_LEAD = 24 * H;
  const recurLead = x => (isDaily(x) ? DAILY_LEAD : isWeekly(x) ? WEEKLY_LEAD : null);
  const dailyShowing = (x, t) => { const d = L.toMs(x.dueAt), lead = recurLead(x); return lead == null || d == null || d - t <= lead; };
  // Anything due more than two weeks from now waits in a "More than 2 weeks out" drawer.
  const FAR = 14 * DAYMS;
  const farOut = (x, t) => { const d = L.toMs(x.dueAt); return d != null && d - t > FAR; };
  // Hebrew dates and holidays: a per-person display option (Settings → Calendar).
  const hebOn = () => !!(Hb && Hb.supported && S.profile.prefs && S.profile.prefs.hebrew === true);
  const parshaOn = () => !!(Hb && Hb.supported && S.profile.prefs && S.profile.prefs.parsha === true);
  const dafOn = () => !!(Hb && Hb.supported && S.profile.prefs && S.profile.prefs.daf === true);
  const holidayHtml = ms => Hb.holidays(ms).map(h => `<span class="hol ${h.kind}">${esc(h.name)}</span>`).join('');
  const allCats = () => { const c = L.categories([...S.open, ...S.done]); for (const d of DEFAULT_CATS) if (!c.some(x => x.toLowerCase() === d.toLowerCase())) c.push(d); return c; };
  const savedFilter = () => { try { return localStorage.getItem('sp_cat') || ''; } catch (e) { return ''; } };

  // ---------- Toast ----------
  let toastTimer;
  // A script error in the app shows up on screen instead of a button silently doing nothing.
  window.addEventListener('error', e => {
    if (!e.filename || !e.filename.startsWith(location.origin)) return;
    try { toast(`Something went wrong: ${e.message}`); } catch (er) { /* toast itself failed */ }
  });
  function toast(msg, action, fn) {
    clearTimeout(toastTimer);
    toastEl.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
    toastEl.hidden = false;
    if (action) toastEl.querySelector('button').onclick = () => { toastEl.hidden = true; fn(); };
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, action ? 6000 : 3000);
  }
  function fail(e, what) {
    console.error(e);
    const code = e?.code || '';
    const msg = /permission/.test(code) ? `Couldn’t ${what}: you don’t have access to this household.`
      : /unavailable|network/.test(code) ? `Couldn’t ${what} while offline. Try again when you’re connected.`
      : (e?.message && e.code && /functions/.test(e.code) ? e.message : `Couldn’t ${what}. Try again.`);
    toast(msg);
  }

  // =====================================================================
  // Backends
  // =====================================================================
  const TIME_KEYS = ['dueAt', 'showAgainOn', 'completedAt', 'createdAt', 'updatedAt', 'notifyAt', 'claimedAt', 'checkedAt'];

  function previewBackend() {
    const me = 'me', her = 'leah', t0 = now();
    const day = n => { const d = new Date(t0); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); };
    const at = (n, h, m = 0) => day(n) + h * H + m * 60000;
    let seq = 100;
    const group = { name: 'Our home', createdBy: me, members: { [me]: 'owner', [her]: 'member' }, names: { [me]: 'Avi', [her]: 'Leah' }, inviteCode: 'PLATE234' };
    const base = { claimedBy: null, status: 'open', repeat: 'none', createdBy: me, createdAt: t0 - 2 * H };
    const tasks = new Map([
      ['p1', { ...base, title: 'Call the plumber about the kitchen sink', owner: 'shared', createdAt: t0 - 30 * H, notes: 'Number is on the fridge.', category: 'House', priority: '1' }],
      ['p2', { ...base, title: 'Pick up challah', owner: me, dueAt: at(0, 15), repeat: 'weekly' }],
      ['p3', { ...base, title: 'Pay the electric bill', owner: me, dueAt: at(-1, 18), category: 'House', priority: '1' }],
      ['p4', { ...base, title: 'Pediatrician appointment for Noa', owner: her, dueAt: at(0, 10, 30), createdBy: her }],
      ['p5', { ...base, title: 'Take out recycling', owner: 'shared', claimedBy: her, claimedAt: t0 - H, dueAt: at(0, 20), repeat: 'weekly' }],
      ['p6', { ...base, title: 'Order birthday gift for Grandma', owner: 'shared', dueAt: at(2, 12) }],
      ['p7', { ...base, title: 'Renew car registration', owner: me, dueAt: at(5, 9), category: 'Car', priority: '2' }],
      ['p14', { ...base, title: 'Renew passports', owner: me, dueAt: at(20, 10), category: 'House' }],
      ['p12', { ...base, title: 'Do the dishes', owner: 'shared', dueAt: at(0, 20), repeat: 'daily', createdAt: t0 - H }],
      ['p13', { ...base, title: 'Take vitamins', owner: me, dueAt: at(0, 9, 30), repeat: 'daily' }],
      ['p10', { ...base, title: 'Send the Q4 invoices', owner: me, category: 'Work', priority: '3' }],
      ['p11', { ...base, title: 'Rotate the tires', owner: me, category: 'Car' }],
      ['p8', { ...base, title: 'Book the summer camp', owner: her, status: 'snoozed', showAgainOn: at(3, 8), createdBy: her }],
      ['p9', { ...base, title: 'Water the plants', owner: me, status: 'done', completedAt: t0 - 3 * H, completedBy: me }]
    ]);
    let onOpen = () => {}, onDone = () => {}, onGroup = () => {}, onProfile = () => {}, onShop = () => {}, onHours = () => {};
    // Hours for clients: a few entries this week.
    group.clients = { c1: { name: 'Acme Dental', rate: 85 }, c2: { name: 'Brightside Realty' }, c3: { name: 'Cohen & Co', rate: 60 } };
    const ymdOf = n => { const d = new Date(day(n)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const hours = new Map([
      ['h1', { client: 'c1', who: me, date: ymdOf(0), minutes: 90, note: 'Website fixes', createdBy: me, createdAt: t0 - 2 * H }],
      ['h2', { client: 'c1', who: her, date: ymdOf(-1), minutes: 120, note: 'Bookkeeping', createdBy: her, createdAt: t0 - 26 * H }],
      ['h3', { client: 'c2', who: her, date: ymdOf(0), minutes: 45, note: '', createdBy: her, createdAt: t0 - H }],
      ['h4', { client: 'c3', who: me, date: ymdOf(-40), minutes: 60, note: 'Old project', createdBy: me, createdAt: t0 - 40 * 24 * H }]
    ]);
    const emitHours = () => { const all = [...hours].map(([id, x]) => ({ id, ...x })); setTimeout(() => onHours(all)); };
    const shop = new Map([
      ['s1', { name: 'Milk', list: 'Groceries', note: '2 gallons', checked: false, addedBy: her, createdAt: t0 - 3 * H }],
      ['s2', { name: 'Challah flour', list: 'Groceries', checked: false, addedBy: me, createdAt: t0 - 2 * H }],
      ['s3', { name: 'Eggs', list: 'Groceries', checked: true, checkedBy: her, checkedAt: t0 - H, addedBy: me, createdAt: t0 - 5 * H }],
      ['s4', { name: 'Phone charger', list: 'Amazon', checked: false, addedBy: me, createdAt: t0 - 26 * H }],
      ['s5', { name: 'Paper towels', list: 'Amazon', checked: false, addedBy: her, createdAt: t0 - 4 * H }]
    ]);
    // A linked family for the preview: Grandma & Grandpa share their events with us and can send suggestions.
    let links = [{ id: 'g9', name: 'Grandma & Grandpa', share: 'none', accept: true, theirShare: 'events', theyAccept: true }];
    let inbox = [{ id: 'i1', fromGroup: 'g9', fromName: 'Grandma (Grandma & Grandpa)', title: 'Bring the kids for lunch on Sunday', notes: 'We’ll make the soup they like.', dueAt: at(2, 12, 30), repeat: 'none', status: 'pending', createdAt: t0 - 2 * H }];
    let onLinks = () => {}, onInbox = () => {};
    const emitLinks = () => setTimeout(() => onLinks(links.slice()));
    const emitInbox = () => setTimeout(() => onInbox(inbox.filter(x => x.status === 'pending')));
    const comments = new Map(); // 'shopping/s1' → [{ id, text, by, at }]
    comments.set('shopping/s4', [{ id: 'c1', text: 'Which one? USB-C or Lightning?', by: her, at: t0 - 50 * 60000 }]);
    shop.set('s4', { ...shop.get('s4'), commentCount: 1, lastComment: 'Which one? USB-C or Lightning?', lastCommentBy: her, lastCommentAt: t0 - 50 * 60000, seenBy: {} });
    let onThread = null, threadKey = null;
    const emitThread = () => { if (onThread) { const l = (comments.get(threadKey) || []).slice(); setTimeout(() => onThread && onThread(l)); } };
    const emitShop = () => { const all = [...shop].map(([id, x]) => ({ id, ...x })); setTimeout(() => onShop(all)); };
    let profile = { displayName: 'Avi', email: 'avi@example.com', groupIds: ['demo'], quiet: { enabled: true, start: '22:00', end: '07:00' }, prefs: {}, tz: 'America/New_York' };
    const resolve = d => { const o = { ...d }; for (const k in o) if (o[k] === 'NOW') o[k] = now(); return o; };
    const emit = () => {
      const all = [...tasks].map(([id, t]) => ({ id, ...t }));
      setTimeout(() => {
        onOpen(all.filter(t => t.status !== 'done'));
        onDone(all.filter(t => t.status === 'done').sort((a, b) => b.completedAt - a.completedAt));
      });
    };
    return {
      uid: me, email: profile.email,
      watchProfile(cb) { onProfile = cb; setTimeout(() => cb(profile)); return () => {}; },
      saveProfile(p) { profile = { ...profile, ...p, prefs: { ...(profile.prefs || {}), ...(p.prefs || {}) } }; onProfile(profile); return Promise.resolve(); },
      watchGroup(gid, cb) { onGroup = cb; setTimeout(() => cb({ id: gid, ...group })); return () => {}; },
      updateGroup(gid, patch) {
        for (const [k, v] of Object.entries(patch)) {
          const [a, b] = k.split('.');
          if (b) { group[a] = group[a] || {}; if (v === undefined) delete group[a][b]; else group[a][b] = v; } else group[a] = v;
        }
        onGroup({ id: gid, ...group }); return Promise.resolve();
      },
      watchTasks(gid, a, b) { onOpen = a; onDone = b; emit(); return () => {}; },
      watchShopping(gid, cb) { onShop = cb; emitShop(); return () => {}; },
      watchHours(gid, from, cb) { onHours = cb; emitHours(); return () => {}; },
      newHoursId() { return 'h' + (++seq); },
      setHours(gid, id, d) { hours.set(id, resolve(d)); emitHours(); return Promise.resolve(id); },
      updateHours(gid, id, p) { hours.set(id, { ...hours.get(id), ...resolve(p) }); emitHours(); return Promise.resolve(); },
      deleteHours(gid, id) { hours.delete(id); emitHours(); return Promise.resolve(); },
      watchLinks(gid, cb) { onLinks = cb; emitLinks(); return () => {}; },
      watchInbox(gid, cb) { onInbox = cb; emitInbox(); return () => {}; },
      // The household-to-household actions run on the server; the preview acts them out.
      async call(name, d) {
        if (name === 'makeLinkCode') return { code: 'FAMLY234' };
        if (name === 'useLinkCode') { links.push({ id: 'g10', name: 'The Cohens', share: d.share, accept: d.accept, theirShare: 'none', theyAccept: true }); emitLinks(); return { name: 'The Cohens', otherId: 'g10' }; }
        if (name === 'updateLink') { links = links.map(l => l.id === d.otherId ? { ...l, share: d.share, accept: d.accept } : l); emitLinks(); return { ok: true }; }
        if (name === 'unlink') { links = links.filter(l => l.id !== d.otherId); emitLinks(); return { ok: true }; }
        if (name === 'sendSuggestion') { if (!links.find(l => l.id === d.toGroupId)?.theyAccept) throw new Error('They aren’t taking suggestions.'); return { ok: true }; }
        if (name === 'answerSuggestion') {
          const s = inbox.find(x => x.id === d.id);
          if (d.decision === 'approve') {
            const nid = 'n' + (++seq);
            tasks.set(nid, { title: s.title, notes: `${s.notes}\nFrom ${s.fromName}`, owner: d.owner, claimedBy: null, status: 'open', dueAt: s.dueAt, repeat: s.repeat, createdBy: me, createdAt: now(), fromFamily: s.fromGroup });
            emit();
          }
          s.status = d.decision === 'approve' ? 'approved' : 'declined'; emitInbox(); return { ok: true };
        }
        if (name === 'linkedCalendar') {
          return { families: [{ groupId: 'g9', name: 'Grandma & Grandpa', share: 'events', items: [
            { id: 'f1', title: 'Grandpa’s birthday dinner', at: at(13, 18), who: 'Grandpa' },
            { id: 'f2', title: 'Grandma’s doctor visit', at: at(4, 10), who: 'Grandma' }
          ].filter(x => x.at >= d.from && x.at < d.to) }] };
        }
        if (name === 'assistant') {
          // The preview has no AI model: it files "add …" / "remind me to …" messages as a task of yours, due tomorrow 9am.
          const m = /^(?:please\s+)?(?:add|remind me to|put)\s+(.+?)(?:\s+(?:on|to) (?:the|my) plate)?\.?$/i.exec(String(d.text || '').trim());
          if (!m) return { reply: 'In the preview I can only add things. Try “Add call the plumber”.', changed: [] };
          const title = m[1].charAt(0).toUpperCase() + m[1].slice(1), nid = 'n' + (++seq), due = L.startOfDay(now()) + 33 * 3600000;
          tasks.set(nid, { title, notes: '', owner: me, claimedBy: null, status: 'open', dueAt: due, repeat: 'none', createdBy: me, createdAt: now() });
          emit();
          return { reply: `Added ${title} for you, tomorrow at 9am.`, changed: ['add_task'] };
        }
        throw new Error('Unknown action');
      },
      setItem(gid, id, data) { shop.set(id, resolve(data)); emitShop(); return Promise.resolve(id); },
      updateItem(gid, id, patch) { shop.set(id, { ...shop.get(id), ...resolve(patch) }); emitShop(); return Promise.resolve(); },
      deleteItem(gid, id) { shop.delete(id); emitShop(); return Promise.resolve(); },
      watchComments(gid, kind, id, cb) { onThread = cb; threadKey = `${kind}/${id}`; emitThread(); return () => { onThread = null; }; },
      addComment(gid, kind, id, text) {
        const key = `${kind}/${id}`, list = comments.get(key) || [];
        list.push({ id: 'c' + (++seq), text, by: me, at: now() }); comments.set(key, list);
        const store = kind === 'shopping' ? shop : tasks, x = store.get(id);
        store.set(id, { ...x, commentCount: (x.commentCount || 0) + 1, lastComment: text.slice(0, 200), lastCommentBy: me, lastCommentAt: now(), seenBy: { ...(x.seenBy || {}), [me]: now() } });
        if (kind === 'shopping') emitShop(); else emit();
        emitThread(); return Promise.resolve();
      },
      markSeen(gid, kind, id) {
        const store = kind === 'shopping' ? shop : tasks, x = store.get(id); if (!x) return Promise.resolve();
        store.set(id, { ...x, seenBy: { ...(x.seenBy || {}), [me]: now() } });
        if (kind === 'shopping') emitShop(); else emit();
        return Promise.resolve();
      },
      newId() { return 'n' + (++seq); },
      setTask(gid, id, data) { tasks.set(id, resolve(data)); emit(); return Promise.resolve(id); },
      updateTask(gid, id, patch) { tasks.set(id, { ...tasks.get(id), ...resolve(patch) }); emit(); return Promise.resolve(); },
      deleteTask(gid, id) { tasks.delete(id); emit(); return Promise.resolve(); },
      createGroup() { return Promise.resolve('demo'); },
      createFeed(token) { profile = { ...profile, feedToken: token }; onProfile(profile); return Promise.resolve(); },
      createConnector(token) { profile = { ...profile, claudeToken: token }; onProfile(profile); return Promise.resolve(); },
      deleteConnector() { profile = { ...profile, claudeToken: null }; onProfile(profile); return Promise.resolve(); },
      deleteFeed() { profile = { ...profile, feedToken: null }; onProfile(profile); return Promise.resolve(); },
      joinGroup() { return Promise.resolve({ groupId: 'demo', name: group.name }); },
      leaveGroup() { return Promise.resolve(); },
      signOut() { location.href = location.pathname; }
    };
  }

  function firebaseBackend(user) {
    const db = firebase.firestore();
    const FV = firebase.firestore.FieldValue, TS = firebase.firestore.Timestamp;
    const uid = user.uid;
    const toFs = d => {
      const o = {};
      for (const [k, v] of Object.entries(d)) {
        if (v === 'NOW') o[k] = FV.serverTimestamp();
        else if (v === undefined) o[k] = FV.delete();
        else if (TIME_KEYS.includes(k) && typeof v === 'number') o[k] = TS.fromMillis(v);
        else o[k] = v;
      }
      return o;
    };
    const snapData = s => s.data({ serverTimestamps: 'estimate' });
    const tasksCol = gid => db.collection('groups').doc(gid).collection('tasks');
    return {
      uid, email: (user.email || '').toLowerCase(),
      watchProfile(cb) {
        return db.doc(`users/${uid}`).onSnapshot(s => cb(s.exists ? snapData(s) : {}), e => fail(e, 'load your settings'));
      },
      saveProfile(p) { return db.doc(`users/${uid}`).set(toFs({ ...p, updatedAt: 'NOW' }), { merge: true }); },
      watchGroup(gid, cb, onErr) {
        return db.doc(`groups/${gid}`).onSnapshot(s => cb(s.exists ? { id: s.id, ...snapData(s) } : null), onErr);
      },
      updateGroup(gid, patch) { return db.doc(`groups/${gid}`).update(toFs(patch)); },
      watchTasks(gid, onOpen, onDone, onErr) {
        const a = tasksCol(gid).where('status', 'in', ['open', 'snoozed']).onSnapshot(
          q => onOpen(q.docs.map(d => ({ id: d.id, ...snapData(d) }))), onErr);
        const b = tasksCol(gid).where('status', '==', 'done').orderBy('completedAt', 'desc').limit(40).onSnapshot(
          q => onDone(q.docs.map(d => ({ id: d.id, ...snapData(d) }))), onErr);
        return () => { a(); b(); };
      },
      newId(gid) { return tasksCol(gid).doc().id; },
      // Hours: groups/<gid>/hours/<entry>, from a date on.
      watchHours(gid, from, cb, onErr) {
        return db.collection(`groups/${gid}/hours`).where('date', '>=', from).onSnapshot(q => cb(q.docs.map(d => ({ id: d.id, ...snapData(d) }))), onErr);
      },
      newHoursId(gid) { return db.collection(`groups/${gid}/hours`).doc().id; },
      setHours(gid, id, data) { db.doc(`groups/${gid}/hours/${id}`).set(toFs(data)).catch(e => fail(e, 'save that')); return Promise.resolve(id); },
      updateHours(gid, id, patch) { db.doc(`groups/${gid}/hours/${id}`).update(toFs(patch)).catch(e => fail(e, 'save that')); return Promise.resolve(); },
      deleteHours(gid, id) { db.doc(`groups/${gid}/hours/${id}`).delete().catch(e => fail(e, 'delete that')); return Promise.resolve(); },
      // Shopping list: groups/<gid>/shopping/<item>, shared by the household.
      watchLinks(gid, cb) {
        return db.collection(`groups/${gid}/links`).onSnapshot(q => cb(q.docs.map(d => ({ id: d.id, ...snapData(d) }))), () => cb([]));
      },
      watchInbox(gid, cb) {
        return db.collection(`groups/${gid}/inbox`).where('status', '==', 'pending').onSnapshot(q => cb(q.docs.map(d => ({ id: d.id, ...snapData(d) }))), () => cb([]));
      },
      // Linking and suggestions run on the server (they touch two households).
      async call(name, d) {
        const r = await firebase.app().functions('us-central1').httpsCallable(name)({ groupId: S.gid, ...d });
        return r.data;
      },
      watchShopping(gid, cb, onErr) {
        return db.collection('groups').doc(gid).collection('shopping').onSnapshot(q => cb(q.docs.map(d => ({ id: d.id, ...snapData(d) }))), onErr);
      },
      newItemId(gid) { return db.collection('groups').doc(gid).collection('shopping').doc().id; },
      setItem(gid, id, data) { db.collection('groups').doc(gid).collection('shopping').doc(id).set(toFs(data)).catch(e => fail(e, 'save that')); return Promise.resolve(id); },
      updateItem(gid, id, patch) { db.collection('groups').doc(gid).collection('shopping').doc(id).update(toFs(patch)).catch(e => fail(e, 'save that')); return Promise.resolve(); },
      deleteItem(gid, id) { db.collection('groups').doc(gid).collection('shopping').doc(id).delete().catch(e => fail(e, 'delete that')); return Promise.resolve(); },
      // Writes go to the offline cache right away; we don't wait for the server so the app feels instant offline.
      setTask(gid, id, data) { tasksCol(gid).doc(id).set(toFs(data)).catch(e => fail(e, 'save that')); return Promise.resolve(id); },
      updateTask(gid, id, patch) { tasksCol(gid).doc(id).update(toFs(patch)).catch(e => fail(e, 'save that')); return Promise.resolve(); },
      deleteTask(gid, id) { tasksCol(gid).doc(id).delete().catch(e => fail(e, 'delete that')); return Promise.resolve(); },
      async createGroup(name, mine, inviteCode) {
        const ref = db.collection('groups').doc();
        const batch = db.batch();
        batch.set(ref, { name, createdBy: uid, createdAt: FV.serverTimestamp(), members: { [uid]: 'owner' }, names: { [uid]: mine }, inviteCode });
        batch.set(db.doc(`users/${uid}`), { groupIds: FV.arrayUnion(ref.id), updatedAt: FV.serverTimestamp() }, { merge: true });
        await batch.commit();
        return ref.id;
      },
      // Comments: groups/<gid>/<kind>/<id>/comments. Posting one also updates the summary on the item and
      // asks the server to notify the others (skipped if offline; the comment still syncs).
      watchComments(gid, kind, id, cb) {
        return db.collection(`groups/${gid}/${kind}/${id}/comments`).orderBy('at').limit(200)
          .onSnapshot(q => cb(q.docs.map(d => ({ id: d.id, ...snapData(d) }))), e => fail(e, 'load the comments'));
      },
      addComment(gid, kind, id, text) {
        const ref = db.collection(`groups/${gid}/${kind}/${id}/comments`).doc();
        const batch = db.batch();
        batch.set(ref, { text, by: uid, at: FV.serverTimestamp() });
        batch.update(db.doc(`groups/${gid}/${kind}/${id}`), {
          commentCount: FV.increment(1), lastComment: text.slice(0, 200), lastCommentBy: uid, lastCommentAt: FV.serverTimestamp(),
          [`seenBy.${uid}`]: Date.now()
        });
        const done = batch.commit();
        done.then(() => firebase.app().functions('us-central1').httpsCallable('notifyComment')({ groupId: gid, kind, itemId: id, commentId: ref.id }))
          .catch(e => console.warn('comment notify', e));
        done.catch(e => fail(e, 'send that'));
        return Promise.resolve(ref.id);
      },
      markSeen(gid, kind, id) {
        return db.doc(`groups/${gid}/${kind}/${id}`).update({ [`seenBy.${uid}`]: Date.now() }).catch(() => {});
      },
      async joinGroup(code, name) {
        const r = await firebase.app().functions('us-central1').httpsCallable('joinGroup')({ code, name });
        return r.data;
      },
      async leaveGroup(gid) {
        await db.doc(`groups/${gid}`).update({ [`members.${uid}`]: FV.delete(), [`names.${uid}`]: FV.delete() });
        await db.doc(`users/${uid}`).set({ groupIds: FV.arrayRemove(gid) }, { merge: true });
      },
      // A calendar feed: feeds/<token> tells the calendarFeed function whose tasks to publish.
      async createFeed(token, gid) {
        const batch = db.batch();
        batch.set(db.doc(`feeds/${token}`), { uid, groupId: gid, createdAt: FV.serverTimestamp() });
        batch.set(db.doc(`users/${uid}`), { feedToken: token }, { merge: true });
        await batch.commit();
      },
      // A Claude connector link: connectors/<token> tells the claudeConnector function who is asking.
      async createConnector(token, gid) {
        const batch = db.batch();
        batch.set(db.doc(`connectors/${token}`), { uid, groupId: gid, createdAt: FV.serverTimestamp() });
        batch.set(db.doc(`users/${uid}`), { claudeToken: token }, { merge: true });
        await batch.commit();
      },
      async deleteConnector(token) {
        if (token) await db.doc(`connectors/${token}`).delete().catch(() => {});
        await db.doc(`users/${uid}`).set({ claudeToken: null }, { merge: true });
      },
      async deleteFeed(token) {
        if (token) await db.doc(`feeds/${token}`).delete().catch(() => {});
        await db.doc(`users/${uid}`).set({ feedToken: null }, { merge: true });
      },
      forgetGroup(gid) { return db.doc(`users/${uid}`).set({ groupIds: FV.arrayRemove(gid) }, { merge: true }); },
      saveToken(token, platform) {
        return db.doc(`users/${uid}`).update(new firebase.firestore.FieldPath('tokens', token), { platform, updatedAt: FV.serverTimestamp() });
      },
      dropToken(token) {
        return db.doc(`users/${uid}`).update(new firebase.firestore.FieldPath('tokens', token), FV.delete());
      },
      signOut() { return firebase.auth().signOut().then(() => location.reload()); }
    };
  }

  // =====================================================================
  // Start-up and sign-in
  // =====================================================================
  function boot() {
    if ('serviceWorker' in navigator && !PREVIEW && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
    const join = /join=([A-Za-z0-9]+)/.exec(location.hash);
    if (join) { try { localStorage.setItem('sp_join', join[1].toUpperCase()); } catch (e) {} history.replaceState(null, '', location.pathname + location.search); }
    const imp = /import=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (imp) { S.pendingImport = imp[1]; history.replaceState(null, '', location.pathname + location.search); }
    addEventListener('online', netState); addEventListener('offline', netState); netState();
    if (PREVIEW) { B = previewBackend(); return signedIn({ uid: B.uid, email: B.email, displayName: 'Avi' }); }
    if (!C.configured) return renderNotConfigured();
    if (!window.firebase) return renderWelcome('Couldn’t load sign-in. Check your connection and reopen the app.');
    firebase.initializeApp(C.firebase);
    firebase.firestore().enablePersistence({ synchronizeTabs: true }).catch(() => {});
    const auth = firebase.auth();
    // Stay signed in on this device until you sign out (Firebase's default, set explicitly).
    auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
    if (auth.isSignInWithEmailLink(location.href)) finishEmailLink();
    auth.getRedirectResult().catch(e => renderWelcome(signInError(e)));
    auth.onAuthStateChanged(u => { if (u) signedIn(u); else renderWelcome(); });
  }

  function netState() { $('#offline').hidden = navigator.onLine !== false || PREVIEW; }

  const onList = email => !Array.isArray(C.allowlist) || C.allowlist.map(e => e.toLowerCase()).includes(String(email || '').toLowerCase());

  function signInError(e) {
    const code = e?.code || '';
    if (/popup-closed|cancelled-popup/.test(code)) return '';
    if (/network/.test(code)) return 'You look offline. Connect and try again.';
    if (/invalid-action-code|expired-action-code/.test(code)) return 'That sign-in link has expired or was already used. Send yourself a new one.';
    return 'Sign-in didn’t work. Try again.';
  }

  async function signInGoogle() {
    const auth = firebase.auth(), provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      if (isIOS && standalone) await auth.signInWithRedirect(provider);
      else await auth.signInWithPopup(provider);
    } catch (e) {
      if (/popup-blocked|operation-not-supported/.test(e.code || '')) return auth.signInWithRedirect(provider);
      const m = signInError(e); if (m) renderWelcome(m);
    }
  }

  async function sendEmailLink(email) {
    email = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return renderWelcome('Enter your email address.');
    if (!onList(email)) return renderWelcome('That email isn’t on the list for Shared Plate yet.');
    try {
      await firebase.auth().sendSignInLinkToEmail(email, { url: location.origin + '/', handleCodeInApp: true });
      try { localStorage.setItem('sp_email', email); } catch (e) {}
      renderWelcome(null, email);
    } catch (e) { renderWelcome(signInError(e)); }
  }

  async function finishEmailLink() {
    let email = ''; try { email = localStorage.getItem('sp_email') || ''; } catch (e) {}
    if (!email) email = prompt('Confirm the email address you used for the sign-in link') || '';
    try {
      await firebase.auth().signInWithEmailLink(email, location.href);
      try { localStorage.removeItem('sp_email'); } catch (e) {}
    } catch (e) { renderWelcome(signInError(e)); }
    history.replaceState(null, '', location.pathname);
  }

  async function signedIn(user) {
    if (!PREVIEW && !onList(user.email)) {
      app.innerHTML = `<section class="welcome">${plateArt()}<h1>Not on the list yet</h1>
        <p>${esc(user.email)} can’t use Shared Plate yet. Ask the person who set it up to add you.</p>
        <button class="btn quiet" data-act="signout">Sign out</button></section>`;
      return;
    }
    if (!PREVIEW) B = firebaseBackend(user);
    S.uid = B.uid; S.email = B.email;
    let first = true;
    S.unsub.push(B.watchProfile(p => {
      S.profile = p || {};
      if (first) {
        first = false;
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const patch = { email: S.email, tz };
        if (!S.profile.displayName && user.displayName) patch.displayName = user.displayName;
        if (!S.profile.quiet) patch.quiet = { enabled: true, start: '22:00', end: '07:00' };
        if (!PREVIEW) B.saveProfile(patch).catch(() => {});
        afterProfile();
      } else if (S.view === 'settings-open') { /* settings sheet re-renders itself */ }
    }));
  }

  async function afterProfile() {
    let code = ''; try { code = localStorage.getItem('sp_join') || ''; } catch (e) {}
    if (code) {
      try { localStorage.removeItem('sp_join'); } catch (e) {}
      return renderSetup(code);
    }
    pickGroup();
  }

  function pickGroup() {
    const ids = S.profile.groupIds || [];
    if (!ids.length) return renderSetup();
    let saved = ''; try { saved = localStorage.getItem('sp_group') || ''; } catch (e) {}
    startGroup(ids.includes(saved) ? saved : ids[0]);
  }

  function startGroup(gid) {
    S.unsub.splice(1).forEach(u => u && u());
    S.gid = gid; S.loaded = false; S.chat = null;
    try { localStorage.setItem('sp_group', gid); } catch (e) {}
    const lost = e => {
      if (/permission/.test(e?.code || '')) {
        // Removed from this household (or it was deleted).
        B.forgetGroup?.(gid).catch(() => {});
        S.group = null; toast('You’re no longer in that household.'); renderSetup();
      } else fail(e, 'load the household');
    };
    S.unsub.push(B.watchGroup(gid, g => {
      if (!g) return lost({ code: 'permission-denied' });
      S.group = g; applyColors(); render();
    }, lost));
    S.unsub.push(B.watchTasks(gid, list => { S.open = list; S.loaded = true; render(); openDeepLink();
      if (S.pendingImport) { const c = S.pendingImport; S.pendingImport = null; openImport(c); } }, list => { S.done = list; if (S.view === 'done' || S.view === 'calendar') render(); }, lost));
    S.shop = []; S.links = []; S.inbox = []; S.linked = null; S.hours = [];
    S.unsub.push(B.watchHours(gid, `${new Date().getFullYear() - 1}-01-01`, list => { S.hours = list; if (S.view === 'hours') renderHours(); else if (S.view === 'home') render(); }, () => {}));
    S.unsub.push(B.watchLinks(gid, l => {
      S.links = l; S.linked = null;
      if (S.view === 'calendar') renderCalendar();
      const box = document.querySelector('#links-box'); if (box) box.innerHTML = linksHtml();
    }));
    S.unsub.push(B.watchInbox(gid, list => { S.inbox = list.sort((a, b) => (L.toMs(a.createdAt) || 0) - (L.toMs(b.createdAt) || 0)); if (S.view === 'home') render(); if (/inbox/.test(location.hash)) openDeepLink(); }));
    S.unsub.push(B.watchShopping(gid, items => { S.shop = items; if (S.view === 'shopping') renderShopping(); else if (S.view === 'home') render(); if (/shop=/.test(location.hash)) openDeepLink(); }, () => {}));
    refreshPushToken();
  }

  // =====================================================================
  // Screens
  // =====================================================================
  function plateArt() {
    return `<svg class="plate-art" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="var(--surface)"/><circle cx="60" cy="60" r="38" fill="var(--bg)"/>
      <circle cx="60" cy="60" r="47" fill="none" stroke="var(--mine)" stroke-width="12" stroke-dasharray="92 203.3" transform="rotate(-90 60 60)" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="47" fill="none" stroke="var(--theirs)" stroke-width="12" stroke-dasharray="80 215.3" stroke-dashoffset="-100" transform="rotate(-90 60 60)" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="47" fill="none" stroke="var(--shared)" stroke-width="12" stroke-dasharray="96 199.3" stroke-dashoffset="-188" transform="rotate(-90 60 60)" stroke-linecap="round"/>
    </svg>`;
  }

  function renderNotConfigured() {
    app.innerHTML = `<section class="welcome">${plateArt()}<h1>Shared Plate</h1>
      <p>The Firebase settings in config.js aren’t filled in yet, so sign-in is off.</p>
      <a class="btn" href="/?preview">Open the preview</a></section>`;
  }

  function renderWelcome(err, sentTo) {
    if (sentTo) {
      app.innerHTML = `<section class="welcome">${plateArt()}<h1>Check your email</h1>
        <p>We sent a sign-in link to ${esc(sentTo)}. Open it on this phone.</p>
        ${isIOS && standalone ? `<p class="small">On iPhone the link opens in Safari. If you end up signed in there instead of here, come back and use “Continue with Google”.</p>` : ''}
        <button class="link" data-act="welcome">Use a different email</button></section>`;
      return;
    }
    app.innerHTML = `<section class="welcome">${plateArt()}
      <h1>What’s on<br>your plate?</h1>
      <p>One list for the household. Every task has one owner, so nothing gets done twice or not at all.</p>
      <div class="stack">
        <button class="btn block" data-act="google">Continue with Google</button>
        <div class="or">or get a sign-in link by email</div>
        <form class="stack" id="email-form">
          <label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" inputmode="email" required></label>
          <button class="btn quiet block" type="submit">Email me a link</button>
        </form>
        ${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
      </div></section>`;
    $('#email-form').onsubmit = e => { e.preventDefault(); sendEmailLink(e.target.email.value); };
  }

  function renderSetup(code, err) {
    S.view = 'setup';
    app.innerHTML = `<section class="welcome">${plateArt()}
      <h1>${code ? 'Join the household' : 'Set the table'}</h1>
      <p>${code ? 'You’ve been invited to share a plate.' : 'Start a household and invite your partner, or join one with a code.'}</p>
      <form class="stack" id="setup-form">
        <label class="field"><span>Your name, as the others will see it</span><input type="text" name="me" maxlength="60" required value="${esc(myName())}"></label>
        ${code ? '' : `<label class="field"><span>Household name</span><input type="text" name="name" maxlength="60" placeholder="Our home"></label>
        <button class="btn block" type="submit" name="act" value="create">Start a household</button>
        <div class="or">or join with an invite code</div>`}
        <label class="field"><span>Invite code</span><input type="text" name="code" maxlength="12" autocapitalize="characters" autocomplete="off" value="${esc(code || '')}" placeholder="8 letters and numbers"></label>
        <button class="btn ${code ? '' : 'quiet'} block" type="submit" name="act" value="join">Join</button>
        ${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
      </form>
      ${S.profile.groupIds?.length ? '<button class="link" data-act="home">Back to my household</button>' : ''}
      <button class="link" data-act="signout">Sign out</button></section>`;
    $('#setup-form').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, act = e.submitter?.value || 'join', mine = f.me.value.trim() || 'Me';
      [...f.querySelectorAll('button')].forEach(b => { b.disabled = true; });
      try {
        if (act === 'create') {
          const gid = await B.createGroup((f.name.value.trim() || 'Our home').slice(0, 60), mine, makeCode());
          B.saveProfile({ displayName: mine }).catch(() => {});
          startGroup(gid);
          setTimeout(() => openSettings('invite'), 400);
        } else {
          const c = f.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (c.length !== 8) throw { friendly: 'Invite codes are 8 letters and numbers.' };
          const r = await B.joinGroup(c, mine);
          B.saveProfile({ displayName: mine }).catch(() => {});
          toast(`You joined ${r.name || 'the household'}.`);
          startGroup(r.groupId);
        }
      } catch (er) {
        renderSetup(f.code?.value, er.friendly || er.message || 'That didn’t work. Try again.');
      }
    };
  }

  function makeCode() {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = new Uint32Array(8);
    crypto.getRandomValues(b);
    return [...b].map(n => A[n % A.length]).join('');
  }

  // ---------- Dashboard ----------
  function render() {
    if (!S.group) return;
    if (S.view === 'done') return renderDone();
    if (S.view === 'shopping') return renderShopping();
    if (S.view === 'calendar') return renderCalendar();
    if (S.view === 'hours') return renderHours();
    if (S.view === 'assistant') { if (!app.querySelector('.assistant-view')) renderAssistant(); return; }
    S.view = 'home';
    const t = now();
    const cats = L.categories(S.open.filter(x => L.effectiveStatus(x, t) === 'open'));
    if (S.cat === undefined) S.cat = savedFilter();
    if (S.cat && !cats.some(c => c.toLowerCase() === S.cat.toLowerCase())) S.cat = '';
    const shown = S.cat ? S.open.filter(x => String(x.category || '').trim().toLowerCase() === S.cat.toLowerCase()) : S.open;
    const l = L.lanes(shown, S.uid, t);
    const counts = { mine: l.mine.length, theirs: l.theirs.length, shared: l.shared.length };
    const others1 = others().length === 1 ? (S.group.names?.[others()[0]] || 'Them') : 'Theirs';
    const date = new Date(t).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    l.today = l.today.filter(x => dailyShowing(x, t));
    const todayN = l.today.length;
    const snoozedIn = k => l.snoozed.filter(x => L.laneOf(x, S.uid) === k);
    const asking = app.querySelector('#ask-line input'), askText = asking ? asking.value : '', askFocus = asking && document.activeElement === asking;
    app.innerHTML = `
      <header class="top">
        <h1>${esc(S.group.name || 'Shared Plate')}</h1>
        <div style="display:flex;gap:8px;align-items:center">
          ${PREVIEW ? '<span class="preview-flag">Preview</span>' : ''}
          <button class="icon-btn shop-btn" data-act="shopping" aria-label="Shopping list${shopCount() ? `, ${shopCount()} to get` : ''}">${ICON.cart}${shopCount() ? `<span class="badge">${shopCount() > 99 ? '99+' : shopCount()}</span>` : ''}${shopUnread() ? '<span class="new-dot" aria-label="new comments"></span>' : ''}</button>
          <button class="icon-btn hrs-btn${myRunning() ? ' running' : ''}" data-act="hours" aria-label="Hours${myRunning() ? ', timer running' : ''}">${ICON.clock}</button>
          <button class="icon-btn" data-act="calendar" aria-label="Calendar">${ICON.cal}</button>
          <button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button>
        </div>
      </header>
      <section class="hello">
        ${plate(counts, todayN)}
        <div>
          <h2>${!S.loaded ? 'Loading…' : todayN ? `${todayN} ${todayN === 1 ? 'thing' : 'things'} today` : 'Nothing due today'}</h2>
          <p>${esc(date)}</p>
          ${hebOn() ? `<p class="heb-line"><span class="heb" lang="he" dir="rtl">${esc(Hb.format(t, true))}</span>${holidayHtml(t)}</p>` : ''}
          <div class="legend">
            <span><i class="dot mine"></i>Mine <b>${counts.mine}</b></span>
            <span><i class="dot theirs"></i>${esc(others1)} <b>${counts.theirs}</b></span>
            <span><i class="dot shared"></i>Shared <b>${counts.shared}</b></span>
          </div>
        </div>
      </section>
      ${(S.inbox || []).length ? `<button class="inbox-banner" data-act="inbox">${ICON.inbox}<span><b>${S.inbox.length} ${S.inbox.length === 1 ? 'suggestion' : 'suggestions'}</b> from ${esc([...new Set(S.inbox.map(x => (S.links.find(l => l.id === x.fromGroup) || {}).name || 'family'))].join(', '))}</span><span class="go">Review</span></button>` : ''}
      <form class="ask-line" id="ask-line" autocomplete="off">
        <span class="spark" aria-hidden="true">${ICON.spark}</span>
        <input name="text" maxlength="2000" placeholder="Ask the assistant to add something…" aria-label="Ask the assistant to add something" enterkeyhint="send">
        <button class="send" type="submit" aria-label="Send to the assistant">${ICON.send}</button>
      </form>
      ${cats.length ? `<nav class="cats" aria-label="Categories">${['', ...cats].map(c => `<button class="cat-chip" data-act="cat" data-cat="${esc(c)}" aria-pressed="${(S.cat || '').toLowerCase() === c.toLowerCase()}">${esc(c || 'All')}</button>`).join('')}</nav>` : ''}
      <div class="lanes">
        ${lane('mine', 'Mine', l.mine, t, 'Nothing on your plate. Nice.', snoozedIn('mine'))}
        ${lane('theirs', theirsTitle(), l.theirs, t, others().length ? 'Nothing on their plate right now.' : 'Invite someone from Settings to share the plate.', snoozedIn('theirs'))}
        ${lane('shared', 'Shared', l.shared, t, 'No shared tasks waiting. Add one for whoever gets to it first.', snoozedIn('shared'))}
      </div>
      <div class="more-row"><button class="btn line" data-act="show-done">Completed</button></div>
      <button class="fab" data-act="add" aria-label="Add a task">${ICON.plus}<span>Add</span></button>`;
    bindSwipes(); bindReorder();
    const ask = app.querySelector('#ask-line');
    ask.text.value = askText; if (askFocus) ask.text.focus();
    ask.onsubmit = e => { e.preventDefault(); const v = ask.text.value.trim(); if (!v) return ask.text.focus(); ask.text.value = ''; openAssistant(v); };
    app.querySelectorAll('details.drawer').forEach(d => d.addEventListener('toggle', () => {
      const set = S.openDrawers || (S.openDrawers = new Set());
      if (d.open) set.add(d.dataset.drawer); else set.delete(d.dataset.drawer);
    }));
  }

  function plate(counts, todayN) {
    const total = counts.mine + counts.theirs + counts.shared;
    const r = 44, Cf = 2 * Math.PI * r, gap = total > 1 ? 7 : 0;
    let off = 0, arcs = '';
    if (!total) arcs = `<circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--line)" stroke-width="14"/>`;
    for (const k of ['mine', 'theirs', 'shared']) {
      if (!counts[k]) continue;
      const len = Math.max(2, Cf * counts[k] / total - gap);
      arcs += `<circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--${k})" stroke-width="14" stroke-linecap="butt"
        stroke-dasharray="${len.toFixed(1)} ${(Cf - len).toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 56 56)"/>`;
      off += Cf * counts[k] / total;
    }
    return `<svg class="plate" viewBox="0 0 112 112" role="img" aria-label="${counts.mine} mine, ${counts.theirs} theirs, ${counts.shared} shared">
      <circle class="rim" cx="56" cy="56" r="55"/>${arcs}<circle class="well" cx="56" cy="56" r="34"/>
      <text x="56" y="67" text-anchor="middle" font-size="32" font-weight="700">${total}</text></svg>`;
  }

  function lane(k, title, all, t, empty, snoozed) {
    const daily = all.filter(isDaily);
    const waiting = all.filter(x => isWeekly(x) && !dailyShowing(x, t)); // weekly tasks not due within a day: only on the calendar
    const far = all.filter(x => recurLead(x) == null && farOut(x, t));
    const shown = all.filter(x => (recurLead(x) != null ? dailyShowing(x, t) : !farOut(x, t)));
    const late = shown.filter(x => L.isOverdue(x, t)).sort((a, b) => L.toMs(a.dueAt) - L.toMs(b.dueAt));
    const list = shown.filter(x => !L.isOverdue(x, t));
    const open = S.openDrawers || (S.openDrawers = new Set());
    const drawer = (id, label, items, snz) => items.length ? `<details class="drawer" data-drawer="${k}-${id}" ${open.has(`${k}-${id}`) ? 'open' : ''}>
        <summary>${label} <span class="n">${items.length}</span></summary>
        <ul class="list">${items.map(x => row(x, t, k, snz)).join('')}</ul></details>` : '';
    return `<section class="lane ${k}" aria-label="${esc(title)}">
      <div class="lane-head"><h3>${esc(title)}</h3><span class="count">${shown.length}</span></div>
      ${late.length ? `<h4 class="cat-head late">Overdue</h4><ul class="list overdue">${late.map(x => row(x, t, k, false)).join('')}</ul>${list.length && !L.byCategory(list).some(g => g.name) ? '<h4 class="cat-head">Coming up</h4>' : ''}` : ''}
      ${!list.length ? late.length ? '' : `<div class="empty">${esc(S.cat ? `Nothing in ${S.cat} here.` : daily.length || waiting.length || far.length || snoozed.length ? 'Nothing due right now.' : empty)}</div>`
        : (() => {
          const groups = L.byCategory(list);
          const named = groups.some(g => g.name) && !S.cat;
          return groups.map(g => `${named ? `<h4 class="cat-head">${esc(g.name || 'Other')}</h4>` : ''}<ul class="list" data-sortable="${esc(k + '/' + g.name)}">${g.items.map(x => row(x, t, k, false, true)).join('')}</ul>`).join('');
        })()}
      ${drawer('daily', 'Daily list', daily, false)}
      ${drawer('far', 'More than 2 weeks out', far, false)}
      ${drawer('snoozed', 'Snoozed', snoozed, true)}
    </section>`;
  }

  function row(x, t, k, snoozed, sortable) {
    const meta = [];
    if (snoozed) meta.push(`Back ${esc(L.fmtWhen(x.showAgainOn, t))}`);
    else if (x.dueAt) meta.push(`<span class="${L.isOverdue(x, t) ? 'late' : ''}">${L.isOverdue(x, t) ? 'Overdue, ' : ''}${esc(L.fmtWhen(x.dueAt, t))}</span>`);
    if (L.repeatLabel(x.repeat)) meta.push(esc(L.repeatText(x) + (x.repeatUntil ? ' ' + L.untilLabel(x.repeatUntil, t) : '')));
    if (x.countOf) meta.push(`<span class="count-of">${x.countN || 1} of ${x.countOf}</span>`);
    if (x.owner === 'shared' && x.claimedBy) meta.push(`<span class="tag">${x.claimedBy === S.uid ? 'Shared, you took it' : `Shared, ${esc(nameOf(x.claimedBy))} took it`}</span>`);
    else if (k === 'theirs' && others().length > 1) meta.push(`<span class="tag">${esc(nameOf(L.responsible(x)))}</span>`);
    if (x.notes) meta.push('Note');
    if (x.commentCount) meta.push(`<span class="${unread(x) ? 'new-comment' : ''}">${unread(x) ? 'New comment' : `${x.commentCount} comment${x.commentCount === 1 ? '' : 's'}`}</span>`);
    if (x.category && (snoozed || S.view === 'calendar')) meta.push(`<span class="tag">${esc(x.category)}</span>`);
    const unclaimed = x.owner === 'shared' && !x.claimedBy && !snoozed;
    const nudge = unclaimed && L.needsNudge(x, t, C.nudgeAfterHours || 24);
    return `<li class="row-wrap lane ${k}${isDaily(x) ? ' compact' : ''}" data-id="${esc(x.id)}"><div class="swipe-hint" aria-hidden="true">Done</div>
      <div class="task" data-id="${esc(x.id)}">
        <button class="check" data-act="done" data-id="${esc(x.id)}" aria-label="Mark done: ${esc(x.title)}"><span></span></button>
        <button class="body" data-act="edit" data-id="${esc(x.id)}">
          <div class="title">${prio(x)}${esc(x.title)}</div>${meta.length ? `<div class="meta">${meta.map(m => `<span>${m}</span>`).join('')}</div>` : ''}
        </button>
        ${unclaimed ? `<button class="take" data-act="take" data-id="${esc(x.id)}">Take it</button>` : '<span></span>'}
        ${sortable ? `<button class="grip" type="button" aria-label="Drag to reorder: ${esc(x.title)}" data-id="${esc(x.id)}">${ICON.grip}</button>` : '<span></span>'}
        ${nudge ? `<div class="nudge">Waiting since ${esc(L.fmtWhen(x.createdAt, t, false))}. Could one of you take it?</div>` : ''}
      </div></li>`;
  }

  // ---------- Assistant ----------
  // A chat with Claude, who puts things on the plate for you (the `assistant` function, with the Claude connector's
  // tools). The conversation is kept on this phone only; what Claude adds shows up on the plate for everyone.
  const CHAT_KEY = 'sp_chat';
  const ASK_EXAMPLES = ['Remind me to call the plumber tomorrow at 10', 'Add milk and eggs to groceries', 'Dentist for the kids next Tuesday at 4, shared', 'What’s on my plate this week?'];
  function chatLog() {
    if (!S.chat) { try { S.chat = JSON.parse(localStorage.getItem(CHAT_KEY + ':' + S.gid) || '[]'); } catch (e) { S.chat = []; } }
    return S.chat;
  }
  function saveChat() { try { localStorage.setItem(CHAT_KEY + ':' + S.gid, JSON.stringify(S.chat.slice(-40))); } catch (e) {} }
  function openAssistant(text) {
    openView('assistant', renderAssistant);
    if (text) askClaude(text);
  }
  function renderAssistant() {
    S.view = 'assistant';
    app.innerHTML = `<div class="assistant-view">
      <header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${ICON.back}</button><h1>Assistant</h1>
        <button class="btn quiet small" data-act="chat-clear" type="button">Clear</button></header>
      <ol class="msgs chat" id="chat" aria-live="polite"></ol>
      <form class="say ask-say" id="ask-say" autocomplete="off">
        <textarea name="text" rows="1" maxlength="2000" placeholder="Message the assistant" aria-label="Message the assistant"></textarea>
        <button class="btn" type="submit" aria-label="Send">${ICON.send}</button>
      </form></div>`;
    drawChat();
    const form = app.querySelector('#ask-say');
    const send = () => { const v = form.text.value.trim(); if (!v || S.asking) return; form.text.value = ''; form.text.style.height = ''; askClaude(v); };
    form.onsubmit = e => { e.preventDefault(); send(); };
    form.text.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    form.text.addEventListener('input', () => { form.text.style.height = 'auto'; form.text.style.height = Math.min(140, form.text.scrollHeight) + 'px'; });
    if (!chatLog().length && !S.asking) form.text.focus();
  }
  function drawChat() {
    const box = app.querySelector('#chat'); if (!box) return;
    const log = chatLog();
    box.innerHTML = (log.length ? log.map(m => `<li class="msg${m.role === 'user' ? ' mine' : ''}${m.error ? ' error' : ''}"><div class="bubble">${esc(m.text)}</div>${m.changed ? '<div class="when">Updated the plate</div>' : ''}</li>`).join('')
      : `<li class="chat-intro"><p>Tell the assistant what needs doing and it goes on the plate. It knows who’s in the household and today’s date.</p>
        <div class="quick">${ASK_EXAMPLES.map(q => `<button type="button" class="cat-chip small" data-act="chat-example" data-text="${esc(q)}">${esc(q)}</button>`).join('')}</div></li>`)
      + (S.asking ? '<li class="msg typing"><div class="bubble" aria-label="The assistant is working"><i></i><i></i><i></i></div></li>' : '');
    box.lastElementChild && box.lastElementChild.scrollIntoView({ block: 'end' });
    const btn = app.querySelector('#ask-say .btn'); if (btn) btn.disabled = !!S.asking;
  }
  async function askClaude(text) {
    const log = chatLog();
    const history = log.filter(m => !m.error).slice(-16).map(m => ({ role: m.role, text: m.text }));
    log.push({ role: 'user', text }); saveChat();
    S.asking = true; drawChat();
    try {
      const r = await B.call('assistant', { text, history });
      if (r && r.notSetUp) log.push({ role: 'assistant', error: true, text: 'The assistant isn’t set up yet: it needs a free Gemini API key added (see the README, “Assistant”).' });
      else log.push({ role: 'assistant', text: (r && r.reply) || 'Done.', changed: !!(r && r.changed && r.changed.length) });
    } catch (e) {
      log.push({ role: 'assistant', error: true, text: (e && e.message && !/internal/i.test(e.message)) ? e.message : 'The assistant didn’t answer. Check your connection and try again.' });
    }
    S.asking = false; saveChat();
    if (S.view === 'assistant') drawChat();
    else toast(log[log.length - 1].text.slice(0, 120), 'Open', () => openAssistant());
  }

  function renderDone() {
    S.view = 'done';
    const t = now();
    app.innerHTML = `<header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${ICON.back}</button><h1>Completed</h1><span style="width:48px"></span></header>
      <p class="muted">The last ${S.done.length || 'few'} things you finished. Tap Undo to put one back.</p>
      ${S.done.length ? `<ul class="list done-list">${S.done.map(x => `<li class="row-wrap lane ${L.laneOf(x, S.uid)}"><div class="task">
        <button class="body" data-act="edit" data-id="${esc(x.id)}"><div class="title">${esc(x.title)}</div>
        <div class="meta"><span>${esc(nameOf(x.completedBy))} finished it ${esc(L.fmtWhen(x.completedAt, t))}</span></div></button>
        <button class="btn quiet" style="min-height:44px" data-act="undo" data-id="${esc(x.id)}">Undo</button></div></li>`).join('')}</ul>`
        : '<div class="empty">Nothing finished yet. Swipe a task to the right, or tap its circle, to mark it done.</div>'}`;
  }

  // ---------- Calendar ----------
  // A month of tasks with due dates, colored by who is responsible. Repeating tasks show their upcoming dates too.
  function monthStart(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(1); return d.getTime(); }
  function addMonthsTo(ms, n) { const d = new Date(ms); d.setMonth(d.getMonth() + n); return d.getTime(); }
  const dayKey = ms => dateStr(ms);

  function calendarItems(from, to) {
    const out = [];
    const push = (x, at, extra) => { if (at >= from && at < to) out.push({ x, at, who: L.responsible(x) || 'shared', ...extra }); };
    for (const x of S.open) {
      const due = L.toMs(x.dueAt);
      if (due == null) continue;
      push(x, due, { snoozed: L.effectiveStatus(x, now()) === 'snoozed' });
      // Upcoming copies of repeating tasks show as rings (not for daily ones, which would fill every day).
      if (L.normRepeat(x.repeat) && !isDaily(x)) {
        let next = due, cur = { ...x, dueAt: due };
        for (let i = 0; i < 62; i++) {
          next = L.nextFor(cur, next);
          if (!next || next >= to) break;
          cur = { ...cur, ...L.carryRepeat(cur), dueAt: next };
          push(x, next, { repeat: true, who: x.owner === 'shared' ? 'shared' : x.owner });
        }
      }
    }
    for (const x of S.done) { const due = L.toMs(x.dueAt); if (due != null) push(x, due, { done: true }); }
    // What linked families share with us (loaded from the server when the calendar opens).
    for (const fam of (S.linked && S.linked.families) || []) {
      for (const it of fam.items) if (it.at >= from && it.at < to) out.push({ x: { id: 'fam-' + it.id, title: it.title }, at: it.at, who: 'family', linked: fam.name, person: it.who, repeat: it.repeat });
    }
    return out.sort((a, b) => a.at - b.at);
  }

  const whoName = k => k === 'shared' ? 'Shared' : k === 'family' ? 'Family' : k === S.uid ? 'You' : nameOf(k);
  // One task in a day's list (the agenda under the month, and each day of the week view).
  function agendaItem(it, t) {
    const at = new Date(it.at), timed = at.getHours() || at.getMinutes();
    if (it.linked) return `<li class="row-wrap"><div class="task cal-task linked" style="--k:${personColor('family')}">
      <span class="bar"></span>
      <div class="body"><div class="title">${esc(it.x.title)}</div>
        <div class="meta"><span>${esc(it.linked)}${it.person && it.person !== 'Shared' ? `, ${esc(it.person)}` : ''}</span>${timed ? `<span>${esc(L.fmtTime(it.at))}</span>` : ''}</div></div></div></li>`;
    return `<li class="row-wrap"><div class="task cal-task" style="--k:${personColor(it.who)}">
      <span class="bar"></span>
      <button class="body" data-act="edit" data-id="${esc(it.x.id)}">
        <div class="title"${it.done ? ' style="text-decoration:line-through"' : ''}>${prio(it.x)}${esc(it.x.title)}</div>
        <div class="meta"><span>${esc(whoName(it.who))}</span>${timed ? `<span>${esc(L.fmtTime(it.at))}</span>` : ''}${it.repeat ? `<span>${esc(L.repeatText(it.x))}</span>` : ''}${it.snoozed ? '<span>Snoozed</span>' : ''}${it.done ? '<span>Done</span>' : ''}${!it.done && !it.repeat && L.isOverdue(it.x, t) ? '<span class="late">Overdue</span>' : ''}</div>
      </button></div></li>`;
  }
  const modeSwitch = () => `<div class="seg cal-mode" role="group" aria-label="Calendar view">
      <button type="button" data-act="cal-mode" data-mode="week" aria-pressed="${S.calMode === 'week'}">Week</button>
      <button type="button" data-act="cal-mode" data-mode="month" aria-pressed="${S.calMode === 'month'}">Month</button></div>`;
  const weekStartOf = ms => { const d = new Date(L.startOfDay(ms)); d.setDate(d.getDate() - d.getDay()); return d.getTime(); };

  // The week view (the default on phones): seven days as a list, so task titles fit.
  function renderWeek() {
    const t = now();
    if (!S.calDay) S.calDay = L.startOfDay(t);
    const ws = weekStartOf(S.calDay);
    const we = new Date(ws); we.setDate(we.getDate() + 7);
    const items = calendarItems(ws, we.getTime());
    const byDay = {};
    for (const it of items) (byDay[dayKey(it.at)] = byDay[dayKey(it.at)] || []).push(it);
    const heb = hebOn(), showParsha = parshaOn(), showDaf = dafOn(), todayKey = dayKey(t);
    const last = new Date(we); last.setDate(last.getDate() - 1);
    const sameMonth = new Date(ws).getMonth() === last.getMonth();
    const range = `${new Date(ws).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString(undefined, sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`;
    let days = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(ws); d.setDate(d.getDate() + i);
      const ms = d.getTime(), k = dayKey(ms), list = byDay[k] || [];
      const hs = heb ? Hb.holidays(ms) : [];
      const extras = [
        heb ? `<span class="heb" lang="he" dir="rtl">${esc(Hb.format(ms))}</span>` : '',
        hs.map(h => `<span class="hol ${h.kind}">${esc(h.name)}</span>`).join(''),
        showParsha && d.getDay() === 6 && Hb.parsha(ms) ? `<span class="wk-learn"><b>${esc(Hb.parsha(ms))}</b></span>` : '',
        showDaf ? `<span class="wk-learn">${esc(Hb.dafYomi(ms).masechta)} ${Hb.dafYomi(ms).daf}</span>` : ''
      ].join('');
      days += `<section class="wk-day${k === todayKey ? ' is-today' : ''}" data-day="${ms}">
        <div class="wk-head">
          <div class="wk-date"><span class="wk-dow">${d.toLocaleDateString(undefined, { weekday: 'short' })}</span><span class="wk-num">${d.getDate()}</span></div>
          <div class="wk-extras">${extras}</div>
          <button class="wk-add" data-act="add-on" data-day="${ms}" aria-label="Add a task on ${esc(d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}">${ICON.plus}</button>
        </div>
        ${list.length ? `<ul class="list">${list.map(it => agendaItem(it, t)).join('')}</ul>` : ''}
      </section>`;
    }
    const legendKeys = [S.uid, ...others(), 'shared', ...((S.linked && S.linked.families || []).length ? ['family'] : [])];
    const hebRange = heb ? (() => { const a = Hb.hebrewMonthName(ws), z = Hb.hebrewMonthName(last.getTime()); return (a === z ? a : `${a} – ${z}`) + ' ' + Hb.gematria(Hb.parts(last.getTime()).year); })() : '';
    app.innerHTML = `<header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${ICON.back}</button><h1>Calendar</h1>
        <button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button></header>
      ${modeSwitch()}
      <div class="cal-nav">
        <button class="icon-btn" data-act="cal-prev" aria-label="Previous week">${ICON.back}</button>
        <div class="cal-title"><h2>${esc(range)}</h2>${heb ? `<span class="heb" lang="he" dir="rtl">${esc(hebRange)}</span>` : ''}</div>
        <button class="icon-btn" data-act="cal-next" aria-label="Next week">${ICON.next}</button>
      </div>
      <div class="legend cal-legend">${legendKeys.map(k => `<span><i class="dot" style="background:${personColor(k)}"></i>${esc(whoName(k))}</span>`).join('')}
        ${weekStartOf(t) !== ws ? '<button class="link" data-act="cal-today">This week</button>' : ''}</div>
      <div class="week">${days}</div>
      <button class="fab" data-act="add-on" data-day="${weekStartOf(t) === ws ? L.startOfDay(t) : ws}" aria-label="Add a task">${ICON.plus}<span>Add</span></button>`;
  }

  // Loads what linked families share with us for the months around the calendar, then redraws it.
  function loadLinked() {
    if (!(S.links || []).some(l => l.theirShare && l.theirShare !== 'none')) return;
    const center = S.calDay || S.calMonth || now();
    const from = monthStart(addMonthsTo(center, -1)), to = monthStart(addMonthsTo(center, 2));
    if (S.linked && S.linked.from <= from && S.linked.to >= to) return;
    if (S.linkedLoading) return;
    S.linkedLoading = true;
    const key = 'sp_linked_' + S.gid;
    if (!S.linked) { try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c) S.linked = { ...c, from: 0, to: 0 }; } catch (e) {} }
    B.call('linkedCalendar', { from, to }).then(r => {
      S.linked = { from, to, families: r.families || [] };
      try { localStorage.setItem(key, JSON.stringify({ families: S.linked.families })); } catch (e) {}
    }).catch(() => {}).finally(() => { S.linkedLoading = false; if (S.view === 'calendar') renderCalendar(); });
  }

  function renderCalendar() {
    S.view = 'calendar';
    setTimeout(loadLinked);
    if (!S.calMode) S.calMode = innerWidth < 720 ? 'week' : 'month';
    if (S.calMode === 'week') return renderWeek();
    const t = now();
    if (!S.calMonth) S.calMonth = monthStart(t);
    if (!S.calDay || monthStart(S.calDay) !== S.calMonth) S.calDay = monthStart(t) === S.calMonth ? L.startOfDay(t) : S.calMonth;
    const first = new Date(S.calMonth);
    const gridStart = new Date(first); gridStart.setDate(1 - first.getDay());
    const weeks = Math.ceil((first.getDay() + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
    const gridEnd = new Date(gridStart); gridEnd.setDate(gridStart.getDate() + weeks * 7);
    const items = calendarItems(gridStart.getTime(), gridEnd.getTime());
    const byDay = {};
    for (const it of items) (byDay[dayKey(it.at)] = byDay[dayKey(it.at)] || []).push(it);
    const todayKey = dayKey(t), selKey = dayKey(S.calDay), heb = hebOn(), showParsha = parshaOn(), showDaf = dafOn();
    let cells = '';
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(gridStart); d.setDate(gridStart.getDate() + i);
      const k = dayKey(d.getTime()), list = byDay[k] || [], inMonth = d.getMonth() === first.getMonth();
      const marks = list.slice(0, 4).map(it => `<i class="mark${it.done ? ' done' : ''}${it.repeat ? ' rep' : ''}" style="--c:${personColor(it.who)}"></i>`).join('');
      const peek = list.slice(0, 2).map(it => `<span class="peek${it.done ? ' done' : ''}" style="--c:${personColor(it.who)}">${esc(it.x.title)}</span>`).join('');
      const label = `${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}, ${list.length ? list.length + (list.length === 1 ? ' task' : ' tasks') : 'nothing scheduled'}`;
      cells += `<button class="day${inMonth ? '' : ' out'}${k === todayKey ? ' is-today' : ''}${k === selKey ? ' sel' : ''}" data-act="cal-day" data-day="${d.getTime()}" aria-label="${esc(label)}" aria-pressed="${k === selKey}">
        <span class="num">${d.getDate()}</span>${heb ? `<span class="hd" lang="he">${esc(Hb.dayLetters(d.getTime()))}</span>${(() => { const hs = Hb.holidays(d.getTime()).filter(h => h.kind !== 'erev'); return hs.length ? `<span class="hol-dot ${hs[0].kind}" title="${esc(hs.map(h => h.name).join(', '))}"></span><span class="hol-name ${hs[0].kind}">${esc(hs[0].name)}</span>` : ''; })()}` : ''}${showParsha && d.getDay() === 6 && Hb.parsha(d.getTime()) ? `<span class="pname">${esc(Hb.parsha(d.getTime()))}</span>` : ''}<span class="marks">${marks}${list.length > 4 ? '<b>+</b>' : ''}</span><span class="peeks">${peek}${list.length > 2 ? `<span class="more-n">+${list.length - 2}</span>` : ''}</span></button>`;
    }
    const sel = byDay[selKey] || [];
    const legendKeys = [S.uid, ...others(), 'shared', ...((S.linked && S.linked.families || []).length ? ['family'] : [])];
    const monthName = first.toLocaleDateString(undefined, { month: 'long', year: first.getFullYear() === new Date(t).getFullYear() ? undefined : 'numeric' });
    const selName = new Date(S.calDay).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    app.innerHTML = `<header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${ICON.back}</button><h1>Calendar</h1>
        <button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button></header>
      ${modeSwitch()}
      <div class="cal-nav">
        <button class="icon-btn" data-act="cal-prev" aria-label="Previous month">${ICON.back}</button>
        <div class="cal-title"><h2>${esc(monthName)}</h2>${heb ? `<span class="heb" lang="he" dir="rtl">${esc((() => { const a = Hb.hebrewMonthName(gridStart.getTime() + 7 * DAYMS), z = Hb.hebrewMonthName(gridEnd.getTime() - 7 * DAYMS); return (a === z ? a : `${a} – ${z}`) + ' ' + Hb.gematria(Hb.parts(gridEnd.getTime() - 7 * DAYMS).year); })())}</span>` : ''}</div>
        <button class="icon-btn" data-act="cal-next" aria-label="Next month">${ICON.next}</button>
      </div>
      <div class="legend cal-legend">${legendKeys.map(k => `<span><i class="dot" style="background:${personColor(k)}"></i>${esc(whoName(k))}</span>`).join('')}
        ${monthStart(t) !== S.calMonth ? '<button class="link" data-act="cal-today">Today</button>' : ''}</div>
      <div class="cal" role="grid" aria-label="${esc(monthName)}">
        ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(w => `<div class="wd" aria-hidden="true">${w}</div>`).join('')}
        ${cells}
      </div>
      <section class="cal-agenda">
        <h3>${esc(selName)}</h3>
        ${heb ? `<p class="heb-line"><span class="heb" lang="he" dir="rtl">${esc(Hb.format(S.calDay, true))}</span>${holidayHtml(S.calDay)}</p>` : ''}
        ${showParsha || showDaf ? `<p class="learning">${showParsha && Hb.parsha(S.calDay) ? `<span><b>Parshas ${esc(Hb.parsha(S.calDay))}</b>${new Date(S.calDay).getDay() === 6 ? '' : ' this Shabbos'}</span>` : ''}${showDaf ? `<span>Daf Yomi: <b>${esc(Hb.dafYomi(S.calDay).masechta)} ${Hb.dafYomi(S.calDay).daf}</b></span>` : ''}</p>` : ''}
        ${sel.length ? `<ul class="list">${sel.map(it => agendaItem(it, t)).join('')}</ul>`
          : '<div class="empty">Nothing scheduled. Tap Add to put something on this day.</div>'}
      </section>
      <button class="fab" data-act="add-on-day" aria-label="Add a task on ${esc(selName)}">${ICON.plus}<span>Add</span></button>`;
  }

  // ---------- Hours ----------
  // Time worked for clients, by who did it: a timer anyone can start for anyone, time logged by hand, and totals per
  // client and person for a week, a month or the year. Clients live on the household (group.clients).
  const memberIds = () => Object.keys(S.group?.members || {}).sort((a, b) => (a === S.uid ? -1 : b === S.uid ? 1 : String(S.group.names?.[a] || '').localeCompare(String(S.group.names?.[b] || ''))));
  const personName = uid => S.group?.names?.[uid] || 'Someone';
  const clientsMap = () => S.group?.clients || {};
  const activeClients = () => Object.entries(clientsMap()).filter(([, c]) => !c.archived).map(([id, c]) => ({ id, ...c })).sort((a, b) => a.name.localeCompare(b.name));
  const clientName = id => clientsMap()[id]?.name || 'Unknown client';
  const todayYmd = () => Hr.localYmd(now(), S.profile?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone);
  const running = () => (S.hours || []).filter(e => e.startedAt);
  const myRunning = () => running().some(e => e.who === S.uid);
  const pref = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function hrsDefaults() {
    if (!S.hrsWho || !(S.hrsWho in (S.group?.members || {}))) S.hrsWho = S.uid;
    const active = activeClients();
    if (!S.hrsClient || !active.some(c => c.id === S.hrsClient)) { const saved = pref('sp_client', ''); S.hrsClient = active.some(c => c.id === saved) ? saved : (active[0] || {}).id || ''; }
    if (!Hr.PERIODS.includes(S.hrsPeriod)) S.hrsPeriod = 'week';
  }
  const fmtDay = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };

  function renderHours() {
    S.view = 'hours';
    hrsDefaults();
    const t = now(), people = memberIds(), active = activeClients(), clients = clientsMap();
    const per = Hr.period(S.hrsPeriod, todayYmd());
    const inPer = (S.hours || []).filter(e => Hr.inPeriod(e, per));
    const sum = Hr.summarize(inPer, clients, t);
    const filter = S.hrsFilter && clients[S.hrsFilter] ? S.hrsFilter : '';
    const shown = inPer.filter(e => !filter || e.client === filter).sort((a, b) => b.date.localeCompare(a.date) || (L.toMs(b.createdAt) || 0) - (L.toMs(a.createdAt) || 0));
    const runs = running();
    const runHtml = runs.length ? `<ul class="hrs-running" aria-label="Timers running">${runs.map(e => `<li>
        <span class="pulse" aria-hidden="true"></span>
        <button class="hrs-run-body" data-act="hrs-edit" data-id="${esc(e.id)}"><b>${esc(clientName(e.client))}</b><span>${esc(personName(e.who))}${e.note ? ' · ' + esc(e.note) : ''}</span></button>
        <span class="elapsed" data-since="${e.startedAt}">${Hr.fmtDuration(Hr.minutesOf(e, t))}</span>
        <button class="btn small" data-act="hrs-stop" data-id="${esc(e.id)}">Stop</button></li>`).join('')}</ul>` : '';
    const ids = Object.keys(sum.byClient).sort((a, b) => clientName(a).localeCompare(clientName(b)));
    const anyMoney = sum.amount > 0;
    const table = ids.length ? `<div class="hrs-table-wrap"><table class="hrs-sum">
      <thead><tr><th scope="col">Client</th>${people.map(u => `<th scope="col">${esc(personName(u))}</th>`).join('')}<th scope="col">Total</th></tr></thead>
      <tbody>${ids.map(id => { const c = sum.byClient[id]; return `<tr class="${filter === id ? 'on' : ''}">
        <th scope="row"><button class="link" data-act="hrs-filter" data-id="${esc(id)}" aria-pressed="${filter === id}">${esc(clientName(id))}</button></th>${people.map(u => `<td>${c.byWho[u] ? Hr.fmtDuration(c.byWho[u]) : '–'}</td>`).join('')}
        <td><b>${Hr.fmtDuration(c.minutes)}</b>${c.amount ? `<small>${Hr.money(c.amount)}</small>` : ''}</td></tr>`; }).join('')}</tbody>
      <tfoot><tr><th scope="row">Total</th>${people.map(u => `<td>${sum.byWho[u] ? Hr.fmtDuration(sum.byWho[u]) : '–'}</td>`).join('')}<td><b>${Hr.fmtDuration(sum.total)}</b>${anyMoney ? `<small>${Hr.money(sum.amount)}</small>` : ''}</td></tr></tfoot>
    </table></div>` : `<div class="empty">No hours ${per.key === 'year' ? 'this year' : per.label.toLowerCase()} yet.</div>`;
    const days = [...new Set(shown.map(e => e.date))];
    const list = days.map(d => `<h4 class="cat-head">${esc(fmtDay(d))}</h4><ul class="hrs-entries">${shown.filter(e => e.date === d).map(e => `<li><button class="hrs-entry" data-act="hrs-edit" data-id="${esc(e.id)}">
        <span class="who-dot" style="background:${personColor(e.who)}" aria-hidden="true"></span>
        <span class="hrs-what"><b>${esc(clientName(e.client))}</b><span>${esc(personName(e.who))}${e.note ? ' · ' + esc(e.note) : ''}</span></span>
        <span class="hrs-dur">${e.startedAt ? 'Running' : Hr.fmtDuration(e.minutes)}</span></button></li>`).join('')}</ul>`).join('');
    app.innerHTML = `<header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${ICON.back}</button><h1>Hours</h1>
        <button class="btn quiet small" data-act="hrs-export" ${inPer.length ? '' : 'disabled'}>Export</button></header>
      <section class="hrs-start card">
        <div class="field"><span>Who’s working</span><div class="seg" role="group" aria-label="Who's working">${people.map(u => `<button type="button" data-act="hrs-who" data-uid="${esc(u)}" aria-pressed="${u === S.hrsWho}">${esc(personName(u))}</button>`).join('')}</div></div>
        <div class="field"><span>Client</span><div class="client-chips" role="group" aria-label="Client">${active.map(c => `<button type="button" class="cat-chip" data-act="hrs-client" data-id="${esc(c.id)}" aria-pressed="${c.id === S.hrsClient}">${esc(c.name)}</button>`).join('')}
          <button type="button" class="cat-chip add" data-act="hrs-new-client">+ New client</button></div></div>
        <div class="row2"><button class="btn" data-act="hrs-start" ${S.hrsClient ? '' : 'disabled'}>Start timer</button><button class="btn quiet" data-act="hrs-log" ${S.hrsClient ? '' : 'disabled'}>Log time</button></div>
      </section>
      ${runHtml}
      <nav class="cats" aria-label="Period">${Hr.PERIODS.map(k => `<button class="cat-chip" data-act="hrs-period" data-key="${k}" aria-pressed="${k === per.key}">${esc(Hr.period(k, todayYmd()).label)}</button>`).join('')}</nav>
      ${table}
      ${shown.length ? `<div class="hrs-list-head"><h3>${filter ? esc(clientName(filter)) : 'All entries'}</h3>${filter ? '<button class="link" data-act="hrs-filter" data-id="">Show all clients</button>' : ''}</div>${list}` : ''}
      <p class="hrs-foot"><button class="link" data-act="hrs-clients">Manage clients</button></p>`;
  }
  // Keep running timers ticking on screen.
  setInterval(() => {
    if (S.view !== 'hours') return;
    document.querySelectorAll('.elapsed[data-since]').forEach(el => { el.textContent = Hr.fmtDuration(Hr.minutesOf({ startedAt: +el.dataset.since }, now())); });
  }, 15000);

  function startTimer() {
    hrsDefaults();
    if (!S.hrsClient) return openClient();
    const who = S.hrsWho, already = running().find(e => e.who === who);
    if (already) stopTimer(already.id, true);
    const id = B.newHoursId(S.gid);
    B.setHours(S.gid, id, { client: S.hrsClient, who, date: todayYmd(), minutes: null, startedAt: now(), note: '', createdBy: S.uid, createdAt: 'NOW', updatedAt: 'NOW' });
    toast(`${who === S.uid ? 'Your' : personName(who) + '’s'} timer started for ${clientName(S.hrsClient)}.${already ? ' (The last one was stopped.)' : ''}`);
  }
  function stopTimer(id, quiet) {
    const e = (S.hours || []).find(x => x.id === id); if (!e || !e.startedAt) return;
    let min = Math.max(1, Math.round((now() - e.startedAt) / 60000));
    const capped = min > 24 * 60; if (capped) min = 24 * 60;
    B.updateHours(S.gid, id, { minutes: min, startedAt: null, updatedAt: 'NOW' });
    if (!quiet) toast(`${Hr.fmtDuration(min)} for ${clientName(e.client)}.${capped ? ' Capped at 24 hours; edit it if that’s wrong.' : ''}`, 'Edit', () => openHours(id));
  }

  // Log time by hand, or edit an entry (id).
  function openHours(id) {
    hrsDefaults();
    const e = id ? (S.hours || []).find(x => x.id === id) : null;
    if (id && !e) return;
    let who = e ? e.who : S.hrsWho;
    const cur = e ? e.client : S.hrsClient;
    const opts = [...activeClients(), ...(e && clientsMap()[e.client]?.archived ? [{ id: e.client, ...clientsMap()[e.client] }] : [])];
    openSheet(`<form id="hrs-form" class="stack" autocomplete="off">
      <h2>${e ? (e.startedAt ? 'Timer running' : 'Edit time') : 'Log time'}</h2>
      <div class="field"><span>Who did the work</span><div class="seg" id="hrs-form-who">${memberIds().map(u => `<button type="button" data-uid="${esc(u)}" aria-pressed="${u === who}">${esc(personName(u))}</button>`).join('')}</div></div>
      <label class="field"><span>Client</span><select name="client" required>${opts.map(c => `<option value="${esc(c.id)}" ${c.id === cur ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Date</span><input type="date" name="date" class="hrs-date" required value="${esc(e ? e.date : todayYmd())}"></label>
      ${e && e.startedAt ? `<div class="field"><span>So far</span><output class="hrs-so-far">${Hr.fmtDuration(Hr.minutesOf(e, now()))}</output></div>`
        : `<fieldset class="field hrs-dur-field"><legend>Time worked</legend>
          <div class="hrs-hm">
            <label><input type="number" name="h" inputmode="numeric" pattern="[0-9]*" min="0" max="24" step="1" placeholder="0" value="${e ? Math.floor(e.minutes / 60) || '' : ''}" aria-label="Hours"><span>hours</span></label>
            <label><input type="number" name="m" inputmode="numeric" pattern="[0-9]*" min="0" max="1440" step="1" placeholder="0" value="${e ? e.minutes % 60 || '' : ''}" aria-label="Minutes"><span>minutes</span></label>
          </div>
          <div class="hrs-quick" aria-label="Quick lengths">${[15, 30, 45, 60, 90, 120].map(q => `<button type="button" class="cat-chip" data-q="${q}">${Hr.fmtDuration(q)}</button>`).join('')}</div>
          <p class="err" id="dur-err" hidden></p></fieldset>`}
      <label class="field"><span>What was done (optional)</span><input type="text" name="note" maxlength="300" value="${esc(e ? e.note || '' : '')}" placeholder="e.g. Website fixes"></label>
      <div class="actions"><button class="btn block" type="submit">${e && e.startedAt ? 'Save' : e ? 'Save' : 'Log it'}</button>
        ${e && e.startedAt ? `<button type="button" class="btn quiet" data-act="hrs-stop" data-id="${esc(e.id)}">Stop timer</button>` : ''}
        ${e ? `<button type="button" class="btn danger" data-act="hrs-delete" data-id="${esc(e.id)}">Delete</button>` : ''}</div></form>`, sheet => {
      const form = sheet.querySelector('#hrs-form');
      sheet.querySelector('#hrs-form-who').onclick = ev => {
        const b = ev.target.closest('[data-uid]'); if (!b) return; who = b.dataset.uid;
        sheet.querySelectorAll('#hrs-form-who [data-uid]').forEach(o => o.setAttribute('aria-pressed', o === b));
      };
      // Quick lengths fill the hours and minutes; typing 75 minutes is fine too (it's 1h 15m).
      const quick = sheet.querySelector('.hrs-quick');
      if (quick) quick.onclick = ev => {
        const b = ev.target.closest('[data-q]'); if (!b) return;
        const q = +b.dataset.q; form.h.value = Math.floor(q / 60) || ''; form.m.value = q % 60 || '';
        quick.querySelectorAll('[data-q]').forEach(o => o.setAttribute('aria-pressed', o === b));
        sheet.querySelector('#dur-err').hidden = true;
      };
      if (form.h) [form.h, form.m].forEach(i => i.addEventListener('input', () => { quick.querySelectorAll('[data-q]').forEach(o => o.removeAttribute('aria-pressed')); sheet.querySelector('#dur-err').hidden = true; }));
      if (!e && form.h) setTimeout(() => form.m.focus(), 50);
      form.onsubmit = ev => {
        ev.preventDefault();
        const data = { client: form.client.value, who, date: form.date.value, note: form.note.value.trim().slice(0, 300), updatedAt: 'NOW' };
        if (!data.client || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return;
        if (form.h) {
          const min = Math.round((+form.h.value || 0) * 60 + (+form.m.value || 0));
          if (!(min > 0 && min <= 24 * 60)) {
            const err = sheet.querySelector('#dur-err'); err.hidden = false;
            err.textContent = min > 0 ? 'That’s more than 24 hours.' : 'Enter the hours and minutes worked.';
            return;
          }
          data.minutes = min;
        }
        if (e) B.updateHours(S.gid, e.id, data);
        else B.setHours(S.gid, B.newHoursId(S.gid), { ...data, startedAt: null, createdBy: S.uid, createdAt: 'NOW' });
        S.hrsClient = data.client; setPref('sp_client', data.client);
        closeSheet();
        toast(e ? 'Saved.' : `Logged ${Hr.fmtDuration(data.minutes)} for ${clientName(data.client)}.`);
      };
    });
  }

  // Add or edit a client: name, an optional hourly rate, archive.
  function openClient(id) {
    const c = id ? clientsMap()[id] : null;
    openSheet(`<form id="client-form" class="stack" autocomplete="off">
      <h2>${c ? 'Edit client' : 'New client'}</h2>
      <label class="field"><span>Client name</span><input type="text" name="name" maxlength="60" required value="${esc(c ? c.name : '')}" placeholder="e.g. Acme Dental"></label>
      <label class="field"><span>Hourly rate (optional)</span><input type="number" name="rate" min="0" max="100000" step="0.01" inputmode="decimal" value="${c && c.rate ? esc(c.rate) : ''}" placeholder="$ per hour"></label>
      <p class="muted small">With a rate, totals show what to bill.</p>
      ${c ? `<label class="toggle"><span>Archived <small class="muted">(hidden from the list; its hours stay)</small></span><input type="checkbox" name="archived" ${c.archived ? 'checked' : ''}></label>` : ''}
      <div class="actions"><button class="btn block" type="submit">${c ? 'Save' : 'Add client'}</button></div></form>`, sheet => {
      const form = sheet.querySelector('#client-form');
      form.name.focus();
      form.onsubmit = ev => {
        ev.preventDefault();
        const name = form.name.value.trim().replace(/\s+/g, ' ').slice(0, 60); if (!name) return;
        const dup = Hr.findClient(clientsMap(), name);
        if (!c && dup && dup.name.toLowerCase() === name.toLowerCase()) { form.name.setCustomValidity('There’s already a client by that name.'); form.name.reportValidity(); form.name.oninput = () => form.name.setCustomValidity(''); return; }
        const rate = Number(form.rate.value);
        const data = { name, ...(rate > 0 ? { rate: Math.round(rate * 100) / 100 } : {}), ...(c && form.archived.checked ? { archived: true } : {}) };
        const cid = id || 'c' + Math.random().toString(36).slice(2, 10);
        if (!id || !data.archived) { S.hrsClient = cid; setPref('sp_client', cid); }
        B.updateGroup(S.gid, { ['clients.' + cid]: data }).catch(er => fail(er, 'save the client'));
        closeSheet();
        toast(c ? 'Saved.' : `Added ${name}.`);
      };
    });
  }
  function openClients() {
    const all = Object.entries(clientsMap()).map(([id, c]) => ({ id, ...c })).sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || a.name.localeCompare(b.name));
    openSheet(`<div class="stack"><h2>Clients</h2>
      ${all.length ? `<ul class="client-list">${all.map(c => `<li><button class="client-row" data-act="hrs-edit-client" data-id="${esc(c.id)}"><b>${esc(c.name)}</b><span>${[c.rate ? Hr.money(c.rate) + '/hr' : '', c.archived ? 'Archived' : ''].filter(Boolean).join(' · ')}</span></button></li>`).join('')}</ul>` : '<p class="muted">No clients yet.</p>'}
      <button class="btn" data-act="hrs-new-client">Add a client</button></div>`);
  }
  function exportHours() {
    const per = Hr.period(S.hrsPeriod || 'week', todayYmd());
    const rows = (S.hours || []).filter(e => Hr.inPeriod(e, per) && (!S.hrsFilter || e.client === S.hrsFilter));
    const text = Hr.csv(rows, clientsMap(), S.group?.names || {}, now());
    const name = `hours-${S.hrsFilter ? clientName(S.hrsFilter).replace(/[^\w]+/g, '-').toLowerCase() + '-' : ''}${per.from}-to-${Hr.addDays(per.to, -1)}.csv`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(`Exported ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}.`);
  }

  // ---------- Shopping list ----------
  // One shared list, split into lists like Groceries and Amazon. Tap to check off; tap the name to move or edit.
  const DEFAULT_LISTS = ['Groceries', 'Amazon'];
  const shopCount = () => (S.shop || []).filter(x => !x.checked).length;
  // A comment from someone else that I haven't opened yet.
  const unread = x => !!x && !!x.lastCommentBy && x.lastCommentBy !== S.uid && (L.toMs(x.lastCommentAt) || 0) > ((x.seenBy || {})[S.uid] || 0);
  const shopUnread = () => (S.shop || []).some(unread);
  function shopLists() {
    const used = [...new Set((S.shop || []).map(x => String(x.list || '').trim()).filter(Boolean))];
    const out = [...DEFAULT_LISTS];
    for (const u of used.sort((a, b) => a.localeCompare(b))) if (!out.some(o => o.toLowerCase() === u.toLowerCase())) out.push(u);
    for (const extra of S.newLists || []) if (!out.some(o => o.toLowerCase() === extra.toLowerCase())) out.push(extra);
    return out;
  }
  const sameList = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  function shopItemHtml(x) {
    const sub = [x.note || '', x.checked && x.checkedBy && x.checkedBy !== S.uid ? `${nameOf(x.checkedBy)} got it` : ''].filter(Boolean).join(', ');
    return `<li class="shop-item${x.checked ? ' checked' : ''}" data-id="${esc(x.id)}">
      <button class="shop-check" data-act="shop-toggle" data-id="${esc(x.id)}" role="checkbox" aria-checked="${!!x.checked}" aria-label="${x.checked ? 'Uncheck' : 'Check off'} ${esc(x.name)}"><span></span></button>
      <button class="shop-body" data-act="shop-edit" data-id="${esc(x.id)}">
        <span class="shop-name">${esc(x.name)}</span>${sub ? `<span class="shop-note">${esc(sub)}</span>` : ''}
      </button>
      <button class="chat-btn${unread(x) ? ' unread' : ''}" data-act="shop-chat" data-id="${esc(x.id)}" aria-label="${x.commentCount ? `${x.commentCount} comment${x.commentCount === 1 ? '' : 's'}${unread(x) ? ', new' : ''} on` : 'Ask about'} ${esc(x.name)}">${ICON.chat}${x.commentCount ? `<span class="n">${x.commentCount}</span>` : ''}</button></li>`;
  }
  function renderShopping() {
    S.view = 'shopping';
    const lists = shopLists();
    if (!S.shopList || !lists.some(l => sameList(l, S.shopList))) S.shopList = (() => { try { return localStorage.getItem('sp_shoplist') || lists[0]; } catch (e) { return lists[0]; } })();
    if (!lists.some(l => sameList(l, S.shopList))) S.shopList = lists[0];
    const filter = S.shopFilter || '';
    const shown = filter ? lists.filter(l => sameList(l, filter)) : lists;
    const byTime = (a, b) => (L.toMs(a.createdAt) || 0) - (L.toMs(b.createdAt) || 0);
    const sections = shown.map(l => {
      const items = (S.shop || []).filter(x => sameList(x.list, l));
      const todo = items.filter(x => !x.checked).sort(byTime), got = items.filter(x => x.checked).sort((a, b) => (L.toMs(b.checkedAt) || 0) - (L.toMs(a.checkedAt) || 0));
      if (!items.length && !DEFAULT_LISTS.some(d => sameList(d, l)) && !filter) return '';
      const openKey = 'got-' + l.toLowerCase();
      return `<section class="shop-list" data-list="${esc(l)}">
        <div class="shop-head"><h3>${esc(l)}</h3><span class="count">${todo.length}</span></div>
        ${todo.length ? `<ul class="shop-items">${todo.map(shopItemHtml).join('')}</ul>` : `<div class="empty">Nothing to get from ${esc(l)}.</div>`}
        ${got.length ? `<details class="drawer got" data-drawer="${esc(openKey)}" ${(S.openDrawers || new Set()).has(openKey) ? 'open' : ''}>
          <summary>Checked <span class="n">${got.length}</span></summary>
          <ul class="shop-items">${got.map(shopItemHtml).join('')}</ul>
          <button class="link clear-got" data-act="shop-clear" data-list="${esc(l)}">Clear checked items</button></details>` : ''}
      </section>`;
    }).join('');
    app.innerHTML = `<header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${ICON.back}</button><h1>Shopping</h1><span style="width:44px"></span></header>
      <form class="shop-add" id="shop-add" autocomplete="off">
        <input type="text" name="name" maxlength="400" placeholder="Add to ${esc(S.shopList)}…" aria-label="Add an item" enterkeyhint="done">
        <button class="btn" type="submit" aria-label="Add">${ICON.plus}</button>
      </form>
      <div class="shop-to" role="group" aria-label="Add to which list">${lists.map(l => `<button type="button" class="cat-chip small" data-act="shop-to" data-list="${esc(l)}" aria-pressed="${sameList(l, S.shopList)}">${esc(l)}</button>`).join('')}
        <button type="button" class="cat-chip small" data-act="shop-newlist">+ New list</button></div>
      <p class="muted small shop-tip">Add several at once with commas: milk, eggs, bread.</p>
      ${lists.length > 2 || filter ? `<nav class="cats" aria-label="Show">${['', ...lists].map(l => `<button class="cat-chip" data-act="shop-filter" data-list="${esc(l)}" aria-pressed="${sameList(l, filter)}">${esc(l || 'All lists')}</button>`).join('')}</nav>` : ''}
      <div class="shop-lists">${sections || '<div class="empty">Your shopping list is empty.</div>'}</div>`;
    const f = $('#shop-add');
    f.onsubmit = e => { e.preventDefault(); addShopItems(f.name.value); f.name.value = ''; f.name.focus(); };
    app.querySelectorAll('details.drawer').forEach(d => d.addEventListener('toggle', () => {
      const set = S.openDrawers || (S.openDrawers = new Set());
      if (d.open) set.add(d.dataset.drawer); else set.delete(d.dataset.drawer);
    }));
  }
  function addShopItems(text) {
    const names = String(text || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean).slice(0, 30);
    if (!names.length) return;
    const list = S.shopList || DEFAULT_LISTS[0];
    names.forEach((name, i) => B.setItem(S.gid, B.newItemId ? B.newItemId(S.gid) : 'i' + Date.now() + i, {
      name: name.slice(0, 120), list, note: '', checked: false, addedBy: S.uid, createdAt: 'NOW'
    }));
    toast(names.length === 1 ? `Added to ${list}.` : `Added ${names.length} items to ${list}.`);
  }
  function openShopItem(id) {
    const x = (S.shop || []).find(i => i.id === id);
    if (!x) return;
    let target = x.list || DEFAULT_LISTS[0];
    openSheet(`<form id="item-form" class="stack" autocomplete="off">
      <h2>Edit item</h2>
      <label class="field"><span>Item</span><input type="text" name="name" maxlength="120" required value="${esc(x.name)}"></label>
      <label class="field"><span>Note</span><input type="text" name="note" maxlength="200" value="${esc(x.note || '')}" placeholder="Size, brand, how many…"></label>
      <div class="field"><span>Move to list</span><div class="shop-move">${shopLists().map(l => `<button type="button" class="cat-chip" data-move="${esc(l)}" aria-pressed="${sameList(l, target)}">${esc(l)}</button>`).join('')}</div></div>
      <label class="field"><span>Or a new list</span><input type="text" name="newlist" maxlength="40" placeholder="e.g. Costco, Pharmacy"></label>
      <div class="actions"><button class="btn block" type="submit">Save</button>
        <button type="button" class="btn danger" data-act="shop-delete" data-id="${esc(x.id)}">Delete item</button></div></form>`, sheet => {
      const form = sheet.querySelector('#item-form');
      sheet.querySelector('.shop-move').onclick = e => {
        const b = e.target.closest('[data-move]'); if (!b) return;
        target = b.dataset.move; form.newlist.value = '';
        sheet.querySelectorAll('[data-move]').forEach(o => o.setAttribute('aria-pressed', o === b));
      };
      form.onsubmit = e => {
        e.preventDefault();
        const name = form.name.value.trim(); if (!name) return;
        const list = (form.newlist.value.trim() || target).slice(0, 40);
        const moved = !sameList(list, x.list);
        B.updateItem(S.gid, x.id, { name: name.slice(0, 120), note: form.note.value.trim().slice(0, 200), list });
        closeSheet();
        toast(moved ? `Moved to ${list}.` : 'Saved.');
      };
    });
  }

  // ---------- Comment threads ----------
  const QUICK = {
    shopping: ['Which brand?', 'How many?', 'What size?', 'Do we still need this?'],
    tasks: ['Any more details?', 'When does this need to be done?', 'Can you take this one?', 'Is this done?']
  };
  function threadHtml(kind) {
    return `<section class="thread" aria-label="Comments">
      <ol class="msgs" id="msgs"><li class="muted small">Loading…</li></ol>
      <div class="quick">${QUICK[kind].map(q => `<button type="button" class="cat-chip small" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <form class="say" id="say" autocomplete="off">
        <textarea name="text" rows="1" maxlength="1000" placeholder="${others().length ? `Message ${esc(others().map(o => S.group.names?.[o] || 'them').join(', '))}` : 'Add a comment'}" aria-label="Comment"></textarea>
        <button class="btn" type="submit" aria-label="Send">${ICON.send}</button>
      </form></section>`;
  }
  function bindThread(sheet, kind, id) {
    const box = sheet.querySelector('#msgs'), form = sheet.querySelector('#say');
    const draw = list => {
      box.innerHTML = list.length ? list.map(c => {
        const mine = c.by === S.uid, at = L.toMs(c.at);
        return `<li class="msg${mine ? ' mine' : ''}"><div class="bubble">${esc(c.text)}</div>
          <div class="when">${mine ? 'You' : esc(nameOf(c.by))}${at ? `, ${esc(L.fmtWhen(at, now()))}` : ''}</div></li>`;
      }).join('') : '<li class="muted small">No comments yet. Ask a question and they’ll get a notification.</li>';
      box.scrollTop = box.scrollHeight;
    };
    S.threadUnsub = B.watchComments(S.gid, kind, id, draw);
    B.markSeen(S.gid, kind, id);
    const send = text => {
      text = String(text || '').trim().slice(0, 1000);
      if (!text) return;
      B.addComment(S.gid, kind, id, text);
      form.text.value = ''; form.text.style.height = '';
    };
    form.onsubmit = e => { e.preventDefault(); send(form.text.value); };
    form.text.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(form.text.value); } });
    form.text.addEventListener('input', () => { form.text.style.height = 'auto'; form.text.style.height = Math.min(140, form.text.scrollHeight) + 'px'; });
    sheet.querySelector('.quick').onclick = e => { const b = e.target.closest('[data-quick]'); if (b) send(b.dataset.quick); };
  }
  function openShopChat(id) {
    const x = (S.shop || []).find(i => i.id === id);
    if (!x) return;
    openSheet(`<div class="stack">
      <div class="chat-head"><h2>${esc(x.name)}</h2><span class="muted small">${esc(x.list)}${x.note ? `, ${esc(x.note)}` : ''}</span></div>
      ${threadHtml('shopping')}
      <button class="link" data-act="shop-edit" data-id="${esc(x.id)}">Edit or move this item</button></div>`, sheet => bindThread(sheet, 'shopping', id));
  }

  // ---------- Linked families ----------
  const SHARE_LABEL = { none: 'Nothing', events: 'Events you share', calendar: 'Your whole calendar' };
  function openInbox() {
    const list = S.inbox || [];
    if (!list.length) return toast('No suggestions waiting.');
    const t = now();
    openSheet(`<div class="stack">
      <h2>Suggestions</h2>
      <p class="muted small">From linked families. Add one to a plate, or decline it.</p>
      ${list.map(x => `<article class="sugg" data-id="${esc(x.id)}">
        <div class="sugg-from">${esc(x.fromName || 'A linked family')}</div>
        <div class="sugg-title">${esc(x.title)}</div>
        <div class="muted small">${x.dueAt ? esc(L.fmtWhen(x.dueAt, t)) : 'No date'}${L.repeatLabel(x.repeat) ? `, ${esc(L.repeatText(x).toLowerCase())}` : ''}</div>
        ${x.notes ? `<p class="sugg-note">${esc(x.notes)}</p>` : ''}
        <div class="seg sugg-owner" role="group" aria-label="Whose plate">
          <button type="button" data-o="${esc(S.uid)}" aria-pressed="false">Me</button>
          ${others().map(o => `<button type="button" data-o="${esc(o)}" aria-pressed="false">${esc(S.group.names?.[o] || 'Them')}</button>`).join('')}
          <button type="button" data-o="shared" aria-pressed="true">Shared</button></div>
        <div class="row2"><button class="btn" data-sugg="approve">Approve</button><button class="btn quiet" data-sugg="decline">Decline</button></div>
      </article>`).join('')}</div>`, sheet => {
      sheet.querySelectorAll('.sugg').forEach(card => {
        let owner = 'shared';
        card.querySelector('.sugg-owner').onclick = e => {
          const b = e.target.closest('[data-o]'); if (!b) return;
          owner = b.dataset.o; card.querySelectorAll('[data-o]').forEach(o => o.setAttribute('aria-pressed', o === b));
        };
        card.querySelectorAll('[data-sugg]').forEach(b => b.onclick = () => {
          const decision = b.dataset.sugg;
          card.querySelectorAll('button').forEach(x => { x.disabled = true; });
          B.call('answerSuggestion', { id: card.dataset.id, decision, owner }).then(() => {
            card.remove();
            toast(decision === 'approve' ? `Added to ${owner === 'shared' ? 'Shared' : owner === S.uid ? 'your plate' : nameOf(owner) + '’s plate'}.` : 'Declined.');
            if (!sheet.querySelector('.sugg')) closeSheet();
          }).catch(() => { card.querySelectorAll('button').forEach(x => { x.disabled = false; }); toast('Couldn’t do that offline. Try again when you’re connected.'); });
        });
      });
    });
  }

  function linkSettingsHtml(cur) {
    const c = cur || { share: 'none', accept: true };
    return `<div class="field"><span>What they can see of your household</span>
        <div class="choice" data-k="share">${['none', 'events', 'calendar'].map(v => `<button type="button" class="cat-chip" data-v="${v}" aria-pressed="${c.share === v}">${SHARE_LABEL[v]}</button>`).join('')}</div>
        <p class="muted small">“Events you share” means tasks you mark <b>Share with linked families</b>. They never see your shopping list or comments.</p></div>
      <div class="field"><span>Can they send you events and reminders?</span>
        <div class="choice" data-k="accept">${[[true, 'Yes, for us to approve'], [false, 'No']].map(([v, l]) => `<button type="button" class="cat-chip" data-v="${v}" aria-pressed="${c.accept === v}">${l}</button>`).join('')}</div></div>`;
  }
  function readLinkSettings(sheet) {
    const pick = k => sheet.querySelector(`.choice[data-k="${k}"] [aria-pressed=true]`)?.dataset.v;
    return { share: pick('share') || 'none', accept: pick('accept') === 'true' };
  }
  function bindChoices(sheet) {
    sheet.querySelectorAll('.choice').forEach(g => g.onclick = e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      g.querySelectorAll('[data-v]').forEach(o => o.setAttribute('aria-pressed', o === b));
    });
  }
  function linksHtml() {
    const links = S.links || [];
    return `${links.length ? `<ul class="links">${links.map(l => `<li><div><b>${esc(l.name)}</b>
        <div class="muted small">They see: ${esc(SHARE_LABEL[l.share] || 'Nothing')}. ${l.accept ? 'They can send you suggestions.' : 'They can’t send you suggestions.'}</div>
        <div class="muted small">You see: ${esc(SHARE_LABEL[l.theirShare] || 'Nothing').replace('Your whole', 'Their whole').replace('Events you share', 'Events they share')}. ${l.theyAccept ? 'You can send them suggestions.' : 'You can’t send them suggestions.'}</div></div>
        <button class="link" data-act="link-edit" data-id="${esc(l.id)}">Change</button></li>`).join('')}</ul>`
      : '<p class="muted small">Link with family who have their own household, like grandparents. You choose what they see, and whether they can send you events and reminders for you to approve.</p>'}
      <div class="row2"><button class="btn quiet" data-act="link-make">Get a link code</button><button class="btn quiet" data-act="link-enter">Enter a link code</button></div>`;
  }
  function openLinkMake() {
    openSheet(`<div class="stack"><h2>Link with a family</h2>
      <p class="muted small">Choose what the other family gets, then send them the code. They enter it in their Settings and choose what you get.</p>
      ${linkSettingsHtml()}
      <button class="btn block" id="make-code">Make a link code</button>
      <div id="code-out"></div></div>`, sheet => {
      bindChoices(sheet);
      sheet.querySelector('#make-code').onclick = async e => {
        e.target.disabled = true;
        try {
          const { code } = await B.call('makeLinkCode', readLinkSettings(sheet));
          sheet.querySelector('#code-out').innerHTML = `<div class="code">${esc(code)}</div><p class="muted small">Works for 7 days, once.</p>
            <button class="btn quiet block" data-act="share-link-code" data-code="${esc(code)}">Share the code</button>`;
        } catch (er) { e.target.disabled = false; toast('Couldn’t make a code offline. Try again when you’re connected.'); }
      };
    });
  }
  function openLinkEnter() {
    openSheet(`<form class="stack" id="link-form" autocomplete="off"><h2>Enter a link code</h2>
      <label class="field"><span>Link code</span><input type="text" name="code" maxlength="12" autocapitalize="characters" placeholder="8 letters and numbers" required></label>
      ${linkSettingsHtml()}
      <button class="btn block" type="submit">Link households</button></form>`, sheet => {
      bindChoices(sheet);
      const form = sheet.querySelector('#link-form');
      form.onsubmit = async e => {
        e.preventDefault();
        const btn = form.querySelector('[type=submit]'); btn.disabled = true;
        try {
          const r = await B.call('useLinkCode', { code: form.code.value, ...readLinkSettings(sheet) });
          closeSheet(); toast(`Linked with ${r.name}.`);
        } catch (er) { btn.disabled = false; toast(er.message && !/internal/i.test(er.message) ? er.message : 'That didn’t work. Check the code and your connection.'); }
      };
    });
  }
  function openLinkEdit(id) {
    const l = (S.links || []).find(x => x.id === id); if (!l) return;
    openSheet(`<div class="stack"><h2>${esc(l.name)}</h2>
      ${linkSettingsHtml(l)}
      <button class="btn block" id="link-save">Save</button>
      <button class="btn danger" id="link-remove">Unlink ${esc(l.name)}</button></div>`, sheet => {
      bindChoices(sheet);
      sheet.querySelector('#link-save').onclick = () => B.call('updateLink', { otherId: id, ...readLinkSettings(sheet) })
        .then(() => { closeSheet(); toast('Saved.'); }).catch(() => toast('Couldn’t save that offline.'));
      sheet.querySelector('#link-remove').onclick = () => {
        if (!confirm(`Unlink from ${l.name}? Neither of you will see or send anything to the other.`)) return;
        B.call('unlink', { otherId: id }).then(() => { closeSheet(); toast(`Unlinked from ${l.name}.`); }).catch(() => toast('Couldn’t unlink offline.'));
      };
    });
  }

  // =====================================================================
  // Task actions
  // =====================================================================
  const findTask = id => S.open.find(x => x.id === id) || S.done.find(x => x.id === id);

  function markDone(id) {
    const x = findTask(id); if (!x) return;
    const t = now();
    const patch = { status: 'done', completedAt: 'NOW', completedBy: S.uid, notifyAt: null, notifyOnly: null, notifyKind: null, updatedAt: 'NOW' };
    const next = L.nextFor(x, t);
    const last = !next && !!L.normRepeat(x.repeat) && !!(x.repeatUntil || x.countOf);
    if (next) {
      const nid = B.newId(S.gid);
      const copy = {
        title: x.title, notes: x.notes || '', owner: x.owner, claimedBy: null, status: 'open',
        dueAt: next, repeat: x.repeat, createdBy: S.uid, createdAt: 'NOW', repeatOf: id,
        ...L.carryRepeat(x), ...(x.category ? { category: x.category } : {}), ...(x.priority ? { priority: x.priority } : {})
      };
      copy.notifyAt = L.notifyAtFor(copy, t);
      B.setTask(S.gid, nid, copy);
      patch.nextId = nid;
    }
    B.updateTask(S.gid, id, patch);
    if (navigator.vibrate) navigator.vibrate(12);
    toast(next ? `Done. Next one ${L.fmtWhen(next, t)}.` : last ? `Done. That was the last one: ${x.title}.` : `Done: ${x.title}`, 'Undo', () => undoDone(id));
  }

  function undoDone(id) {
    const x = findTask(id); if (!x) return;
    if (x.nextId) B.deleteTask(S.gid, x.nextId);
    const reopened = { ...x, status: 'open' };
    B.updateTask(S.gid, id, { status: 'open', completedAt: null, completedBy: null, nextId: null, notifyAt: L.notifyAtFor(reopened, now()), updatedAt: 'NOW' });
    toast('Put back on the plate.');
  }

  function take(id) {
    const x = findTask(id); if (!x) return;
    B.updateTask(S.gid, id, { claimedBy: S.uid, claimedAt: 'NOW', notifyOnly: null, updatedAt: 'NOW' });
    toast(`It’s yours: ${x.title}`, 'Undo', () => B.updateTask(S.gid, id, { claimedBy: null, claimedAt: null, updatedAt: 'NOW' }));
  }

  function snooze(id, ms) {
    const x = findTask(id); if (!x) return;
    B.updateTask(S.gid, id, { status: 'snoozed', showAgainOn: ms, notifyAt: ms, notifyOnly: null, notifyKind: null, updatedAt: 'NOW' });
    closeSheet();
    toast(`Snoozed until ${L.fmtWhen(ms, now())}.`, 'Undo', () => {
      B.updateTask(S.gid, id, { status: 'open', showAgainOn: null, notifyAt: L.notifyAtFor({ ...x, status: 'open' }, now()), updatedAt: 'NOW' });
    });
  }

  function unsnooze(id) {
    const x = findTask(id); if (!x) return;
    B.updateTask(S.gid, id, { status: 'open', showAgainOn: null, notifyAt: L.notifyAtFor({ ...x, status: 'open' }, now()), updatedAt: 'NOW' });
    closeSheet();
  }

  // ---------- Swipe right to mark done ----------
  function bindSwipes() {
    app.querySelectorAll('.task[data-id]').forEach(el => {
      let x0 = 0, y0 = 0, dx = 0, active = false, dragging = false;
      el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.grip')) return; active = true; dragging = false; x0 = e.clientX; y0 = e.clientY; dx = 0; });
      el.addEventListener('pointermove', e => {
        if (!active) return;
        dx = e.clientX - x0; const dy = e.clientY - y0;
        if (!dragging && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) { dragging = true; el.classList.add('dragging'); el.parentElement.classList.add('swiping'); try { el.setPointerCapture(e.pointerId); } catch (er) {} }
        if (dragging) el.style.transform = `translateX(${Math.max(0, dx)}px)`;
      });
      const end = () => {
        if (!active) return; active = false;
        el.classList.remove('dragging');
        if (!(dragging && dx > el.offsetWidth * 0.35)) el.parentElement.classList.remove('swiping');
        if (dragging && dx > el.offsetWidth * 0.35) {
          el.style.transform = `translateX(${el.offsetWidth}px)`;
          el.dataset.swiped = '1';
          setTimeout(() => markDone(el.dataset.id), 160);
        } else el.style.transform = '';
        if (dragging) { el.dataset.justDragged = '1'; setTimeout(() => { delete el.dataset.justDragged; }, 50); }
      };
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    });
  }

  // ---------- Drag the handle to reorder within a tile (and category) ----------
  function bindReorder() {
    app.querySelectorAll('ul[data-sortable]').forEach(ul => {
      ul.querySelectorAll('.grip').forEach(grip => {
        // Picks up a task and returns handlers to move it and drop it.
        const startDrag = y0 => {
          const li = grip.closest('li'), items = [...ul.children];
          if (items.length < 2) return null;
          const from = items.indexOf(li), rects = items.map(i => i.getBoundingClientRect());
          const step = rects.length > 1 ? rects[1].top - rects[0].top : li.offsetHeight + 8;
          let to = from;
          li.classList.add('lifted');
          if (navigator.vibrate) navigator.vibrate(12);
          return {
            move(y) {
              const dy = y - y0;
              li.style.transform = `translateY(${dy}px)`;
              const mid = rects[from].top + rects[from].height / 2 + dy;
              // The new position is how many of the other tasks now sit above the dragged one.
              to = rects.filter((r, i) => i !== from && r.top + r.height / 2 < mid).length;
              items.forEach((it, i) => {
                if (it === li) return;
                const shift = from < to && i > from && i <= to ? -step : from > to && i >= to && i < from ? step : 0;
                it.style.transform = shift ? `translateY(${shift}px)` : '';
              });
            },
            end() {
              items.forEach(it => { it.style.transform = ''; }); li.classList.remove('lifted');
              if (to === from) return;
              const ids = items.map(i => i.dataset.id);
              const current = Object.fromEntries(ids.map(id => [id, findTask(id)?.order]));
              for (const [id, order] of Object.entries(L.reorder(ids, from, to, current))) B.updateTask(S.gid, id, { order, updatedAt: 'NOW' });
            }
          };
        };
        // Mouse: drag straight away.
        grip.addEventListener('pointerdown', e => {
          if (e.pointerType !== 'mouse' || e.button) return;
          e.preventDefault();
          const d = startDrag(e.clientY); if (!d) return;
          try { grip.setPointerCapture(e.pointerId); } catch (er) {}
          const move = ev => d.move(ev.clientY);
          const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); d.end(); };
          grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
        });
        // Touch: press and hold the handle (about half a second) before the task lifts, so scrolling past it never moves anything.
        const HOLD = 450, SLOP = 10;
        let timer = null, drag = null, x0 = 0, y0 = 0;
        const reset = () => { clearTimeout(timer); timer = null; if (drag) { drag.end(); drag = null; } grip.classList.remove('holding'); };
        grip.addEventListener('touchstart', e => {
          if (e.touches.length !== 1) return reset();
          const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY;
          grip.classList.add('holding');
          timer = setTimeout(() => { timer = null; grip.classList.remove('holding'); drag = startDrag(y0); }, HOLD);
        }, { passive: true });
        grip.addEventListener('touchmove', e => {
          const t = e.touches[0];
          if (drag) { e.preventDefault(); drag.move(t.clientY); return; }
          if (timer && (Math.abs(t.clientX - x0) > SLOP || Math.abs(t.clientY - y0) > SLOP)) { clearTimeout(timer); timer = null; grip.classList.remove('holding'); }
        }, { passive: false });
        grip.addEventListener('touchend', reset);
        grip.addEventListener('touchcancel', reset);
        grip.addEventListener('contextmenu', e => e.preventDefault());
        // Keyboard: arrow keys move the task up or down.
        grip.addEventListener('keydown', e => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          const items = [...ul.children], ids = items.map(i => i.dataset.id), from = ids.indexOf(grip.dataset.id);
          const to = Math.max(0, Math.min(ids.length - 1, from + (e.key === 'ArrowUp' ? -1 : 1)));
          if (to === from) return;
          const current = Object.fromEntries(ids.map(id => [id, findTask(id)?.order]));
          for (const [id, order] of Object.entries(L.reorder(ids, from, to, current))) B.updateTask(S.gid, id, { order, updatedAt: 'NOW' });
          setTimeout(() => app.querySelector(`.grip[data-id="${CSS.escape(grip.dataset.id)}"]`)?.focus(), 30);
        });
      });
    });
  }

  // =====================================================================
  // Sheets: add / edit task, settings
  // =====================================================================
  // ---------- Going back ----------
  // Screens and sheets add a browser history entry, so Android's back button, the back arrow, swiping in from the
  // left edge and pulling a sheet down all go back one step.
  const navStack = [];
  let skipPop = 0;
  function pushNav(kind) { navStack.push(kind); try { history.pushState({ sp: navStack.length }, ''); } catch (e) {} }
  function popNav(kind) {
    // Called when we leave a screen or sheet ourselves: drop its history entry quietly.
    const i = navStack.lastIndexOf(kind);
    if (i < 0) return;
    navStack.splice(i, 1); skipPop++;
    try { history.back(); } catch (e) { skipPop--; }
  }
  addEventListener('popstate', () => {
    if (skipPop) { skipPop--; return; }
    const kind = navStack.pop();
    if (kind === 'sheet') closeSheet(true);
    else if (kind === 'view') goHome(true);
  });
  function goHome(fromHistory) {
    if (!fromHistory) popNav('view');
    closeSheet(fromHistory);
    if (S.group && S.view !== 'setup') { S.view = 'home'; render(); window.scrollTo(0, 0); } else pickGroup();
  }
  function openView(view, draw) {
    if (S.view === 'home' || S.view === 'setup') pushNav('view');
    S.view = view; window.scrollTo(0, 0); draw();
  }
  // The back gesture: whatever is on top goes away.
  function goBack() {
    if (sheetRoot.innerHTML) return closeSheet();
    if (S.view === 'calendar' || S.view === 'done' || S.view === 'shopping' || S.view === 'assistant' || S.view === 'hours') return goHome();
  }

  function openSheet(html, onOpen) {
    const wasOpen = !!sheetRoot.innerHTML;
    if (S.threadUnsub) { S.threadUnsub(); S.threadUnsub = null; }
    sheetRoot.innerHTML = `<div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab" aria-hidden="true"></div>${html}</div>`;
    document.body.style.overflow = 'hidden';
    if (!wasOpen) pushNav('sheet');
    bindSheetPull(sheetRoot.querySelector('.sheet'));
    onOpen && onOpen(sheetRoot.querySelector('.sheet'));
  }
  function closeSheet(fromHistory) {
    if (S.threadUnsub) { S.threadUnsub(); S.threadUnsub = null; }
    if (!sheetRoot.innerHTML) return;
    sheetRoot.innerHTML = ''; document.body.style.overflow = '';
    if (!fromHistory) popNav('sheet');
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && sheetRoot.innerHTML) closeSheet(); });

  // Pull a sheet down (from its top, when it isn't scrolled) to close it.
  function bindSheetPull(sheet) {
    let y0 = null, dy = 0;
    sheet.addEventListener('touchstart', e => {
      if (sheet.scrollTop > 0 || e.target.closest('input, textarea, select, .grip')) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    sheet.addEventListener('touchmove', e => {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (dy > 0 && sheet.scrollTop <= 0) { sheet.style.transition = 'none'; sheet.style.transform = `translateY(${dy}px)`; }
    }, { passive: true });
    sheet.addEventListener('touchend', () => {
      if (y0 == null) return;
      sheet.style.transition = ''; y0 = null;
      if (dy > 110) { sheet.style.transform = 'translateY(100%)'; setTimeout(() => closeSheet(), 150); } else sheet.style.transform = '';
    });
  }

  // Swipe in from the left edge of the screen to go back (like iPhone apps). Works on screens and sheets.
  (function edgeSwipe() {
    const EDGE = 28;
    let x0 = null, y0 = 0, dx = 0, target = null, horizontal = false;
    addEventListener('touchstart', e => {
      const t = e.touches[0];
      const canGoBack = sheetRoot.innerHTML || S.view === 'calendar' || S.view === 'done' || S.view === 'shopping' || S.view === 'hours' || S.view === 'assistant';
      if (!canGoBack || t.clientX > EDGE) { x0 = null; return; }
      x0 = t.clientX; y0 = t.clientY; dx = 0; horizontal = false;
      target = sheetRoot.querySelector('.sheet') || app;
    }, { passive: true });
    addEventListener('touchmove', e => {
      if (x0 == null) return;
      const t = e.touches[0];
      dx = t.clientX - x0;
      if (!horizontal && Math.abs(t.clientY - y0) > Math.abs(dx)) { x0 = null; target.style.transform = ''; return; }
      horizontal = true;
      if (dx > 0) { target.style.transition = 'none'; target.style.transform = `translateX(${dx}px)`; target.style.opacity = String(Math.max(0.4, 1 - dx / innerWidth)); }
    }, { passive: true });
    addEventListener('touchend', () => {
      if (x0 == null) return;
      const el = target; x0 = null;
      el.style.transition = 'transform .16s ease, opacity .16s ease';
      if (dx > Math.min(110, innerWidth * 0.28)) {
        el.style.transform = `translateX(${innerWidth}px)`; el.style.opacity = '0';
        setTimeout(() => { el.style.transition = 'none'; el.style.transform = ''; el.style.opacity = ''; goBack(); requestAnimationFrame(() => { el.style.transition = ''; }); }, 160);
      } else { el.style.transform = ''; el.style.opacity = ''; }
    });
  })();

  const pad = n => String(n).padStart(2, '0');
  const dateStr = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const timeStr = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const at8 = ms => { const d = new Date(ms); d.setHours(8, 0, 0, 0); return d.getTime(); };

  function openTask(id, preset) {
    const x = id ? findTask(id) : null;
    if (id && !x) return;
    const t = now();
    const f = {
      owner: x ? x.owner : S.uid,
      repeat: x ? L.normRepeat(x.repeat) : null
    };
    const kind = !f.repeat ? 'none' : (typeof x.repeat === 'string' ? x.repeat : 'custom');
    const due = x ? L.toMs(x.dueAt) : null;
    const presetDate = !x && preset?.day ? dateStr(preset.day) : '';
    const ownerBtn = (val, label, cls) => `<button type="button" class="${cls}" style="--k:${personColor(val)}" data-owner="${esc(val)}" aria-pressed="${f.owner === val}">${esc(label)}</button>`;
    const ownerBtns = [ownerBtn(S.uid, 'Me', 'o-mine'), ...others().map(o => ownerBtn(o, S.group.names?.[o] || 'Them', 'o-theirs')), ownerBtn('shared', 'Shared', 'o-shared')].join('');
    // New tasks can instead be sent to a linked family that takes suggestions.
    const sendable = x ? [] : (S.links || []).filter(l => l.theyAccept);
    const sharesEvents = (S.links || []).some(l => l.share === 'events');
    const dn = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const wd = f.repeat?.weekdays || (due ? [new Date(due).getDay()] : []);
    const snoozed = x && x.status === 'snoozed';
    // Extra times each day (the Time field is the first), and how it ends.
    const extraTimes = x && L.multiTimes(x) ? L.normTimes(x.dailyTimes).filter(hm => hm !== timeStr(due)) : [];
    const ends = x?.countOf ? 'count' : x?.repeatUntil ? 'date' : 'never';
    const byDay = k => k === 'daily' || (k === 'custom' && (f.repeat?.unit || 'day') === 'day');
    const timeRow = hm => `<div class="extra-time"><input type="time" name="extra" value="${esc(hm)}" aria-label="Another time"><button type="button" class="icon-btn small" data-rm-time aria-label="Remove this time"><span aria-hidden="true">×</span></button></div>`;
    openSheet(`<form id="task-form" class="stack" autocomplete="off">
      <h2>${x ? 'Edit task' : 'Add a task'}</h2>
      <label class="field"><span>What needs doing?</span><input class="title-input" type="text" name="title" maxlength="200" required value="${esc(x?.title || '')}" placeholder="Call the plumber"></label>
      <div class="field"><span>Whose is it?</span><div class="seg" id="owner-seg">${ownerBtns}</div></div>
      ${sendable.length ? `<div class="send-fam"><span class="muted small">Or send it to</span>${sendable.map(l => `<button type="button" class="cat-chip small" data-owner="family:${esc(l.id)}" aria-pressed="false">${esc(l.name)}</button>`).join('')}</div>
        <p class="muted small fam-hint" hidden>They’ll get it as a suggestion and can add it to their plate.</p>` : ''}
      <div class="cat-prio">
        <label class="field"><span>Category</span><input type="text" name="category" maxlength="40" list="cat-list" autocomplete="off" value="${esc(x?.category || (!x && S.cat ? S.cat : ''))}" placeholder="Work, Car, House…">
          <datalist id="cat-list">${allCats().map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <label class="field prio-field"><span>Priority</span><input type="text" name="priority" maxlength="3" autocomplete="off" autocapitalize="characters" value="${esc(x?.priority || '')}" placeholder="—"></label>
      </div>
      <div class="quick-cats">${allCats().slice(0, 8).map(c => `<button type="button" class="cat-chip small" data-qcat="${esc(c)}">${esc(c)}</button>`).join('')}
        <span class="sep"></span>${['1', '2', '3'].map(p => `<button type="button" class="cat-chip small" data-qprio="${p}" aria-label="Priority ${p}">${prio({ priority: p })}</button>`).join('')}</div>
      <details class="more" ${x || presetDate ? 'open' : ''}><summary>Due date, repeat and note</summary><div class="stack">
      <div class="two">
        <label class="field"><span>Due date</span><input type="date" name="date" value="${due ? dateStr(due) : presetDate}"></label>
        <label class="field"><span>Time</span><input type="time" name="time" value="${due ? timeStr(due) : ''}"></label>
      </div>
      <label class="field"><span>Repeat</span><select name="repeat">
        ${[['none', 'Doesn’t repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['custom', 'Custom…']].map(([v, l]) => `<option value="${v}" ${kind === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select></label>
      <div id="custom" class="stack" ${kind === 'custom' ? '' : 'hidden'}>
        <div class="two">
          <label class="field"><span>Every</span><input type="number" name="every" min="1" max="365" value="${f.repeat?.every || 1}"></label>
          <label class="field"><span>Unit</span><select name="unit">${['day', 'week', 'month'].map(u => `<option value="${u}" ${f.repeat?.unit === u ? 'selected' : ''}>${u}s</option>`).join('')}</select></label>
        </div>
        <div class="days" id="days" ${f.repeat?.unit === 'week' ? '' : 'hidden'}>${dn.map((d, i) => `<button type="button" data-day="${i}" aria-pressed="${wd.includes(i)}" aria-label="${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]}">${d}</button>`).join('')}</div>
      </div>
      <div class="field" id="times-row" ${byDay(kind) ? '' : 'hidden'}><span>More times each day</span>
        <div id="extra-times">${extraTimes.map(timeRow).join('')}</div>
        <button type="button" class="btn quiet small add-time" data-add-time>+ Add a time</button>
        <p class="muted small">For things done more than once a day, like medicine morning and evening. The Time above is one of them.</p></div>
      <div id="until-row" class="stack" ${kind === 'none' ? 'hidden' : ''}>
        <label class="field"><span>Ends</span><select name="ends">
          ${[['never', 'Never'], ['date', 'On a date'], ['count', 'After a number of times']].map(([v, l]) => `<option value="${v}" ${ends === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field" id="ends-date" ${ends === 'date' ? '' : 'hidden'}><span>Last day</span><input type="date" name="until" value="${esc(x?.repeatUntil || '')}"></label>
        <label class="field" id="ends-count" ${ends === 'count' ? '' : 'hidden'}><span>How many times in all${x?.countOf ? ` (this is number ${x.countN || 1})` : ''}</span><input type="number" name="count" min="2" max="999" inputmode="numeric" value="${x?.countOf || ''}" placeholder="e.g. 16 doses"></label>
      </div>
      <label class="field"><span>Note</span><textarea name="notes" maxlength="2000" placeholder="Anything the other person should know">${esc(x?.notes || '')}</textarea></label>
      ${sharesEvents ? `<label class="toggle"><span>Share with linked families</span><input type="checkbox" name="familyShare" ${x?.familyShare ? 'checked' : ''}></label>` : ''}
      </div></details>
      <p class="err" id="task-err" hidden></p>
      <div class="actions">
        <button class="btn block" type="submit">${x ? 'Save' : 'Add to the plate'}</button>
        ${x ? `${x.status === 'done'
          ? `<p class="muted small">${esc(nameOf(x.completedBy))} finished this ${esc(L.fmtWhen(x.completedAt, t))}.</p><button type="button" class="btn quiet block" data-act="undone-from-sheet">Mark not done</button>`
          : `<div class="row"><button type="button" class="btn quiet" data-act="done-from-sheet">Mark done</button>
          ${snoozed ? '<button type="button" class="btn quiet" data-act="unsnooze">Bring back now</button>' : '<button type="button" class="btn quiet" data-act="snooze-menu">Snooze</button>'}</div>`}
          <div id="snooze-opts" class="snooze-opts" hidden>
            <button type="button" class="btn line" data-snooze="${at8(t + DAYMS)}">Tomorrow</button>
            <button type="button" class="btn line" data-snooze="${at8(t + ((6 - new Date(t).getDay() + 7) % 7 || 7) * DAYMS)}">Saturday</button>
            <button type="button" class="btn line" data-snooze="${at8(t + ((8 - new Date(t).getDay()) % 7 || 7) * DAYMS)}">Next Monday</button>
            <label class="field" style="flex:1 1 100%"><span>Or pick a date (it comes back at 8am)</span><input type="date" id="snooze-date" min="${dateStr(t + DAYMS)}"></label>
          </div>
          <button type="button" class="btn danger" data-act="delete">Delete task</button>` : ''}
      </div></form>
      ${x ? `<h3 class="thread-title">Comments</h3>${threadHtml('tasks')}` : ''}`, sheet => {
      if (x) bindThread(sheet, 'tasks', x.id);
      const form = sheet.querySelector('#task-form');
      if (!x) setTimeout(() => form.title.focus(), 60);
      const pickOwner = e => {
        const b = e.target.closest('[data-owner]'); if (!b) return;
        f.owner = b.dataset.owner;
        sheet.querySelectorAll('[data-owner]').forEach(o => o.setAttribute('aria-pressed', o === b));
        const fam = f.owner.startsWith('family:');
        const hint = sheet.querySelector('.fam-hint'); if (hint) hint.hidden = !fam;
        sheet.querySelector('#task-form [type=submit]').textContent = fam ? `Send to ${(S.links.find(l => 'family:' + l.id === f.owner) || {}).name || 'family'}` : (x ? 'Save' : 'Add to the plate');
      };
      sheet.querySelector('#owner-seg').onclick = pickOwner;
      sheet.querySelector('.send-fam')?.addEventListener('click', pickOwner);
      sheet.querySelector('.quick-cats').onclick = e => {
        const c = e.target.closest('[data-qcat]'), p = e.target.closest('[data-qprio]');
        if (c) form.category.value = form.category.value === c.dataset.qcat ? '' : c.dataset.qcat;
        if (p) form.priority.value = form.priority.value === p.dataset.qprio ? '' : p.dataset.qprio;
      };
      const syncRepeat = () => {
        const k = form.repeat.value;
        sheet.querySelector('#custom').hidden = k !== 'custom';
        sheet.querySelector('#until-row').hidden = k === 'none';
        sheet.querySelector('#times-row').hidden = !(k === 'daily' || (k === 'custom' && form.unit.value === 'day'));
      };
      form.repeat.onchange = syncRepeat; form.unit.addEventListener('change', syncRepeat);
      form.ends.onchange = () => { sheet.querySelector('#ends-date').hidden = form.ends.value !== 'date'; sheet.querySelector('#ends-count').hidden = form.ends.value !== 'count'; };
      sheet.querySelector('[data-add-time]').onclick = () => {
        const box = sheet.querySelector('#extra-times');
        if (box.children.length >= 7) return;
        box.insertAdjacentHTML('beforeend', timeRow(''));
        box.lastElementChild.querySelector('input').focus();
      };
      sheet.querySelector('#extra-times').onclick = e => { const b = e.target.closest('[data-rm-time]'); if (b) b.parentElement.remove(); };
      form.unit.onchange = () => { sheet.querySelector('#days').hidden = form.unit.value !== 'week'; };
      sheet.querySelector('#days').onclick = e => {
        const b = e.target.closest('[data-day]'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      };
      sheet.querySelector('[data-act=snooze-menu]')?.addEventListener('click', () => { sheet.querySelector('#snooze-opts').hidden = false; });
      sheet.querySelectorAll('[data-snooze]').forEach(b => { b.onclick = () => snooze(x.id, +b.dataset.snooze); });
      sheet.querySelector('#snooze-date')?.addEventListener('change', e => { if (e.target.value) snooze(x.id, at8(new Date(e.target.value + 'T00:00').getTime())); });
      sheet.querySelector('[data-act=done-from-sheet]')?.addEventListener('click', () => { closeSheet(); markDone(x.id); });
      sheet.querySelector('[data-act=undone-from-sheet]')?.addEventListener('click', () => { closeSheet(); undoDone(x.id); });
      sheet.querySelector('[data-act=unsnooze]')?.addEventListener('click', () => unsnooze(x.id));
      sheet.querySelector('[data-act=delete]')?.addEventListener('click', () => {
        const keep = { ...x, createdBy: S.uid, createdAt: 'NOW' }; delete keep.id;
        B.deleteTask(S.gid, x.id); closeSheet();
        toast('Deleted.', 'Undo', () => B.setTask(S.gid, x.id, keep));
      });
      form.onsubmit = e => {
        e.preventDefault();
        try { saveTask(); } catch (er) {
          // Never fail silently: say what went wrong (and log it) so it can be reported.
          console.error('saving the task failed', er);
          const err = sheet.querySelector('#task-err'); err.hidden = false;
          err.textContent = `Couldn’t save: ${er && er.message ? er.message : er}. Please send a screenshot of this.`;
        }
      };
      const saveTask = () => {
        const title = form.title.value.trim();
        if (!title) return;
        let dueAt = null;
        if (form.date.value) dueAt = new Date(`${form.date.value}T${form.time.value || '09:00'}`).getTime();
        else if (form.time.value) { // a time with no date means the next time that clock time comes round
          dueAt = new Date(`${dateStr(now())}T${form.time.value}`).getTime();
          if (dueAt <= now()) dueAt += DAYMS;
        }
        let repeat = form.repeat.value;
        if (repeat === 'custom') {
          const days = [...sheet.querySelectorAll('[data-day][aria-pressed=true]')].map(b => +b.dataset.day);
          repeat = { every: Math.max(1, Math.min(365, +form.every.value || 1)), unit: form.unit.value };
          if (repeat.unit === 'week' && days.length) repeat.weekdays = days;
        }
        if (repeat !== 'none' && !dueAt) {
          const err = sheet.querySelector('#task-err'); err.hidden = false; err.textContent = 'Pick a due date so we know when it repeats.'; return;
        }
        const showErr = m => { const err = sheet.querySelector('#task-err'); err.hidden = false; err.textContent = m; };
        // Several times a day: the Time field plus the extra ones, when it repeats by days.
        const rule = L.normRepeat(repeat);
        let dailyTimes = null;
        if (rule && rule.unit === 'day') {
          const extras = [...sheet.querySelectorAll('[name=extra]')].map(i => i.value).filter(Boolean);
          if (extras.length) {
            if (!form.time.value) return showErr('Set the Time too: it’s the first of the times each day.');
            const all = L.normTimes([form.time.value, ...extras]);
            if (all.length > 1) dailyTimes = all;
          }
        }
        // A new one whose first time today has passed starts at the next of its times instead.
        if (dailyTimes && !x && dueAt < now()) {
          const next = L.nextFor({ dueAt: now(), repeat, dailyTimes }, now());
          if (next) dueAt = next;
        }
        const ends = repeat === 'none' ? 'never' : form.ends.value;
        const repeatUntil = ends === 'date' && L.validUntil(form.until.value) ? form.until.value : null;
        if (ends === 'date' && !repeatUntil) return showErr('Pick the last day, or choose Never.');
        if (repeatUntil && repeatUntil < dateStr(dueAt)) return showErr('The end date is before the first one is due.');
        let countOf = null, countN = null;
        if (ends === 'count') {
          countOf = Math.round(+form.count.value);
          countN = x?.countOf ? (x.countN || 1) : 1;
          if (!(countOf >= 2 && countOf <= 999)) return showErr('Say how many times in all (2 or more).');
          if (countOf < countN) return showErr(`This is already number ${countN}, so it can’t end after ${countOf}.`);
        }
        if (f.owner.startsWith('family:')) {
          const to = f.owner.slice(7), fam = S.links.find(l => l.id === to);
          const btn = form.querySelector('[type=submit]'); btn.disabled = true;
          B.call('sendSuggestion', { toGroupId: to, title, notes: form.notes.value.trim(), dueAt, repeat: typeof repeat === 'string' ? repeat : 'none' })
            .then(() => { closeSheet(); toast(`Sent to ${fam ? fam.name : 'them'}. They’ll approve it.`); })
            .catch(er => { btn.disabled = false; toast(er.message && !/internal/i.test(er.message) ? er.message : 'Couldn’t send that. Check your connection and try again.'); });
          return;
        }
        const data = {
          title, notes: form.notes.value.trim(), owner: f.owner,
          category: form.category.value.trim().slice(0, 40), priority: form.priority.value.trim().slice(0, 3),
          claimedBy: f.owner === 'shared' ? (x?.owner === 'shared' ? (x.claimedBy || null) : null) : null,
          dueAt, repeat, repeatUntil, dailyTimes, countOf, countN, updatedAt: 'NOW', notifyOnly: null, notifyKind: null
        };
        if (form.familyShare) data.familyShare = form.familyShare.checked;
        if (x) {
          const status = x.status === 'done' ? 'done' : x.status;
          data.notifyAt = L.notifyAtFor({ ...x, ...data, status }, now());
          B.updateTask(S.gid, x.id, data);
          toast('Saved.');
        } else {
          Object.assign(data, { status: 'open', createdBy: S.uid, createdAt: 'NOW' });
          data.notifyAt = L.notifyAtFor(data, now());
          const where = f.owner === 'shared' ? 'Shared' : f.owner === S.uid ? 'your plate' : `${nameOf(f.owner)}’s plate`;
          B.setTask(S.gid, B.newId(S.gid), data);
          toast(`Added to ${where}.`);
        }
        closeSheet();
      };
    });
  }

  // ---------- Settings ----------
  function pushState() {
    if (PREVIEW) return 'preview';
    if (isIOS && !standalone) return 'ios-install';
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
    if (!C.vapidKey) return 'no-key';
    if (Notification.permission === 'denied') return 'blocked';
    if (Notification.permission === 'granted') { let tok = ''; try { tok = localStorage.getItem('sp_token') || ''; } catch (e) {} return tok ? 'on' : 'off'; }
    return 'off';
  }

  function pushSection() {
    const st = pushState();
    const body = {
      preview: '<p class="muted small">Notifications are off in the preview.</p>',
      'ios-install': `<p>On iPhone, notifications work once Shared Plate is on your home screen:</p>
        <ol class="steps"><li>Tap the Share button at the bottom of Safari.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
        <li>Open Shared Plate from your home screen and come back here.</li></ol><p class="muted small">Needs iOS 16.4 or newer.</p>`,
      unsupported: '<p class="muted small">This browser can’t show notifications. On Android use Chrome; on iPhone add the app to your home screen from Safari.</p>',
      'no-key': '<p class="muted small">Notifications aren’t set up yet (the Web Push key in config.js is empty).</p>',
      blocked: `<p>Notifications are blocked for Shared Plate. ${isIOS ? 'Open iPhone Settings → Notifications → Shared Plate and allow them.' : 'Allow them in your browser’s site settings, then come back.'}</p>`,
      on: '<p>Reminders come to this phone when tasks are due and when snoozed tasks come back.</p><button class="btn line" data-act="push-off">Turn off on this phone</button>',
      off: '<p>Get a reminder on this phone when a task is due or a snoozed task comes back.</p><button class="btn block" data-act="push-on">Turn on notifications</button>'
    }[st];
    return `<section class="settings-section" id="push-section"><h3>Notifications</h3>${body}</section>`;
  }

  function openSettings(focus) {
    const q = S.profile.quiet || { enabled: true, start: '22:00', end: '07:00' };
    const p = S.profile.prefs || {};
    const link = `${location.origin}/#join=${S.group.inviteCode}`;
    const mem = members().map(u => `<li><span>${esc(S.group.names?.[u] || 'Someone')}${u === S.uid ? ' (you)' : ''}${S.group.members[u] === 'owner' ? ', owner' : ''}</span>
      ${isOwner() && u !== S.uid ? `<button class="link" data-remove="${esc(u)}">Remove</button>` : ''}</li>`).join('');
    openSheet(`<div class="stack">
      <h2>Settings</h2>
      ${pushSection()}
      <section class="settings-section"><h3>Quiet hours</h3>
        <label class="toggle"><span>Hold reminders overnight</span><input type="checkbox" id="q-on" ${q.enabled !== false ? 'checked' : ''}></label>
        <div class="two"><label class="field"><span>From</span><input type="time" id="q-start" value="${esc(q.start || '22:00')}"></label>
        <label class="field"><span>Until</span><input type="time" id="q-end" value="${esc(q.end || '07:00')}"></label></div>
        <p class="muted small">Reminders that land in quiet hours arrive when they end. This is just for you.</p>
        <label class="toggle"><span>When a task is due</span><input type="checkbox" id="p-due" ${p.due !== false ? 'checked' : ''}></label>
        <label class="toggle"><span>When a snoozed task comes back</span><input type="checkbox" id="p-back" ${p.back !== false ? 'checked' : ''}></label>
        <label class="toggle"><span>When someone comments</span><input type="checkbox" id="p-comments" ${p.comments !== false ? 'checked' : ''}></label>
        <label class="toggle"><span>Linked family suggestions and answers</span><input type="checkbox" id="p-family" ${p.family !== false ? 'checked' : ''}></label>
      </section>
      <section class="settings-section" id="calendar-settings"><h3>Calendar</h3>
        ${Hb && Hb.supported ? `<label class="toggle"><span>Show Hebrew dates and holidays</span><input type="checkbox" id="p-hebrew" ${hebOn() ? 'checked' : ''}></label>
        <p class="muted small">Yamim Tovim, fasts, Chanukah, Purim and Rosh Chodesh, as kept outside Israel.</p>
        <p class="shabbos-note small">While this is on, you get <b>no notifications on Shabbos or Yom Tov</b>: none from an hour before sunset until 1½ hours after sunset when it ends. Task reminders that fall then arrive afterward. Times are worked out from your phone’s time zone.</p>
        <label class="toggle"><span>Show the weekly parsha</span><input type="checkbox" id="p-parsha" ${parshaOn() ? 'checked' : ''}></label>
        <label class="toggle"><span>Show the Daf Yomi</span><input type="checkbox" id="p-daf" ${dafOn() ? 'checked' : ''}></label>
        <div id="daf-rem">${dafRemHtml()}</div>` : '<p class="muted small">This browser can’t show Hebrew dates.</p>'}
        <div id="feed-box">${feedHtml()}</div>
      </section>
      <section class="settings-section" id="families"><h3>Linked families</h3>
        <div id="links-box">${linksHtml()}</div>
      </section>
      <section class="settings-section" id="claude"><h3>Connect to Claude</h3>
        <div id="claude-box">${claudeHtml()}</div>
      </section>
      <section class="settings-section" id="colors"><h3>Colors</h3>
        <p class="muted small">Used in the lanes and the calendar, on everyone’s phone.</p>
        ${[...members(), 'shared'].map(k => `<div class="color-row" data-key="${esc(k)}">
          <span class="color-name"><i class="dot" style="background:${personColor(k)}"></i>${esc(k === 'shared' ? 'Shared' : (S.group.names?.[k] || 'Someone') + (k === S.uid ? ' (you)' : ''))}</span>
          <div class="swatches" role="group" aria-label="Color for ${esc(k === 'shared' ? 'shared tasks' : S.group.names?.[k] || 'this person')}">
            ${PALETTE.map(c => `<button type="button" class="swatch" style="background:${c}" data-color="${c}" aria-label="${c}" aria-pressed="${customColor(k) === c}"></button>`).join('')}
            <label class="swatch custom" aria-label="Custom color"><input type="color" value="${customColor(k) || '#888888'}" data-custom></label>
          </div></div>`).join('')}
        <button class="link" data-act="colors-reset" ${S.group.colors && Object.keys(S.group.colors).length ? '' : 'hidden'}>Back to the original colors</button>
      </section>
      <section class="settings-section" id="invite"><h3>${esc(S.group.name)}</h3>
        <ul class="members">${mem}</ul>
        <p class="muted small">Invite someone with this code or link:</p>
        <div class="code">${esc(S.group.inviteCode)}</div>
        <button class="btn quiet" data-act="share-invite" data-link="${esc(link)}">Share invite link</button>
        ${isOwner() ? `<label class="field"><span>Household name</span><input type="text" id="g-name" maxlength="60" value="${esc(S.group.name)}"></label>
          <button class="link" data-act="new-code">Make a new code (the old one stops working)</button>` : '<button class="link" data-act="leave">Leave this household</button>'}
      </section>
      <section class="settings-section"><h3>Import tasks</h3>
        <p class="muted small">Paste an import code or link to add a list of tasks to your plate.</p>
        <textarea id="import-code" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Import code"></textarea>
        <button class="btn quiet" data-act="import-preview">Preview</button>
      </section>
      <section class="settings-section"><h3>You</h3>
        <label class="field"><span>Your name in this household</span><input type="text" id="my-name" maxlength="60" value="${esc(myName())}"></label>
        <p class="muted small">Signed in as ${esc(S.email)}</p>
        <button class="btn line" data-act="signout">Sign out</button>
      </section>
      <button class="btn block" data-act="close">Done</button>
    </div>`, sheet => {
      const saveQuiet = () => B.saveProfile({
        quiet: { enabled: sheet.querySelector('#q-on').checked, start: sheet.querySelector('#q-start').value || '22:00', end: sheet.querySelector('#q-end').value || '07:00' },
        prefs: { due: sheet.querySelector('#p-due').checked, back: sheet.querySelector('#p-back').checked, comments: sheet.querySelector('#p-comments').checked, family: sheet.querySelector('#p-family').checked }
      }).catch(e => fail(e, 'save quiet hours'));
      ['#q-on', '#q-start', '#q-end', '#p-due', '#p-back', '#p-comments', '#p-family'].forEach(s => sheet.querySelector(s).addEventListener('change', saveQuiet));
      bindDafRem(sheet);
      [['#p-hebrew', 'hebrew'], ['#p-parsha', 'parsha'], ['#p-daf', 'daf']].forEach(([sel, key]) => sheet.querySelector(sel)?.addEventListener('change', e => {
        S.profile.prefs = { ...(S.profile.prefs || {}), [key]: e.target.checked };
        if (key === 'daf') { const box = sheet.querySelector('#daf-rem'); box.innerHTML = dafRemHtml(); bindDafRem(sheet); }
        B.saveProfile({ prefs: { [key]: e.target.checked } }).catch(er => fail(er, 'save that setting'));
        render();
      }));
      sheet.querySelector('#my-name').addEventListener('change', e => {
        const v = e.target.value.trim().slice(0, 60); if (!v) return;
        B.updateGroup(S.gid, { [`names.${S.uid}`]: v }).catch(er => fail(er, 'save your name'));
        B.saveProfile({ displayName: v }).catch(() => {});
      });
      sheet.querySelector('#g-name')?.addEventListener('change', e => {
        const v = e.target.value.trim().slice(0, 60); if (v) B.updateGroup(S.gid, { name: v }).catch(er => fail(er, 'rename the household'));
      });
      sheet.querySelectorAll('[data-remove]').forEach(b => {
        b.onclick = () => {
          const u = b.dataset.remove;
          if (!confirm(`Remove ${S.group.names?.[u] || 'this person'} from the household? Their tasks stay.`)) return;
          B.updateGroup(S.gid, { [`members.${u}`]: undefined, [`names.${u}`]: undefined }).then(() => { closeSheet(); openSettings(); }).catch(er => fail(er, 'remove them'));
        };
      });
      const setColor = (key, c) => {
        if (!HEX.test(c)) return;
        c = c.toLowerCase();
        const r = sheet.querySelector(`.color-row[data-key="${CSS.escape(key)}"]`);
        r.querySelectorAll('[data-color]').forEach(b => b.setAttribute('aria-pressed', b.dataset.color === c));
        r.querySelector('.dot').style.background = c;
        sheet.querySelector('[data-act=colors-reset]').hidden = false;
        B.updateGroup(S.gid, { [`colors.${key}`]: c }).then(() => refreshColors(sheet)).catch(er => fail(er, 'save the color'));
      };
      sheet.querySelectorAll('.color-row').forEach(r => {
        r.addEventListener('click', e => { const b = e.target.closest('[data-color]'); if (b) setColor(r.dataset.key, b.dataset.color); });
        r.querySelector('[data-custom]').addEventListener('change', e => setColor(r.dataset.key, e.target.value));
      });
      if (focus) sheet.querySelector('#' + focus)?.scrollIntoView({ block: 'start' });
    });
  }

  // ---------- Calendar feed (Google Calendar / Apple Calendar) ----------
  function feedUrls(who) {
    const token = S.profile.feedToken;
    const https = `${location.origin}/cal/${token}.ics${who === 'all' ? '?who=all' : ''}`;
    const webcal = https.replace(/^https?:/, 'webcal:');
    return { https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
  }
  function feedHtml() {
    if (!S.profile.feedToken) return `<div class="feed">
      <h4>Show tasks in your calendar</h4>
      <p class="muted small">Get a private link that Google Calendar or Apple Calendar can subscribe to. Tasks with a due date show up there and stay up to date.</p>
      <button class="btn quiet" data-act="feed-make">Make a calendar link</button></div>`;
    const who = S.feedWho || 'mine', u = feedUrls(who);
    return `<div class="feed">
      <h4>Show tasks in your calendar</h4>
      <div class="seg" role="group" aria-label="Which tasks">
        <button type="button" data-act="feed-who" data-who="mine" aria-pressed="${who === 'mine'}">Mine and shared</button>
        <button type="button" data-act="feed-who" data-who="all" aria-pressed="${who === 'all'}">Everyone’s</button>
      </div>
      <a class="btn block" href="${esc(u.webcal)}">Add to Apple Calendar</a>
      <a class="btn quiet block" href="${esc(u.google)}" target="_blank" rel="noopener">Add to Google Calendar</a>
      <button class="btn line block" data-act="feed-copy" data-url="${esc(u.https)}">Copy link</button>
      <p class="muted small">Calendars check for changes on their own schedule: Apple about every hour, Google every few hours. In Google Calendar on a phone, open the link in a browser, since the app can’t add calendars by link.</p>
      <p class="muted small">Anyone with the link can see these tasks. <button class="link" data-act="feed-off">Turn off this link</button></p></div>`;
  }
  // ---------- Claude connector (one private link per person) ----------
  function claudeHtml() {
    const token = S.profile.claudeToken;
    if (!token) return `<p class="muted small">Add and check tasks by asking Claude, like “remind Leah to call the plumber Tuesday at 10”. Each of you makes your own link on your own phone, so Claude knows who “me” is.</p>
      <button class="btn quiet" data-act="claude-make">Make my Claude link</button>`;
    const url = `${location.origin}/mcp/${token}`;
    return `<label class="field"><span>Your Claude link</span><input type="text" readonly value="${esc(url)}" id="claude-url" onclick="this.select()"></label>
      <button class="btn block" data-act="claude-copy" data-url="${esc(url)}">Copy link</button>
      <ol class="steps small">
        <li>Open <b>claude.ai</b> (on a computer, or in your phone’s browser) and go to <b>Customize → Connectors</b>.</li>
        <li>Tap <b>+ Add</b>, then <b>Add custom connector</b>. Name it <b>Shared Plate</b> and paste your link.</li>
        <li>Tap <b>Continue</b>, choose <b>No sign in</b>, then <b>Add</b>.</li>
        <li>In a chat, turn it on under <b>+ → Connectors</b>, then ask away.</li>
      </ol>
      <p class="muted small">The link is yours only: tasks added through it count as added by you. Anyone with it can see and change your household’s tasks, so keep it private. <button class="link" data-act="claude-off">Turn off this link</button></p>`;
  }
  const refreshClaude = () => { const box = $('#claude-box'); if (box) box.innerHTML = claudeHtml(); };

  const refreshFeed = () => { const box = $('#feed-box'); if (box) box.innerHTML = feedHtml(); };
  function makeFeedToken() {
    const a = new Uint8Array(24); crypto.getRandomValues(a);
    return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // ---------- Daily Daf Yomi reminder (shown when Show the Daf Yomi is on) ----------
  const DAYNAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbos'];
  const dafRem = () => ({ enabled: false, same: true, time: '21:00', days: {}, ...((S.profile.prefs || {}).dafReminder || {}) });
  function dafRemHtml() {
    if (!dafOn()) return '';
    const r = dafRem();
    return `<div class="daf-rem">
      <label class="toggle"><span>Daily Daf Yomi reminder</span><input type="checkbox" id="daf-on" ${r.enabled ? 'checked' : ''}></label>
      ${r.enabled ? `<div class="seg" role="group" aria-label="Reminder time">
          <button type="button" data-daf-mode="same" aria-pressed="${r.same !== false}" aria-label="Same time every day">One time</button>
          <button type="button" data-daf-mode="days" aria-pressed="${r.same === false}" aria-label="A different time each day">Each day</button></div>
        ${r.same !== false
          ? `<label class="field"><span>Remind me at</span><input type="time" id="daf-time" value="${esc(r.time || '21:00')}"></label>`
          : `<div class="day-times">${DAYNAMES.map((n, i) => i === 6 && hebOn()
              ? `<div class="day-time"><span>${n}</span><span class="muted small">No reminder on Shabbos</span></div>`
              : `<label class="day-time"><span>${n}</span><input type="time" data-day="${i}" value="${esc((r.days || {})[i] || '')}" aria-label="${n} reminder time"></label>`).join('')}</div>
             <p class="muted small">Leave a day empty for no reminder that day.</p>`}
        <p class="muted small">The reminder tells you the day’s daf. Notifications need to be on for this phone (above).${hebOn() ? ' None are sent on Shabbos or Yom Tov, so pick a Friday or Erev Yom Tov time that’s before sunset.' : ''}</p>` : ''}
    </div>`;
  }
  function saveDafRem(patch) {
    const next = { ...dafRem(), ...patch };
    S.profile.prefs = { ...(S.profile.prefs || {}), dafReminder: next };
    B.saveProfile({ prefs: { dafReminder: next } }).catch(er => fail(er, 'save the reminder'));
  }
  function bindDafRem(sheet) {
    const box = sheet.querySelector('#daf-rem'); if (!box) return;
    const redraw = () => { box.innerHTML = dafRemHtml(); bindDafRem(sheet); };
    box.querySelector('#daf-on')?.addEventListener('change', e => { saveDafRem({ enabled: e.target.checked }); redraw(); });
    box.querySelectorAll('[data-daf-mode]').forEach(b => b.addEventListener('click', () => {
      const same = b.dataset.dafMode === 'same', r = dafRem();
      // Switching to "Different each day" fills every day with the current time, so only the days that differ need changing.
      const days = same ? r.days : Object.fromEntries(DAYNAMES.map((n, i) => [i, r.time || '21:00']));
      saveDafRem({ same, days }); redraw();
    }));
    box.querySelector('#daf-time')?.addEventListener('change', e => saveDafRem({ time: e.target.value || '21:00' }));
    box.querySelectorAll('[data-day]').forEach(inp => inp.addEventListener('change', () => {
      saveDafRem({ days: { ...(dafRem().days || {}), [inp.dataset.day]: inp.value || '' } });
    }));
  }

  // Repaints the Colors section after a change, without closing Settings.
  function refreshColors(sheet) {
    setTimeout(() => {
      sheet.querySelectorAll('.color-row').forEach(r => {
        const k = r.dataset.key;
        r.querySelector('.dot').style.background = personColor(k);
        r.querySelectorAll('[data-color]').forEach(b => b.setAttribute('aria-pressed', customColor(k) === b.dataset.color));
      });
    }, 50);
  }

  async function enablePush() {
    const btn = $('[data-act=push-on]'); if (btn) btn.disabled = true;
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Notifications weren’t allowed.'); return refreshPushSection(); }
      const tok = await getPushToken();
      if (tok) toast('Notifications are on for this phone.');
    } catch (e) { fail(e, 'turn on notifications'); }
    refreshPushSection();
  }

  async function getPushToken() {
    if (PREVIEW || !window.firebase?.messaging || !C.vapidKey) return null;
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const token = await firebase.messaging().getToken({ vapidKey: C.vapidKey, serviceWorkerRegistration: reg });
    if (!token) return null;
    await B.saveToken(token, isIOS ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'web');
    try { localStorage.setItem('sp_token', token); } catch (e) {}
    if (!window.__spOnMsg) {
      window.__spOnMsg = true;
      firebase.messaging().onMessage(m => toast(m.notification?.title || 'Reminder'));
    }
    return token;
  }

  // Keeps this phone's token fresh each time the app opens (tokens can change).
  function refreshPushToken() {
    if (PREVIEW || !C.vapidKey || (isIOS && !standalone) || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    getPushToken().catch(() => {});
  }

  async function disablePush() {
    let tok = ''; try { tok = localStorage.getItem('sp_token') || ''; } catch (e) {}
    try {
      if (tok) await B.dropToken(tok);
      await firebase.messaging().deleteToken().catch(() => {});
      try { localStorage.removeItem('sp_token'); } catch (e) {}
      toast('Notifications are off for this phone.');
    } catch (e) { fail(e, 'turn off notifications'); }
    refreshPushSection();
  }
  function refreshPushSection() { const s = $('#push-section'); if (s) s.outerHTML = pushSection(); }

  // ---------- Import a list of tasks ----------
  // An import code is base64url JSON: { v: 1, tasks: [{ title, status: open|snoozed|done, back: 'YYYY-MM-DD', due: 'YYYY-MM-DD[THH:MM]', notes, owner: 'me'|'shared' }] }.
  // Everything lands on the importer's plate unless owner is 'shared'. Open tasks already on the plate (same title) are skipped.
  function parseImport(text) {
    let raw = String(text || '').trim();
    const m = /import=([A-Za-z0-9_-]+)/.exec(raw); if (m) raw = m[1];
    let data;
    try {
      if (raw.startsWith('{')) data = JSON.parse(raw);
      else {
        const bin = atob(raw.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, ''));
        data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
      }
    } catch (e) { return null; }
    const list = Array.isArray(data) ? data : data && data.tasks;
    if (!Array.isArray(list)) return null;
    const day = (s, h) => { const r = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(s || ''); return r ? new Date(+r[1], r[2] - 1, +r[3], r[4] != null ? +r[4] : h, r[5] != null ? +r[5] : 0).getTime() : null; };
    return list.slice(0, 200).map(x => {
      const title = String(x.title || '').trim().slice(0, 200);
      if (!title) return null;
      let status = ['open', 'snoozed', 'done'].includes(x.status) ? x.status : 'open';
      const back = day(x.back, 8);
      if (status === 'snoozed' && !(back > now())) status = 'open';
      return { title, status, back: status === 'snoozed' ? back : null, due: day(x.due, 9), notes: String(x.notes || '').slice(0, 2000), shared: x.owner === 'shared',
        category: String(x.category || '').trim().slice(0, 40), priority: String(x.priority || '').trim().slice(0, 3) };
    }).filter(Boolean);
  }

  function openImport(text) {
    const items = parseImport(text);
    if (!items) return toast('That import code isn’t complete. Copy the whole code and try again.');
    const have = new Set(S.open.map(x => x.title.trim().toLowerCase()));
    const fresh = items.filter(x => !have.has(x.title.toLowerCase()));
    const skipped = items.length - fresh.length;
    const n = k => fresh.filter(x => x.status === k).length;
    const t = now();
    openSheet(`<div class="stack">
      <h2>Add ${fresh.length} ${fresh.length === 1 ? 'task' : 'tasks'}?</h2>
      <p class="muted">${n('open')} open, ${n('snoozed')} snoozed and ${n('done')} already done (those go to Completed).
        They go on your plate${fresh.some(x => x.shared) ? ', except the ones marked shared' : ''}.${skipped ? ` ${skipped} already on the plate will be skipped.` : ''}</p>
      <ul class="list import-list">${fresh.map(x => `<li class="row-wrap lane ${x.shared ? 'shared' : 'mine'}"><div class="task" style="grid-template-columns:1fr">
        <div class="body"><div class="title" ${x.status === 'done' ? 'style="text-decoration:line-through"' : ''}>${esc(x.title)}</div>
        <div class="meta">${x.status === 'snoozed' ? `<span>Back ${esc(L.fmtWhen(x.back, t))}</span>` : ''}${x.due ? `<span>Due ${esc(L.fmtWhen(x.due, t))}</span>` : ''}${x.status === 'done' ? '<span>Done</span>' : ''}${x.notes ? '<span>Note</span>' : ''}</div></div></div></li>`).join('')}</ul>
      <button class="btn block" data-act="import-go" ${fresh.length ? '' : 'disabled'}>Add ${fresh.length} to the plate</button>
      <button class="btn quiet block" data-act="close">Cancel</button>
    </div>`, sheet => {
      sheet.querySelector('[data-act=import-go]').onclick = () => {
        for (const x of fresh) {
          const d = {
            title: x.title, notes: x.notes, owner: x.shared ? 'shared' : S.uid, claimedBy: null, status: x.status,
            dueAt: x.due, repeat: 'none', createdBy: S.uid, createdAt: 'NOW', updatedAt: 'NOW', category: x.category, priority: x.priority
          };
          if (x.status === 'snoozed') d.showAgainOn = x.back;
          if (x.status === 'done') { d.completedAt = 'NOW'; d.completedBy = S.uid; }
          d.notifyAt = L.notifyAtFor({ ...d, showAgainOn: x.back }, now());
          B.setTask(S.gid, B.newId(S.gid), d);
        }
        closeSheet();
        toast(`Added ${fresh.length} ${fresh.length === 1 ? 'task' : 'tasks'}.`);
      };
    });
  }

  // ---------- Deep links from notifications: #task=groupId/taskId ----------
  function openDeepLink() {
    if (/inbox/.test(location.hash) && (S.inbox || []).length) { history.replaceState(null, '', location.pathname + location.search); return openInbox(); }
    const sm = /shop=([^&]+)/.exec(location.hash);
    if (sm) {
      const [gid, iid] = decodeURIComponent(sm[1]).split('/');
      if (gid !== S.gid) { if ((S.profile.groupIds || []).includes(gid)) startGroup(gid); return; }
      if (!(S.shop || []).some(i => i.id === iid)) return; // wait for the list to load
      history.replaceState(null, '', location.pathname + location.search);
      if (S.view !== 'shopping') openView('shopping', renderShopping);
      return openShopChat(iid);
    }
    const m = /task=([^&]+)/.exec(location.hash);
    if (!m) return;
    const [gid, tid] = decodeURIComponent(m[1]).split('/');
    if (gid !== S.gid) { if ((S.profile.groupIds || []).includes(gid)) { startGroup(gid); } return; }
    history.replaceState(null, '', location.pathname + location.search);
    if (findTask(tid)) openTask(tid);
  }
  addEventListener('hashchange', () => { if (S.loaded) openDeepLink(); });

  // =====================================================================
  // Clicks
  // =====================================================================
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const task = el.closest('.task');
    if (task?.dataset.justDragged || task?.dataset.swiped) return;
    const id = el.dataset.id, act = el.dataset.act;
    switch (act) {
      case 'google': return signInGoogle();
      case 'welcome': return renderWelcome();
      case 'signout': return B ? B.signOut() : firebase.auth().signOut().then(() => location.reload());
      case 'add': return openTask(null);
      case 'edit': return openTask(id);
      case 'done': return markDone(id);
      case 'take': return take(id);
      case 'undo': return undoDone(id);
      case 'settings': return openSettings();
      case 'close': return closeSheet();
      case 'show-done': return openView('done', renderDone);
      case 'cat': S.cat = el.dataset.cat; try { localStorage.setItem('sp_cat', S.cat); } catch (er) {} return render();
      case 'feed-make': {
        const token = makeFeedToken();
        el.disabled = true;
        return B.createFeed(token, S.gid).then(() => { S.profile.feedToken = token; refreshFeed(); }).catch(er => { el.disabled = false; fail(er, 'make the link'); });
      }
      case 'claude-make': {
        const token = makeFeedToken();
        el.disabled = true;
        return B.createConnector(token, S.gid).then(() => { S.profile.claudeToken = token; refreshClaude(); }).catch(er => { el.disabled = false; fail(er, 'make the link'); });
      }
      case 'claude-copy': return navigator.clipboard?.writeText(el.dataset.url).then(() => toast('Claude link copied.'), () => { $('#claude-url')?.select(); toast('Select the link and copy it.'); });
      case 'claude-off':
        if (!confirm('Turn off your Claude link? Claude won’t be able to reach Shared Plate until you make a new one.')) return;
        return B.deleteConnector(S.profile.claudeToken).then(() => { S.profile.claudeToken = null; refreshClaude(); toast('Claude link turned off.'); }).catch(er => fail(er, 'turn off the link'));
      case 'feed-who': S.feedWho = el.dataset.who; return refreshFeed();
      case 'feed-copy': return navigator.clipboard?.writeText(el.dataset.url).then(() => toast('Calendar link copied.'), () => toast(el.dataset.url));
      case 'feed-off':
        if (!confirm('Turn off this calendar link? Calendars subscribed to it will stop updating.')) return;
        return B.deleteFeed(S.profile.feedToken).then(() => { S.profile.feedToken = null; refreshFeed(); toast('Calendar link turned off.'); }).catch(er => fail(er, 'turn off the link'));
      case 'inbox': return openInbox();
      case 'link-make': return openLinkMake();
      case 'link-enter': return openLinkEnter();
      case 'link-edit': return openLinkEdit(id);
      case 'share-link-code': {
        const text = `Link our households on Shared Plate: Settings → Linked families → Enter a link code → ${el.dataset.code}`;
        if (navigator.share) return navigator.share({ title: 'Shared Plate', text }).catch(() => {});
        return navigator.clipboard?.writeText(text).then(() => toast('Copied.'), () => toast(el.dataset.code));
      }
      case 'shopping': S.shopFilter = ''; return openView('shopping', renderShopping);
      case 'shop-toggle': {
        const x = (S.shop || []).find(i => i.id === id); if (!x) return;
        if (navigator.vibrate) navigator.vibrate(8);
        return B.updateItem(S.gid, id, x.checked ? { checked: false, checkedBy: null, checkedAt: null } : { checked: true, checkedBy: S.uid, checkedAt: 'NOW' });
      }
      case 'shop-edit': return openShopItem(id);
      case 'shop-chat': return openShopChat(id);
      case 'shop-to': S.shopList = el.dataset.list; try { localStorage.setItem('sp_shoplist', S.shopList); } catch (er) {} renderShopping(); return $('#shop-add input')?.focus();
      case 'shop-filter': S.shopFilter = el.dataset.list; return renderShopping();
      case 'shop-newlist': {
        const n = (prompt('Name the new list (for example Costco or Pharmacy)') || '').trim().slice(0, 40);
        if (!n) return;
        S.newLists = [...(S.newLists || []), n]; S.shopList = n;
        return renderShopping();
      }
      case 'shop-delete': {
        const x = (S.shop || []).find(i => i.id === el.dataset.id); if (!x) return;
        const keep = { ...x }; delete keep.id;
        B.deleteItem(S.gid, x.id); closeSheet();
        return toast(`Deleted ${x.name}.`, 'Undo', () => B.setItem(S.gid, x.id, keep));
      }
      case 'shop-clear': {
        const gone = (S.shop || []).filter(x => x.checked && sameList(x.list, el.dataset.list));
        gone.forEach(x => B.deleteItem(S.gid, x.id));
        return toast(`Cleared ${gone.length} checked ${gone.length === 1 ? 'item' : 'items'}.`, 'Undo', () => gone.forEach(x => { const k = { ...x }; delete k.id; B.setItem(S.gid, x.id, k); }));
      }
      case 'chat-example': return askClaude(el.dataset.text);
      case 'hours': return openView('hours', renderHours);
      case 'hrs-who': S.hrsWho = el.dataset.uid; return renderHours();
      case 'hrs-client': S.hrsClient = el.dataset.id; setPref('sp_client', S.hrsClient); return renderHours();
      case 'hrs-period': S.hrsPeriod = el.dataset.key; return renderHours();
      case 'hrs-filter': S.hrsFilter = S.hrsFilter === el.dataset.id ? '' : el.dataset.id; return renderHours();
      case 'hrs-start': return startTimer();
      case 'hrs-stop': if (sheetRoot.innerHTML) closeSheet(); return stopTimer(el.dataset.id);
      case 'hrs-log': return openHours();
      case 'hrs-edit': return openHours(el.dataset.id);
      case 'hrs-delete': {
        const e = (S.hours || []).find(x => x.id === el.dataset.id); if (!e) return;
        B.deleteHours(S.gid, e.id); closeSheet();
        const { id: _drop, ...back } = e;
        return toast('Deleted.', 'Undo', () => B.setHours(S.gid, e.id, { ...back, createdBy: S.uid, createdAt: 'NOW', updatedAt: 'NOW' }));
      }
      case 'hrs-new-client': return openClient();
      case 'hrs-edit-client': return openClient(el.dataset.id);
      case 'hrs-clients': return openClients();
      case 'hrs-export': return exportHours();
      case 'chat-clear': S.chat = []; saveChat(); return drawChat();
      case 'calendar': S.calMode = null; S.calMonth = null; S.calDay = null; return openView('calendar', renderCalendar);
      case 'cal-mode':
        if (el.dataset.mode === S.calMode) return;
        S.calMode = el.dataset.mode;
        if (S.calMode === 'month') { S.calMonth = monthStart(S.calDay || now()); if (monthStart(now()) === S.calMonth) S.calDay = L.startOfDay(now()); }
        else if (S.calDay && weekStartOf(S.calDay) !== weekStartOf(now()) && monthStart(now()) === monthStart(S.calDay)) S.calDay = L.startOfDay(now());
        return renderCalendar();
      case 'cal-prev': case 'cal-next': {
        const dir = act === 'cal-next' ? 1 : -1;
        if (S.calMode === 'week') { const d = new Date(weekStartOf(S.calDay || now())); d.setDate(d.getDate() + 7 * dir); S.calDay = d.getTime(); }
        else { S.calMonth = addMonthsTo(S.calMonth, dir); S.calDay = null; }
        return renderCalendar();
      }
      case 'cal-today': S.calMonth = null; S.calDay = null; return renderCalendar();
      case 'add-on': return openTask(null, { day: +el.dataset.day });
      case 'cal-day': {
        const d = +el.dataset.day;
        if (monthStart(d) !== S.calMonth) S.calMonth = monthStart(d);
        S.calDay = d; renderCalendar();
        return document.querySelector('.cal-agenda')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      case 'add-on-day': return openTask(null, { day: S.calDay });
      case 'colors-reset': return B.updateGroup(S.gid, { colors: {} }).then(() => { closeSheet(); openSettings('colors'); }).catch(er => fail(er, 'reset the colors'));
      case 'home': return goHome();
      case 'push-on': return enablePush();
      case 'push-off': return disablePush();
      case 'share-invite': {
        const link = el.dataset.link, text = `Join our household on Shared Plate. Code: ${S.group.inviteCode}`;
        if (navigator.share) return navigator.share({ title: 'Shared Plate', text, url: link }).catch(() => {});
        return navigator.clipboard?.writeText(`${text}\n${link}`).then(() => toast('Invite link copied.'), () => toast(link));
      }
      case 'import-preview': { const v = $('#import-code')?.value || ''; if (!v.trim()) return toast('Paste an import code first.'); return openImport(v); }
      case 'new-code': return B.updateGroup(S.gid, { inviteCode: makeCode() }).then(() => { closeSheet(); openSettings('invite'); }).catch(er => fail(er, 'make a new code'));
      case 'leave':
        if (!confirm('Leave this household? You’ll stop seeing its tasks.')) return;
        return B.leaveGroup(S.gid).then(() => { closeSheet(); S.group = null; S.unsub.splice(1).forEach(u => u && u()); try { localStorage.removeItem('sp_group'); } catch (er) {} renderSetup(); }).catch(er => fail(er, 'leave'));
    }
  });

  // Redraw the dashboard each minute, so daily tasks come up on time and dates stay current.
  setInterval(() => {
    if (S.view === 'home' && S.group && !sheetRoot.innerHTML && !document.querySelector('.lifted, .dragging')) render();
  }, 60000);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
