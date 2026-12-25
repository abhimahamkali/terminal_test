// Easy Tasks: type a task, tick it off. Ticked tasks stay till midnight, then leave.
const M = Modifier, P = ColorProvider;
// the Journal's night: near black, with a blue glow from the top corner, in light and dark mode alike
const one = c => P(c, c), GLOW = Brush.linearGradient([[0, Color("#070A10")], [0.5, Color("#0A1730")], [1, Color("#1B4FA6")]]);
const K = { ground: GLOW, ink: one("#FFFFFF"), soft: one("#C3CEE2"), accent: one("#8AC4FF"), onAccent: one("#06101F"), track: one("#3A4A6B"), box: one("#1A2A4A") };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  const date = new Date(when), p = {};
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const disc = (icon, says, onClick, fill, ink, m = M, size = 40, enabled = true) => FilledIconButton(m.size(size), { onClick, enabled, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
const tick = (done, ring, fill, mark, says) => Box((done ? M.size(22).background(fill, CircleShape) : M.size(22).border(2, ring, CircleShape)).semantics({ contentDescription: says }), { contentAlignment: Alignment.Center }, done ? Icon("check", M.size(14), { tint: mark, bold: true }) : null);
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));

const today = ctx => dayOf(ctx.now, ctx.timeZone);
const shown = ctx => ctx.state.tasks.filter(t => !t.done || t.done === today(ctx));   // done: the day of its tick
const isFull = ctx => shown(ctx).length >= 90 || unescape(encodeURIComponent(JSON.stringify(ctx.state))).length > 55000;

