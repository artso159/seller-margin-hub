/*!
 * Seller Margin Hub — calculation engine
 * Pure functions, no DOM. Verified against official fee schedules:
 *   Etsy: help.etsy.com (Fees & Taxes, Payment Processing Fees, Offsite Ads)
 *   KDP:  kdp.amazon.com/en_US/help/topic/G201834340 (printing cost)
 *         kdp.amazon.com/en_US/help/topic/G201834330 (paperback royalty)
 * Last verified: 2026-12-10
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SMCalc = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */

  function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }
  function ceilCent(n) {
    return Math.ceil(n * 100 - 1e-9) / 100;
  }
  function num(v, fallback) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    if (!isFinite(n)) return fallback === undefined ? 0 : fallback;
    return n;
  }
  function clamp0(n) {
    return n > 0 ? n : 0;
  }

  /* Solve f(x)=0 on [lo, hi] by bisection (f increasing). */
  function bisect(f, lo, hi, iterations) {
    var it = iterations || 80;
    var fLo = f(lo);
    if (fLo >= 0) return lo;
    for (var i = 0; i < it; i++) {
      var mid = (lo + hi) / 2;
      if (f(mid) >= 0) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  /* ---------------------------------------------------------------- Etsy */
  /* Source: help.etsy.com/hc/en-us/articles/115014483627 (fees & taxes)
   *         help.etsy.com/hc/en-us/articles/115015628847 (payment processing, US)
   *         help.etsy.com/hc/en-us/articles/360000338367 (Offsite Ads)      */
  var ETSY = {
    LISTING_FEE: 0.20,
    TRANSACTION_RATE: 0.065,
    PROCESSING_RATE_US: 0.03,
    PROCESSING_FLAT_US: 0.25,
    OFFSITE_CAP: 100
  };

  function etsyFees(o) {
    var orderTotal = o.price + o.shipping + o.giftWrap;
    var listing = o.includeListing ? ETSY.LISTING_FEE : 0;
    var transaction = orderTotal * ETSY.TRANSACTION_RATE;
    var processing = orderTotal * ETSY.PROCESSING_RATE_US + ETSY.PROCESSING_FLAT_US;
    var offsiteUncapped = orderTotal * o.offsiteRate;
    var offsite = Math.min(offsiteUncapped, ETSY.OFFSITE_CAP);
    return {
      orderTotal: orderTotal,
      listing: listing,
      transaction: transaction,
      processing: processing,
      offsite: offsite,
      offsiteUncapped: offsiteUncapped,
      offsiteCapped: offsiteUncapped > ETSY.OFFSITE_CAP,
      totalFees: listing + transaction + processing + offsite
    };
  }

  function calcEtsy(input) {
    var o = {
      price: clamp0(num(input.price)),
      shipping: clamp0(num(input.shipping)),
      giftWrap: clamp0(num(input.giftWrap)),
      cogs: clamp0(num(input.cogs)),
      shippingCost: clamp0(num(input.shippingCost)),
      offsiteRate: clamp0(num(input.offsiteRate)),
      includeListing: input.includeListing !== false
    };
    var f = etsyFees(o);
    var net = f.orderTotal - f.totalFees - o.cogs - o.shippingCost;
    var marginPct = o.price > 0 ? net / o.price : null;
    var effectiveFeePct = f.orderTotal > 0 ? f.totalFees / f.orderTotal : null;

    /* Break-even price: the item price at which profit after fees, COGS and
     * real shipping is exactly $0 (shipping charged and gift wrap held fixed). */
    var breakEven = null;
    if (1 - ETSY.TRANSACTION_RATE - ETSY.PROCESSING_RATE_US - o.offsiteRate > 0.01) {
      /* etsyNetAt() already includes the shipping and gift wrap held fixed,
       * so the root of the net curve is the break-even item price itself. */
      var priceAtZero = bisect(function (p) {
        return etsyNetAt(p, o);
      }, 0, 100000);
      if (isFinite(priceAtZero) && priceAtZero > 0) {
        breakEven = Math.max(0, round2(priceAtZero));
        /* Round upward so the rounded price never lands below break-even. */
        var guard = 0;
        while (etsyNetAt(breakEven, o) < 0 && guard < 10) {
          breakEven = round2(breakEven + 0.01);
          guard++;
        }
      } else if (priceAtZero <= 0) {
        breakEven = 0;
      }
    }

    return {
      orderTotal: f.orderTotal,
      listing: f.listing,
      transaction: f.transaction,
      processing: f.processing,
      offsite: f.offsite,
      offsiteCapped: f.offsiteCapped,
      totalFees: f.totalFees,
      cogs: o.cogs,
      shippingCost: o.shippingCost,
      net: net,
      marginPct: marginPct,
      effectiveFeePct: effectiveFeePct,
      breakEvenPrice: breakEven,
      breakEvenNet: breakEven === null ? null : etsyNetAt(breakEven, o),
      offsiteRate: o.offsiteRate
    };
  }

  function etsyNetAt(price, o) {
    var f = etsyFees({
      price: price,
      shipping: o.shipping,
      giftWrap: o.giftWrap,
      offsiteRate: o.offsiteRate,
      includeListing: o.includeListing
    });
    return f.orderTotal - f.totalFees - o.cogs - o.shippingCost;
  }

  /* ------------------------------------------------------------- Amazon KDP */
  /* Source: kdp.amazon.com/en_US/help/topic/G201834340 — US (Amazon.com) table.
   * Large trim = wider than 6.12 in or taller than 9 in.                     */
  var KDP_INK = {
    bw: {
      label: 'Black ink — cream or white paper',
      short: 'Black & white',
      flat: { regular: 2.3, large: 2.84 },
      base: { regular: 1.0, large: 1.0 },
      perPage: { regular: 0.012, large: 0.017 },
      flatMax: 110,
      minPages: 24,
      maxPages: 828
    },
    groundwood: {
      label: 'Black ink — groundwood paper',
      short: 'Black & white (groundwood)',
      flat: { regular: 2.23, large: 2.75 },
      base: { regular: 1.0, large: 1.0 },
      perPage: { regular: 0.0114, large: 0.0162 },
      flatMax: 112,
      minPages: 24,
      maxPages: 828
    },
    standard: {
      label: 'Standard color ink',
      short: 'Standard color',
      flat: null,
      base: { regular: 1.0, large: 1.0 },
      perPage: { regular: 0.0255, large: 0.0402 },
      flatMax: 0,
      minPages: 72,
      maxPages: 600
    },
    premium: {
      label: 'Premium color ink',
      short: 'Premium color',
      flat: { regular: 3.6, large: 4.2 },
      base: { regular: 1.0, large: 1.0 },
      perPage: { regular: 0.065, large: 0.08 },
      flatMax: 40,
      minPages: 24,
      maxPages: 828
    }
  };

  var KDP = {
    ROYALTY_LOW: 0.5,
    ROYALTY_HIGH: 0.6,
    HIGH_START: 9.99, /* Amazon.com: 50% at or below $9.98, 60% from $9.99 */
    MAX_LIST_PRICE: 250
  };

  function kdpPrintingCost(opts) {
    var spec = KDP_INK[opts.ink];
    if (!spec) return { ok: false, reason: 'Unknown ink type', cost: null };
    var trim = opts.trim === 'large' ? 'large' : 'regular';
    var pages = Math.round(num(opts.pages));
    if (!isFinite(pages) || pages <= 0) {
      return { ok: false, reason: 'Enter a page count.', cost: null, spec: spec, trim: trim };
    }
    if (pages < spec.minPages || pages > spec.maxPages) {
      return {
        ok: false,
        reason:
          spec.short + ' paperbacks on KDP allow ' + spec.minPages + '–' + spec.maxPages + ' pages.',
        cost: null,
        spec: spec,
        trim: trim
      };
    }
    var cost;
    if (spec.flat && pages <= spec.flatMax) {
      cost = spec.flat[trim];
    } else {
      cost = spec.base[trim] + pages * spec.perPage[trim];
    }
    return { ok: true, cost: round2(cost), spec: spec, trim: trim, pages: pages };
  }

  function kdpRoyaltyRate(price) {
    return num(price) >= KDP.HIGH_START - 1e-9 ? KDP.ROYALTY_HIGH : KDP.ROYALTY_LOW;
  }

  /* Minimum list price that still covers printing: printing / royalty rate,
   * rounded up to the cent, kept consistent with the 50%/60% price bands. */
  function kdpMinListPrice(printingCost) {
    if (!(printingCost > 0)) return null;
    var minAt50 = printingCost / KDP.ROYALTY_LOW;
    if (minAt50 <= KDP.HIGH_START - 0.01 + 1e-9) return ceilCent(minAt50);
    var minAt60 = ceilCent(printingCost / KDP.ROYALTY_HIGH);
    return Math.max(KDP.HIGH_START, minAt60);
  }

  function calcKdp(input) {
    var price = num(input.price);
    var warnings = [];
    var print = kdpPrintingCost({
      ink: input.ink || 'bw',
      trim: input.trim || 'regular',
      pages: input.pages
    });

    if (!print.ok) {
      return { ok: false, reason: print.reason, warnings: warnings, printing: null, royalty: null };
    }

    var priceOk = price >= KDP.HIGH_START - 1e-9 || price > 0;
    var rate = kdpRoyaltyRate(price);
    var minPrice = kdpMinListPrice(print.cost);
    if (price < minPrice) {
      warnings.push(
        'Below KDP\u2019s minimum list price of $' + minPrice.toFixed(2) + ' — KDP will not accept this price.'
      );
    }
    if (price > KDP.MAX_LIST_PRICE) {
      warnings.push('Above KDP\u2019s $250.00 maximum list price for Amazon.com paperbacks.');
    }
    if (!priceOk) warnings.push('Enter a list price to see the royalty.');

    var royalty = rate * price - print.cost;
    var royaltyRounded = round2(royalty);
    if (royaltyRounded < 0) {
      warnings.push('Printing costs are higher than the royalty at this price.');
    }

    /* Advertising: ACOS = ad cost as % of list price; CPC mode converts
     * cost-per-click into cost-per-sale using the click-to-sale rate. */
    var adMode = input.adMode || 'none';
    var adCost = 0;
    if (adMode === 'acos') {
      adCost = clamp0(num(input.acos)) / 100 * Math.max(price, 0);
    } else if (adMode === 'cpc') {
      var cvr = clamp0(num(input.cvr)) / 100;
      if (cvr > 0) adCost = clamp0(num(input.cpc)) / cvr;
      else if (num(input.cpc) > 0) {
        adCost = Infinity;
        warnings.push('Set a click-to-sale rate above 0% to estimate ad cost per sale.');
      }
    }
    var netAfterAds = royalty - adCost;
    var breakEvenAcos = price > 0 ? royalty / price : null;
    var roas = adCost > 0 && isFinite(adCost) ? price / adCost : null;

    return {
      ok: true,
      printing: print.cost,
      pages: print.pages,
      trim: print.trim,
      ink: input.ink || 'bw',
      inkLabel: print.spec.label,
      rate: rate,
      royalty: royalty,
      royaltyRounded: royaltyRounded,
      minPrice: minPrice,
      maxPrice: KDP.MAX_LIST_PRICE,
      adMode: adMode,
      adCost: adCost,
      netAfterAds: netAfterAds,
      breakEvenAcos: breakEvenAcos,
      roas: roas,
      warnings: warnings
    };
  }

  /* ------------------------------------------------------------------ POD */
  function calcPod(input) {
    var price = clamp0(num(input.price));
    var shipping = clamp0(num(input.shipping));
    var productCost = clamp0(num(input.productCost));
    var shippingCost = clamp0(num(input.shippingCost));
    var feePct = clamp0(num(input.feePct)) / 100;
    var fixedFee = clamp0(num(input.fixedFee));
    var adSpend = clamp0(num(input.adSpend));
    var orders = clamp0(num(input.orders));

    var revenue = price + shipping;
    var platformFee = revenue * feePct;
    var totalFees = platformFee + fixedFee;
    var variableCost = productCost + shippingCost + totalFees;
    var contribution = revenue - variableCost;
    var net = contribution - adSpend;
    var marginPct = revenue > 0 ? net / revenue : null;
    var roas = adSpend > 0 ? revenue / adSpend : null;
    var breakEvenRoas = contribution > 0 ? revenue / contribution : null;
    var warnings = [];
    if (net < 0) warnings.push('Ad spend is above your contribution margin — this order loses money.');
    if (adSpend === 0) warnings.push('No ad spend entered, so ROAS is not applicable.');

    return {
      revenue: revenue,
      platformFee: platformFee,
      fixedFee: fixedFee,
      totalFees: totalFees,
      productCost: productCost,
      shippingCost: shippingCost,
      variableCost: variableCost,
      contribution: contribution,
      net: net,
      marginPct: marginPct,
      roas: roas,
      breakEvenRoas: breakEvenRoas,
      maxCpa: Math.max(0, contribution),
      orders: orders,
      monthlyRevenue: revenue * orders,
      monthlyNet: net * orders,
      warnings: warnings
    };
  }

  return {
    round2: round2,
    ceilCent: ceilCent,
    bisect: bisect,
    ETSY: ETSY,
    KDP: KDP,
    KDP_INK: KDP_INK,
    calcEtsy: calcEtsy,
    etsyNetAt: etsyNetAt,
    calcKdp: calcKdp,
    kdpPrintingCost: kdpPrintingCost,
    kdpRoyaltyRate: kdpRoyaltyRate,
    kdpMinListPrice: kdpMinListPrice,
    calcPod: calcPod
  };
});
