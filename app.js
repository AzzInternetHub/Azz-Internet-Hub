/**
 * =========================================================================
 * AZZ INTERNET HUB — MAIN WEBSITE ENGINE (app.js) v2.3
 * Multi-photo comma-separated gallery support, fullscreen product photo
 * zoom, stylish enlargeable school crest lightbox, scroll progress bar,
 * active section scroll-spy, staggered animations & instant caching.
 * =========================================================================
 */

const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbwBogUFSRvMb7NQwnE-TLvrfjirNlItVzzvsyAp3u_oLz_qtFNFETGcIt-UIbVdUlX3/exec',
    DEFAULT_WHATSAPP: '233598160732',
    CACHE_KEY: 'azz_hub_v21_cache',
    CACHE_TIME_KEY: 'azz_hub_v21_cache_time',
    CACHE_TTL_MS: 8 * 60 * 1000,
    UNIQUE_VISIT_KEY: 'azz_hub_last_visit_date'
};

const STATE = {
    data: null,
    whatsappNumber: CONFIG.DEFAULT_WHATSAPP,
    serviceFilter: 'All',
    productFilter: 'All',
    schoolFilter: 'All',
    schoolQuery: '',
    galleryFilter: 'All',
    galleryItems: [],
    lastDataRaw: ''
};

const LB = {
    images: [],
    index: 0,
    title: '',
    desc: '',
    waText: '',
    isCrest: false
};

// Safe in-memory payload registry (avoids inline quote/apostrophe bugs)
const VIEWER_STORE = new Map();
let VIEWER_SEQ = 0;
function registerViewerItem(data) {
    const id = 'v' + (++VIEWER_SEQ);
    VIEWER_STORE.set(id, data);
    return id;
}

document.addEventListener('DOMContentLoaded', () => {
    initHeaderAndScrollEffects();
    initRevealObserver();
    initLightbox();
    initLeadForm();
    initSmsForm();
    initMarqueeDrag();
    loadDataPipeline();
    trackPageVisit();
});

/* ==================== HELPERS ==================== */
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeUrl(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    return (u.startsWith('https://') || u.startsWith('http://') || u.startsWith('data:image/')) ? u : '';
}

/** Splits comma-separated image links into a clean array of validated URLs */
function parseImages(raw) {
    if (!raw) return [];
    return String(raw)
        .split(',')
        .map(s => safeUrl(s.trim()))
        .filter(Boolean);
}

function buildWhatsAppUrl(message) {
    const phone = String(STATE.whatsappNumber || CONFIG.DEFAULT_WHATSAPP).replace(/[^0-9]/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

window.trackWaClick = function(itemLabel) {
    try {
        fetch(CONFIG.API_URL, {
            method: 'POST', mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'trackWhatsApp', item: String(itemLabel || 'General') })
        }).catch(() => {});
    } catch (_) {}
};

/* ==================== HEADER, PROGRESS BAR & SCROLL-SPY ==================== */
function initHeaderAndScrollEffects() {
    const header = document.querySelector('.site-header');
    const bar = document.getElementById('scroll-progress');
    const toggle = document.getElementById('menu-toggle');
    const nav = document.getElementById('main-nav');

    const onScroll = () => {
        const y = window.scrollY;
        if (header) header.classList.toggle('scrolled', y > 18);
        if (bar) {
            const docH = document.documentElement.scrollHeight - window.innerHeight;
            bar.style.width = docH > 0 ? `${Math.min(100, (y / docH) * 100)}%` : '0%';
        }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Active section highlight in nav
    const sections = document.querySelectorAll('section[id]');
    if ('IntersectionObserver' in window && sections.length) {
        const spy = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const id = entry.target.getAttribute('id');
                    document.querySelectorAll('.nav-link').forEach(a => {
                        a.classList.toggle('active', a.getAttribute('href') === '#' + id);
                    });
                }
            });
        }, { rootMargin: '-40% 0px -50% 0px' });
        sections.forEach(s => spy.observe(s));
    }

    if (toggle && nav) {
        toggle.addEventListener('click', () => {
            const isOpen = nav.classList.toggle('open');
            toggle.setAttribute('aria-expanded', String(isOpen));
            toggle.innerHTML = isOpen ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
        });
        nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
            nav.classList.remove('open');
            toggle.setAttribute('aria-expanded', 'false');
            toggle.innerHTML = '<i class="fa-solid fa-bars"></i>';
        }));
    }
}

