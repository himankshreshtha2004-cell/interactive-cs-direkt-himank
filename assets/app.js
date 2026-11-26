(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => RM.matches;
  const store = {
    get(k, d) { try { return localStorage.getItem('hs-' + k) || d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('hs-' + k, v); } catch (e) {} },
  };
  const DEFAULTS = window.HS_DEFAULTS || { palette: 'p1', tabs: 'glide', exh: 'fade' };
  const SAMPLER = !!$('.sampler');
  const state = {
    palette: SAMPLER && $('.seg[data-k="palette"]') ? store.get('palette', DEFAULTS.palette) : DEFAULTS.palette,
    tabs: SAMPLER ? store.get('tabs', DEFAULTS.tabs) : DEFAULTS.tabs,
    exh: SAMPLER ? store.get('exh', DEFAULTS.exh) : DEFAULTS.exh,
    active: -1,
    page: 0,
  };
  if (!/^p[1-6]$/.test(state.palette)) state.palette = DEFAULTS.palette;
  document.body.dataset.palette = state.palette;

  /* ---------- Hero entrance ---------- */
  const ready = () => root.classList.add('ready');
  requestAnimationFrame(() => requestAnimationFrame(ready));
  setTimeout(ready, 1200);

  /* ---------- Section entrances (only for what starts below the fold) ---------- */
  // lists enter item by item; everything else enters as a block
  $$('[data-stagger]').forEach((list) => [...list.children].forEach((c) => {
    if (c.classList.contains('row-hl') || c.classList.contains('acc')) return;
    c.classList.add('reveal', 'item');
  }));
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        el.classList.remove('pending');
        io.unobserve(el);
        // once it has arrived, hand the element back its own transitions (press and hover feedback)
        const wait = (parseFloat(el.style.transitionDelay) || 0) + 700;
        setTimeout(() => { el.classList.remove('reveal', 'item'); el.style.transitionDelay = ''; }, wait);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach((el) => {
      const top = el.getBoundingClientRect().top;
      if (top > window.innerHeight * 0.92) {
        el.classList.add('pending');
        if (el.classList.contains('item')) {
          const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('item'));
          el.style.transitionDelay = 120 + sibs.indexOf(el) * 40 + 'ms';
        } else {
          const sib = $$('.reveal:not(.item)', el.closest('section, footer') || document.body);
          el.style.transitionDelay = (Math.max(0, sib.indexOf(el)) % 6) * 70 + 'ms';
        }
        io.observe(el);
      }
    });
    setTimeout(() => reveals.forEach((el) => el.classList.remove('pending')), 9000);
    reveals.forEach((el) => { if (!el.classList.contains('pending')) el.classList.remove('reveal', 'item'); });
  }

  /* ---------- Tabs ---------- */
  const bar = $('.bar');
  const tabs = $$('.tab');
  const ind = $('.tab-ind');
  const sections = tabs.map((t) => document.getElementById(t.dataset.target));
  let current = null;
  let travelling = false;

  function placeInd(tab) {
    if (!tab) { ind.style.opacity = '0'; return; }
    const r = tab.getBoundingClientRect();
    const pr = tab.parentElement.getBoundingClientRect();
    ind.style.opacity = '1';
    ind.style.width = r.width + 'px';
    ind.style.transform = `translateX(${r.left - pr.left}px)`;
  }
  function setActive(id) {
    if (id === current) return;
    current = id;
    tabs.forEach((t) => t.setAttribute('aria-current', t.dataset.target === id ? 'true' : 'false'));
    placeInd(tabs.find((t) => t.dataset.target === id));
  }
  function spy() {
    if (travelling) return;
    const line = window.innerHeight * 0.4;
    let id = null;
    sections.forEach((s) => { if (s && s.getBoundingClientRect().top <= line) id = s.id; });
    setActive(id);
  }
  let spyQueued = false;
  window.addEventListener('scroll', () => {
    if (spyQueued) return;
    spyQueued = true;
    requestAnimationFrame(() => { spyQueued = false; spy(); });
  }, { passive: true });
  window.addEventListener('resize', () => placeInd(tabs.find((t) => t.dataset.target === current)));

  // Eased scroll that the visitor can interrupt
  let raf = null;
  let cancelTravel = null;
  const easeInOut = (p) => (p < 0.5 ? 8 * p ** 4 : 1 - ((-2 * p + 2) ** 4) / 2);
  function scrollToY(y, dur) {
    return new Promise((resolve) => {
      if (raf) cancelAnimationFrame(raf);
      const start = window.scrollY, d = y - start, t0 = performance.now();
      if (Math.abs(d) < 2 || dur <= 0) { window.scrollTo(0, y); resolve(true); return; }
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        window.scrollTo(0, start + d * easeInOut(p));
        if (p < 1) raf = requestAnimationFrame(step); else { raf = null; resolve(true); }
      };
      cancelTravel = () => { if (raf) cancelAnimationFrame(raf); raf = null; resolve(false); };
      raf = requestAnimationFrame(step);
    });
  }
  ['wheel', 'touchstart', 'keydown'].forEach((ev) =>
    window.addEventListener(ev, () => { if (raf && cancelTravel) cancelTravel(); }, { passive: true }));

  const targetY = (el) => {
    if (el.id === 'home') return 0;
    return Math.max(0, el.getBoundingClientRect().top + window.scrollY - bar.offsetHeight + 1);
  };
  function arrive(el, quiet) {
    const h = $('h2', el) || $('h1', el);
    if (!h) return;
    h.classList.remove('arrive');
    if (!quiet) { void h.offsetWidth; h.classList.add('arrive'); }
    if (h.tabIndex < 0 || !h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    h.focus({ preventScroll: true });
  }

  const curtain = $('.curtain');
  async function goTo(id, fromKeyboard) {
    const el = document.getElementById(id);
    if (!el) return;
    if (id !== 'home') setActive(id); else setActive(null);
    travelling = true;
    const y = targetY(el);
    const dist = Math.abs(y - window.scrollY);
    if (reduced() || fromKeyboard) {
      // keyboard and reduced-motion visitors arrive at once; only focus moves
      window.scrollTo(0, y); arrive(el, true); travelling = false; setTimeout(spy, 60); return;
    }
    const dur = Math.min(900, Math.max(450, dist * 0.28));
    if (state.tabs === 'curtain' && dist > 40) {
      const label = el.dataset.label || '';
      $('span', curtain).textContent = label;
      curtain.getAnimations().forEach((a) => a.cancel());
      curtain.classList.add('run');
      await curtain.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }],
        { duration: 460, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards' }).finished;
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 140));
      arrive(el);
      await curtain.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-110%)' }],
        { duration: 520, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards' }).finished;
      curtain.classList.remove('run');
      curtain.getAnimations().forEach((a) => a.cancel());
    } else if (state.tabs === 'focus') {
      document.body.classList.add('focusing');
      el.classList.add('focus-target');
      await scrollToY(y, dur + 120);
      arrive(el);
      setTimeout(() => { document.body.classList.remove('focusing'); el.classList.remove('focus-target'); }, 380);
    } else {
      await scrollToY(y, dur);
      arrive(el);
    }
    travelling = false;
    setTimeout(spy, 60);
  }
  $$('[data-target]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    goTo(a.dataset.target, e.detail === 0);
  }));

  /* ---------- Exhibits: triggers and one shared display ---------- */
  const ledger = $('.ledger');
  const rows = $$('.row');
  const panels = $$('.display .panel:not(.idle)');
  const idleEl = $('.display .idle');
  const PHONE = window.matchMedia('(max-width: 680px)');
  const hl = $('.row-hl');
  const display = $('.display');

  function moveHL(row, instant) {
    if (!hl) return;
    if (!row) { hl.style.opacity = '0'; return; }
    hl.style.opacity = '1';
    if (instant) hl.style.transition = 'none';
    hl.style.height = row.offsetHeight + 'px';
    hl.style.transform = `translateY(${row.offsetTop}px)`;
    if (instant) { void hl.offsetWidth; hl.style.transition = ''; }
  }
  const drawn = (panel) => $$('.d', panel);
  const leds = (panel) => $$('.led', panel);

  let seq = 0;
  function stopAll() {
    panels.forEach((p) => p.getAnimations({ subtree: true }).forEach((a) => a.cancel()));
  }
  function show(panel, on) {
    panel.classList.toggle('on', on);
    panel.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  function drawIn(panel, delay = 0) {
    if (state.page !== 0) return;
    drawStrokes(panel, delay);
  }
  function drawStrokes(panel, delay = 0) {
    // each drawing draws its own lines; several drawings draw side by side, a beat apart
    $$('svg', panel).forEach((svg, s) => $$('.d', svg).forEach((d, k) => drawLine(d, delay + s * 90, k)));
    leds(panel).forEach((l) => l.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)' }],
      { duration: 300, delay: delay + 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
  }
  function drawLine(d, delay, k) {
    {
      const solidDash = d.classList.contains('dots') ? null : '1';
      if (!solidDash) {
        d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: delay + 300, easing: 'ease-out', fill: 'backwards' });
        return;
      }
      d.style.strokeDasharray = '1';
      d.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
        { duration: 600, delay: delay + Math.min(k, 16) * 18, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' })
        .finished.then(() => { d.style.strokeDasharray = ''; }).catch(() => {});
    }
  }

  function select(i, focusRow, instant) {
    if (i === state.active) {
      // a second press on the lit exhibit: the display gives a small nod
      if (!reduced()) display.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.99)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
      return;
    }
    const prev = state.active;
    state.active = i;
    rows.forEach((r, j) => r.setAttribute('aria-pressed', j === i ? 'true' : 'false'));
    moveHL(rows[i]);
    if (focusRow) rows[i].focus();
    const out = prev >= 0 ? panels[prev] : idleEl, inn = panels[i];
    if (display && display.classList.contains('is-idle')) { display.classList.remove('is-idle'); const dp = $('.pager', display); if (dp) dp.inert = false; }
    const token = ++seq;
    stopAll();
    // the latest press wins: anything still mid-transition is cleared first
    panels.forEach((p, k) => { if (k !== prev && k !== i) show(p, false); });
    drawn(out).forEach((d) => { d.style.strokeDasharray = ''; });
    if (instant) { show(out, false); show(inn, true); return; }
    if (reduced()) {
      // fewer, gentler: a short opacity crossfade, no travel, no drawing
      show(inn, true);
      out.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' })
        .finished.then(() => { show(out, false); out.getAnimations().forEach((a) => a.cancel()); }).catch(() => {});
      inn.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out', fill: 'backwards' });
      return;
    }

    if (state.exh === 'slide') {
      const dir = i > prev ? 1 : -1;
      show(inn, true);
      out.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: `translateY(${-dir * 26}px)` }],
        { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' })
        .finished.then(() => { show(out, false); out.getAnimations().forEach((a) => a.cancel()); }).catch(() => {});
      inn.animate([{ opacity: 0, transform: `translateY(${dir * 26}px)` }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 340, delay: 70, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
    } else if (state.exh === 'redraw') {
      // the old drawing is "un-drawn" like a plotter lifting its pen, then the new one is drawn
      drawn(out).forEach((d) => { if (!d.classList.contains('dots')) d.style.strokeDasharray = '1'; });
      const outText = $$('h3, p', out);
      drawn(out).forEach((d) => d.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: -1 }], { duration: 260, easing: 'ease-in-out', fill: 'forwards' }));
      leds(out).forEach((l) => l.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }));
      outText.forEach((t) => t.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }));
      setTimeout(() => {
        if (token !== seq) return;
        show(out, false);
        out.getAnimations({ subtree: true }).forEach((a) => a.cancel());
        drawn(out).forEach((d) => { d.style.strokeDasharray = ''; });
        show(inn, true);
        $$('h3, p', inn).forEach((t, k) => t.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
          { duration: 360, delay: 120 + k * 60, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
        drawIn(inn, 0);
      }, 240);
    } else {
      // fade: a soft crossfade with a touch of blur, then the drawing draws itself
      out.animate([{ opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }, { opacity: 0, filter: 'blur(3px)', transform: 'scale(0.985)' }],
        { duration: 180, easing: 'ease-out', fill: 'forwards' })
        .finished.then(() => { show(out, false); out.getAnimations().forEach((a) => a.cancel()); }).catch(() => {});
      show(inn, true);
      inn.animate([{ opacity: 0, filter: 'blur(3px)', transform: 'translateY(6px)' }, { opacity: 1, filter: 'blur(0px)', transform: 'translateY(0)' }],
        { duration: 320, delay: 90, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
      drawIn(inn, 90);
    }
  }

  if (rows.length) {
    rows.forEach((r, i) => {
      r.addEventListener('click', (e) => {
        // on a phone the row opens its own build and challenges underneath it
        if (PHONE.matches) { toggleAcc(i, e.detail === 0); return; }
        select(i, false, e.detail === 0);
      });
      r.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const n = (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
          select(n, true, true);
        }
      });
      r.addEventListener('pointerenter', () => {
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        ledger.classList.add('hovering', 'hl-quick');
        rows.forEach((x) => x.classList.toggle('is-hover', x === r));
        moveHL(r);
      });
    });
    ledger.addEventListener('pointerleave', () => {
      ledger.classList.remove('hovering', 'hl-quick');
      rows.forEach((x) => x.classList.remove('is-hover'));
      moveHL(rows[state.active]);
    });
    // nothing is lit until the visitor presses something
    panels.forEach((p) => show(p, false));
    if (idleEl) show(idleEl, true);
    { const dp = $('.display .pager'); if (dp) dp.inert = true; }
    rows.forEach((r) => r.setAttribute('aria-pressed', 'false'));
    moveHL(null, true);
    $$('.idle-ex').forEach((b) => b.addEventListener('click', (e) => select(+b.dataset.i, false, e.detail === 0)));
    window.addEventListener('resize', () => moveHL(rows[state.active], true));
    // draw the first exhibit when the display first comes into view
    if ('IntersectionObserver' in window && !reduced()) {
      const once = new IntersectionObserver((es) => {
        if (es.some((e) => e.isIntersecting)) { drawIn(state.active >= 0 ? panels[state.active] : idleEl, 150); once.disconnect(); }
      }, { threshold: 0.35 });
      once.observe(display);
    }
  }

  /* ---------- Display pages: the build / challenges ---------- */
  const pager = $('.display .pager');
  const pgBtns = pager ? $$('button', pager) : [];
  const pgInd = pager ? $('.pg-ind', pager) : null;
  let pgSeq = 0;
  function placePgInd() {
    const b = pgBtns[state.page];
    if (!b || !pgInd) return;
    pgInd.style.width = b.offsetWidth + 'px';
    pgInd.style.transform = `translateX(${b.offsetLeft - 4}px)`;
  }
  function setPage(n, focus, instant) {
    if (n === state.page) return;
    const old = state.page;
    state.page = n;
    pgBtns.forEach((b, k) => { b.setAttribute('aria-pressed', k === n ? 'true' : 'false'); });
    placePgInd();
    if (focus) pgBtns[n].focus();
    const panel = panels[state.active];
    panels.forEach((p) => { if (p !== panel) $$('.pg', p).forEach((g, k) => g.classList.toggle('on', k === n)); });
    const pgs = $$('.pg', panel);
    const outPg = pgs[old], inPg = pgs[n];
    [outPg, inPg].forEach((g) => g.getAnimations({ subtree: true }).forEach((a) => a.cancel()));
    inPg.classList.add('on');
    if (reduced() || instant) { outPg.classList.remove('on'); return; }
    const dir = n > old ? 1 : -1;
    const tok = ++pgSeq;
    outPg.animate([{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: `translateX(${-dir * 28}px)` }],
      { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' })
      .finished.then(() => { if (tok === pgSeq) outPg.classList.remove('on'); outPg.getAnimations().forEach((a) => a.cancel()); }).catch(() => {});
    inPg.animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'translateX(0)' }],
      { duration: 320, delay: 60, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
    if (n === 0) drawIn(panel, 60);
    else $$('.chal', inPg).forEach((c, k) => c.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
      { duration: 380, delay: 140 + k * 90, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
  }
  if (pager) {
    pgBtns.forEach((b, k) => {
      // keyboard presses switch at once; pointer presses get the slide
      b.addEventListener('click', (e) => setPage(k, false, e.detail === 0));
      b.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setPage(k === 0 ? 1 : 0, true, true); }
      });
    });
    placePgInd();
    window.addEventListener('resize', placePgInd);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placePgInd);
  }

  /* ---------- Skills: the parts board ---------- */
  const board = $('.board');
  if (board) {
    const keysEls = $$('.key', board);
    const pills = $$('.fpill', board);
    const ro = $('.readout', board);
    const roBody = $('.ro-body', ro);
    const roName = $('.ro-name', ro), roText = $('.ro-text', ro), roTags = $('.ro-tags', ro), roState = $('.ro-state', ro);
    const NAMES = window.HS_NAMES || {};
    const def = { name: roName.textContent, text: roText.textContent };
    let selEx = null;
    let litTimers = [];
    const exIndex = (id) => rows.findIndex((r) => r.dataset.ex === id);
    const usesOf = (k) => k.dataset.ex.split(' ');

    function readout(name, text, tags, status) {
      const swap = () => {
        roName.textContent = name;
        roText.textContent = text;
        roState.textContent = status;
        roTags.innerHTML = '';
        tags.forEach((id) => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'ro-tag'; b.dataset.go = id;
          b.innerHTML = `${NAMES[id] || id} <svg class="arr" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`;
          b.setAttribute('aria-label', `See the ${NAMES[id] || id} in Exhibits`);
          roTags.appendChild(b);
        });
        ro.classList.toggle('lit', status !== 'Ready');
      };
      if (reduced()) { swap(); return; }
      roBody.getAnimations().forEach((a) => a.cancel());
      roBody.animate([{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(2px)' }], { duration: 120, easing: 'ease-out', fill: 'forwards' })
        .finished.then(() => {
          swap();
          roBody.getAnimations().forEach((a) => a.cancel());
          roBody.animate([{ opacity: 0, transform: 'translateY(6px)', filter: 'blur(2px)' }, { opacity: 1, transform: 'none', filter: 'blur(0px)' }],
            { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
        }).catch(() => {});
      $('.ro-led', ro).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    }
    function applyFilter(exId) {
      litTimers.forEach(clearTimeout); litTimers = [];
      let order = 0;
      keysEls.forEach((k) => {
        const uses = !!exId && usesOf(k).includes(exId);
        k.classList.toggle('dim', !!exId && !uses);
        k.classList.remove('lit');
        if (uses) {
          const d = reduced() ? 0 : order++ * 55;
          litTimers.push(setTimeout(() => { if (selEx === exId) k.classList.add('lit'); }, d));
        }
      });
    }
    function clearAll() {
      keysEls.forEach((x) => x.setAttribute('aria-pressed', 'false'));
      pills.forEach((x) => { x.setAttribute('aria-pressed', 'false'); x.classList.remove('hint'); });
      selEx = null;
      applyFilter(null);
    }
    keysEls.forEach((k) => k.addEventListener('click', () => {
      const wasOn = k.getAttribute('aria-pressed') === 'true';
      clearAll();
      if (wasOn) { readout(def.name, def.text, [], 'Ready'); return; }
      k.setAttribute('aria-pressed', 'true');
      const ex = usesOf(k);
      pills.forEach((p) => p.classList.toggle('hint', ex.includes(p.dataset.f)));
      readout(k.textContent.trim(), k.dataset.d, ex.length === 6 ? [] : ex, ex.length === 6 ? 'Used in every exhibit' : 'Part selected');
    }));
    pills.forEach((p) => p.addEventListener('click', () => {
      const id = p.dataset.f;
      const wasOn = p.getAttribute('aria-pressed') === 'true';
      clearAll();
      if (wasOn) { readout(def.name, def.text, [], 'Ready'); return; }
      selEx = id;
      p.setAttribute('aria-pressed', 'true');
      applyFilter(id);
      const row = rows[exIndex(id)];
      const n = keysEls.filter((k) => usesOf(k).includes(id)).length;
      readout(row ? $('.r-name', row).textContent : id,
        `${row ? $('.r-kind', row).textContent : ''}. ${n === 1 ? 'One part' : n + ' parts'} on this board went into it.`, [id], 'Exhibit selected');
    }));
    roTags.addEventListener('click', (e) => {
      const b = e.target.closest('.ro-tag');
      if (!b) return;
      const i = exIndex(b.dataset.go);
      if (i < 0) return;
      openExhibit(i);
    });
  }

  /* ---------- Phone: each exhibit row opens its own build and challenges ---------- */
  const accs = $$('.acc');
  let openAcc = -1;
  const accPages = accs.map(() => 0);
  function placeInd(pagerEl, n) {
    const b = $$('button', pagerEl)[n], ind = $('.pg-ind', pagerEl);
    if (!b || !ind) return;
    ind.style.width = b.offsetWidth + 'px';
    ind.style.transform = `translateX(${b.offsetLeft - 4}px)`;
  }
  function setAcc(i, instant) {
    if (instant) root.classList.add('no-anim');
    accs.forEach((a, k) => {
      const on = k === i;
      a.classList.toggle('open', on);
      a.inert = !on;
      rows[k].setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    openAcc = i;
    if (instant) { void document.body.offsetHeight; requestAnimationFrame(() => root.classList.remove('no-anim')); }
  }
  function toggleAcc(i, fromKeyboard) {
    if (openAcc === i) { setAcc(-1, fromKeyboard); return; }
    setAcc(i, fromKeyboard || reduced());
    // keep the desktop display on the same exhibit, without animating it
    if (state.active !== i) select(i, false, true);
    const acc = accs[i];
    $$('.pager', acc).forEach((p) => placeInd(p, accPages[i]));
    if (accPages[i] === 0 && !fromKeyboard && !reduced()) drawStrokes($('.acc-panel', acc), 160);
    // once the drawer has opened, bring the row to the top of the screen if it ended up out of view
    setTimeout(() => {
      if (openAcc !== i) return;
      const top = rows[i].getBoundingClientRect().top;
      if (top < bar.offsetHeight + 8 || top > window.innerHeight * 0.45) {
        const y = Math.max(0, top + window.scrollY - bar.offsetHeight - 12);
        if (reduced() || fromKeyboard) window.scrollTo(0, y); else scrollToY(y, 460);
      }
    }, fromKeyboard || reduced() ? 0 : 520);
  }
  function setAccPage(k, n, instant) {
    if (accPages[k] === n) return;
    const old = accPages[k];
    accPages[k] = n;
    const acc = accs[k];
    const pagerEl = $('.pager', acc);
    $$('button', pagerEl).forEach((b, x) => b.setAttribute('aria-pressed', x === n ? 'true' : 'false'));
    placeInd(pagerEl, n);
    const pgs = $$('.pg', acc);
    const outPg = pgs[old], inPg = pgs[n];
    [outPg, inPg].forEach((g) => g.getAnimations({ subtree: true }).forEach((a) => a.cancel()));
    inPg.classList.add('on');
    if (reduced() || instant) { outPg.classList.remove('on'); return; }
    const dir = n > old ? 1 : -1;
    outPg.animate([{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: `translateX(${-dir * 24}px)` }],
      { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' })
      .finished.then(() => { if (accPages[k] === n) outPg.classList.remove('on'); outPg.getAnimations().forEach((a) => a.cancel()); }).catch(() => {});
    inPg.animate([{ opacity: 0, transform: `translateX(${dir * 24}px)` }, { opacity: 1, transform: 'translateX(0)' }],
      { duration: 320, delay: 60, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
    if (n === 0) drawStrokes($('.acc-panel', acc), 60);
  }
  accs.forEach((acc, k) => {
    $$('.pager button', acc).forEach((b, n) => {
      b.addEventListener('click', (e) => setAccPage(k, n, e.detail === 0));
      b.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setAccPage(k, n === 0 ? 1 : 0, true); $$('.pager button', acc)[n === 0 ? 1 : 0].focus(); }
      });
    });
  });
  function syncPhone() {
    if (PHONE.matches) {
      if (openAcc < 0) setAcc(state.active, true);
      accs.forEach((acc, k) => placeInd($('.pager', acc), accPages[k]));
    } else {
      rows.forEach((r) => r.removeAttribute('aria-expanded'));
      accs.forEach((a) => { a.inert = true; });
      moveHL(rows[state.active], true);
    }
  }
  syncPhone();
  if (PHONE.addEventListener) PHONE.addEventListener('change', syncPhone);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (PHONE.matches) accs.forEach((acc, k) => placeInd($('.pager', acc), accPages[k])); });

  // open an exhibit from anywhere on the page
  function openExhibit(i) {
    if (i < 0) return;
    if (PHONE.matches) {
      goTo('exhibits').then(() => { if (openAcc !== i) toggleAcc(i); });
    } else {
      goTo('exhibits').then(() => select(i));
    }
  }

  /* ---------- What I do: follow one visitor action through sense, decide, respond ---------- */
  const sigEl = $('.signal');
  if (sigEl && window.HS_SIGNAL) {
    const DATA = window.HS_SIGNAL;
    const choices = $$('.sg-choice', sigEl);
    const cols = $$('.sg-col', sigEl);
    const track = $('.sg-track', sigEl), fill = $('.sg-fill', sigEl), dot = $('.sg-dot', sigEl);
    const go = $('.sg-go', sigEl);
    const NAMES = window.HS_NAMES || {};
    let cur = 0, runId = 0, pos = 1, running = false;
    const vertical = () => track.offsetHeight > track.offsetWidth;
    // where each column starts along the track, as a fraction of its length
    function stops() {
      const v = vertical();
      const tr = track.getBoundingClientRect();
      const len = v ? tr.height : tr.width;
      const at = cols.map((c) => {
        const r = c.getBoundingClientRect();
        return Math.min(1, Math.max(0, ((v ? r.top - tr.top : r.left - tr.left) + (v ? 14 : 0)) / len));
      });
      return { v, len, at };
    }
    function place(p) {
      const { v, len } = stops();
      pos = p;
      fill.style.transform = v ? `scaleY(${p})` : `scaleX(${p})`;
      dot.style.transform = v ? `translateY(${p * len}px)` : `translateX(${p * len}px)`;
    }
    function travel(from, to, ms, id) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        const ease = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - ((-2 * p + 2) ** 3) / 2);
        const step = (now) => {
          if (id !== runId) { resolve(false); return; }
          const p = Math.min(1, (now - t0) / ms);
          place(from + (to - from) * ease(p));
          if (p < 1) requestAnimationFrame(step); else resolve(true);
        };
        requestAnimationFrame(step);
      });
    }
    // the old line rolls up out of view and the new one rolls in from below, like a counter
    function roll(col, text, instant) {
      const box = $('.sg-roll', col);
      const all = $$('.sg-text', box);
      const old = all[all.length - 1];
      all.slice(0, -1).forEach((n) => n.remove());
      const fillIn = (el) => { el.textContent = ''; const lead = document.createElement('b'); lead.textContent = col.dataset.label + '.'; el.append(lead, ' ' + text); };
      if (old.textContent === col.dataset.label + '. ' + text) return;
      if (instant || reduced()) { fillIn(old); return; }
      const nw = old.cloneNode(false);
      fillIn(nw);
      box.appendChild(nw);
      old.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-70%)', opacity: 0 }],
        { duration: 340, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards' })
        .finished.then(() => old.remove()).catch(() => {});
      nw.animate([{ transform: 'translateY(70%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
        { duration: 460, delay: 60, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
    }
    // reserve the height of the longest line in each column so nothing below jumps
    function reserve() {
      cols.forEach((col) => {
        const box = $('.sg-roll', col);
        const t = $('.sg-text', box);
        const keep = t.textContent;
        let max = 0;
        const html = t.innerHTML;
        DATA.forEach((d) => { t.innerHTML = '<b>' + col.dataset.label + '.</b> ' + d[col.dataset.s]; max = Math.max(max, t.offsetHeight); });
        t.innerHTML = html;
        box.style.minHeight = max + 'px';
      });
    }
    async function play(i, fromZero, instant) {
      const id = ++runId;
      cur = i;
      const d = DATA[i];
      choices.forEach((c, k) => c.setAttribute('aria-pressed', k === i ? 'true' : 'false'));
      go.dataset.ex = d.ex;
      go.firstChild.textContent = `See it in ${NAMES[d.ex] || 'Exhibits'} `;
      if (instant || reduced()) {
        cols.forEach((c) => roll(c, d[c.dataset.s], true));
        place(1);
        return;
      }
      const { at } = stops();
      running = true;
      // the last signal drains back first, so nothing jumps
      if (pos > 0.01) { if (!(await travel(pos, 0, fromZero ? 280 : 1, id))) return; }
      // then the new one leaves the visitor, reaches the controller, then the exhibit
      roll(cols[0], d.sense);
      if (!(await travel(0, at[1], 520, id))) return;
      roll(cols[1], d.decide);
      if (!(await travel(at[1], at[2], 520, id))) return;
      roll(cols[2], d.respond);
      await travel(at[2], 1, 360, id);
      if (id === runId) running = false;
    }
    choices.forEach((c, k) => c.addEventListener('click', (e) => play(k, true, e.detail === 0)));
    go.addEventListener('click', () => openExhibit(rows.findIndex((r) => r.dataset.ex === go.dataset.ex)));
    const settle = () => { reserve(); place(1); };
    settle();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
    window.addEventListener('resize', () => { reserve(); if (!running) place(1); });
    // the explorer runs the signal once, the first time this answer is opened
    sigEl.hsPlay = () => play(cur, true);
    sigEl.hsSettle = settle;
  }

  /* ---------- What I do: four questions, each answer with its own way of moving ---------- */
  const explore = $('.explore');
  if (explore) {
    const qs = $$('.ex-q', explore);
    const panes = $$('.pane', explore);
    let curQ = 0;
    const seen = new Set([0]);
    panes.forEach((p, k) => { p.inert = k !== 0; });

    function afterShow(i, quiet) {
      const id = panes[i].id;
      if (id === 'p-what' && sigEl && sigEl.hsSettle) {
        sigEl.hsSettle();
        if (!seen.has(i) && !quiet && !reduced()) setTimeout(() => sigEl.hsPlay(), 260);
      }
      if (id === 'p-where') { placePin(curStop, true); if (!seen.has(i) && !quiet && !reduced()) dropPin(); }
      seen.add(i);
    }
    // the new answer opens as a circle spreading from the question that was pressed
    function showQ(i, quiet) {
      if (i === curQ) return;
      const prev = panes[curQ], next = panes[i];
      qs.forEach((q, k) => { q.setAttribute('aria-selected', k === i ? 'true' : 'false'); q.tabIndex = k === i ? 0 : -1; });
      curQ = i;
      panes.forEach((p) => p.getAnimations().forEach((a) => a.cancel()));
      panes.forEach((p) => { if (p !== prev && p !== next) { p.classList.remove('on', 'front'); p.inert = true; } });
      next.classList.add('on', 'front');
      next.inert = false;
      prev.inert = true;
      if (quiet || reduced()) {
        prev.classList.remove('on', 'front');
        next.classList.remove('front');
        afterShow(i, true);
        return;
      }
      const pr = next.getBoundingClientRect(), qr = qs[i].getBoundingClientRect();
      const stacked = qr.bottom <= pr.top + 2;
      const x = stacked ? qr.left + qr.width / 2 - pr.left : 0;
      const y = stacked ? 0 : Math.min(pr.height, Math.max(0, qr.top + qr.height / 2 - pr.top));
      const R = Math.hypot(Math.max(x, pr.width - x), Math.max(y, pr.height - y));
      prev.classList.remove('front');
      next.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }],
        { duration: 640, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
        .finished.then(() => { if (panes[curQ] !== prev) prev.classList.remove('on'); next.classList.remove('front'); }).catch(() => {});
      afterShow(i, false);
    }
    qs.forEach((q, i) => {
      q.addEventListener('click', (e) => showQ(i, e.detail === 0));
      q.addEventListener('keydown', (e) => {
        const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        if (e.key in keys) {
          e.preventDefault();
          const n = (i + keys[e.key] + qs.length) % qs.length;
          qs[n].focus();
          showQ(n, true);
        }
      });
    });

    /* Where I work: a pin that hops between three stops */
    const route = $('.route', explore);
    const stops = route ? $$('.stop', route) : [];
    const details = $$('.sd', explore);
    const pin = route ? $('.pin', route) : null;
    let curStop = 0;
    const centre = (k) => {
      const r = route.getBoundingClientRect(), s = $('.stop-dot', stops[k]).getBoundingClientRect();
      return [s.left + s.width / 2 - r.left, s.top + s.height / 2 - r.top];
    };
    function placePin(k) { if (!pin) return; const [x, y] = centre(k); pin.style.transform = `translate(${x}px, ${y}px)`; }
    function dropPin() {
      const [x, y] = centre(curStop);
      pin.animate([
        { transform: `translate(${x}px, ${y - 60}px)`, opacity: 0 },
        { transform: `translate(${x}px, ${y}px) scale(1.06, 0.9)`, opacity: 1, offset: 0.7 },
        { transform: `translate(${x}px, ${y}px)`, opacity: 1 },
      ], { duration: 620, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
    function goStop(k, quiet) {
      if (k === curStop) return;
      const [x0, y0] = centre(curStop), [x1, y1] = centre(k);
      stops.forEach((s, n) => s.setAttribute('aria-pressed', n === k ? 'true' : 'false'));
      details.forEach((d, n) => d.classList.toggle('on', n === k));
      curStop = k;
      pin.getAnimations().forEach((a) => a.cancel());
      placePin(k);
      if (quiet || reduced()) return;
      // a hop along an arc, then a small settle as it lands
      const frames = [];
      const lift = Math.min(70, 30 + Math.abs(x1 - x0) * 0.12);
      for (let t = 0; t <= 1.0001; t += 1 / 14) {
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * lift;
        frames.push({ transform: `translate(${x}px, ${y}px)`, offset: t * 0.82 });
      }
      frames.push({ transform: `translate(${x1}px, ${y1}px) scale(1.08, 0.88)`, offset: 0.9 });
      frames.push({ transform: `translate(${x1}px, ${y1}px)`, offset: 1 });
      pin.animate(frames, { duration: 700, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });
      const d = details[k];
      d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, delay: 260, easing: 'ease-out', fill: 'backwards' });
    }
    stops.forEach((s, k) => s.addEventListener('click', (e) => goStop(k, e.detail === 0)));
    if (pin) {
      placePin(0);
      window.addEventListener('resize', () => placePin(curStop));
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placePin(curStop));
    }

    /* How I work: switch a rule on and its example comes into focus */
    $$('.sw', explore).forEach((sw) => sw.addEventListener('click', () => {
      const on = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
      sw.closest('.rule').classList.toggle('is-on', on);
    }));
  }

  /* ---------- Built to last: slide through ten years ---------- */
  const life = $('.life');
  if (life) {
    const range = $('.lm-range', life), num = $('.lm-num', life), yrs = $('.lm-years', life);
    const note = $('.lm-note', life), rail = $('.lm-rail', life);
    const notes = [
      [3, 'Built so every button, sensor and light works the same as on opening day.'],
      [7, 'Built so nothing needs replacing: no contacts to wear out, no wires to twist.'],
      [10, 'Built to still answer every press when the gallery turns ten.'],
    ];
    let shown = 3650, tween = 0, auto = false;
    const fmt = (n) => Math.round(n).toLocaleString('en-IN');
    function setYears(y, animate) {
      rail.style.setProperty('--p', (y - 1) / 9);
      range.value = y;
      range.setAttribute('aria-valuetext', y === 1 ? '1 year' : y + ' years');
      yrs.textContent = y === 1 ? 'after 1 year' : `after ${y} years`;
      const n = notes.find(([max]) => y <= max)[1];
      if (note.textContent !== n) {
        note.textContent = n;
        if (animate && !reduced()) note.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
      }
      const target = y * 365;
      cancelAnimationFrame(tween);
      if (!animate || reduced()) { shown = target; num.textContent = fmt(target); return; }
      // the total counts up or down to the new number instead of jumping
      const from = shown, t0 = performance.now(), dur = 420;
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        shown = from + (target - from) * (1 - (1 - p) ** 3);
        num.textContent = fmt(shown);
        if (p < 1) tween = requestAnimationFrame(step);
      };
      tween = requestAnimationFrame(step);
    }
    range.addEventListener('input', () => { auto = false; rail.classList.remove('auto'); setYears(+range.value, true); });
    // the first time the panel comes into view, the ten years tick by on their own
    if ('IntersectionObserver' in window && !reduced() && life.getBoundingClientRect().top > window.innerHeight) {
      setYears(1, false);
      const once = new IntersectionObserver(async (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        once.disconnect();
        auto = true;
        rail.classList.add('auto');
        for (let y = 2; y <= 10; y++) {
          await new Promise((r) => setTimeout(r, y === 2 ? 350 : 180));
          if (!auto) return;
          setYears(y, true);
        }
        rail.classList.remove('auto');
      }, { threshold: 0.5 });
      once.observe(life);
    } else {
      setYears(10, false);
    }
  }

  /* ---------- Sampler controls (not part of the final site) ---------- */
  if (SAMPLER) {
    const sampler = $('.sampler');
    const apply = () => {
      document.body.dataset.palette = state.palette;
      $$('.seg', sampler).forEach((seg) => {
        const k = seg.dataset.k;
        const btns = $$('button', seg);
        btns.forEach((b) => b.setAttribute('aria-checked', b.dataset.v === state[k] ? 'true' : 'false'));
        const on = btns.find((b) => b.dataset.v === state[k]);
        const si = $('.seg-ind', seg);
        if (on && si) { si.style.width = on.offsetWidth + 'px'; si.style.transform = `translateX(${on.offsetLeft - 4}px)`; }
      });
    };
    $$('.seg button', sampler).forEach((b) => b.addEventListener('click', () => {
      const k = b.closest('.seg').dataset.k;
      state[k] = b.dataset.v;
      store.set(k, b.dataset.v);
      apply();
      if (k === 'exh') {
        // replay on the next exhibit so the difference is visible at once
        if ($('.display').getBoundingClientRect().top < window.innerHeight) select((state.active + 1) % rows.length);
      }
    }));
    const toggle = $('.s-toggle', sampler);
    toggle.addEventListener('click', () => {
      const open = sampler.classList.toggle('closed') === false;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Hide options' : 'Try options';
    });
    apply();
    window.addEventListener('resize', apply);
  }

  spy();
})();
