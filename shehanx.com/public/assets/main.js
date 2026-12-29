// ShehanX — site behaviour
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- year ----------
  $$('[data-year]').forEach(el => (el.textContent = new Date().getFullYear()));

  // ---------- nav ----------
  const nav = $('#nav');
  const menuBtn = $('.menu-btn');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const setMenu = open => {
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  $$('.nav-links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  addEventListener('resize', () => { if (innerWidth > 900) setMenu(false); });

  // active section highlight
  const links = $$('.nav-links a[href^="#"]:not(.m-cta)');
  const secs = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach(s => io.observe(s));

    // reveal on scroll
    const rv = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); rv.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .06 });
    $$('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 3) * 70 + 'ms'; rv.observe(el); });
  } else {
    $$('.reveal').forEach(el => el.classList.add('in'));
  }

  // ---------- projects ----------
  const PROJECTS = {
    gemunu: {
      name: 'ගැමුණු · Gemunu',
      status: ['live', 'Free to play · PC and phone'],
      overview: 'A third-person open-world action game that runs in the browser, based on the story of King Dutugemunu in the Mahavamsa. The main events follow the chronicle; a secret order, side missions and the dialogue were written for the game.',
      features: [
        '12 story chapters and 30 side missions',
        'Sword, shield, bow, angampora and stealth',
        'Rideable horses and the war elephant Kandula',
        'Sinhala voice acting and subtitles',
        'Map of Sri Lanka that follows the campaign',
        'Keyboard and mouse, or touch controls on a phone'
      ],
      stack: ['Three.js', 'WebGL', 'JavaScript', 'ElevenLabs', 'Cloudflare Workers'],
      shots: [['/assets/game-battle.webp', 'Battle at the great tank with Kandula', 1600, 900], ['/assets/game-gate.webp', 'Fight at the gate of Vijithapura', 1600, 900], ['/assets/game-night.webp', 'Night boss fight at Ritigala', 1600, 900], ['/assets/game-stupa.webp', 'The great stupa under construction', 1600, 900], ['/assets/game-map.webp', 'Map of Sri Lanka between chapters', 1600, 900]],
      challenges: [
        ['A 3D world inside a web page', 'Players should not have to download or install a game.', 'Small compressed models and one chapter loaded at a time, with picture quality that adjusts to the device.'],
        ['One game for PC and phone', 'A keyboard game is unplayable on a touch screen.', 'A separate touch layout with a stick, action buttons and a lighter world for phones.'],
        ['Staying true to the period', 'Fantasy armour and stone castles would not fit ancient Sri Lanka.', 'Weapons, clothes, stupas and events were researched from the chronicle before building.']
      ],
      links: [['Play Gemunu', 'https://gemunu.swiftlabslk.com']],
      note: 'Best on a PC with Chrome or Edge. The game is in Sinhala; voices are AI-generated.'
    },
    swiftpaypos: {
      name: 'SwiftPayPOS',
      status: ['live', 'Live · in daily use'],
      overview: 'A retail business operating system I designed and built end to end. It started as the point-of-sale for my own shop and grew into a multi-branch POS and ERP that runs real shops every day.',
      features: [
        'POS billing with thermal receipt printing',
        'Stock, batches and multi-branch inventory',
        'Accounting: cash book, general ledger and reports',
        'An online storefront for every shop',
        'AI agents that watch sales, stock and cash',
        'English, Sinhala and Tamil interface'
      ],
      stack: ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'Supabase', 'PostgreSQL', 'Edge Functions', 'Cloudflare'],
      shots: [['/assets/pos-1200.webp', 'SwiftPayPOS dashboard', 1200, 660]],
      challenges: [
        ['Receipts on a 55 mm thermal printer', 'Small shops print on narrow, low-cost printers, and generic layouts came out cut off or unreadable.', 'A print layout designed for the paper width, with the shop’s own branding first.'],
        ['Cash that adds up', 'Shift-close differences and mixed cash sources made daily totals hard to trust.', 'One cash drawer per shop, clear shift-close rules and a correction workflow that needs approval — never silent edits.'],
        ['AI that helps without risk', 'Owners wanted insights without giving an AI the power to change data.', 'Read-only agents built on one shared metrics layer, coordinated by a manager agent.']
      ],
      links: [['Visit SwiftPayPOS', 'https://swiftpaypos.com']],
      note: 'Source code is private.'
    },
    swiftakuru: {
      name: 'Swift Akuru',
      status: ['live', 'Android APK available · Play Store coming'],
      overview: 'A Sinhala keyboard for Android and iPhone that types the way people speak. It goes beyond typing with a built-in translator for chats and voice messages.',
      features: [
        'Singlish phonetic, Wijesekara and English layouts',
        'Large Sinhala dictionary with smart suggestions',
        'Translate & Reply inside the keyboard',
        'Translate a copied voice message (iPhone)',
        'Space-bar cursor control and clipboard manager',
        'Themes, emoji and in-app updates'
      ],
      stack: ['Kotlin', 'Swift', 'Cloudflare Workers', 'Cloudflare D1', 'Google Cloud Translation', 'Gemini'],
      shots: [['/assets/akuru-1200.webp', 'Swift Akuru website', 1200, 720]],
      challenges: [
        ['Apps that fight the keyboard', 'Some apps (like TikTok) reset the text being composed, turning words into broken letters.', 'The keyboard verifies what the app really shows and rebuilds the word when it drifts.'],
        ['Translation that stays affordable', 'The app is free, so every AI call is a real cost.', 'Google Translation handles normal text; the cheapest Gemini model is used only for Singlish and voice — with daily limits per install.'],
        ['iPhone builds without a Mac', 'No Mac was available for iOS development.', 'Cloud builds through GitHub Actions, installed by sideloading.']
      ],
      links: [['Visit Swift Akuru', 'https://akuru.swiftlabslk.com']],
      note: 'Android APK is available on the website; Google Play and iPhone releases are in progress.'
    },
    wealthflow: {
      name: 'WealthFlow',
      status: ['beta', 'Private beta'],
      overview: 'A personal money manager for accounts, cards and cash, built to make logging every transaction effortless.',
      features: [
        'Accounts, budgets, categories and reports',
        'Bank SMS → ready-to-confirm drafts via Apple Shortcuts',
        'Split one payment into several expenses',
        'Works on phone and desktop'
      ],
      stack: ['React', 'Vite', 'Supabase', 'Cloudflare Workers'],
      shots: [['/assets/wealth-1200.webp', 'WealthFlow overview', 1200, 560]],
      challenges: [
        ['Logging gets skipped', 'Typing every expense by hand means records fall behind.', 'Bank SMS are forwarded automatically and arrive as drafts — just confirm or split them.'],
        ['Moving off a no-code platform', 'The first version was locked into a hosted builder.', 'Rebuilt as a standalone React + Vite app, hosted on Cloudflare Workers.']
      ],
      links: [['Product page', 'https://swiftlabslk.com/#wealthflow']],
      note: 'WealthFlow is in private beta and not yet open for public sign-up.'
    },
    swiftclean: {
      name: 'SwiftClean',
      status: ['dev', 'Built · public release soon'],
      overview: 'A PC cleaner and optimizer for Windows 10 and 11, with the pro-level tools included rather than locked behind a paywall.',
      features: [
        'One-click Health Check and Custom Clean',
        'Registry repair with automatic backups',
        'Software and driver update checks',
        'Startup manager and system monitoring',
        'Proper Windows installer'
      ],
      stack: ['Electron', 'Node.js', 'PowerShell', 'NSIS'],
      shots: [['/assets/clean-1200.webp', 'SwiftClean Health Check', 1180, 733]],
      challenges: [
        ['Cleaning without breaking Windows', 'Registry and system cleaning can do real damage if something goes wrong.', 'Every registry change is backed up first and can be restored.'],
        ['Deep system access from a desktop app', 'A web-tech app needs safe access to low-level Windows features.', 'System work runs through PowerShell, with the Electron UI kept separate.']
      ],
      links: [['Product page', 'https://swiftlabslk.com/#swiftclean']],
      note: 'The public download will be published on the Swift Labs website.'
    }
  };

  const dlg = $('#pd');
  const body = $('#pd-body');
  let lastFocus = null;

  function openProject(id, push = true) {
    const p = PROJECTS[id];
    if (!p || !dlg) return;
    $('#pd-title').textContent = p.name;
    const st = $('#pd-status');
    st.className = 'status ' + p.status[0];
    st.querySelector('span').textContent = p.status[1];
    body.innerHTML = `
      <div class="pd-gallery">${p.shots.map(s => `<img src="${s[0]}" alt="${esc(s[1])}" width="${s[2]}" height="${s[3]}" loading="lazy" decoding="async">`).join('')}</div>
      <section><h3>Overview</h3><p>${esc(p.overview)}</p></section>
      <div class="pd-cols">
        <section><h3>Main features</h3><ul class="ticks">${p.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul></section>
        <section><h3>Technology</h3><div class="stack-row">${p.stack.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div></section>
      </div>
      <section><h3>Challenges &amp; solutions</h3><div class="cs">${p.challenges.map(c => `<div><b>${esc(c[0])}</b><p>${esc(c[1])}</p><p><strong>Solution:</strong> ${esc(c[2])}</p></div>`).join('')}</div></section>
      <section><h3>Links</h3><div class="pd-links">${p.links.map(l => `<a class="btn btn-primary btn-sm" href="${l[1]}" target="_blank" rel="noopener">${esc(l[0])}</a>`).join('')}<a class="btn btn-ghost btn-sm" href="#contact" data-close>Ask about this project</a></div>${p.note ? `<p class="pd-foot-note" style="margin-top:12px">${esc(p.note)}</p>` : ''}</section>`;
    lastFocus = document.activeElement;
    if (!dlg.open) dlg.showModal();
    body.scrollTop = 0;
    document.documentElement.style.overflow = 'hidden';
    if (push) history.replaceState(null, '', '#project-' + id);
  }
  function closeProject() {
    if (dlg.open) dlg.close();
  }
  if (dlg) {
    dlg.addEventListener('close', () => {
      document.documentElement.style.overflow = '';
      if (location.hash.startsWith('#project-')) history.replaceState(null, '', location.pathname + location.search);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    });
    dlg.addEventListener('click', e => {
      if (e.target === dlg) return closeProject(); // backdrop
      const c = e.target.closest('[data-close]');
      if (!c) return;
      const href = c.getAttribute('href');
      closeProject();
      if (href && href.startsWith('#')) { e.preventDefault(); $(href)?.scrollIntoView({ behavior: 'smooth' }); }
    });
  }
  $$('[data-project]').forEach(b => b.addEventListener('click', () => openProject(b.dataset.project)));
  const fromHash = () => { const m = location.hash.match(/^#project-([a-z]+)$/); if (m) openProject(m[1], false); };
  fromHash();
  addEventListener('hashchange', fromHash);

  // ---------- contact form ----------
  const form = $('#contact-form');
  if (!form) return;
  const alertBox = $('#form-alert');
  const btn = form.querySelector('button[type=submit]');
  const lbl = btn.querySelector('.lbl');
  const started = Date.now();
  const ICON_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>';
  const ICON_BAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 7v6M12 17h.01"/></svg>';
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const rules = {
    name: v => v.trim().length < 2 ? 'Please enter your name.' : '',
    email: v => !EMAIL_RE.test(v.trim()) ? 'Please enter a valid email address.' : '',
    message: v => v.trim().length < 10 ? 'Please write a little more (at least 10 characters).' : ''
  };
  function check(input) {
    const rule = rules[input.name];
    if (!rule) return true;
    const msg = rule(input.value);
    const field = input.closest('.field');
    field.classList.toggle('invalid', !!msg);
    field.querySelector('.err').textContent = msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return !msg;
  }
  Object.keys(rules).forEach(n => {
    const el = form.elements[n];
    el.addEventListener('blur', () => { if (el.value) check(el); });
    el.addEventListener('input', () => { if (el.closest('.field').classList.contains('invalid')) check(el); });
  });
  function show(kind, html) {
    alertBox.className = 'alert show ' + kind;
    alertBox.innerHTML = (kind === 'ok' ? ICON_OK : ICON_BAD) + '<div>' + html + '</div>';
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    alertBox.className = 'alert';
    const bad = Object.keys(rules).map(n => form.elements[n]).filter(el => !check(el));
    if (bad.length) { bad[0].focus(); return; }
    const data = Object.fromEntries(new FormData(form));
    data.elapsed = Date.now() - started;
    btn.disabled = true; form.classList.add('sending'); btn.classList.add('sending'); lbl.textContent = 'Sending…';
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.error || 'Request failed');
      form.reset();
      show('ok', '<b>Thanks — your message is on its way.</b><br>I’ll reply to ' + esc(data.email) + ' soon.');
    } catch (err) {
      show('bad', esc(err.message && err.message !== 'Request failed' ? err.message : 'Sorry, the message could not be sent.') + ' You can also email me directly at <a href="mailto:hello@shehanx.me">hello@shehanx.me</a>.');
    } finally {
      btn.disabled = false; btn.classList.remove('sending'); lbl.textContent = 'Send message';
    }
  });
})();
