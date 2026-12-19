const C = window.SOLIX_CONFIG;
const db = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);

async function applyStoreClosure() {
  try {
    const { data, error } = await db.from("settings").select("value").eq("key", "store_closed").maybeSingle();
    if (error || data?.value !== "true") return;

    window.SOLIX_STORE_CLOSED = true;
    const style = document.createElement("style");
    style.textContent = `
      #solix-closed-overlay{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:22px;background:radial-gradient(700px 500px at 15% 10%,rgba(245,197,66,.13),transparent 65%),radial-gradient(700px 500px at 100% 100%,rgba(214,40,57,.15),transparent 60%),rgba(5,5,9,.94);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
      #solix-closed-overlay .sc-card{width:min(100%,480px);padding:36px 28px;text-align:center;background:linear-gradient(145deg,rgba(25,25,32,.97),rgba(13,13,18,.98));border:1px solid rgba(245,197,66,.42);border-radius:22px;box-shadow:0 24px 90px rgba(0,0,0,.58),0 0 36px rgba(245,197,66,.09);color:#fff}
      #solix-closed-overlay .sc-brand{display:inline-flex;align-items:center;gap:9px;margin-bottom:22px;color:#f5c542;font-size:.78rem;font-weight:800;letter-spacing:.24em}
      #solix-closed-overlay .sc-dot{width:9px;height:9px;border-radius:50%;background:#f5c542;box-shadow:0 0 16px rgba(245,197,66,.8)}
      #solix-closed-overlay h1{margin:0 0 12px;font-size:clamp(1.5rem,5vw,2rem);line-height:1.3}
      #solix-closed-overlay p{margin:0;color:#c8c8d0;font-size:1rem;line-height:1.8}
      #solix-closed-overlay .sc-rule{width:54px;height:2px;margin:20px auto;background:linear-gradient(90deg,transparent,#f5c542,transparent)}
    `;
    document.head.appendChild(style);

    const overlay = document.createElement("div");
    overlay.id = "solix-closed-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "solix-closed-title");
    overlay.setAttribute("tabindex", "-1");
    overlay.innerHTML = `<section class="sc-card">
      <div class="sc-brand"><span class="sc-dot"></span>SOLIX STORE</div>
      <h1 id="solix-closed-title" lang="bn">সাময়িক সময়ের জন্য সাইট বন্ধ আছে</h1>
      <div class="sc-rule"></div>
      <p lang="bn">আমরা শিগগিরই আবার ফিরে আসব। অনুগ্রহ করে কিছুক্ষণ পর আবার দেখুন।</p>
    </section>`;
    for (const child of [...document.body.children]) child.inert = true;
    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";
    overlay.focus();
  } catch (e) {}
}
applyStoreClosure();


const ICON_FB = `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#1877F2"/><path fill="#fff" d="M13.4 24v-8.6h2.9l.45-3.4H13.4V9.9c0-.98.27-1.65 1.68-1.65h1.8V5.2c-.31-.04-1.38-.13-2.62-.13-2.6 0-4.38 1.58-4.38 4.5V12H6.9v3.4h2.98V24h3.52z"/></svg>`;

const ICON_MSG = `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="mg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0099FF"/><stop offset=".6" stop-color="#A033FF"/><stop offset="1" stop-color="#FF5280"/></linearGradient></defs><path fill="url(#mg)" d="M12 1C5.9 1 1 5.6 1 11.4c0 3.2 1.5 6 3.8 7.9V23l3.5-1.9c1.2.3 2.4.5 3.7.5 6.1 0 11-4.6 11-10.4S18.1 1 12 1z"/><path fill="#fff" d="M5.2 14.6L10.1 9l3.1 2.6L18.8 9l-4.9 6-3.1-2.6z"/></svg>`;

const Cart = {
  key: "solix_cart",
  get() { try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch (e) { return []; } },
  save(items) { localStorage.setItem(this.key, JSON.stringify(items)); updateCartCount(); },
  count() { return this.get().reduce((n, i) => n + i.qty, 0); }
};

function updateCartCount() {
  const el = document.getElementById("cart-count");
  if (el) el.textContent = Cart.count();
}

