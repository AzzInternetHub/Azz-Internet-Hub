const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbwBogUFSRvMb7NQwnE-TLvrfjirNlItVzzvsyAp3u_oLz_qtFNFETGcIt-UIbVdUlX3/exec',
    DEFAULT_WHATSAPP: '233598160732',
    CACHE_KEY: 'azz_hub_v2_cache',
    CACHE_TIME_KEY: 'azz_hub_v2_cache_time',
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
    galleryItems: []
};

document.addEventListener('DOMContentLoaded', () => {
    initHeaderAndNav();
    initRevealObserver();
    initLightbox();
    initLeadForm();
    initSmsForm();
    initMarqueeDrag();
    loadDataPipeline();
    trackPageVisit();
});

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeUrl(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    return (u.startsWith('https://') || u.startsWith('http://') || u.startsWith('data:image/')) ? escapeHtml(u) : '';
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

function initHeaderAndNav() {
    const header = document.querySelector('.site-header');
    const toggle = document.getElementById('menu-toggle');
    const nav = document.getElementById('main-nav');
    window.addEventListener('scroll', () => {
        if (header) header.classList.toggle('scrolled', window.scrollY > 18);
    }, { passive: true });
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

let revealObserver = null;
function initRevealObserver() {
    if (!('IntersectionObserver' in window)) {
        document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
        return;
    }
    revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) { entry.target.classList.add('visible'); revealObserver.unobserve(entry.target); }
        });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));
}

function observeNewReveals(container) {
    if (!container) return;
    const nodes = container.querySelectorAll('.reveal');
    if (!revealObserver) { nodes.forEach(n => n.classList.add('visible')); return; }
    nodes.forEach(n => revealObserver.observe(n));
}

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

function loadDataPipeline() {
    try {
        const cached = localStorage.getItem(CONFIG.CACHE_KEY);
        const cachedAt = Number(localStorage.getItem(CONFIG.CACHE_TIME_KEY) || 0);
        if (cached && (Date.now() - cachedAt < CONFIG.CACHE_TTL_MS)) {
            renderAll(JSON.parse(cached));
            fetchFreshData(true);
            return;
        }
    } catch (_) {}
    fetchFreshData(false);
}

