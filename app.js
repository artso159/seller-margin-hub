/*!
 * Seller Margin Hub — UI wiring
 *
 * One script serves the hub and every dedicated calculator page. Each
 * calculator renders only when its form is present on the page, so the same
 * file powers index.html and the four tool pages.
 */
(function () {
  'use strict';

  var C = window.SMCalc;
  if (!C) return;
  var $ = function (id) { return document.getElementById(id); };
  var has = function (id) { return !!document.getElementById(id); };

  var usd = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return usd.format(n);
  }
  function pct(n, digits) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return (n * 100).toFixed(digits === undefined ? 1 : digits) + '%';
  }
  function roas(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return n.toFixed(2) + '×';
  }
  function val(id) {
    var el = $(id);
    if (!el) return 0;
    var v = parseFloat(el.value);
    return isFinite(v) ? v : 0;
  }
  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }
  function toggleClass(el, cls, on) {
    if (!el) return;
    if (on) el.classList.add(cls);
    else el.classList.remove(cls);
  }
  function barSegments(barId, map) {
    var bar = $(barId);
    if (!bar) return;
    var sum = 0;
    Object.keys(map).forEach(function (k) { sum += Math.max(0, map[k]); });
    var denom = Math.max(sum, 0.0001);
    Object.keys(map).forEach(function (k) {
      var el = bar.querySelector('[data-seg="' + k + '"]');
      if (!el) return;
      el.style.width = (Math.max(0, map[k]) / denom) * 100 + '%';
    });
  }

  /* ---------------------------------------------------------------- tabs */

  var TABS = ['etsy', 'kdp', 'pod'];

  function activateTab(name, opts) {
    if (TABS.indexOf(name) === -1) name = 'etsy';
    TABS.forEach(function (t) {
      var tab = $('tab-' + t);
      var panel = document.querySelector('[data-panel="' + t + '"]');
      var on = t === name;
      if (tab) {
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      }
      if (panel) panel.hidden = !on;
    });
    if (opts && opts.scroll) {
      var panel = document.querySelector('[data-panel="' + name + '"]');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  TABS.forEach(function (t) {
    var tab = $('tab-' + t);
    if (!tab) return;
    tab.addEventListener('click', function () {
      activateTab(t, { scroll: false });
      if (history.replaceState) history.replaceState(null, '', '#' + t);
    });
    tab.addEventListener('keydown', function (e) {
      var i = TABS.indexOf(t);
      var next = null;
      if (e.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
      if (e.key === 'ArrowLeft') next = TABS[(i + TABS.length - 1) % TABS.length];
      if (e.key === 'Home') next = TABS[0];
      if (e.key === 'End') next = TABS[TABS.length - 1];
      if (!next) return;
      e.preventDefault();
      activateTab(next);
      var el = $('tab-' + next);
      if (el) el.focus();
      if (history.replaceState) history.replaceState(null, '', '#' + next);
    });
  });

  function tabFromHash() {
    var h = (location.hash || '').replace('#', '');
    if (TABS.indexOf(h) !== -1) return h;
    if (h === 'etsy-calculator' || h === 'etsy-fees') return 'etsy';
    if (h === 'kdp-calculator' || h === 'kdp-royalty') return 'kdp';
    if (h === 'pod-calculator' || h === 'pod-margin') return 'pod';
    return null;
  }

  window.addEventListener('hashchange', function () {
    var t = tabFromHash();
    if (t) activateTab(t, { scroll: true });
  });

  /* Header / footer links to a tool: switch the tab, then scroll to it. */
  document.querySelectorAll('a[href="#etsy"], a[href="#kdp"], a[href="#pod"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var t = a.getAttribute('href').replace('#', '');
      if (!$('tab-' + t)) return;
      e.preventDefault();
      activateTab(t, { scroll: true });
      if (history.replaceState) history.replaceState(null, '', '#' + t);
    });
  });

  /* --------------------------------------------------------------- Etsy */

  var etsyShippingSaved = '4.50';

  function readEtsy() {
    var freeShip = $('etsy-free-ship').checked;
    return {
      price: val('etsy-price'),
      shipping: freeShip ? 0 : val('etsy-shipping'),
      giftWrap: val('etsy-gift'),
      cogs: val('etsy-cogs'),
      shippingCost: val('etsy-shipcost'),
      offsiteRate: parseFloat($('etsy-offsite').value) || 0,
      includeListing: $('etsy-listing').checked
    };
  }

  function renderEtsy() {
    if (!has('etsy-form')) return;
    var input = readEtsy();
    var r = C.calcEtsy(input);

    setText('etsy-net', money(r.net));
    toggleClass($('etsy-net'), 'is-negative', r.net < 0);
    var marginText = r.marginPct === null
      ? 'Enter an item price'
      : pct(r.marginPct) + ' margin on item price · ' + money(r.net) + ' per order';
    setText('etsy-margin', marginText);

    setText('etsy-total', money(r.orderTotal));
    setText('etsy-listing-fee', money(r.listing));
    setText('etsy-transaction', money(r.transaction));
    setText('etsy-processing', money(r.processing));
    setText('etsy-offsite-fee', money(r.offsite));
    setText('etsy-total-fees', money(r.totalFees));
    setText('etsy-cogs-out', money(r.cogs));
    setText('etsy-shipcost-out', money(r.shippingCost));
    setText('etsy-net-2', money(r.net));

    setText('etsy-kpi-margin', r.marginPct === null ? '—' : pct(r.marginPct));
    setText('etsy-kpi-fee', r.effectiveFeePct === null ? '—' : pct(r.effectiveFeePct));
    setText('etsy-kpi-breakeven', r.breakEvenPrice === null ? '—' : money(r.breakEvenPrice));

    barSegments('etsy-bar', {
      fees: r.totalFees,
      cost: r.cogs + r.shippingCost,
      profit: Math.max(0, r.net)
    });

    var notes = [];
    if (r.offsiteCapped) {
      notes.push('Offsite Ads fee hit the $100 per-order cap.');
    }
    if (r.net < 0) {
      notes.push('This order loses money — raise the price or cut shipping cost.');
    }
    if (r.breakEvenPrice === null) {
      notes.push('Break-even price cannot be reached with fees this high.');
    } else if (r.net >= 0) {
      notes.push('Break-even at ' + money(r.breakEvenPrice) + ' per item at these settings.');
    }
    setText('etsy-note', notes.join(' '));
  }

  ['etsy-price', 'etsy-shipping', 'etsy-gift', 'etsy-cogs', 'etsy-shipcost'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', renderEtsy);
  });
  ['etsy-offsite', 'etsy-listing'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('change', renderEtsy);
  });

  if ($('etsy-free-ship')) {
    $('etsy-free-ship').addEventListener('change', function (e) {
      var ship = $('etsy-shipping');
      if (e.target.checked) {
        if (ship.value !== '' && parseFloat(ship.value) !== 0) etsyShippingSaved = ship.value;
        ship.value = '0.00';
        ship.disabled = true;
      } else {
        ship.disabled = false;
        ship.value = etsyShippingSaved;
      }
      renderEtsy();
    });
  }

  function etsySummary() {
    var input = readEtsy();
    var r = C.calcEtsy(input);
    var lines = [
      'Etsy profit estimate — Seller Margin Hub',
      'Item price: ' + money(input.price) + ' | Shipping charged: ' + money(input.shipping) +
        ' | Buyer pays: ' + money(r.orderTotal),
      'Listing fee: ' + money(r.listing),
      'Transaction fee (6.5%): ' + money(r.transaction),
      'Payment processing (3% + $0.25): ' + money(r.processing),
      'Offsite Ads (' + Math.round(input.offsiteRate * 100) + '%): ' + money(r.offsite),
      'Total Etsy fees: ' + money(r.totalFees),
      'Product cost: ' + money(r.cogs) + ' | Shipping cost: ' + money(r.shippingCost),
      'Net profit: ' + money(r.net) + ' (' + pct(r.marginPct) + ' margin on item price)',
      'Break-even price: ' + money(r.breakEvenPrice)
    ];
    return lines.join('\n');
  }

  /* ---------------------------------------------------------------- KDP */

  function kdpAdsMode() {
    var el = document.querySelector('input[name="kdpAd"]:checked');
    return el ? el.value : 'none';
  }

  function readKdp() {
    return {
      trim: $('kdp-trim').value,
      ink: $('kdp-ink').value,
      pages: val('kdp-pages'),
      price: val('kdp-price'),
      adMode: kdpAdsMode(),
      acos: val('kdp-acos'),
      cpc: val('kdp-cpc'),
      cvr: val('kdp-cvr')
    };
  }

  function updateKdpHints() {
    var ink = $('kdp-ink').value;
    var spec = C.KDP_INK[ink];
    var pages = $('kdp-pages');
    if (spec && pages) {
      pages.min = spec.minPages;
      pages.max = spec.maxPages;
      var text = spec.minPages + '–' + spec.maxPages + ' pages.';
      if (spec.flat) {
        text += ' Books of ' + spec.flatMax + ' pages or fewer are charged a flat $' +
          spec.flat[$('kdp-trim').value].toFixed(2) + ' printing fee.';
      } else {
        text += ' Standard color starts at 72 pages.';
      }
      setText('kdp-pages-hint', text);
    }
    var print = C.kdpPrintingCost({ ink: ink, trim: $('kdp-trim').value, pages: val('kdp-pages') });
    if (print.ok) setText('kdp-min-hint', money(C.kdpMinListPrice(print.cost)));
  }

  function renderKdp() {
    if (!has('kdp-form')) return;
    var input = readKdp();
    var r = C.calcKdp(input);

    document.querySelectorAll('.ad-fields').forEach(function (el) {
      el.hidden = el.getAttribute('data-ad') !== kdpAdsMode() || kdpAdsMode() === 'none';
    });

    if (!r.ok) {
      setText('kdp-royalty', '—');
      setText('kdp-royalty-sub', 'Check the page count for this paper type');
      setText('kdp-price-out', money(input.price));
      setText('kdp-printing', '—');
      setText('kdp-royalty-before', '—');
      setText('kdp-adcost', '—');
      setText('kdp-after-ads', '—');
      setText('kdp-rate-badge', 'Royalty rate —');
      setText('kdp-kpi-min', '—');
      setText('kdp-kpi-acos', '—');
      setText('kdp-kpi-roas', '—');
      var warnEl = $('kdp-warn');
      if (warnEl) {
        warnEl.hidden = false;
        warnEl.textContent = r.reason || 'These print options are not available.';
      }
      setText('kdp-note', '');
      updateKdpHints();
      return;
    }

    setText('kdp-royalty', money(r.royaltyRounded));
    toggleClass($('kdp-royalty'), 'is-negative', r.royaltyRounded < 0);
    setText('kdp-royalty-sub',
      Math.round(r.rate * 100) + '% royalty on ' + money(input.price) + ' − ' + money(r.printing) + ' printing');
    setText('kdp-rate-badge', 'Royalty rate ' + Math.round(r.rate * 100) + '% · ' + r.inkLabel);
    setText('kdp-price-out', money(input.price));
    setText('kdp-printing', money(r.printing));
    setText('kdp-royalty-before', money(r.royaltyRounded));
    setText('kdp-adcost', isFinite(r.adCost) ? money(r.adCost) : '—');
    setText('kdp-after-ads', money(r.netAfterAds));
    toggleClass($('kdp-after-ads'), 'is-negative', r.netAfterAds < 0);

    setText('kdp-kpi-min', money(r.minPrice));
    setText('kdp-kpi-acos', r.breakEvenAcos === null ? '—' : pct(r.breakEvenAcos));
    setText('kdp-kpi-roas', r.royalty > 0 ? roas(input.price / r.royalty) : '—');

    var warn = $('kdp-warn');
    if (warn) {
      warn.hidden = r.warnings.length === 0;
      warn.textContent = r.warnings.join(' ');
    }

    var note = (r.trim === 'large' ? 'Large trim' : 'Regular trim') + ' · ' +
      r.pages + ' pages · ' + r.inkLabel.toLowerCase().replace(' — ', ', ') + '.';
    if (input.price > 0 && input.price < C.KDP.HIGH_START) {
      note += ' At $9.98 or less the rate is 50%.';
    }
    setText('kdp-note', note);
    updateKdpHints();
  }

  ['kdp-pages', 'kdp-price', 'kdp-acos', 'kdp-cpc', 'kdp-cvr'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', renderKdp);
  });
  ['kdp-trim', 'kdp-ink'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('change', renderKdp);
  });
  document.querySelectorAll('input[name="kdpAd"]').forEach(function (el) {
    el.addEventListener('change', renderKdp);
  });

  document.querySelectorAll('[data-preset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var p;
      try { p = JSON.parse(btn.getAttribute('data-preset')); } catch (err) { return; }
      $('kdp-trim').value = p.trim;
      $('kdp-ink').value = p.ink;
      $('kdp-pages').value = p.pages;
      $('kdp-price').value = p.price.toFixed(2);
      renderKdp();
    });
  });

  function kdpSummary() {
    var input = readKdp();
    var r = C.calcKdp(input);
    if (!r.ok) return 'KDP royalty — Seller Margin Hub\n' + (r.reason || 'Invalid print options');
    var trimLabel = r.trim === 'large' ? 'Large trim' : 'Regular trim';
    var lines = [
      'KDP paperback royalty — Seller Margin Hub',
      trimLabel + ' · ' + r.inkLabel + ' · ' + r.pages + ' pages · list price ' + money(input.price),
      'Printing cost: ' + money(r.printing),
      'Royalty rate: ' + Math.round(r.rate * 100) + '%',
      'Royalty per sale: ' + money(r.royaltyRounded)
    ];
    if (r.adMode === 'acos') lines.push('Ad cost (ACOS ' + input.acos + '%): ' + money(r.adCost));
    if (r.adMode === 'cpc') lines.push('Ad cost per sale (CPC ' + money(input.cpc) + ' ÷ ' + input.cvr + '%): ' + money(r.adCost));
    if (r.adMode !== 'none') lines.push('Profit after ads: ' + money(r.netAfterAds));
    lines.push('Minimum list price: ' + money(r.minPrice));
    lines.push('Break-even ACOS: ' + pct(r.breakEvenAcos));
    return lines.join('\n');
  }

  /* ------------------------------------------------------------ Shopify */

  var SHOPIFY_METHODS = {
    'shopify-standard': 'Shopify Payments · standard card',
    'shopify-premium': 'Shopify Payments · premium card',
    'shopify-international': 'Shopify Payments · international card',
    'third-party': 'Third-party gateway (Stripe, PayPal…)'
  };

  function readShopify() {
    return {
      plan: $('shopify-plan').value,
      method: $('shopify-method').value,
      billing: $('shopify-billing').value,
      price: val('shopify-price'),
      shipping: val('shopify-shipping'),
      cogs: val('shopify-cogs'),
      shippingCost: val('shopify-shipcost'),
      gatewayRate: val('shopify-gateway-rate'),
      gatewayFixed: val('shopify-gateway-fixed'),
      orders: val('shopify-orders')
    };
  }

  function renderShopify() {
    if (!has('shopify-form')) return;
    var input = readShopify();
    var r = C.calcShopify(input);

    var gatewayBlock = document.querySelector('[data-gateway]');
    if (gatewayBlock) gatewayBlock.hidden = input.method !== 'third-party';

    setText('shopify-net', money(r.net));
    toggleClass($('shopify-net'), 'is-negative', r.net < 0);
    setText('shopify-margin', r.marginPct === null
      ? 'Enter an item price'
      : pct(r.marginPct) + ' margin on item price · ' + money(r.net) + ' per order');

    setText('shopify-total', money(r.orderTotal));
    setText('shopify-rate-label', pct(r.cardRate, 2) + ' + 30¢');
    setText('shopify-processing', money(r.processing));
    setText('shopify-tpfee', money(r.thirdPartyFee));
    setText('shopify-gateway', money(r.gatewayFee));
    setText('shopify-total-fees', money(r.totalFees));
    setText('shopify-cogs-out', money(r.cogs));
    setText('shopify-shipcost-out', money(r.shippingCost));
    setText('shopify-net-2', money(r.net));

    /* Only show the fee lines that apply to the chosen payment provider. */
    var isThirdParty = input.method === 'third-party';
    [['shopify-processing-row', !isThirdParty],
     ['shopify-tpfee-row', isThirdParty],
     ['shopify-gateway-row', isThirdParty]].forEach(function (pair) {
      var el = $(pair[0]);
      if (el) el.hidden = !pair[1];
    });

    setText('shopify-kpi-margin', r.marginPct === null ? '—' : pct(r.marginPct));
    setText('shopify-kpi-fee', r.effectiveFeePct === null ? '—' : pct(r.effectiveFeePct));
    setText('shopify-kpi-breakeven', r.breakEvenPrice === null ? '—' : money(r.breakEvenPrice));

    barSegments('shopify-bar', {
      fees: r.totalFees,
      cost: r.cogs + r.shippingCost,
      profit: Math.max(0, r.net)
    });

    var sub = $('shopify-sub-line');
    if (sub) {
      if (r.orders > 0) {
        sub.hidden = false;
        sub.innerHTML = 'The ' + r.planLabel + ' plan costs <b>' + money(r.subscription) + '</b> a month · ' +
          '<b>' + money(r.subscriptionPerOrder) + '</b> per order at ' + Math.round(r.orders) + ' orders · ' +
          'monthly profit <b>' + money(r.monthlyNet) + '</b>.';
      } else {
        sub.hidden = true;
      }
    }

    var note = [];
    if (input.method === 'third-party') {
      note.push('Third-party gateway: Shopify charges ' + pct(r.thirdPartyRate, 1) +
        ' on the order and your gateway charges its own rate on top.');
    } else {
      note.push('Shopify Payments at ' + pct(r.cardRate, 2) + ' + 30¢ for the ' + r.planLabel + ' plan.');
    }
    if (r.net < 0) note.push('This order loses money at these numbers.');
    setText('shopify-note', note.join(' '));

    renderShopifyComparison(r);
  }

  function renderShopifyComparison(r) {
    var body = $('shopify-compare-body');
    if (!body) return;
    var best = null;
    r.comparison.forEach(function (row) {
      if (best === null || (row.monthlyNet !== null && best.monthlyNet !== null && row.monthlyNet > best.monthlyNet)) {
        best = row;
      }
    });
    body.innerHTML = r.comparison.map(function (row) {
      var isCurrent = row.key === r.plan;
      var isBest = best && row.key === best.key && r.orders > 0;
      return '<tr' + (isCurrent ? ' class="is-current"' : '') + '>' +
        '<th scope="row">' + row.label +
        (isCurrent ? ' <span class="pill">your plan</span>' : '') +
        (isBest && !isCurrent ? ' <span class="pill pill-best">best here</span>' : '') +
        '</th>' +
        '<td>' + pct(row.cardRate, 2) + ' + 30¢</td>' +
        '<td>' + money(row.totalFees) + '</td>' +
        '<td>' + money(row.net) + '</td>' +
        '<td>' + (row.subscriptionPerOrder === null ? '—' : money(row.subscriptionPerOrder)) + '</td>' +
        '<td>' + (row.monthlyNet === null ? '—' : money(row.monthlyNet)) + '</td>' +
        '</tr>';
    }).join('');
  }

  ['shopify-price', 'shopify-shipping', 'shopify-cogs', 'shopify-shipcost',
    'shopify-gateway-rate', 'shopify-gateway-fixed', 'shopify-orders'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', renderShopify);
  });
  ['shopify-plan', 'shopify-method', 'shopify-billing'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('change', renderShopify);
  });

  function shopifySummary() {
    var input = readShopify();
    var r = C.calcShopify(input);
    var lines = [
      'Shopify order profit — Seller Margin Hub',
      r.planLabel + ' plan · ' + SHOPIFY_METHODS[input.method],
      'Buyer pays: ' + money(r.orderTotal) + ' | Product cost: ' + money(r.cogs) + ' | Shipping cost: ' + money(r.shippingCost)
    ];
    if (input.method === 'third-party') {
      lines.push('Shopify third-party fee (' + pct(r.thirdPartyRate, 1) + '): ' + money(r.thirdPartyFee));
      lines.push('Gateway fee: ' + money(r.gatewayFee));
    } else {
      lines.push('Card processing (' + pct(r.cardRate, 2) + ' + 30¢): ' + money(r.processing));
    }
    lines.push('Total fees: ' + money(r.totalFees));
    lines.push('Net profit: ' + money(r.net) + ' (' + pct(r.marginPct) + ' margin on item price)');
    lines.push('Break-even price: ' + money(r.breakEvenPrice));
    if (r.orders > 0) {
      lines.push('Subscription: ' + money(r.subscription) + '/mo = ' + money(r.subscriptionPerOrder) + ' per order at ' + Math.round(r.orders) + ' orders');
      lines.push('Monthly profit after subscription: ' + money(r.monthlyNet));
    }
    return lines.join('\n');
  }

  /* --------------------------------------------------------- TikTok Shop */

  function tiktokReferralRate() {
    var sel = $('tiktok-referral');
    if (!sel) return 0.06;
    if (sel.value === 'custom') return val('tiktok-custom-referral') / 100;
    return parseFloat(sel.value) || 0;
  }

  function readTiktok() {
    return {
      price: val('tiktok-price'),
      shipping: val('tiktok-shipping'),
      referralRate: tiktokReferralRate(),
      affiliateRate: val('tiktok-affiliate'),
      cogs: val('tiktok-cogs'),
      shippingCost: val('tiktok-shipcost'),
      adSpend: val('tiktok-adspend'),
      orders: val('tiktok-orders')
    };
  }

  function renderTiktok() {
    if (!has('tiktok-form')) return;
    var customBlock = document.querySelector('[data-tiktok-custom]');
    if (customBlock) customBlock.hidden = $('tiktok-referral').value !== 'custom';

    var input = readTiktok();
    var r = C.calcTiktok(input);

    setText('tiktok-net', money(r.net));
    toggleClass($('tiktok-net'), 'is-negative', r.net < 0);
    setText('tiktok-margin', r.marginPct === null
      ? 'Enter an item price'
      : pct(r.marginPct) + ' margin on item price · ' + money(r.net) + ' per order');

    setText('tiktok-base', money(r.feeBase));
    setText('tiktok-referral-label', pct(r.referralRate, 1));
    setText('tiktok-referral-fee', money(r.referralFee));
    setText('tiktok-affiliate-label', pct(r.affiliateRate, 1));
    setText('tiktok-affiliate-fee', money(r.affiliateFee));
    setText('tiktok-total-fees', money(r.referralFee + r.affiliateFee));
    setText('tiktok-cogs-out', money(r.cogs));
    setText('tiktok-shipcost-out', money(r.shippingCost));
    setText('tiktok-ads-out', money(r.adSpend));
    setText('tiktok-net-2', money(r.net));

    setText('tiktok-kpi-margin', r.marginPct === null ? '—' : pct(r.marginPct));
    setText('tiktok-kpi-fee', r.effectiveFeePct === null ? '—' : pct(r.effectiveFeePct));
    setText('tiktok-kpi-breakeven', r.breakEvenPrice === null ? '—' : money(r.breakEvenPrice));
    setText('tiktok-kpi-affiliate', r.breakEvenAffiliate === null ? '—' : pct(r.breakEvenAffiliate));

    barSegments('tiktok-bar', {
      fees: r.referralFee + r.affiliateFee,
      cost: r.cogs + r.shippingCost,
      ads: r.adSpend,
      profit: Math.max(0, r.net)
    });

    var projection = $('tiktok-projection');
    if (projection) {
      if (r.orders > 0) {
        projection.hidden = false;
        projection.innerHTML = 'At <b>' + Math.round(r.orders) + '</b> orders a month: ' +
          '<b>' + money(r.monthlyNet) + '</b> profit on <b>' + money(r.monthlyRevenue) + '</b> in sales.';
      } else {
        projection.hidden = true;
      }
    }

    var warn = $('tiktok-warn');
    if (warn) {
      warn.hidden = r.warnings.length === 0;
      warn.textContent = r.warnings.join(' ');
    }

    var notes = [];
    if (r.breakEvenAffiliate !== null && r.breakEvenAffiliate >= 0 && r.breakEvenAffiliate < 1) {
      notes.push('You can pay up to ' + pct(r.breakEvenAffiliate) + ' affiliate commission at this price and still break even.');
    }
    if (r.affiliateRate === 0) notes.push('No creator commission — set 10–20% if an affiliate drives the sale.');
    setText('tiktok-note', notes.join(' '));
  }

  ['tiktok-price', 'tiktok-shipping', 'tiktok-affiliate', 'tiktok-cogs', 'tiktok-shipcost',
    'tiktok-adspend', 'tiktok-orders', 'tiktok-custom-referral'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', renderTiktok);
  });
  if ($('tiktok-referral')) $('tiktok-referral').addEventListener('change', renderTiktok);

  function tiktokSummary() {
    var input = readTiktok();
    var r = C.calcTiktok(input);
    var lines = [
      'TikTok Shop order profit — Seller Margin Hub',
      'Item price: ' + money(r.feeBase - r.shippingCharged) + ' | Shipping charged: ' + money(r.shippingCharged) +
        ' | Fee base: ' + money(r.feeBase),
      'Referral fee (' + pct(r.referralRate, 1) + '): ' + money(r.referralFee),
      'Affiliate commission (' + pct(r.affiliateRate, 1) + '): ' + money(r.affiliateFee),
      'Product cost: ' + money(r.cogs) + ' | Shipping cost: ' + money(r.shippingCost) + ' | Ads: ' + money(r.adSpend),
      'Net profit: ' + money(r.net) + ' (' + pct(r.marginPct) + ' margin on item price)',
      'Break-even price: ' + money(r.breakEvenPrice),
      'Max affiliate commission at this price: ' + pct(r.breakEvenAffiliate)
    ];
    if (r.orders > 0) {
      lines.push(Math.round(r.orders) + ' orders/month: ' + money(r.monthlyNet) + ' profit');
    }
    return lines.join('\n');
  }

  /* ---------------------------------------------------------------- eBay */

  function readEbay() {
    return {
      category: $('ebay-category').value,
      customRate: val('ebay-custom-rate'),
      price: val('ebay-price'),
      shipping: val('ebay-shipping'),
      cogs: val('ebay-cogs'),
      shippingCost: val('ebay-shipcost'),
      adRate: val('ebay-adrate'),
      includeInsertion: $('ebay-insertion').checked
    };
  }

  function renderEbay() {
    if (!has('ebay-form')) return;
    var customBlock = document.querySelector('[data-ebay-custom]');
    if (customBlock) customBlock.hidden = $('ebay-category').value !== 'custom';

    var input = readEbay();
    var r = C.calcEbay(input);

    setText('ebay-net', money(r.net));
    toggleClass($('ebay-net'), 'is-negative', r.net < 0);
    setText('ebay-margin', r.marginPct === null
      ? 'Enter an item price'
      : pct(r.marginPct) + ' margin on item price · ' + money(r.net) + ' per sale');

    setText('ebay-total', money(r.total));
    setText('ebay-fvf-label', pct(r.rate, r.category === 'trading' ? 2 : 1) + ' on ' + money(r.total));
    setText('ebay-fvf', money(r.fvf));
    setText('ebay-perorder', r.noPerOrder ? '— (not charged)' : money(r.perOrder));
    setText('ebay-adfee', money(r.ad));
    setText('ebay-insertion-fee', money(r.insertion));
    setText('ebay-total-fees', money(r.totalFees));
    setText('ebay-cogs-out', money(r.cogs));
    setText('ebay-shipcost-out', money(r.shippingCost));
    setText('ebay-net-2', money(r.net));

    setText('ebay-kpi-margin', r.marginPct === null ? '—' : pct(r.marginPct));
    setText('ebay-kpi-fee', r.effectiveFeePct === null ? '—' : pct(r.effectiveFeePct));
    setText('ebay-kpi-breakeven', r.breakEvenPrice === null ? '—' : money(r.breakEvenPrice));
    setText('ebay-kpi-maxad', r.maxAdRate === null ? '—' : pct(Math.max(0, r.maxAdRate)));

    barSegments('ebay-bar', {
      fees: r.totalFees,
      cost: r.cogs + r.shippingCost,
      profit: Math.max(0, r.net)
    });

    var warn = $('ebay-warn');
    if (warn) {
      warn.hidden = r.warnings.length === 0;
      warn.textContent = r.warnings.join(' ');
    }

    var notes = [];
    notes.push(r.categoryLabel + ': ' + pct(r.rate, r.category === 'trading' ? 2 : 1) + ' final value fee' +
      (r.noPerOrder ? ', no per-order fee' : ', plus ' + money(r.perOrder) + ' per order') + '.');
    if (r.breakEvenPrice !== null && r.breakEvenPrice > 0) {
      notes.push('Break-even at ' + money(r.breakEvenPrice) + ' per item with the same shipping.');
    }
    setText('ebay-note', notes.join(' '));
  }

  ['ebay-price', 'ebay-shipping', 'ebay-cogs', 'ebay-shipcost', 'ebay-adrate', 'ebay-custom-rate'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', renderEbay);
  });
  ['ebay-category', 'ebay-insertion'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('change', renderEbay);
  });

  function ebaySummary() {
    var input = readEbay();
    var r = C.calcEbay(input);
    var lines = [
      'eBay sale profit — Seller Margin Hub',
      r.categoryLabel + ' · buyer pays ' + money(r.total) + ' (item ' + money(r.price) + ' + shipping ' + money(r.shipping) + ')',
      'Final value fee (' + pct(r.rate, r.category === 'trading' ? 2 : 1) + '): ' + money(r.fvf),
      'Per-order fee: ' + (r.noPerOrder ? 'not charged' : money(r.perOrder)),
      'Promoted Listings ad fee (' + pct(r.adRate, 1) + '): ' + money(r.ad),
      'Insertion fee: ' + money(r.insertion),
      'Total eBay fees: ' + money(r.totalFees),
      'Product cost: ' + money(r.cogs) + ' | Shipping cost: ' + money(r.shippingCost),
      'Net profit: ' + money(r.net) + ' (' + pct(r.marginPct) + ' margin on item price)',
      'Break-even price: ' + money(r.breakEvenPrice),
      'Max Promoted Listings ad rate: ' + pct(r.maxAdRate)
    ];
    return lines.join('\n');
  }

  /* ------------------------------------------------------------ Amazon FBA */

  function readFba() {
    return {
      price: val('fba-price'),
      cogs: val('fba-cogs'),
      size: $('fba-size').value,
      weightOz: val('fba-weight'),
      category: $('fba-category').value,
      peak: $('fba-peak').checked,
      surcharge: $('fba-surcharge').checked,
      storage: val('fba-storage'),
      inbound: val('fba-inbound'),
      plan: $('fba-plan').value,
      orders: val('fba-orders')
    };
  }

  function renderFba() {
    if (!has('fba-form')) return;
    var input = readFba();
    var r = C.calcFba(input);

    setText('fba-net', money(r.net));
    toggleClass($('fba-net'), 'is-negative', r.net < 0);
    setText('fba-margin', r.marginPct === null
      ? 'Enter a sale price'
      : pct(r.marginPct) + ' margin on price · ' + money(r.net) + ' per unit');
    setText('fba-badge', r.tier + ' · ' + r.band + ' · ' + r.priceBand);

    setText('fba-referral-label', pct(r.referralRate, 1) + ' of ' + money(r.price));
    setText('fba-referral', money(r.referral));
    setText('fba-fulfillment-label', r.tier.toLowerCase() + ', ' + r.band);
    setText('fba-fulfillment', money(r.fulfillmentBase));
    setText('fba-surcharge-out', money(r.surchargeAmount));
    var surchargeRow = $('fba-surcharge-row');
    if (surchargeRow) surchargeRow.hidden = !r.surcharge;
    var peakBadge = $('fba-peak-badge');
    if (peakBadge) peakBadge.hidden = !r.peak;

    setText('fba-closing', money(r.closing));
    var closingRow = $('fba-closing-row');
    if (closingRow) closingRow.hidden = r.closing === 0;
    setText('fba-storage-out', money(r.storage));
    setText('fba-inbound-out', money(r.inbound));
    setText('fba-plan-out', money(r.planFee));
    setText('fba-total-fees', money(r.totalFees));
    setText('fba-cogs-out', money(r.cogs));
    setText('fba-net-2', money(r.net));

    setText('fba-kpi-margin', r.marginPct === null ? '—' : pct(r.marginPct));
    setText('fba-kpi-roi', r.roiOnTotal === null ? '—' : pct(r.roiOnTotal));
    setText('fba-kpi-breakeven', r.breakEvenPrice === null ? '—' : money(r.breakEvenPrice));
    setText('fba-kpi-maxcogs', money(r.maxProductCost));

    barSegments('fba-bar', {
      fees: r.totalFees,
      cost: r.cogs,
      profit: Math.max(0, r.net)
    });

    var projection = $('fba-projection');
    if (projection) {
      if (r.orders > 0 && r.monthlyProfit !== null) {
        projection.hidden = false;
        projection.innerHTML = 'At <b>' + Math.round(r.orders) + '</b> units a month: <b>' +
          money(r.monthlyProfit) + '</b> profit' +
          (r.plan === 'professional' ? ' after the $39.99 Professional subscription' : '') + '.';
      } else {
        projection.hidden = true;
      }
    }

    var warn = $('fba-warn');
    if (warn) {
      warn.hidden = r.warnings.length === 0;
      warn.textContent = r.warnings.join(' ');
    }

    var note = 'Fulfillment $' + r.fulfillmentBase.toFixed(2) +
      (r.surcharge ? ' + 3.5% fuel surcharge = $' + r.fulfillment.toFixed(2) : ' with the surcharge switched off') +
      (r.peak ? ' (holiday peak card)' : '') + '.';
    setText('fba-note', note);
  }

  ['fba-price', 'fba-cogs', 'fba-weight', 'fba-storage', 'fba-inbound', 'fba-orders'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', renderFba);
  });
  ['fba-size', 'fba-category', 'fba-plan', 'fba-peak', 'fba-surcharge'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('change', renderFba);
  });

  function fbaSummary() {
    var input = readFba();
    var r = C.calcFba(input);
    var lines = [
      'Amazon FBA profit per unit — Seller Margin Hub',
      r.categoryLabel + ' · ' + r.tier + ' · ' + r.band + ' · ' + r.priceBand + ' · sale price ' + money(r.price),
      'Referral fee (' + pct(r.referralRate, 1) + '): ' + money(r.referral),
      'FBA fulfillment fee: ' + money(r.fulfillmentBase) +
        (r.surcharge ? ' + surcharge ' + money(r.surchargeAmount) + ' = ' + money(r.fulfillment) : ''),
      r.closing > 0 ? 'Closing fee: ' + money(r.closing) : null,
      'Storage: ' + money(r.storage) + ' | Inbound placement: ' + money(r.inbound),
      'Plan cost per unit: ' + money(r.planFee),
      'Total Amazon fees: ' + money(r.totalFees),
      'Product cost: ' + money(r.cogs),
      'Net profit: ' + money(r.net) + ' (' + pct(r.marginPct) + ' margin, ' + pct(r.roiOnTotal) + ' return on cost)',
      'Break-even price: ' + money(r.breakEvenPrice) + ' | Max product cost: ' + money(r.maxProductCost)
    ].filter(function (line) { return line !== null; });
    if (r.monthlyProfit !== null) lines.push(Math.round(r.orders) + ' units/month: ' + money(r.monthlyProfit) + ' profit');
    return lines.join('\n');
  }

  /* -------------------------------------------------------- Break-even ROAS */

  function readRoas() {
    return {
      price: val('roas-price'),
      shipping: val('roas-shipping'),
      cogs: val('roas-cogs'),
      shippingCost: val('roas-shipcost'),
      feePct: val('roas-feepct'),
      fixedFee: val('roas-fixedfee'),
      returnRate: val('roas-returns'),
      returnShipping: val('roas-returnship'),
      targetMargin: val('roas-target'),
      actualRoas: val('roas-actual'),
      orders: val('roas-orders')
    };
  }

  function renderRoas() {
    if (!has('roas-form')) return;
    var input = readRoas();
    var r = C.calcRoas(input);

    setText('roas-breakeven', roas(r.breakEvenRoas));
    setText('roas-target-roas', r.targetRoas === null ? '—' : roas(r.targetRoas));
    setText('roas-breakeven-sub', r.marginPct === null
      ? 'Enter a price to see the margin before ads'
      : pct(r.marginPct) + ' margin before ads · ' + money(r.contribution) + ' contribution per order');

    setText('roas-revenue', money(r.revenue));
    setText('roas-fees', money(r.fees));
    setText('roas-cogs-out', money(r.cogs));
    setText('roas-shipcost-out', money(r.shippingCost));
    setText('roas-returns-out', money(r.returnsCost));
    setText('roas-contribution', money(r.contribution));
    setText('roas-adspend', money(r.adSpendPerOrder));
    setText('roas-profit', money(r.profitPerOrder));
    toggleClass($('roas-profit'), 'is-negative', r.profitPerOrder !== null && r.profitPerOrder < 0);

    setText('roas-kpi-margin', r.marginPct === null ? '—' : pct(r.marginPct));
    setText('roas-kpi-afterads', r.profitMargin === null ? '—' : pct(r.profitMargin));
    setText('roas-kpi-maxcpa', money(r.maxCpa));
    setText('roas-kpi-adspend', r.monthlyAdSpend === null ? '—' : money(r.monthlyAdSpend));

    barSegments('roas-bar', {
      fees: r.fees,
      cost: r.cogs + r.shippingCost + r.returnsCost,
      ads: r.adSpendPerOrder === null ? 0 : Math.max(0, r.adSpendPerOrder),
      profit: Math.max(0, r.profitPerOrder === null ? 0 : r.profitPerOrder)
    });

    var projection = $('roas-projection');
    if (projection) {
      if (r.monthlyProfit !== null) {
        projection.hidden = false;
        projection.innerHTML = 'At <b>' + Math.round(r.orders) + '</b> orders a month and a ROAS of <b>' +
          r.actualRoas.toFixed(2) + '×</b>: <b>' + money(r.monthlyProfit) + '</b> profit on <b>' +
          money(r.monthlyRevenue) + '</b> of kept revenue, with <b>' + money(r.monthlyAdSpend) + '</b> spent on ads.';
      } else {
        projection.hidden = true;
      }
    }

    var warn = $('roas-warn');
    if (warn) {
      warn.hidden = r.warnings.length === 0;
      warn.textContent = r.warnings.join(' ');
    }

    var notes = [];
    if (r.breakEvenRoas !== null) {
      notes.push('Every ROAS point above ' + r.breakEvenRoas.toFixed(2) + '× adds profit; below it the ads lose money.');
    }
    if (r.targetRoas !== null) {
      notes.push('To keep ' + pct(r.targetMargin, 0) + ' of revenue as profit, aim for ' + r.targetRoas.toFixed(2) + '×.');
    } else if (r.marginPct !== null && r.targetMargin > 0) {
      notes.push('A ' + pct(r.targetMargin, 0) + ' target margin is not reachable at this price — the margin before ads is too thin.');
    }
    setText('roas-note', notes.join(' '));
  }

  ['roas-price', 'roas-shipping', 'roas-cogs', 'roas-shipcost', 'roas-feepct', 'roas-fixedfee',
    'roas-returns', 'roas-returnship', 'roas-target', 'roas-actual', 'roas-orders'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', renderRoas);
  });

  function roasSummary() {
    var input = readRoas();
    var r = C.calcRoas(input);
    var lines = [
      'Break-even ROAS — Seller Margin Hub',
      'Price ' + money(input.price) + ' + shipping ' + money(input.shipping) + ' = ' + money(r.grossRevenue) +
        ' gross · returns ' + pct(r.returnRate, 1) + ' · kept revenue ' + money(r.revenue),
      'Fees (' + input.feePct + '% + ' + money(input.fixedFee) + '): ' + money(r.fees),
      'Product cost: ' + money(r.cogs) + ' | Shipping cost: ' + money(r.shippingCost) +
        ' | Return cost: ' + money(r.returnsCost),
      'Contribution before ads: ' + money(r.contribution) + ' (' + pct(r.marginPct) + ' of kept revenue)',
      'Break-even ROAS: ' + roas(r.breakEvenRoas),
      'ROAS for ' + pct(r.targetMargin, 0) + ' profit: ' + roas(r.targetRoas),
      'Maximum CPA: ' + money(r.maxCpa),
      'At ROAS ' + (r.actualRoas === null ? '—' : r.actualRoas.toFixed(2) + '×') + ': ad spend ' +
        money(r.adSpendPerOrder) + ', profit ' + money(r.profitPerOrder) + ' per order'
    ];
    if (r.monthlyProfit !== null) {
      lines.push(Math.round(r.orders) + ' orders/month: ' + money(r.monthlyProfit) + ' profit, ' +
        money(r.monthlyAdSpend) + ' ad spend');
    }
    return lines.join('\n');
  }

  /* ---------------------------------------------------------------- POD */

  function readPod() {
    return {
      price: val('pod-price'),
      shipping: val('pod-shipping'),
      productCost: val('pod-productcost'),
      shippingCost: val('pod-shipcost'),
      feePct: val('pod-feepct'),
      fixedFee: val('pod-fixedfee'),
      adSpend: val('pod-adspend'),
      orders: val('pod-orders')
    };
  }

  function renderPod() {
    if (!has('pod-form')) return;
    var input = readPod();
    var r = C.calcPod(input);

    setText('pod-net', money(r.net));
    toggleClass($('pod-net'), 'is-negative', r.net < 0);
    setText('pod-margin', r.marginPct === null
      ? 'Enter a price'
      : pct(r.marginPct) + ' of revenue kept · ' + money(r.net) + ' per order');

    setText('pod-revenue', money(r.revenue));
    setText('pod-platformfee', money(r.totalFees));
    setText('pod-cost', money(r.productCost + r.shippingCost));
    setText('pod-contribution', money(r.contribution));
    setText('pod-ads', money(input.adSpend));
    setText('pod-net-2', money(r.net));

    setText('pod-kpi-roas', roas(r.roas));
    setText('pod-kpi-be', roas(r.breakEvenRoas));
    setText('pod-kpi-maxcpa', money(r.maxCpa));

    barSegments('pod-bar', {
      fees: r.totalFees,
      cost: r.productCost + r.shippingCost,
      ads: input.adSpend,
      profit: Math.max(0, r.net)
    });

    var projection = $('pod-projection');
    if (projection) {
      if (r.orders > 0) {
        projection.hidden = false;
        projection.innerHTML = 'At <b>' + Math.round(r.orders) + '</b> orders a month: ' +
          '<b>' + money(r.monthlyNet) + '</b> profit on <b>' + money(r.monthlyRevenue) + '</b> revenue.';
      } else {
        projection.hidden = true;
      }
    }

    var warn = $('pod-warn');
    if (warn) {
      var msgs = [];
      if (r.net < 0) msgs.push('Losing ' + money(Math.abs(r.net)) + ' per order — cut ad spend below ' + money(r.maxCpa) + '.');
      else if (input.adSpend === 0) msgs.push('No ad spend entered, so ROAS is not shown.');
      warn.hidden = msgs.length === 0;
      warn.textContent = msgs.join(' ');
    }
  }

  ['pod-price', 'pod-shipping', 'pod-productcost', 'pod-shipcost', 'pod-feepct', 'pod-fixedfee', 'pod-adspend', 'pod-orders']
    .forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', renderPod);
    });

  function podSummary() {
    var input = readPod();
    var r = C.calcPod(input);
    var lines = [
      'POD order margin — Seller Margin Hub',
      'Retail price: ' + money(input.price) + ' | Shipping: ' + money(input.shipping) + ' | Revenue: ' + money(r.revenue),
      'Product cost: ' + money(r.productCost) + ' | Shipping cost: ' + money(r.shippingCost),
      'Platform fees: ' + money(r.totalFees) + ' (' + input.feePct + '% + ' + money(input.fixedFee) + ')',
      'Contribution before ads: ' + money(r.contribution),
      'Ad spend: ' + money(input.adSpend) + ' (ROAS ' + roas(r.roas) + ')',
      'Net profit: ' + money(r.net) + ' (' + pct(r.marginPct) + ' margin)',
      'Break-even ROAS: ' + roas(r.breakEvenRoas) + ' | Max ad spend per order: ' + money(r.maxCpa)
    ];
    if (r.orders > 0) {
      lines.push(Math.round(r.orders) + ' orders/month: ' + money(r.monthlyNet) + ' profit');
    }
    return lines.join('\n');
  }

  /* --------------------------------------------------------------- copy */

  var BUILDERS = {
    etsy: etsySummary,
    kdp: kdpSummary,
    shopify: shopifySummary,
    tiktok: tiktokSummary,
    ebay: ebaySummary,
    fba: fbaSummary,
    roas: roasSummary,
    pod: podSummary
  };

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try {
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy failed'));
      } catch (err) {
        document.body.removeChild(ta);
        reject(err);
      }
    });
  }

  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-copy');
      var build = BUILDERS[key];
      if (!build) return;
      var text = build();
      copyText(text).then(function () {
        var original = btn.textContent;
        btn.textContent = 'Copied to clipboard';
        btn.classList.add('is-done');
        setTimeout(function () {
          btn.textContent = original;
          btn.classList.remove('is-done');
        }, 1600);
      }).catch(function () {
        btn.textContent = 'Copy failed — select the numbers manually';
        setTimeout(function () { btn.textContent = 'Copy results'; }, 2200);
      });
    });
  });

  /* --------------------------------------------------------------- init */

  function init() {
    var y = $('year');
    if (y) y.textContent = new Date().getFullYear();
    if (document.querySelector('.tabbar')) {
      var t = tabFromHash();
      activateTab(t || 'etsy');
    }
    renderEtsy();
    renderKdp();
    renderShopify();
    renderTiktok();
    renderEbay();
    renderFba();
    renderRoas();
    renderPod();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