/* ==================== STAGGERED SCROLL REVEAL ==================== */
let revealObserver = null;
function initRevealObserver() {
    if (!('IntersectionObserver' in window)) {
        document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
        return;
    }
    revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                const delay = Number(entry.target.dataset.delay || 0);
                setTimeout(() => entry.target.classList.add('visible'), delay);
                revealObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));
}

function observeNewReveals(container) {
    if (!container) return;
    const vh = window.innerHeight || 800;
    container.querySelectorAll('.reveal').forEach((n, idx) => {
        const rect = n.getBoundingClientRect();
        // Immediately show items already inside or near the viewport (zero flash/wait)
        if (!revealObserver || (rect.top < vh + 120 && rect.bottom > -80)) {
            n.classList.add('visible');
            return;
        }
        n.dataset.delay = String((idx % 6) * 45);
        revealObserver.observe(n);
    });
}

/* ==================== VISITOR TRACKING ==================== */
function trackPageVisit() {
    try {
        const today = new Date().toISOString().slice(0, 10);
        const isUnique = localStorage.getItem(CONFIG.UNIQUE_VISIT_KEY) !== today;
        if (isUnique) localStorage.setItem(CONFIG.UNIQUE_VISIT_KEY, today);
        if (sessionStorage.getItem('azz_hub_session_counted')) return;
        sessionStorage.setItem('azz_hub_session_counted', '1');
        fetch(CONFIG.API_URL, {
            method: 'POST', mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'trackVisit', page: 'home', isUnique })
        }).catch(() => {});
    } catch (_) {}
}

/* ==================== INSTANT STALE-WHILE-REVALIDATE PIPELINE ==================== */
function loadDataPipeline() {
    let hasCached = false;
    try {
        const cached = localStorage.getItem(CONFIG.CACHE_KEY);
        if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed && typeof parsed === 'object') {
                STATE.lastDataRaw = cached;
                renderAll(parsed);
                hasCached = true;
            }
        }
    } catch (_) {}

    // Always sync silently in the background so Admin updates appear automatically
    // without ever forcing returning visitors to wait behind loading skeletons.
    fetchFreshData(hasCached);
}

async function fetchFreshData(silent) {
    try {
        const res = await fetch(`${CONFIG.API_URL}?action=publicData&_t=${Date.now()}`, {
            cache: 'no-store'
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data && typeof data === 'object') {
            const raw = JSON.stringify(data);
            try {
                localStorage.setItem(CONFIG.CACHE_KEY, raw);
                localStorage.setItem(CONFIG.CACHE_TIME_KEY, String(Date.now()));
            } catch (_) {}

            // Only re-render if the live data actually changed (prevents flicker)
            if (raw !== STATE.lastDataRaw) {
                STATE.lastDataRaw = raw;
                renderAll(data);
            }
        }
    } catch (_) {
        if (!silent) renderFallbackState();
    }
}

function renderAll(data) {
    STATE.data = data;
    if (data.settings && data.settings.whatsapp_number) {
        STATE.whatsappNumber = String(data.settings.whatsapp_number).replace(/[^0-9]/g, '') || CONFIG.DEFAULT_WHATSAPP;
    }
    if (data.visitorStats && Number(data.visitorStats.total) > 0) {
        const vEl = document.getElementById('stat-visitors');
        if (vEl) vEl.textContent = Number(data.visitorStats.total).toLocaleString() + '+';
    }
    if (data.voucherStock) {
        const total = (Number(data.voucherStock.WASSCE) || 0) + (Number(data.voucherStock.BECE) || 0);
        const sEl = document.getElementById('hero-voucher-stock');
        if (sEl) sEl.textContent = total > 0 ? `${total} in stock` : 'Restocking soon';
    }
    populateServiceSelect(data.services || []);
    renderDeadlines(data.deadlines || []);
    buildFilterBar('service-filters', data.services || [], 'Category', 'serviceFilter', renderServices);
    renderServices();
    buildFilterBar('product-filters', data.products || [], 'Category', 'productFilter', renderProducts);
    renderProducts();
    buildFilterBar('school-filters', data.schools || [], 'Category', 'schoolFilter', renderSchools);
    initSchoolSearch();
    renderSchools();
    STATE.galleryItems = data.gallery || [];
    buildFilterBar('gallery-filters', STATE.galleryItems, 'Category', 'galleryFilter', renderGallery);
    renderGallery();
    renderAnnouncements(data.announcements || []);
    renderCustomSections(data.customItems || []);
}

function populateServiceSelect(services) {
    const sel = document.getElementById('service-type');
    if (!sel || !services.length) return;
    const prev = sel.value;
    sel.innerHTML = '<option value="">Select a service...</option>' +
        services.map(s => `<option value="${escapeHtml(s.Title || s.title || '')}">${escapeHtml(s.Title || s.title || '')}</option>`).join('') +
        '<option value="Other">Other / Custom Request</option>';
    if (prev) sel.value = prev;
}

function buildFilterBar(containerId, items, key, stateKey, onChange) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const cats = Array.from(new Set(items.map(i => String(i[key] || i[key.toLowerCase()] || 'General').trim()).filter(Boolean)));
    if (cats.length <= 1) { el.innerHTML = ''; return; }
    el.innerHTML = ['All', ...cats].map(cat => `<button type="button" class="filter-pill ${STATE[stateKey] === cat ? 'active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`).join('');
    el.querySelectorAll('.filter-pill').forEach(btn => btn.addEventListener('click', () => {
        STATE[stateKey] = btn.dataset.cat;
        el.querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        onChange();
    }));
}