async function fetchFreshData(silent) {
    try {
        const res = await fetch(`${CONFIG.API_URL}?action=publicData&_t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data && typeof data === 'object') {
            localStorage.setItem(CONFIG.CACHE_KEY, JSON.stringify(data));
            localStorage.setItem(CONFIG.CACHE_TIME_KEY, String(Date.now()));
            renderAll(data);
        }
    } catch (err) {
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
        const totalStock = (Number(data.voucherStock.WASSCE) || 0) + (Number(data.voucherStock.BECE) || 0);
        const sEl = document.getElementById('hero-voucher-stock');
        if (sEl) sEl.textContent = totalStock > 0 ? `${totalStock} in stock` : 'Restocking soon';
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
    const existing = sel.value;
    sel.innerHTML = '<option value="">Select a service...</option>' +
        services.map(s => `<option value="${escapeHtml(s.Title || s.title || '')}">${escapeHtml(s.Title || s.title || '')}</option>`).join('') +
        '<option value="Other">Other / Custom Request</option>';
    if (existing) sel.value = existing;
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
    if (!items.length) { track.innerHTML = '<span class="marquee-chip"><i class="fa-solid fa-bolt"></i> Fast, reliable internet solutions — We deliver at your comfort zone</span>'; return; }
    const html = items.map(d => {
        const img = safeUrl(d.ImageURL || d.imageurl);
        return `<div class="marquee-chip">${img ? `<img src="${img}" alt="" loading="lazy">` : '<i class="fa-solid fa-circle-check" style="color:#7DB3FF"></i>'}<span>${escapeHtml(d.Institution || d.institution || '')}</span><span class="marquee-date">${escapeHtml(d.Date || d.date || 'Open')}</span></div>`;
    }).join('');
    track.innerHTML = html + html + html;
}

function renderServices() {
    const container = document.getElementById('services-container');
    if (!container || !STATE.data) return;
    const all = STATE.data.services || [];
    const list = STATE.serviceFilter === 'All' ? all : all.filter(s => String(s.Category || s.category || 'General').trim() === STATE.serviceFilter);
    if (!list.length) { container.innerHTML = '<div class="empty-state">No services in this category yet.</div>'; return; }
    container.innerHTML = list.map(s => {
        const title = s.Title || s.title || 'Service';
        const img = safeUrl(s.ImageURL || s.imageurl);
        return `<article class="service-card reveal">
            ${img ? `<img src="${img}" alt="${escapeHtml(title)}" class="service-card-media" loading="lazy">` : ''}
            <div class="service-card-top">
                <div class="service-icon-box"><i class="${escapeHtml(s.Icon || s.icon || 'fa-solid fa-bolt')}"></i></div>
                ${(s.Price || s.price) ? `<span class="price-tag">${escapeHtml(s.Price || s.price)}</span>` : ''}
            </div>
            <h3>${escapeHtml(title)}</h3>
            <p>${escapeHtml(s.Description || s.description || '')}</p>
            <div class="card-actions">
                <a href="${buildWhatsAppUrl(s.WhatsAppText || `Hello Azz Internet Hub, I am interested in ${title}.`)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm btn-block" onclick="trackWaClick('${escapeHtml(title)}')"><i class="fa-brands fa-whatsapp"></i> Chat on WhatsApp</a>
            </div>
        </article>`;
    }).join('');
    observeNewReveals(container);
}

function renderProducts() {
    const container = document.getElementById('products-container');
    if (!container || !STATE.data) return;
    const all = STATE.data.products || [];
    const list = STATE.productFilter === 'All' ? all : all.filter(p => String(p.Category || p.category || 'General').trim() === STATE.productFilter);
    if (!list.length) { container.innerHTML = '<div class="empty-state">No products available in this category yet.</div>'; return; }
    container.innerHTML = list.map(p => {
        const title = p.Title || p.title || 'Product';
        const price = p.Price || p.price || 'Contact Us';
        const img = safeUrl(p.ImageURL || p.imageurl);
        const isVoucher = String(title).toLowerCase().includes('wassce') || String(title).toLowerCase().includes('bece');
        return `<article class="product-card reveal">
            <div class="product-media">
                ${img ? `<img src="${img}" alt="${escapeHtml(title)}" loading="lazy">` : `<div class="product-media-placeholder"><i class="fa-solid ${isVoucher ? 'fa-ticket' : 'fa-bag-shopping'}"></i></div>`}
                ${p.Badge ? `<span class="product-badge">${escapeHtml(p.Badge)}</span>` : ''}
            </div>
            <div class="product-body">
                <span class="product-cat">${escapeHtml(p.Category || p.category || 'Digital')}</span>
                <h3>${escapeHtml(title)}</h3>
                <p>${escapeHtml(p.Description || p.description || '')}</p>
                <div class="product-foot">
                    <span class="product-price">${escapeHtml(price)}</span>
                    <a href="${buildWhatsAppUrl(p.WhatsAppText || `Hello Azz Internet Hub, I want to order: *${title}* (${price}).`)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm" onclick="trackWaClick('${escapeHtml(title)}')"><i class="fa-brands fa-whatsapp"></i> Order</a>
                </div>
            </div>
        </article>`;
    }).join('');
    observeNewReveals(container);
}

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
        const img = safeUrl(sch.ImageURL || sch.imageurl);
        const portal = safeUrl(sch.PortalURL || '');
        return `<article class="school-card reveal">
            <div class="school-head">
                <div class="school-crest">${img ? `<img src="${img}" alt="${escapeHtml(name)} crest" loading="lazy">` : `<div class="school-crest-fallback">${escapeHtml(shortCode)}</div>`}</div>
                <div class="school-info"><h3>${escapeHtml(name)}</h3><div class="school-cat">${escapeHtml(sch.Category || 'Tertiary')}</div></div>
            </div>
            <div class="school-meta">
                <span class="status-pill ${getStatusClass(status)}">${escapeHtml(status)}</span>
                <span><i class="fa-regular fa-calendar" style="margin-right:4px"></i>${escapeHtml(sch.Deadline || 'Check Portal')}</span>
            </div>
            <div class="card-actions">
                <a href="${buildWhatsAppUrl(sch.WhatsAppText || `Hello Azz Internet Hub, I need assistance applying to *${name}*.`)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="flex:1" onclick="trackWaClick('School: ${escapeHtml(name)}')"><i class="fa-brands fa-whatsapp"></i> Apply Now</a>
                ${portal ? `<a href="${portal}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" title="Official Portal"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
            </div>
        </article>`;
    }).join('');
    observeNewReveals(container);
}

function renderGallery() {
    const container = document.getElementById('gallery-container');
    if (!container || !STATE.data) return;
    const list = STATE.galleryFilter === 'All' ? STATE.galleryItems : STATE.galleryItems.filter(g => String(g.Category || 'Design').trim() === STATE.galleryFilter);
    if (!list.length) { container.innerHTML = '<div class="empty-state">Our latest HD designs are being uploaded. Check back soon!</div>'; return; }
    container.innerHTML = list.map((g, idx) => {
        const isObj = typeof g === 'object';
        const img = safeUrl(isObj ? (g.ImageURL || g.imageurl || '') : g);
        if (!img) return '';
        const title = isObj ? (g.Title || 'Azz Hub Design') : 'Azz Hub Design';
        return `<div class="gallery-card reveal" onclick="openLightboxByUrl(${idx})">
            <img src="${img}" alt="${escapeHtml(title)}" loading="lazy">
            <div class="gallery-overlay">
                <span class="g-cat">${escapeHtml(isObj ? (g.Category || 'Design') : 'Gallery')}</span>
                <h4>${escapeHtml(title)}</h4>
                <div class="g-meta"><span>${escapeHtml((isObj && g.PriceTag) ? g.PriceTag : 'View Full HD')}</span><span><i class="fa-solid fa-expand"></i></span></div>
            </div>
        </div>`;
    }).join('');
    STATE._filteredGallery = list;
    observeNewReveals(container);
}

function renderAnnouncements(items) {
    const container = document.getElementById('announcements-container');
    if (!container) return;
    if (!items.length) { container.innerHTML = '<div class="empty-state">No live announcements right now.</div>'; return; }
    container.innerHTML = items.map(item => {
        const img = safeUrl(item.ImageURL || item.imageurl);
        return `<article class="news-card reveal">
            ${img ? `<img src="${img}" alt="${escapeHtml(item.Title || '')}" loading="lazy">` : ''}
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
                    const img = safeUrl(it.ImageURL), link = safeUrl(it.LinkURL);
                    return `<article class="service-card reveal">
                        ${img ? `<img src="${img}" alt="${escapeHtml(it.Title || '')}" class="service-card-media" loading="lazy">` : ''}
                        ${it.Badge ? `<span class="price-tag" style="align-self:flex-start;margin-bottom:10px;">${escapeHtml(it.Badge)}</span>` : ''}
                        <h3>${escapeHtml(it.Title || '')}</h3>
                        ${it.Subtitle ? `<p style="color:var(--cobalt-600);font-weight:600;margin-bottom:6px;flex-grow:0">${escapeHtml(it.Subtitle)}</p>` : ''}
                        <p>${escapeHtml(it.Description || '')}</p>
                        ${link ? `<div class="card-actions"><a href="${link}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm btn-block">${escapeHtml(it.ButtonText || 'Learn More')}</a></div>` : ''}
                    </article>`;
                }).join('')}</div>
            </div>
        </section>`).join('');
    observeNewReveals(wrapper);
}

function initLightbox() {
    const lb = document.getElementById('lightbox');
    if (!lb) return;
    document.getElementById('lightbox-close')?.addEventListener('click', closeLightbox);
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLightbox(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });
}

window.openLightboxByUrl = function(idx) {
    const item = (STATE._filteredGallery || STATE.galleryItems || [])[idx];
    if (!item) return;
    const isObj = typeof item === 'object';
    const img = safeUrl(isObj ? (item.ImageURL || item.imageurl || '') : item);
    if (!img) return;
    const title = isObj ? (item.Title || 'Azz Hub Design') : 'Azz Hub Design';
    document.getElementById('lightbox-img').src = img;
    document.getElementById('lightbox-title').textContent = title;
    document.getElementById('lightbox-desc').textContent = (isObj && item.Description) || 'Crafted by Azz Internet Hub';
    const waBtn = document.getElementById('lightbox-wa');
    if (waBtn) waBtn.href = buildWhatsAppUrl(`Hello Azz Internet Hub, I love this design from your gallery: *${title}*. I would like something similar!`);
    document.getElementById('lightbox').classList.add('open');
    document.body.style.overflow = 'hidden';
};

function closeLightbox() {
    document.getElementById('lightbox')?.classList.remove('open');
    document.body.style.overflow = '';
}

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
        feedback.style.color = '#E2EBFF';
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
            feedback.style.color = '#6EE7B7';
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