function money(n) { return C.CURRENCY + Number(n).toLocaleString("en-US"); }

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function showToast(msg, ok) {
  document.querySelectorAll(".toast-error").forEach(t => t.remove());
  const t = document.createElement("div");
  t.className = "toast-error" + (ok ? " toast-ok" : "");
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function renderChrome() {
  const h = document.getElementById("header");
  const isShop = !!document.getElementById("grid");
  if (h) h.innerHTML = `
    <header class="site-header">
      <a class="logo" href="index.html">
        <img src="logo.png" alt="SOLIX"
          onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'SOLIX'}))">
      </a>
      ${isShop ? `<div class="head-search"><input id="search" type="search"  autocomplete="off" enterkeyhint="search"></div>` : ""}
      <a class="cart-link" href="cart.html">Cart <span class="cart-count" id="cart-count">0</span></a>
      <details class="customer-menu" style="position:relative;flex:0 0 auto">
        <summary aria-label="More options" style="list-style:none;cursor:pointer;width:44px;height:44px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.16);border-radius:50%;font-size:28px;line-height:1">⋮</summary>
        <nav aria-label="Customer menu" style="position:absolute;right:0;top:52px;width:210px;padding:8px;background:#1d1d22;border:1px solid #45454d;border-radius:12px;box-shadow:0 10px 30px #0008;z-index:30">
          <a href="check-order.html" style="display:block;padding:12px;color:#ffdb70;text-decoration:none;border-radius:8px">Check Order / অর্ডার দেখুন</a>
        </nav>
      </details>
    </header>`;
  const customerMenu = h?.querySelector(".customer-menu");
  if (customerMenu) {
    document.addEventListener("click", event => { if (!customerMenu.contains(event.target)) customerMenu.open = false; });
    customerMenu.addEventListener("keydown", event => {
      if (event.key === "Escape") { customerMenu.open = false; customerMenu.querySelector("summary").focus(); }
    });
  }

  const f = document.getElementById("footer");
  if (f) {
    let care = "", share = "";
    if (C.FACEBOOK_URL) {
      const u = esc(C.FACEBOOK_URL);
      care += `<a class="care-link" href="${u}" target="_blank" rel="noopener"><span class="ci">${ICON_FB}</span><span>Facebook Page</span></a>`;
      share += `<a class="social-icon" href="${u}" target="_blank" rel="noopener" aria-label="Facebook">${ICON_FB}</a>`;
    }
    if (C.MESSENGER_URL) {
      const m = esc(C.MESSENGER_URL);
      care += `<a class="care-link" href="${m}" target="_blank" rel="noopener"><span class="ci">${ICON_MSG}</span><span>Messenger</span></a>`;
      share += `<a class="social-icon" href="${m}" target="_blank" rel="noopener" aria-label="Messenger">${ICON_MSG}</a>`;
    }
    f.innerHTML = `
      <footer class="site-footer">
        <div class="foot-grid">
          <div class="foot-care">
            <h4>CUSTOMER CARE</h4>
            <a class="care-link" href="terms.html">Terms &amp; Conditions</a>
            <a class="care-link" href="check-order.html">Check Order</a>
            ${care}
          </div>
          <div class="foot-brand">
            <img class="foot-logo" src="logo.png" alt="SOLIX" onerror="this.style.display='none'">
            <p>Jerseys &amp; more, delivered to your door.</p>
            ${share ? `<h4>SHARE WITH</h4><div class="foot-social">${share}</div>` : ""}
          </div>
          <div></div>
        </div>
        <div class="foot-copy">© SOLIX</div>
      </footer>
      ${C.MESSENGER_URL ? `<a class="float-messenger" href="${esc(C.MESSENGER_URL)}" target="_blank" rel="noopener" aria-label="Messenger">${ICON_MSG}</a>` : ""}`;
  }
  updateCartCount();
}

renderChrome();

/* ---------- glowing background ---------- */
(function () {
  const bg = document.createElement("div");
  bg.className = "glow-bg";
  bg.innerHTML = '<span class="g1"></span><span class="g2"></span><span class="g3"></span>';
  document.body.prepend(bg);
  const g = bg.children;
  let ticking = false;

  function place(el, phase, k, a, R) {
    const x = Math.cos(a + phase) * R * k;
    const y = Math.sin(a + phase) * R * k;
    el.style.transform = "translate3d(" + x + "px," + y + "px,0)";
  }

  function update() {
    ticking = false;
    const a = (window.scrollY || 0) / 420;
    const R = Math.min(window.innerWidth, window.innerHeight) * 0.38;
    place(g[0], 0, 1, a, R);
    place(g[1], 2.1, 1, a, R);
    place(g[2], 4.2, 0.8, a, R);
  }

  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener("resize", update);
  update();
})();

/* ---------- scroll reveal ---------- */
(function () {
  if (!("IntersectionObserver" in window)) return;
  const SEL = ".card,.hero,.gallery,.cart-item,.box,.foot-grid,.pager";
  const timers = new WeakMap();

  const io = new IntersectionObserver(function (entries) {
    let n = 0;
    entries.forEach(function (en) {
      const el = en.target;
      clearTimeout(timers.get(el));
      if (en.isIntersecting) {
        const d = n++ * 70;
        el.classList.remove("settled");
        el.style.transitionDelay = d + "ms";
        el.classList.add("in");
        timers.set(el, setTimeout(function () {
          el.style.transitionDelay = "";
          el.classList.add("settled");
        }, 900 + d));
      } else {
        el.classList.remove("in", "settled");
        el.style.transitionDelay = "";
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

  function prep(el) {
    if (el.dataset.rv) return;
    el.dataset.rv = "1";
    el.classList.add("reveal");
    io.observe(el);
  }
  function scan(root) {
    if (root.matches && root.matches(SEL)) prep(root);
    if (root.querySelectorAll) root.querySelectorAll(SEL).forEach(prep);
  }

  new MutationObserver(function (list) {
    list.forEach(function (r) {
      r.addedNodes.forEach(function (nd) { if (nd.nodeType === 1) scan(nd); });
    });
  }).observe(document.body, { childList: true, subtree: true });

  scan(document.body);
})();

/* ---------- tracking: Meta Pixel + Conversions API + Google Analytics ---------- */
(function () {
  const px = C.META_PIXEL_ID, ga = C.GA_ID;
  if (px) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', px);
  }
  if (ga) {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', ga);
  }
})();

function metaCookie(name) {
  const hit = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
  return hit ? decodeURIComponent(hit[1]) : '';
}

function sendMetaEvent(eventName, customData) {
  const eventId = (window.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : String(Date.now()) + '.' + Math.random().toString(16).slice(2);
  if (window.fbq) {
    fbq('track', eventName, customData || {}, { eventID: eventId });
  }
  if (C.META_CAPI_URL && C.SUPABASE_KEY) {
    const payload = {
      event_name: eventName,
      event_id: eventId,
      event_source_url: window.location.href,
      fbp: metaCookie('_fbp'),
      fbc: metaCookie('_fbc'),
      custom_data: customData || {}
    };
    fetch(C.META_CAPI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': C.SUPABASE_KEY },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(function () {});
  }
}

if (C.META_PIXEL_ID) sendMetaEvent('PageView', {});

function track(name, p) {
  try {
    p = p || {};
    const val = Number(p.value || 0), cur = 'BDT', items = p.items || [];
    const ids = items.map(i => String(i.id));
    const eventMap = {
      view_item: 'ViewContent',
      add_to_cart: 'AddToCart',
      begin_checkout: 'InitiateCheckout',
      purchase: 'Purchase'
    };
    const metaName = eventMap[name];
    if (metaName) {
      const custom = { value: val, currency: cur };
      if (name === 'view_item' || name === 'add_to_cart') {
        custom.content_ids = ids;
        custom.content_type = 'product';
      }
      if (name === 'begin_checkout') custom.num_items = items.reduce((n, i) => n + Number(i.qty || 1), 0);
      if (name === 'purchase') {
        custom.content_ids = ids;
        custom.content_type = 'product';
      }
      sendMetaEvent(metaName, custom);
    }
    if (window.gtag) {
      gtag('event', name, { value: val, currency: cur, items: items.map(i => ({ item_id: i.id, item_name: i.name, price: i.price, quantity: i.qty || 1 })) });
    }
  } catch (e) {}
}