function renderDeadlines(items) {
    const track = document.getElementById('deadlines-ticker');
    if (!track) return;
    if (!items.length) {
        track.innerHTML = '<span class="marquee-chip"><i class="fa-solid fa-bolt"></i> Fast, reliable internet solutions — We deliver at your comfort zone</span>';
        return;
    }
    const html = items.map(d => {
        const imgs = parseImages(d.ImageURL || d.imageurl);
        const media = imgs.length ? `<img src="${escapeHtml(imgs[0])}" alt="" loading="lazy" decoding="async">` : '<i class="fa-solid fa-circle-check" style="color:#FFCA28"></i>';
        return `<div class="marquee-chip">${media}<span>${escapeHtml(d.Institution || d.institution || '')}</span><span class="marquee-date">${escapeHtml(d.Date || d.date || 'Open')}</span></div>`;
    }).join('');
    track.innerHTML = html + html + html;
}

/* ==================== SERVICES ==================== */
function renderServices() {
    const container = document.getElementById('services-container');
    if (!container || !STATE.data) return;
    const all = STATE.data.services || [];
    const list = STATE.serviceFilter === 'All' ? all : all.filter(s => String(s.Category || s.category || 'General').trim() === STATE.serviceFilter);
    if (!list.length) { container.innerHTML = '<div class="empty-state">No services in this category yet.</div>'; return; }
    container.innerHTML = list.map((s, idx) => {
        const title = s.Title || s.title || 'Service';
        const imgs = parseImages(s.ImageURL || s.imageurl);
        const waMsg = s.WhatsAppText || `Hello Azz Internet Hub, I am interested in ${title}.`;
        const viewerId = imgs.length ? registerViewerItem({ images: imgs, title, desc: s.Description || '', waText: waMsg, isCrest: false }) : '';
        const mediaHtml = imgs.length
            ? `<div class="service-card-media-wrap" role="button" tabindex="0" data-viewer-id="${viewerId}">
                 <img src="${escapeHtml(imgs[0])}" alt="${escapeHtml(title)}" class="service-card-media" loading="lazy" decoding="async">
                 ${imgs.length > 1 ? `<span class="photo-count-badge"><i class="fa-solid fa-images"></i> ${imgs.length}</span>` : ''}
               </div>`
            : '';
        return `<article class="service-card reveal">
            ${mediaHtml}
            <div class="service-card-top">
                <div class="service-icon-box"><i class="${escapeHtml(s.Icon || s.icon || 'fa-solid fa-bolt')}"></i></div>
                ${(s.Price || s.price) ? `<span class="price-tag">${escapeHtml(s.Price || s.price)}</span>` : ''}
            </div>
            <h3>${escapeHtml(title)}</h3>
            <p>${escapeHtml(s.Description || s.description || '')}</p>
            <div class="card-actions">
                <a href="${buildWhatsAppUrl(waMsg)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm btn-block" onclick="trackWaClick('${escapeHtml(title)}')"><i class="fa-brands fa-whatsapp"></i> Chat on WhatsApp</a>
            </div>
        </article>`;
    }).join('');
    observeNewReveals(container);
}

/* ==================== PRODUCTS (FULLSCREEN PHOTO VIEW) ==================== */
function renderProducts() {
    const container = document.getElementById('products-container');
    if (!container || !STATE.data) return;
    const all = STATE.data.products || [];
    const list = STATE.productFilter === 'All' ? all : all.filter(p => String(p.Category || p.category || 'General').trim() === STATE.productFilter);
    if (!list.length) { container.innerHTML = '<div class="empty-state">No products available in this category yet.</div>'; return; }
    container.innerHTML = list.map(p => {
        const title = p.Title || p.title || 'Product';
        const price = p.Price || p.price || 'Contact Us';
        const imgs = parseImages(p.ImageURL || p.imageurl);
        const waMsg = p.WhatsAppText || `Hello Azz Internet Hub, I want to order: *${title}* (${price}).`;
        const viewerId = imgs.length ? registerViewerItem({ images: imgs, title: `${title} — ${price}`, desc: p.Description || '', waText: waMsg, isCrest: false }) : '';
        const isVoucher = String(title).toLowerCase().includes('wassce') || String(title).toLowerCase().includes('bece');
        return `<article class="product-card reveal reveal-zoom">
            <div class="product-media" ${imgs.length ? `role="button" tabindex="0" data-viewer-id="${viewerId}"` : ''}>
                ${imgs.length
                    ? `<img src="${escapeHtml(imgs[0])}" alt="${escapeHtml(title)}" loading="lazy" decoding="async">
                       <span class="media-expand-hint" title="View Fullscreen"><i class="fa-solid fa-expand"></i></span>
                       ${imgs.length > 1 ? `<span class="photo-count-badge" style="top:12px;right:12px;"><i class="fa-solid fa-images"></i> ${imgs.length}</span>` : ''}`
                    : `<div class="product-media-placeholder"><i class="fa-solid ${isVoucher ? 'fa-ticket' : 'fa-bag-shopping'}"></i></div>`}
                ${p.Badge ? `<span class="product-badge">${escapeHtml(p.Badge)}</span>` : ''}
            </div>
            <div class="product-body">
                <span class="product-cat">${escapeHtml(p.Category || p.category || 'Digital')}</span>
                <h3>${escapeHtml(title)}</h3>
                <p>${escapeHtml(p.Description || p.description || '')}</p>
                <div class="product-foot">
                    <span class="product-price">${escapeHtml(price)}</span>
                    <a href="${buildWhatsAppUrl(waMsg)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm" onclick="trackWaClick('${escapeHtml(title)}')"><i class="fa-brands fa-whatsapp"></i> Order</a>
                </div>
            </div>
        </article>`;
    }).join('');
    observeNewReveals(container);
}

/* ==================== SCHOOLS (STYLISH ENLARGEABLE LOGOS) ==================== */
function initSchoolSearch() {
    const input = document.getElementById('school-search');
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';
    input.addEventListener('input', (e) => { STATE.schoolQuery = e.target.value.trim().toLowerCase(); renderSchools(); });
}

function getStatusClass(status) {
    const s = String(status || '').toLowerCase();
    if (s.includes('open') || s.includes('active')) return 'status-open';
    if (s.includes('soon') || s.includes('closing')) return 'status-soon';
    if (s.includes('closed') || s.includes('ended')) return 'status-closed';
    return 'status-upcoming';
}

function renderSchools() {
    const container = document.getElementById('schools-container');
    if (!container || !STATE.data) return;
    const list = (STATE.data.schools || []).filter(sch => {
        const matchCat = STATE.schoolFilter === 'All' || String(sch.Category || 'General').trim() === STATE.schoolFilter;
        const hay = `${sch.Name || sch.name || ''} ${sch.ShortCode || ''} ${sch.Category || ''}`.toLowerCase();
        return matchCat && (!STATE.schoolQuery || hay.includes(STATE.schoolQuery));
    });
    if (!list.length) { container.innerHTML = '<div class="empty-state">No matching schools found.</div>'; return; }
    container.innerHTML = list.map(sch => {
        const name = sch.Name || sch.name || 'Institution';
        const shortCode = sch.ShortCode || name.split(' ').map(w => w[0]).join('').slice(0, 4).toUpperCase();
        const status = sch.Status || sch.status || 'Upcoming';
        const imgs = parseImages(sch.ImageURL || sch.imageurl);
        const portal = safeUrl(sch.PortalURL || '');
        const waMsg = sch.WhatsAppText || `Hello Azz Internet Hub, I need assistance applying to *${name}*.`;
        const viewerId = imgs.length ? registerViewerItem({
            images: imgs,
            title: name,
            desc: `${sch.Category || 'Tertiary'} • Status: ${status} • Deadline: ${sch.Deadline || 'Check Portal'}`,
            waText: waMsg,
            isCrest: true
        }) : '';
        return `<article class="school-card reveal">
            <div class="school-head">
                <div class="school-crest" ${imgs.length ? `role="button" tabindex="0" data-viewer-id="${viewerId}" title="Click to enlarge logo"` : ''}>
                    ${imgs.length ? `<img src="${escapeHtml(imgs[0])}" alt="${escapeHtml(name)} crest" loading="lazy" decoding="async">` : `<div class="school-crest-fallback">${escapeHtml(shortCode)}</div>`}
                </div>
                <div class="school-info">
                    <h3>${escapeHtml(name)}</h3>
                    <div class="school-cat">${escapeHtml(sch.Category || 'Tertiary')}</div>
                </div>
            </div>
            <div class="school-meta">
                <span class="status-pill ${getStatusClass(status)}">${escapeHtml(status)}</span>
                <span><i class="fa-regular fa-calendar" style="margin-right:4px"></i>${escapeHtml(sch.Deadline || 'Check Portal')}</span>
            </div>
            <div class="card-actions">
                <a href="${buildWhatsAppUrl(waMsg)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="flex:1" onclick="trackWaClick('School: ${escapeHtml(name)}')"><i class="fa-brands fa-whatsapp"></i> Apply Now</a>
                ${portal ? `<a href="${escapeHtml(portal)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" title="Official Portal"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
            </div>
        </article>`;
    }).join('');
    observeNewReveals(container);
}

/* ==================== GALLERY (MULTI-PHOTO COMMA SUPPORT) ==================== */
function renderGallery() {
    const container = document.getElementById('gallery-container');
    if (!container || !STATE.data) return;
    const list = STATE.galleryFilter === 'All' ? STATE.galleryItems : STATE.galleryItems.filter(g => String(g.Category || 'Design').trim() === STATE.galleryFilter);
    if (!list.length) { container.innerHTML = '<div class="empty-state">Our latest HD designs are being uploaded. Check back soon!</div>'; return; }

    container.innerHTML = list.map(g => {
        const isObj = typeof g === 'object';
        const imgs = parseImages(isObj ? (g.ImageURL || g.imageurl || '') : g);
        if (!imgs.length) return '';
        const title = isObj ? (g.Title || 'Azz Hub Design') : 'Azz Hub Design';
        const desc = isObj ? (g.Description || 'Crafted by Azz Internet Hub') : 'Crafted by Azz Internet Hub';
        const viewerId = registerViewerItem({
            images: imgs,
            title,
            desc,
            waText: `Hello Azz Internet Hub, I love this design from your gallery: *${title}*. I would like something similar!`,
            isCrest: false
        });
        return `<div class="gallery-card reveal reveal-zoom" role="button" tabindex="0" data-viewer-id="${viewerId}">
            <img src="${escapeHtml(imgs[0])}" alt="${escapeHtml(title)}" loading="lazy" decoding="async">
            ${imgs.length > 1 ? `<span class="photo-count-badge" style="top:12px;right:12px;z-index:2;"><i class="fa-solid fa-images"></i> ${imgs.length}</span>` : ''}
            <div class="gallery-overlay">
                <span class="g-cat">${escapeHtml(isObj ? (g.Category || 'Design') : 'Gallery')}</span>
                <h4>${escapeHtml(title)}</h4>
                <div class="g-meta"><span>${escapeHtml((isObj && g.PriceTag) ? g.PriceTag : 'View Full HD')}</span><span><i class="fa-solid fa-expand"></i></span></div>
            </div>
        </div>`;
    }).join('');
    observeNewReveals(container);
}

/* ==================== ANNOUNCEMENTS & CUSTOM SECTIONS ==================== */
function renderAnnouncements(items) {
    const container = document.getElementById('announcements-container');
    if (!container) return;
    if (!items.length) { container.innerHTML = '<div class="empty-state">No live announcements right now.</div>'; return; }
    container.innerHTML = items.map(item => {
        const imgs = parseImages(item.ImageURL || item.imageurl);
        const viewerId = imgs.length ? registerViewerItem({ images: imgs, title: item.Title || 'Update', desc: item.Content || '', waText: `Hello Azz Internet Hub, I have a question about: ${item.Title || ''}`, isCrest: false }) : '';
        return `<article class="news-card reveal">
            ${imgs.length ? `<img src="${escapeHtml(imgs[0])}" alt="${escapeHtml(item.Title || '')}" loading="lazy" decoding="async" role="button" tabindex="0" data-viewer-id="${viewerId}">` : ''}
            <div class="news-meta"><span class="status-pill status-upcoming">${escapeHtml(item.Category || 'Update')}</span><span>${escapeHtml(item.Date || '')}</span></div>
            <h3>${escapeHtml(item.Title || item.title || '')}</h3>
            <p>${escapeHtml(item.Content || item.content || '')}</p>
        </article>`;
    }).join('');
    observeNewReveals(container);
}

function renderCustomSections(items) {
    const wrapper = document.getElementById('custom-sections-mount');
    if (!wrapper) return;
    if (!items.length) { wrapper.innerHTML = ''; return; }
    const groups = {};
    items.forEach(item => {
        const name = String(item.SectionName || 'More Updates').trim();
        if (!groups[name]) groups[name] = [];
        groups[name].push(item);
    });
    wrapper.innerHTML = Object.keys(groups).map((secName, sIdx) => `
        <section class="section ${sIdx % 2 === 0 ? 'section-alt' : ''}">
            <div class="container">
                <div class="section-head reveal"><span class="eyebrow"><i class="fa-solid fa-layer-group"></i> Featured</span><h2>${escapeHtml(secName)}</h2></div>
                <div class="services-grid">${groups[secName].map(it => {
                    const imgs = parseImages(it.ImageURL);
                    const link = safeUrl(it.LinkURL);
                    const viewerId = imgs.length ? registerViewerItem({ images: imgs, title: it.Title || secName, desc: it.Description || '', waText: `Hello Azz Internet Hub, I want to ask about ${it.Title || secName}.`, isCrest: false }) : '';
                    return `<article class="service-card reveal">
                        ${imgs.length ? `<div class="service-card-media-wrap" role="button" tabindex="0" data-viewer-id="${viewerId}"><img src="${escapeHtml(imgs[0])}" alt="${escapeHtml(it.Title || '')}" class="service-card-media" loading="lazy" decoding="async">${imgs.length > 1 ? `<span class="photo-count-badge"><i class="fa-solid fa-images"></i> ${imgs.length}</span>` : ''}</div>` : ''}
                        ${it.Badge ? `<span class="price-tag" style="align-self:flex-start;margin-bottom:10px;">${escapeHtml(it.Badge)}</span>` : ''}
                        <h3>${escapeHtml(it.Title || '')}</h3>
                        ${it.Subtitle ? `<p style="color:var(--cobalt-600);font-weight:700;margin-bottom:6px;flex-grow:0">${escapeHtml(it.Subtitle)}</p>` : ''}
                        <p>${escapeHtml(it.Description || '')}</p>
                        ${link ? `<div class="card-actions"><a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm btn-block">${escapeHtml(it.ButtonText || 'Learn More')}</a></div>` : ''}
                    </article>`;
                }).join('')}</div>
            </div>
        </section>`).join('');
    observeNewReveals(wrapper);
}

/* ==================== FULLSCREEN PHOTO VIEWER (KPEMBEMAJHS STYLE) ==================== */
function ensureViewerModal() {
    let modal = document.getElementById('azz-photo-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'azz-photo-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Full image preview');
    modal.style.cssText = [
        'display:none',
        'position:fixed',
        'inset:0',
        'width:100vw',
        'height:100dvh',
        'z-index:999999',
        'background:rgba(0,0,0,0.88)',
        'backdrop-filter:blur(4px)',
        '-webkit-backdrop-filter:blur(4px)',
        'align-items:center',
        'justify-content:center',
        'flex-direction:column',
        'gap:14px',
        'padding:20px',
        'box-sizing:border-box',
        'opacity:0',
        'transition:opacity 0.22s ease',
        'cursor:pointer',
        '-webkit-tap-highlight-color:transparent'
    ].join(';');

    modal.innerHTML = `
        <div id="azz-pm-stage" style="position:relative;display:flex;align-items:center;justify-content:center;max-width:94vw;max-height:80dvh;">
            <button type="button" id="azz-pm-prev" aria-label="Previous photo" style="display:none;position:fixed;left:12px;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;border:none;background:rgba(255,255,255,0.2);color:#fff;font-size:18px;cursor:pointer;z-index:1000001;align-items:center;justify-content:center;">&#10094;</button>
            <img id="azz-pm-img" src="" alt="Full preview" style="display:block;max-width:92vw;max-height:78dvh;width:auto;height:auto;object-fit:contain;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,0.55);transform:scale(0.92);transition:transform 0.24s cubic-bezier(0.16,1,0.3,1);user-select:none;-webkit-user-select:none;">
            <button type="button" id="azz-pm-next" aria-label="Next photo" style="display:none;position:fixed;right:12px;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;border:none;background:rgba(255,255,255,0.2);color:#fff;font-size:18px;cursor:pointer;z-index:1000001;align-items:center;justify-content:center;">&#10095;</button>
        </div>
        <div id="azz-pm-hint" style="color:rgba(255,255,255,0.92);font-family:'Plus Jakarta Sans',Arial,sans-serif;font-size:15px;font-weight:500;letter-spacing:0.01em;text-align:center;user-select:none;-webkit-user-select:none;">Tap anywhere to close</div>
    `;

    document.body.appendChild(modal);

    // Clicking/tapping ANYWHERE on the image or dark background closes it
    modal.addEventListener('click', (e) => {
        if (e.target.closest('#azz-pm-prev, #azz-pm-next')) return;
        closeLightbox();
    });

    document.getElementById('azz-pm-prev').addEventListener('click', (e) => {
        e.stopPropagation();
        stepLightbox(-1);
    });
    document.getElementById('azz-pm-next').addEventListener('click', (e) => {
        e.stopPropagation();
        stepLightbox(1);
    });

    return modal;
}

function initLightbox() {
    ensureViewerModal();

    // Hide legacy #lightbox if present in older HTML so nothing conflicts
    const legacy = document.getElementById('lightbox');
    if (legacy) legacy.style.display = 'none';

    // Delegated click handler for ALL images/logos across every section
    document.addEventListener('click', (e) => {
        const trigger = e.target.closest('[data-viewer-id]');
        if (!trigger) return;
        e.preventDefault();
        e.stopPropagation();
        const data = VIEWER_STORE.get(trigger.dataset.viewerId);
        if (data) openViewerData(data);
    });

    // Keyboard accessibility
    document.addEventListener('keydown', (e) => {
        const modal = document.getElementById('azz-photo-modal');
        const isOpen = modal && modal.dataset.open === '1';
        if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches('[data-viewer-id]')) {
            e.preventDefault();
            const data = VIEWER_STORE.get(e.target.dataset.viewerId);
            if (data) openViewerData(data);
            return;
        }
        if (!isOpen) return;
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowRight') stepLightbox(1);
        if (e.key === 'ArrowLeft') stepLightbox(-1);
    });
}

function openViewerData(data) {
    if (!data || !data.images || !data.images.length) return;
    LB.images = data.images;
    LB.index = 0;
    LB.title = data.title || 'Preview';
    LB.desc = data.desc || 'Azz Internet Hub';
    LB.waText = data.waText || 'Hello Azz Internet Hub, I need more details.';
    LB.isCrest = !!data.isCrest;

    const modal = ensureViewerModal();
    renderLightboxFrame();

    modal.dataset.open = '1';
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => {
        modal.style.opacity = '1';
        const imgEl = document.getElementById('azz-pm-img');
        if (imgEl) imgEl.style.transform = 'scale(1)';
    });
}

window.openViewer = function(encoded) {
    let data;
    try { data = JSON.parse(decodeURIComponent(encoded)); } catch (_) { return; }
    openViewerData(data);
};

function stepLightbox(delta) {
    if (LB.images.length <= 1) return;
    LB.index = (LB.index + delta + LB.images.length) % LB.images.length;
    renderLightboxFrame();
}

function renderLightboxFrame() {
    const imgEl = document.getElementById('azz-pm-img');
    const prev = document.getElementById('azz-pm-prev');
    const next = document.getElementById('azz-pm-next');
    const hint = document.getElementById('azz-pm-hint');
    if (!imgEl) return;

    imgEl.src = LB.images[LB.index];
    imgEl.alt = LB.title || 'Preview';

    if (LB.isCrest) {
        imgEl.style.background = '#FFFFFF';
        imgEl.style.padding = '22px';
        imgEl.style.maxHeight = '60dvh';
        imgEl.style.maxWidth = '82vw';
    } else {
        imgEl.style.background = 'transparent';
        imgEl.style.padding = '0';
        imgEl.style.maxHeight = '78dvh';
        imgEl.style.maxWidth = '92vw';
    }

    const multi = LB.images.length > 1;
    if (prev) prev.style.display = multi ? 'flex' : 'none';
    if (next) next.style.display = multi ? 'flex' : 'none';
    if (hint) {
        hint.textContent = multi
            ? `${LB.index + 1} / ${LB.images.length} — Tap anywhere to close`
            : 'Tap anywhere to close';
    }
}

function closeLightbox() {
    const modal = document.getElementById('azz-photo-modal');
    if (!modal) return;
    modal.dataset.open = '0';
    modal.style.opacity = '0';
    const imgEl = document.getElementById('azz-pm-img');
    if (imgEl) imgEl.style.transform = 'scale(0.92)';
    document.body.style.overflow = '';
    setTimeout(() => {
        if (modal.dataset.open !== '1') {
            modal.style.display = 'none';
        }
    }, 220);
}

/* ==================== FORMS & MARQUEE ==================== */
function initLeadForm() {
    const form = document.getElementById('lead-form');
    const feedback = document.getElementById('form-feedback');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('submit-btn');
        btn.disabled = true;
        feedback.className = 'form-feedback';
        feedback.textContent = 'Sending your request...';
        try {
            await fetch(CONFIG.API_URL, {
                method: 'POST', mode: 'no-cors',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    action: 'submitLead',
                    name: document.getElementById('customer-name').value.trim(),
                    phone: document.getElementById('customer-phone').value.trim(),
                    service: document.getElementById('service-type').value,
                    message: document.getElementById('customer-message').value.trim(),
                    source: 'Main Website'
                })
            });
            feedback.className = 'form-feedback success';
            feedback.textContent = 'Request received! Our team will reach out shortly.';
            form.reset();
        } catch (_) {
            feedback.className = 'form-feedback error';
            feedback.textContent = 'Could not send right now. Please tap WhatsApp below.';
        } finally {
            btn.disabled = false;
        }
    });
}

function initSmsForm() {
    const form = document.getElementById('sms-form');
    const feedback = document.getElementById('sms-feedback');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('sms-submit-btn');
        btn.disabled = true;
        feedback.style.color = '#FFFFFF';
        feedback.textContent = 'Subscribing you to SMS alerts...';
        try {
            await fetch(CONFIG.API_URL, {
                method: 'POST', mode: 'no-cors',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    action: 'subscribeSMS',
                    name: document.getElementById('sms-name').value.trim() || 'Subscriber',
                    phone: document.getElementById('sms-phone').value.trim(),
                    interest: document.getElementById('sms-interest').value
                })
            });
            feedback.style.color = '#FFCA28';
            feedback.textContent = 'Subscribed! Watch your SMS inbox for updates.';
            form.reset();
        } catch (_) {
            feedback.style.color = '#FCA5A5';
            feedback.textContent = 'Subscription failed. Please try again.';
        } finally {
            btn.disabled = false;
        }
    });
}

function initMarqueeDrag() {
    const vp = document.querySelector('.marquee-viewport');
    const track = document.getElementById('deadlines-ticker');
    if (!vp || !track) return;
    let isDown = false, startX = 0, currentX = 0;
    const getX = () => new DOMMatrix(getComputedStyle(track).transform).m41;
    const start = (x) => { isDown = true; vp.classList.add('is-dragging'); startX = x; currentX = getX(); track.style.animation = 'none'; track.style.transform = `translate3d(${currentX}px, 0, 0)`; };
    const move = (x) => { if (isDown) track.style.transform = `translate3d(${currentX + (x - startX) * 1.2}px, 0, 0)`; };
    const end = () => { if (!isDown) return; isDown = false; vp.classList.remove('is-dragging'); track.style.transform = ''; track.style.animation = ''; };
    vp.addEventListener('mousedown', (e) => start(e.pageX));
    window.addEventListener('mousemove', (e) => move(e.pageX));
    window.addEventListener('mouseup', end);
    vp.addEventListener('touchstart', (e) => start(e.touches[0].pageX), { passive: true });
    vp.addEventListener('touchmove', (e) => move(e.touches[0].pageX), { passive: true });
    vp.addEventListener('touchend', end);
}

function renderFallbackState() {
    ['services-container','products-container','schools-container','gallery-container','announcements-container'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '<div class="empty-state">Unable to sync live data right now. Please refresh or chat with us on WhatsApp.</div>';
    });
}
