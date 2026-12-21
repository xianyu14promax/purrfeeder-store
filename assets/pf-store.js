/* PurrFeeder 站点公共状态：购物车、订单、订阅、Cookie 同意、埋点 */
(function () {
  'use strict';
  var CART_KEY = 'pf_cart';
  var ORDERS_KEY = 'pf_orders';
  var USER_KEY = 'pf_user';
  var SUB_KEY = 'pf_subscribed';
  var COOKIE_KEY = 'pf_cookie_consent';

  window.dataLayer = window.dataLayer || [];

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }
  function track(event, params) {
    var payload = { event: event, ts: Date.now() };
    if (params) for (var k in params) payload[k] = params[k];
    window.dataLayer.push(payload);
  }
  function money(n) {
    return '$' + (Number(n) || 0).toFixed(2);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m];
    });
  }

  /* ---------------- Toast ---------------- */
  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () { el.classList.remove('show'); }, 2000);
  }

  /* ---------------- 购物车 ---------------- */
  function lineKey(id, variant) { return String(id) + '|' + String(variant || ''); }
  function getCart() {
    var c = read(CART_KEY, []);
    return Array.isArray(c) ? c.filter(function (x) { return x && x.id && x.qty > 0; }) : [];
  }
  function cartCount() {
    return getCart().reduce(function (a, b) { return a + (Number(b.qty) || 0); }, 0);
  }
  function cartSubtotal() {
    return getCart().reduce(function (a, b) { return a + (Number(b.price) || 0) * (Number(b.qty) || 0); }, 0);
  }
  function syncBadges() {
    var n = cartCount();
    document.querySelectorAll('#cartCount, #cartBadge, [data-cart-count]').forEach(function (el) {
      el.textContent = n;
      el.style.display = n > 0 ? 'block' : 'none';
    });
  }
  function saveCart(cart) {
    write(CART_KEY, cart);
    syncBadges();
    try { document.dispatchEvent(new CustomEvent('pf:cart-change', { detail: { count: cartCount() } })); } catch (e) {}
  }
  function addToCart(item, opts) {
    if (!item || !item.id) return cartCount();
    opts = opts || {};
    var cart = getCart();
    var key = lineKey(item.id, item.variant);
    var found = cart.find(function (x) { return lineKey(x.id, x.variant) === key; });
    var qty = Math.max(1, parseInt(item.qty || 1, 10) || 1);
    if (found) found.qty = Math.min(99, found.qty + qty);
    else {
      cart.push({
        id: item.id,
        name: item.name || '商品',
        variant: item.variant || '',
        price: Number(item.price) || 0,
        img: item.img || 'assets/product_1.png',
        qty: qty
      });
    }
    saveCart(cart);
    if (!opts.silent) track('add_to_cart', { item_id: item.id, item_name: item.name, price: Number(item.price) || 0, quantity: qty });
    return cartCount();
  }
  function setQty(key, qty) {
    var cart = getCart();
    var item = cart.find(function (x) { return lineKey(x.id, x.variant) === key; });
    if (!item) return;
    qty = parseInt(qty, 10);
    if (isNaN(qty) || qty < 1) qty = 1;
    item.qty = Math.min(99, qty);
    saveCart(cart);
  }
  function removeLine(key) {
    saveCart(getCart().filter(function (x) { return lineKey(x.id, x.variant) !== key; }));
  }
  function clearCart() { saveCart([]); }

  /* ---------------- 订单 ---------------- */
  function getOrders() {
    var o = read(ORDERS_KEY, []);
    return Array.isArray(o) ? o : [];
  }
  function makeOrderNo() {
    var d = new Date();
    var pad = function (n, l) { return String(n).padStart(l || 2, '0'); };
    var seq = String((getOrders().length + 1) % 1000).padStart(3, '0');
    return 'PF' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + seq;
  }
  function addOrder(order) {
    var orders = getOrders();
    orders.unshift(order);
    write(ORDERS_KEY, orders);
    return order;
  }

  /* ---------------- 用户 / 订阅 ---------------- */
  function getUser() { return read(USER_KEY, null); }
  function setUser(user) { write(USER_KEY, user); }
  function logout() { remove(USER_KEY); }
  function isSubscribed() { return read(SUB_KEY, null); }
  function subscribe(email) {
    var data = { email: email, ts: Date.now() };
    write(SUB_KEY, data);
    track('newsletter_submit', { email: email });
    return data;
  }
  function unsubscribe() { remove(SUB_KEY); }

  /* ---------------- 搜索 ---------------- */
  function search(keyword) {
    var kw = String(keyword || '').trim();
    if (!kw) return;
    track('search', { search_term: kw });
    location.href = 'products.html?q=' + encodeURIComponent(kw);
  }

  /* ---------------- Cookie 同意 ---------------- */
  function applyCookieChoice(choice) {
    write(COOKIE_KEY, { choice: choice, ts: Date.now() });
    track('cookie_consent', { choice: choice });
    var banner = document.getElementById('pfCookieBanner');
    if (banner) {
      banner.classList.remove('show');
      setTimeout(function () { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 220);
    }
  }
  function openCookieConsent(force) {
    if (!force) {
      var saved = read(COOKIE_KEY, null);
      if (saved && saved.choice) return;
    } else {
      remove(COOKIE_KEY);
    }
    var old = document.getElementById('pfCookieBanner');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var banner = document.createElement('div');
    banner.id = 'pfCookieBanner';
    banner.className = 'pf-cookie-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Cookie 偏好');
    banner.innerHTML =
      '<div class="pf-cookie-text"><strong>我们重视你的隐私</strong>' +
      '<p>我们使用 Cookie 来记住购物车、记住你的隐私偏好并分析页面使用情况。你可以接受全部，或仅保留必需 Cookie。</p></div>' +
      '<div class="pf-cookie-actions">' +
      '<a href="policy.html#cookies">Cookie 政策</a>' +
      '<button type="button" class="pf-cookie-btn ghost" data-cookie="essential">仅必要</button>' +
      '<button type="button" class="pf-cookie-btn primary" data-cookie="all">接受全部</button>' +
      '</div>';
    document.body.appendChild(banner);
    requestAnimationFrame(function () { banner.classList.add('show'); });
    banner.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cookie]');
      if (btn) applyCookieChoice(btn.dataset.cookie);
    });
  }

  /* ---------------- 移动端菜单 ---------------- */
  function initMenu() {
    var btn = document.querySelector('.menu-btn');
    var nav = document.querySelector('.main-nav');
    if (!btn || !nav) return;
    function close() {
      nav.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', '打开菜单');
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) close(); });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('open') && !nav.contains(e.target) && !btn.contains(e.target)) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    syncBadges();
    initMenu();
    openCookieConsent(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PF = {
    track: track, money: money, esc: esc, showToast: showToast,
    lineKey: lineKey, getCart: getCart, saveCart: saveCart, addToCart: addToCart,
    setQty: setQty, removeLine: removeLine, clearCart: clearCart,
    cartCount: cartCount, cartSubtotal: cartSubtotal, syncBadges: syncBadges,
    getOrders: getOrders, addOrder: addOrder, makeOrderNo: makeOrderNo,
    getUser: getUser, setUser: setUser, logout: logout,
    isSubscribed: isSubscribed, subscribe: subscribe, unsubscribe: unsubscribe,
    search: search, openCookieConsent: openCookieConsent
  };
})();