widget = {
  initialState: { tasks: [], next: 1, log: {} },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    add(ctx, a) {
      const text = String(a?.text ?? "").trim();
      if (!text) throw new Error("no text");
      if (isFull(ctx)) throw new Error("full");
      ctx.state.tasks = [...shown(ctx), { id: ctx.state.next++, text, done: 0 }];
    },
    toggle(ctx, a) {
      const day = today(ctx), t = shown(ctx).find(x => x.id === a.id);
      if (!t) return;
      const log = Object.fromEntries(Object.entries(ctx.state.log).filter(([d]) => +d > day - 8));
      log[day] = Math.max(0, (log[day] ?? 0) + (t.done ? -1 : 1));
      ctx.state.log = log;
      ctx.state.tasks = shown(ctx).map(x => (x.id === a.id ? { ...x, done: x.done ? 0 : day } : x));
    },
  },
  lockScreen: {
    circular: ctx => { const left = shown(ctx).filter(t => !t.done).length; return Box(M.fillMaxSize().padding(10).semantics({ contentDescription: left + " tasks to do" }), { contentAlignment: Alignment.Center },
      Column({ horizontalAlignment: Alignment.CenterHorizontally }, Icon("checklist", M.size(16)), Text(left, { fontSize: 18, fontWeight: 700, lineHeight: 20 }))); },
    rectangular: ctx => { const left = shown(ctx).filter(t => !t.done).length; return Row(M.fillMaxSize().padding({ start: 18, end: 14 }), { verticalAlignment: Alignment.CenterVertically },
      Column(M.weight(1).padding({ vertical: 8 }), Text("Tasks", { fontSize: 12, maxLines: 1 }), Text(left ? left + " to do" : "All clear", { fontSize: ctx.width < 150 ? 14 : 18, fontWeight: 700, maxLines: 1 }))); },
  },
  render(ctx) {
    const W = ctx.width, H = ctx.height, E = edge(ctx), wide = ctx.size === "wide", flat = H < 160, list = shown(ctx), full = isFull(ctx), day = today(ctx);
    const got = list.filter(t => t.done).length, left = list.length - got, middle = { verticalAlignment: Alignment.CenterVertically };
    const broad = wide && W >= 640, headW = wide ? Math.round(broad ? W * 0.3 : Math.max(126, Math.min(W * 0.4, 190))) : W, slim = headW < 200;
    const value = left ? left + " to do" : list.length ? "All done" : "All clear", room = headW - 2 * E - (slim ? 0 : 48);
    const hs = [34, 28, 20].find(s => room >= s * 0.6 * value.length) ?? 17;
    const add = disc("add", full ? "List is full" : "Add a task", action("add"), K.accent, K.onAccent, M, 40, !full);
    const title = say("Tasks", 15, FontWeight.Normal, K.soft, slim ? M.weight(1) : M), hero = m => say(value, hs, FontWeight.Bold, K.ink, m);
    const headRow = slim ? [Row(M.fillMaxWidth().height(40), middle, title, add), Box(M.height(flat ? 34 : hs > 20 ? 42 : 28), { contentAlignment: Alignment.CenterStart }, hero(M))]
      : [title, Row(M.fillMaxWidth().height(44), middle, hero(M.weight(1)), add)];
    const headH = slim ? (hs > 20 ? 82 : 68) : 62;
    // the shape: one part a task, filled when done, the next one half lit
    const n = Math.max(list.length, 1), many = n > (headW - 2 * E) / 14, bare = !list.length && ctx.size === "small" && H < 200;
    const bar = many ? Box(M.fillMaxWidth().height(12).clip(CircleShape).background(K.track), Box(M.fillMaxWidth(Math.max(0.04, got / n)).fillMaxHeight().background(K.accent)))
      : Row(M.fillMaxWidth().height(12), { horizontalArrangement: Arrangement.spacedBy(4) }, Array.from({ length: n }, (_, i) =>
        Box(M.weight(1).fillMaxHeight().alpha(i === got ? 0.5 : 1).background(i <= got ? K.accent : K.track, RoundedCornerShape(6)))));
    const listW = (wide ? W - headW - (broad ? 236 : 0) : W) - (wide ? E : 2 * E), narrow = listW < 150, pitch = narrow ? 44 : 40;
    const row = (t, i, k) => { const on = !!t.done; return Row((k ? M.fillMaxWidth().fillParentMaxHeight(1 / k) : M.fillMaxWidth().height(pitch)).toggleable(on, action("toggle", { id: t.id })), { horizontalArrangement: Arrangement.spacedBy(narrow ? 8 : 12), ...middle },
      tick(on, K.soft, K.accent, K.onAccent, (on ? "Done, " : "To do, ") + (i + 1) + " of " + list.length),
      say(t.text, narrow ? 13 : 15, FontWeight.Medium, on ? K.soft : K.ink, M.weight(1), { maxLines: narrow ? 2 : 1, textDecoration: on ? TextDecoration.LineThrough : TextDecoration.None })); };
    const rows = (m, space) => { const k = fits(space, pitch, ctx); return LazyColumn(m, itemsIndexed(list, { key: (i, t) => t.id }, (i, t) => row(t, i, k))); };
    const calm = ctx.size === "small", ground = m => m.background(K.box, RoundedCornerShape(16));
    const panel = (text, m) => Column((calm ? ground(m) : ground(m).clickable(action("add"), { enabled: !full })).padding(12), { verticalArrangement: Arrangement.Center, horizontalAlignment: Alignment.CenterHorizontally },
      H >= 220 ? [Icon(calm ? "checkCircleFilled" : "edit", M.size(H >= 400 ? 40 : 28), { tint: K.accent }), Spacer(M.height(8))] : null, say(text, 15, FontWeight.Medium, K.ink, M, { textAlign: TextAlign.Center, maxLines: 2 }));
    const first = calm ? "Nothing due" : narrow ? "First task" : "Add your first task";
    // ticks of this week, where there is room for them
    const week = broad || (!wide && H >= 400) ? weekOf(day, 1) : null, high = broad ? H - 2 * E - 60 : 36, most = week ? Math.max(4, ...week.map(d => ctx.state.log[d] ?? 0)) : 1, total = week ? week.reduce((t, d) => t + (ctx.state.log[d] ?? 0), 0) : 0;
    const strip = m => Column(m, say("Done this week", 13, FontWeight.Normal, K.soft), broad ? Spacer(M.weight(1)) : Spacer(M.height(8)),
      Row(M.fillMaxWidth().semantics({ contentDescription: total + " done this week" }), { verticalAlignment: Alignment.Bottom }, week.map(d => { const v = ctx.state.log[d] ?? 0; return Column(M.weight(1), { horizontalAlignment: Alignment.CenterHorizontally },
        Box(M.size(12, Math.max(12, v / most * high)).background(v || d === day ? K.accent : K.track, CircleShape)), Spacer(M.height(6)), say(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, d === day ? FontWeight.Bold : FontWeight.Normal, d === day ? K.ink : K.soft)); })));
    const head = (m, tall) => Column(m, headRow, flat ? null : [tall ? Spacer(M.weight(1)) : Spacer(M.height(8)), bar]);
    const spare = H - 2 * E - headH - 20 - (week ? 121 : 0);
    if (wide) return Surface({ color: K.ground, contentColor: K.ink }, Row(M.fillMaxSize(),
      head(M.width(headW).fillMaxHeight().padding({ start: E, end: 16, vertical: flat ? 8 : E }), true),
      list.length ? rows(M.weight(1).fillMaxHeight().padding({ end: E, vertical: 12 }), H - 24) : panel(first, M.weight(1).fillMaxHeight().padding({ end: 16, vertical: 16 })),
      broad ? strip(M.width(236).fillMaxHeight().padding({ end: E, vertical: E })) : null));
    const short = list.length && spare - list.length * pitch * ctx.fontScale > 130;
    return Surface({ color: K.ground, contentColor: K.ink }, Column(M.fillMaxSize(),
      head(M.fillMaxWidth().padding({ horizontal: E, top: E })),
      short ? [LazyColumn(M.height(list.length * pitch + 8).padding({ horizontal: E, top: 8 }), itemsIndexed(list, { key: (i, t) => t.id }, (i, t) => row(t, i, list.length))), panel("Add another", M.weight(1).fillMaxWidth().padding({ horizontal: 16, top: 12, bottom: 16 }))]
        : list.length ? rows(M.weight(1).padding({ horizontal: E, top: 8, bottom: week ? 12 : E - 8 }), spare)
        : bare ? null : panel(first, M.weight(1).fillMaxWidth().padding({ start: 16, end: 16, top: 12, bottom: 16 })),
      week ? strip(M.padding({ horizontal: E, bottom: E })) : null));
  },
};
