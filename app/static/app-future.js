// 1.81.109 以後會有多少 (使用者 2026-12-26 19:26「照著每個月要投資多少…報酬率 或是存錢 省錢…要多少錢能達到多少錢」): what is put aside every month and what it may come to — three ways of
// asking: 每月投這麼多會變多少, 想存到這麼多要投多少, 不工作以後夠不夠用. Everything is worked out here, on the person's own device: the figures it starts from are the book's own (/api/invest,
// /api/insights, /api/reports/flow-months), and what is typed in (ages too) stays in this device's localStorage (`pw_future`) — it is no tool of the AI connection, no line of a card or a log.
// It does not say what to buy or when: only sums, and general rules held against the person's own figures. Read only when the page is opened (needScript).
const FU_N = 800, FU_KEY = 'pw_future', FU_WAYS = [['grow', '會變多少'], ['goal', '要投多少'], ['stop', '不工作以後']];
// [name, what a year brings (%), how far a year swings (one standard deviation)] — the first is under what shares have brought over the last century, on purpose
const FU_KINDS = { stock: ['股票、股票型 ETF 或基金', 6, .17], mix: ['股票債券各半', 4.5, .1], bond: ['債券、債券型基金', 3, .07], save: ['定存、活存', 1.8, 0] };

// ---- the sums (pure: tests call them)
let FU_Z = null;
function fuShocks(months) {                                                  // the same 800 futures every time, so a number changes only when something was changed
  if (FU_Z && FU_Z.length >= months * FU_N) return FU_Z;
  let s = 20261226; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const z = new Float32Array(Math.max(months, 480) * FU_N);
  for (let i = 0; i + 1 < z.length; i += 4) { const r = Math.sqrt(-2 * Math.log(1 - rnd())), a = 2 * Math.PI * rnd(), u = r * Math.cos(a), v = r * Math.sin(a); z[i] = u; z[i + 1] = -u; z[i + 2] = v; z[i + 3] = -v; }      // (each with its mirror: the middle one is the rate that was typed)
  return (FU_Z = z);
}
const fuMonthly = (rate) => Math.log(1 + Math.max(-.9, rate / 100)) / 12;
// lines [{now, monthly, rate (%), swing}], put in at the end of each month; every year `grow` % more than the year before (1.81.110: pay goes up too). Gives for every path what the money that is there comes to (`lump`), what 1 a month comes to
// in line 0 (`each`), and by year the low, middle and high of the whole with what was paid in.
function fuRun(lines, months, after = null, grow = 0) {
  const z = fuShocks(months + (after ? after.months : 0)), n = lines.length, drift = lines.map((l) => fuMonthly(l.rate)), vol = lines.map((l) => (l.swing || 0) / Math.sqrt(12)), years = [], total = new Float64Array(FU_N), each = new Float64Array(FU_N);
  const v = lines.map((l) => new Float64Array(FU_N).fill(l.now)); let paid = lines.reduce((s, l) => s + l.now, 0); const put = lines.reduce((s, l) => s + l.monthly, 0);
  const note = (m) => { total.fill(0); for (let i = 0; i < n; i++) for (let p = 0; p < FU_N; p++) total[p] += v[i][p]; const t = Float64Array.from(total).sort(); years.push({ m, low: t[Math.floor(FU_N * .1)], mid: (t[FU_N / 2 - 1] + t[FU_N / 2]) / 2, high: t[Math.floor(FU_N * .9)], paid }); };
  note(0);
  for (let m = 1; m <= months; m++) {
    const at = (m - 1) * FU_N, up = (1 + grow / 100) ** Math.floor((m - 1) / 12);
    for (let i = 0; i < n; i++) { const w = v[i], d = drift[i], s = vol[i], c = lines[i].monthly * up; if (!s) { const g = Math.exp(d); for (let p = 0; p < FU_N; p++) w[p] = w[p] * g + c; if (!i) for (let p = 0; p < FU_N; p++) each[p] = each[p] * g + up; } else for (let p = 0; p < FU_N; p++) { const g = Math.exp(d + s * z[at + p]); w[p] = w[p] * g + c; if (!i) each[p] = each[p] * g + up; } }
    paid += put * up; if (m % 12 === 0 || m === months) note(m);
  }
  const end = Float64Array.from(total); let last = null;
  if (after) {                                                               // from then on nothing is put in: each month's spending is taken out first, the rest goes on at the calmer rate
    const d = fuMonthly(after.rate), s = (after.swing || 0) / Math.sqrt(12), inf = Math.exp(fuMonthly(after.rise)); let spend = after.spend, ok = 0; const w = Float64Array.from(total);
    for (let m = 1; m <= after.months; m++) { const at = (months + m - 1) * FU_N; for (let p = 0; p < FU_N; p++) w[p] = Math.max(0, w[p] - spend) * Math.exp(d + s * z[at + p]); spend *= inf; if (m % 12 === 0 || m === after.months) { const t = Float64Array.from(w).sort(); years.push({ m: months + m, low: t[Math.floor(FU_N * .1)], mid: (t[FU_N / 2 - 1] + t[FU_N / 2]) / 2, high: t[Math.floor(FU_N * .9)], paid: null }); } }
    for (let p = 0; p < FU_N; p++) if (w[p] > 0) ok++; last = ok / FU_N;
  }
  return { years, end, each, last, put };
}
const fuAt = (list, part) => { const t = Float64Array.from(list).sort(); return t[Math.min(t.length - 1, Math.floor(t.length * part))]; };
// what must go in every month (line 0, over what goes in now) so that `part` of the futures reach `want`
function fuNeed(run, want, part = .5) { return Math.max(0, fuAt(run.end.map((v, p) => (want - v) / run.each[p]), Math.min(.999, part))); }
// how much has to be there on the day of stopping, for `months` of spending (the first of them `spend`, growing with prices) to use up exactly at the end
function fuPot(spend, months, rate, rise) { const q = Math.exp(fuMonthly(rise) - fuMonthly(rate)); return Math.abs(q - 1) < 1e-9 ? spend * months : spend * (1 - q ** months) / (1 - q); }
const fuReal = (v, months, rise) => v / Math.exp(fuMonthly(rise) * months);

// ---- the page
const fuRead = () => { try { return JSON.parse(lsGet(FU_KEY) || '{}') || {}; } catch { return {}; } }, fuKeep = (st) => lsSet(FU_KEY, JSON.stringify(st));
function fuBig(v, base) {                                                    // 4,759 萬: a figure of years to come is not read to the last dollar
  if (isHidden()) return num(1, base); const a = Math.abs(v); if (base !== 'TWD' || a < 1e5) return num(Math.round(v / 10) * 10, base);
  return a >= 1e8 ? `${(v / 1e8).toFixed(2)} 億` : `${Math.round(v / 1e4).toLocaleString('en-US')} 萬`;
}
async function viewFuture(view) {
  const base = S.st.base, quiet = (p) => p.catch(() => null), [board, ins, flow] = await Promise.all([quiet(api('GET', '/api/invest')), quiet(api('GET', '/api/insights')), quiet(api('GET', '/api/reports/flow-months'))]);
  // where it starts: what the book has. A month that is not over yet says little, so the usual month is the mean of up to three whole ones.
  const cur = ymd(new Date()).slice(0, 7), whole = ((flow && flow.months) || []).filter((m) => m.ym < cur).slice(-3), sum = (l) => l.reduce((s, g) => s + g.total, 0), mean = (f) => (whole.length ? Math.round(whole.reduce((s, m) => s + f(m), 0) / whole.length / 100) * 100 : 0);
  const wealth = wealthParts(), held = Math.round((board && board.totals.value) || wealth.stocks), cash = Math.round((ins && ins.emergency.cash) || wealth.cash), buys = Math.max(0, mean((m) => m.invested || 0)), saves = Math.max(0, mean((m) => sum(m.income) - sum(m.expense)) - buys), usual = Math.round(((ins && ins.emergency.usual) || 0) / 100) * 100;
  const st = { way: 'grow', years: 20, target: 5000000, real: true, rise: 2, grow: 0, age: 30, stop: 60, till: 88, spend: usual || 30000, pension: 0, calm: 3.5, ...fuRead() };
  if (!Array.isArray(st.lines) || !st.lines.length) st.lines = [{ name: '投資', kind: 'stock', now: null, monthly: null }, { name: '存款', kind: 'save', now: null, monthly: null }];
  if (S.futureAdd) { const add = S.futureAdd; S.futureAdd = null; st.lines = st.lines.filter((l) => l.name !== add.name).concat({ name: add.name, kind: 'stock', now: 0, monthly: Math.round(add.monthly) }); }
  // (null = the book's own figure, looked up anew each time, until it is typed over)
  const book = (l, i, k) => (l[k] != null ? l[k] : i === 0 ? (k === 'now' ? held : buys) : i === 1 ? (k === 'now' ? cash : saves) : 0), real = (l, i) => ({ now: book(l, i, 'now'), monthly: book(l, i, 'monthly'), rate: l.rate != null ? l.rate : FU_KINDS[l.kind][1], swing: FU_KINDS[l.kind][2] });
  const answer = h('section', { class: 'section fu-answer', 'aria-live': 'polite' }), form = h('section', { class: 'section fu-form' }), check = h('section', { class: 'section fu-check' });
  const ways = h('div', { class: 'seg fu-ways', role: 'group', 'aria-label': '想知道什麼' }, FU_WAYS.map(([k, l]) => h('button', { type: 'button', 'data-way': k, onclick: () => { st.way = k; fuKeep(st); draw(); } }, l)));
  view.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, '以後會有多少', eyeButton('invest')), h('p', null, '從你現在的錢和每個月放進去的，算出以後大約多少。只是試算，不會改到帳。')), h('div', { class: 'head-btns' }, h('a', { class: 'btn', href: '#/invest' }, '‹ 投資'))), ways, h('div', { class: 'fu-cols' }, h('div', null, answer, check), form));

  const W = (v) => fuBig(v, base), today = (v, m) => `今天的 ${W(fuReal(v, m, st.rise))}`, B = (v) => h('b', { class: 'num' }, W(v)), monthly = (v) => num(Math.ceil(v / 100) * 100, base);
  const work = () => {
    const lines = st.lines.map(real), stop = st.way === 'stop', months = Math.max(1, stop ? st.stop - st.age : st.years) * 12, spend0 = Math.max(0, st.spend - st.pension) * Math.exp(fuMonthly(st.rise) * months), after = stop ? { months: Math.max(1, st.till - st.stop) * 12, spend: spend0, rate: st.calm, swing: st.calm > 2 ? .08 : 0, rise: st.rise } : null;
    const run = fuRun(lines, months, after, st.grow), end = run.years.find((y) => y.m === months), want = stop ? fuPot(spend0, after.months, st.calm, st.rise) : st.real ? st.target * Math.exp(fuMonthly(st.rise) * months) : st.target;
    return { lines, months, after, spend0, run, end, want };
  };
  // ---- the picture: the low and the high of eight futures out of ten, the middle one, and what was paid in
  const picture = (k) => {
    const ys = k.run.years, box = h('div', { class: 'fu-chart no-page-swipe' }), tip = h('p', { class: 'fu-tip num' });
    const from = st.way === 'stop' ? st.age : 0, label = (m) => (st.way === 'stop' ? `${from + Math.round(m / 12)} 歲` : m ? `${Math.round(m / 12)} 年後` : '現在'); let at = ys.findIndex((y) => y.m === k.months);
    const paint = () => {
      const w = Math.max(260, box.clientWidth || 560), hh = isPhone() ? 220 : 280, top = Math.max(...ys.map((y) => y.high), st.way === 'grow' ? 0 : k.want) * 1.06 || 1, x = (m) => 8 + m / ys[ys.length - 1].m * (w - 16), y = (v) => hh - 24 - v / top * (hh - 40), pts = (f, l = ys) => l.map((p) => `${x(p.m).toFixed(1)},${y(p[f]).toFixed(1)}`).join(' '), e = insSvg2, c = ys[at];
      const svg = e('svg', { viewBox: `0 0 ${w} ${hh}`, role: 'img', 'aria-label': '以後的走勢圖' }, e('polygon', { points: `${pts('high')} ${pts('low', [...ys].reverse())}`, class: 'fu-band' }), e('polyline', { points: pts('paid', ys.filter((p) => p.paid != null)), class: 'fu-paid' }), e('polyline', { points: pts('mid'), class: 'fu-mid' }));
      if (st.way !== 'grow') svg.append(e('line', { x1: x(st.way === 'stop' ? k.months : 0), x2: x(st.way === 'stop' ? k.months : ys[ys.length - 1].m), y1: st.way === 'stop' ? y(0) : y(k.want), y2: y(k.want), class: 'fu-want' }));
      svg.append(e('line', { x1: x(c.m), x2: x(c.m), y1: 8, y2: hh - 24, class: 'fu-cur' }), e('circle', { cx: x(c.m), cy: y(c.mid), r: 5, class: 'fu-dot' }));
      const n = ys[ys.length - 1].m / 12, step = n > 30 ? 10 : n > 12 ? 5 : n > 5 ? 2 : 1; for (let i = 0; i <= n; i += step) { const t = e('text', { x: x(i * 12), y: hh - 6, 'text-anchor': i === 0 ? 'start' : i + step > n && n - i < step * .3 ? 'end' : 'middle', class: 'fu-ax' }); t.textContent = st.way === 'stop' ? `${from + i}` : i ? `${i}` : '現在'; svg.append(t); }
      box.replaceChildren(svg); tip.replaceChildren(h('b', null, label(c.m)), `　普通 ${W(c.mid)}　`, h('span', { class: 'muted' }, `${c.high - c.low > c.mid * .02 ? `差 ${W(c.low)}　好 ${W(c.high)}` : ''}${c.paid != null ? `　放進去 ${W(c.paid)}` : ''}`));
    };
    const to = (e) => { const r = box.getBoundingClientRect(), m = (e.clientX - r.left - 8) / (r.width - 16) * ys[ys.length - 1].m; at = ys.reduce((b, p, i) => (Math.abs(p.m - m) < Math.abs(ys[b].m - m) ? i : b), 0); paint(); };
    box.addEventListener('pointerdown', to); box.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) to(e); });
    let was = 0; new ResizeObserver(() => { if (box.isConnected && Math.abs(box.clientWidth - was) > 2) { was = box.clientWidth; paint(); } }).observe(box);
    return [box, tip, h('p', { class: 'fu-key' }, h('span', { class: 'k-mid' }, '普通'), h('span', { class: 'k-band' }, '十次大約八次在這裡面'), h('span', { class: 'k-paid' }, '自己放進去的'), st.way === 'grow' ? null : h('span', { class: 'k-want' }, st.way === 'stop' ? '要準備的' : '目標'))];
  };
  // 1.81.110: the figure goes into the ordinary 儲蓄目標 form (nothing is saved until the person presses 新增 there); its progress is then on the overview, as a plant too
  const toGoal = (want, by, name) => { const step = want >= 1e6 ? 1e4 : 1e3; openGoalDialog({ isNew: true, seed: { name, target: String(Math.ceil(want / step) * step), deadline: by } }, null); };
  const drawAnswer = (k) => {
    const e = k.end, yrs = Math.round(k.months / 12), put = k.run.put, kids = [], say = (...c) => kids.push(h('p', { class: 'fu-say' }, c));
    if (st.way === 'grow') { kids.push(h('h2', null, `${yrs} 年後大約有`), h('p', { class: 'fu-big num' }, W(e.mid)), h('p', { class: 'fu-sub' }, `扣掉物價，等於${today(e.mid, k.months)}`)); say(st.grow ? `每年多放 ${st.grow}%，` : '', '你放進去 ', B(e.paid), '，多出來 ', B(e.mid - e.paid), '。', e.high - e.low > e.mid * .02 ? ['運氣差時大約 ', B(e.low), '，好的時候 ', B(e.high), '。'] : ''); }
    else if (st.way === 'goal') {
      const half = fuNeed(k.run, k.want, .5), sure = fuNeed(k.run, k.want, .8), first = st.lines[0].name || '第一項';
      kids.push(h('h2', null, `${yrs} 年後要有 ${W(k.want)}${st.real ? `（${today(k.want, k.months)}）` : ''}`));
      if (half <= 0) { kids.push(h('p', { class: 'fu-big num' }, '照現在這樣就會到')); say('普通的情況大約有 ', B(e.mid), '。', sure > 0 ? ['想要更有把握（十次有八次），', `「${first}」每月再多 `, h('b', { class: 'num' }, monthly(sure)), '。'] : ''); }
      else { kids.push(h('p', { class: 'fu-big num' }, `每月再多 ${monthly(half)}`)); say('現在每月放 ', h('b', { class: 'num' }, num(put, base)), `，普通的情況會到 `, B(e.mid), '，還差 ', B(k.want - e.mid), `。加在「${first}」${st.grow ? `，第一年多這些，之後每年一樣再多 ${st.grow}%` : ''}。`); say('想要更有把握（十次有八次到），每月再多 ', h('b', { class: 'num' }, monthly(sure)), '。'); }
      const when = (() => { const r = fuRun(k.lines, 720, null, st.grow).years, t = (y) => (st.real ? st.target * Math.exp(fuMonthly(st.rise) * y.m) : st.target), hit = r.find((y) => y.m && y.mid >= t(y)); return hit ? hit.m / 12 : 0; })();
      say(when ? `${st.grow ? `只照每年多 ${st.grow}% 的話` : '每月不多放的話'}，大約 ${when} 年會到。` : '照現在每月放的，六十年內不會到。');
    } else {
      const have = e.mid, half = fuNeed(k.run, k.want, .5), chance = Math.round(k.run.last * 100);
      kids.push(h('h2', null, `${st.stop} 歲時要有`), h('p', { class: 'fu-big num' }, W(k.want)), h('p', { class: 'fu-sub' }, `${today(k.want, k.months)}；之後每月花 ${isHidden() ? num(1, base) : num(st.spend, base)}（今天的物價），到 ${st.till} 歲剛好花完`));
      say(`照現在這樣${st.grow ? `、每年多放 ${st.grow}%` : ''}，那時大約有 `, B(have), half > 0 ? ['，還差 ', B(k.want - have), '：從現在起每月再多 ', h('b', { class: 'num' }, monthly(half)), '。'] : '，夠了。'); say('把市場上下都算進去，錢撐得到 ', `${st.till} 歲的機會大約 `, h('b', null, `${chance}%`), '。');
    }
    if (st.way !== 'grow') { const d = new Date(), by = `${d.getFullYear() + yrs}-${ymd(d).slice(5).replace('02-29', '02-28')}`; kids.push(h('div', { class: 'fu-acts' }, h('button', { type: 'button', class: 'btn sm fu-goal', onclick: () => toGoal(k.want, by, st.way === 'stop' ? '不工作以後的準備' : `${yrs} 年後的目標`) }, '設成儲蓄目標'))); }
    answer.replaceChildren(...kids, ...picture(k));
  };
  // ---- 健檢: the person's own figures against rules that hold for anybody, each with what it does to THIS plan
  const drawCheck = (k) => {
    const rows = [], add = (tone, title, ...text) => rows.push(h('li', { class: tone }, h('b', null, title), h('p', null, text))), mid = (lines, months = k.months) => { const y = fuRun(lines, months, null, st.grow).years; return y[y.length - 1].mid; }, now = k.end.mid, yrs = Math.round(k.months / 12), risky = k.lines.some((l) => l.swing && l.now + l.monthly > 0);
    const em = ins && ins.emergency.months; if (em != null) add(em >= 6 ? 'ok' : em >= 3 ? 'mid' : 'low', `預備金夠付 ${em} 個月`, em >= 6 ? '一般的建議是 3 到 6 個月，你已經夠了；多的部分放久了會被物價吃掉一點。' : `一般的建議是先留 3 到 6 個月，再把多的拿去投資，臨時要用錢才不用在低點賣。${em < 3 ? '現在還不到 3 個月。' : ''}`);
    const pos = ((board && board.allocation.slices) || []).filter((s) => s.kind === 'stock'), all = pos.reduce((s, p) => s + p.value, 0), big = [...pos].sort((a, b) => b.value - a.value)[0];
    if (big && all > 0) { const p = Math.round(big.value / all * 100); add(p >= 50 ? 'low' : p >= 25 ? 'mid' : 'ok', `最大的一檔是${big.label}，占股票的 ${p}%`, p >= 25 ? '如果是單一公司，它跌一半，你的股票就少掉 ' + Math.round(p / 2) + '%。如果是 ETF，裡面本來就有很多家，就不算太集中。' : '沒有壓在同一家，單一公司出事影響有限。'); }
    if (risky) { const fee = mid(k.lines.map((l) => (l.swing ? { ...l, rate: l.rate - 1 } : l))); add('info', `每年多 1% 的費用，${yrs} 年後少 ${W(now - fee)}`, '基金和 ETF 的費用每年都扣，不管賺賠。挑的時候先看「總費用率」。'); }
    const line = k.lines.findIndex((l) => l.swing) >= 0 ? k.lines.findIndex((l) => l.swing) : 0, more = mid(k.lines.map((l, i) => (i === line ? { ...l, monthly: l.monthly + 1000 } : l))); add('info', `每月多放 ${num(1000, base)}，${yrs} 年後多 ${W(more - now)}`, `其中自己放進去的是 ${W(st.grow ? 12000 * ((1 + st.grow / 100) ** yrs - 1) / (st.grow / 100) : 12000 * yrs)}，其他是時間長出來的。`);
    if (yrs > 1 && k.run.put > 0) add('info', `晚一年開始，少 ${W(now - mid(k.lines, k.months - 12))}`, '最後那一年長得最多，所以越早開始差越多。');
    const save = k.lines.find((l) => !l.swing && l.now + l.monthly > 0); if (save) add(save.rate >= st.rise ? 'ok' : 'mid', save.rate >= st.rise ? '存款的利息追得上物價' : '存款的利息追不上物價', `物價一年漲 ${st.rise}%、利息 ${save.rate}%：${save.rate >= st.rise ? '錢的價值留得住。' : `放 ${yrs} 年，100 元大約只買得到今天 ${Math.round(100 * Math.exp((fuMonthly(save.rate) - fuMonthly(st.rise)) * k.months))} 元的東西。`}`);
    if (k.after) { const later = fuRun(k.lines, k.months + 24, { ...k.after, months: Math.max(12, k.after.months - 24), spend: k.after.spend * Math.exp(fuMonthly(st.rise) * 24) }, st.grow).last; add(k.run.last >= .8 ? 'ok' : k.run.last >= .5 ? 'mid' : 'low', `撐得到 ${st.till} 歲的機會 ${Math.round(k.run.last * 100)}%`, `晚兩年再不工作，機會變成 ${Math.round(later * 100)}%。剛停下來那幾年遇到大跌影響最大，那時手上留一兩年的生活費在存款，就不用在低點賣。`); }
    check.replaceChildren(h('h2', null, '健檢'), h('ul', { class: 'fu-list' }, rows), h('p', { class: 'hint' }, 'Tallomi 不是投資顧問，這裡只算數字和一般原則，不會建議買賣哪一檔。過去的報酬不代表以後。'));
  };
  // ---- what is typed in
  const drawForm = () => {
    const hid = isHidden(), touch = () => { fuKeep(st); again(); };
    const money = (label, get, set, name) => { const i = h('input', { type: 'text', inputmode: 'numeric', name, value: hid ? '***' : Math.round(get()).toLocaleString('en-US'), disabled: hid, 'aria-label': label, autocomplete: 'off', onchange: (e) => { const v = parseNum(e.target.value); if (!(v >= 0)) { e.target.value = Math.round(get()).toLocaleString('en-US'); return; } set(v); e.target.value = Math.round(v).toLocaleString('en-US'); touch(); } }); return i; };
    const small = (label, k, lo, hi, unit, step = 1) => { const out = h('b', { class: 'num' }, `${st[k]}${unit}`), i = h('input', { type: 'range', name: `fu-${k}`, min: lo, max: hi, step, value: st[k], 'aria-label': label, oninput: (e) => { st[k] = +e.target.value; if (k === 'age' && st.stop <= st.age) st.stop = Math.min(80, st.age + 1); if (st.till <= st.stop) st.till = st.stop + 1; form.querySelectorAll('input[type=range]').forEach((x) => { const n = x.name.slice(3); if (n !== k) { x.value = st[n]; x.parentElement.querySelector('b').textContent = x.dataset.unit ? `${st[n]}${x.dataset.unit}` : st[n]; } }); out.textContent = `${st[k]}${unit}`; later(); } }); i.dataset.unit = unit; return h('label', { class: 'fu-range' }, h('span', null, label, out), i); };
    const row = (l, i) => h('div', { class: 'fu-line' }, h('div', { class: 'fu-line-top' }, h('input', { type: 'text', value: l.name, maxlength: 20, 'aria-label': '名稱', onchange: (e) => { l.name = e.target.value.trim() || '其他'; touch(); } }),
      h('select', { 'aria-label': `${l.name}放在哪裡`, onchange: (e) => { l.kind = e.target.value; delete l.rate; fuKeep(st); drawForm(); again(); } }, Object.entries(FU_KINDS).map(([k, v]) => h('option', { value: k, selected: k === l.kind }, v[0]))),
      st.lines.length > 1 ? h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': `拿掉${l.name}`, title: '拿掉', onclick: () => { st.lines.splice(i, 1); fuKeep(st); drawForm(); again(); } }, '×') : null),
      h('div', { class: 'fu-line-in' }, h('label', null, h('span', null, '現在有'), money(`${l.name}現在有多少`, () => book(l, i, 'now'), (v) => { l.now = v; })), h('label', null, h('span', null, '每月放'), money(`${l.name}每月放多少`, () => book(l, i, 'monthly'), (v) => { l.monthly = v; })),
        h('label', null, h('span', null, '一年 %'), h('input', { type: 'text', inputmode: 'decimal', value: String(l.rate != null ? l.rate : FU_KINDS[l.kind][1]), 'aria-label': `${l.name}一年的報酬 %`, onchange: (e) => { const v = parseNum(e.target.value); if (v >= -20 && v <= 30) { l.rate = v; touch(); } else { toast('一年的報酬請填 -20 到 30', true); e.target.value = String(l.rate != null ? l.rate : FU_KINDS[l.kind][1]); } } }))));
    const field = (label, el) => h('label', { class: 'field' }, h('span', null, label), el), used = [st.lines[0], st.lines[1]].some((l, i) => l && i < 2 && (l.now == null || l.monthly == null));
    form.replaceChildren(...[h('h2', null, '條件'), hid ? h('p', { class: 'hint' }, '金額隱藏中，按標題旁的眼睛顯示之後才能改。') : null,
      ...(st.way === 'stop' ? [small('現在幾歲', 'age', 18, 75, ' 歲'), small('幾歲不工作', 'stop', 30, 80, ' 歲'), small('打算用到幾歲', 'till', 60, 105, ' 歲'), field('之後每月花多少（今天的物價）', money('之後每月花多少', () => st.spend, (v) => { st.spend = v; }, 'fu-spend')), field('那時每月固定有的（勞保、勞退、租金）', money('那時每月固定有的', () => st.pension, (v) => { st.pension = v; }, 'fu-pension')), small('不工作以後一年的報酬', 'calm', 0, 8, '%', .5)]
        : [small('幾年', 'years', 1, 50, ' 年'), st.way === 'goal' ? field('想要有多少', money('想要有多少', () => st.target, (v) => { st.target = v; }, 'fu-target')) : null, st.way === 'goal' ? h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', name: 'fu-real', checked: !!st.real, onchange: (e) => { st.real = e.target.checked; touch(); } }), h('span', null, '用今天的物價算')) : null]),
      small('物價一年漲', 'rise', 0, 6, '%', .5), small('每年多放（跟著加薪）', 'grow', 0, 10, '%', .5), h('h3', null, '每個月放到哪裡'), ...st.lines.map(row), used && !hid ? h('p', { class: 'hint' }, '投資和存款先帶入你帳本現在的數字，每月放的是最近三個月的平均；改了就用你填的。') : null,
      h('div', { class: 'fu-acts' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { st.lines.push({ name: ['基金', '債券', '其他'][st.lines.length - 2] || '其他', kind: st.lines.length === 3 ? 'bond' : 'stock', now: 0, monthly: 0 }); fuKeep(st); drawForm(); again(); } }, '＋ 再加一項'), h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { lsSet(FU_KEY, ''); renderRoute(); } }, '全部重來')),
      h('details', { class: 'fu-ref' }, h('summary', null, '報酬率要填多少？'), h('ul', null, ['公股銀行一年期定儲 1.84%（2026 年 12 月升息後）', '台灣物價 2026 年前 11 個月平均漲 2.04%，2021～2025 年每年 1.7%～3%', '美國股票 1900～2025 年，扣掉物價後平均一年 6.6%；債券 1.6%（UBS 全球投資報酬年鑑）', '台股近十年含息漲了七倍多，這種十年很少見，拿來估以後會太樂觀'].map((t) => h('li', null, t))),
        h('p', { class: 'hint' }, '股票先填 6%，比長期的平均保守。「差」和「好」是把每年大約上下 17% 的起伏算進去，試 800 種可能的走法。數字存在這台裝置，不會傳出去。')) ].filter(Boolean));
  };
  let due = 0; const again = () => { const k = work(); drawAnswer(k); drawCheck(k); }, later = () => { fuKeep(st); cancelAnimationFrame(due); due = requestAnimationFrame(again); };
  const draw = () => { ways.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.way === st.way))); drawForm(); again(); };
  draw();
}
const insSvg2 = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };
