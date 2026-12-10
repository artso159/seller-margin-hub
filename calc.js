/*!
 * Seller Margin Hub — calculation engine
 * Pure functions, no DOM. Verified against official fee schedules:
 *   Etsy:       help.etsy.com (Fees & Taxes, Payment Processing Fees, Offsite Ads)
 *   KDP:        kdp.amazon.com/en_US/help/topic/G201834340 (printing cost)
 *               kdp.amazon.com/en_US/help/topic/G201834330 (paperback royalty)
 *   Shopify:    shopify.com/pricing (plan prices, online card rates, third-party fees)
 *   TikTok Shop: seller-us.tiktok.com Seller University — Referral Fees by Category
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

  /* -------------------------------------------------------------- Shopify */
  /* Source: shopify.com/pricing (US, read 2026-12-10).
   * Online standard card rate, premium card rate, the 30¢ per-transaction
   * fixed fee, and the third-party payment provider fee charged when a store
   * does not use Shopify Payments. Plan prices are the monthly and yearly
   * rates shown for the US.                                              */
  var SHOPIFY = {
    INTERNATIONAL_CARD_SURCHARGE: 0.01,
    PLANS: {
      basic: {
        label: 'Basic',
        monthly: 39,
        yearly: 29,
        card: 0.029,
        premiumCard: 0.035,
        fixed: 0.3,
        thirdParty: 0.02
      },
      grow: {
        label: 'Grow',
        monthly: 105,
        yearly: 89,
        card: 0.027,
        premiumCard: 0.033,
        fixed: 0.3,
        thirdParty: 0.01
      },
      advanced: {
        label: 'Advanced',
        monthly: 399,
        yearly: 359,
        card: 0.025,
        premiumCard: 0.031,
        fixed: 0.3,
        thirdParty: 0.006
      }
    }
  };

  /* Card rate for a payment option:
   *   shopify-standard / shopify-premium / shopify-international / third-party */
  function shopifyCardRate(planKey, method) {
    var plan = SHOPIFY.PLANS[planKey] || SHOPIFY.PLANS.basic;
    if (method === 'third-party') return 0;
    if (method === 'shopify-premium') return plan.premiumCard;
    if (method === 'shopify-international') {
      return plan.card + SHOPIFY.INTERNATIONAL_CARD_SURCHARGE;
    }
    return plan.card;
  }

  function shopifyFees(o) {
    var plan = SHOPIFY.PLANS[o.plan] || SHOPIFY.PLANS.basic;
    var orderTotal = o.price + o.shipping;
    var cardRate = shopifyCardRate(o.plan, o.method);
    var usesShopifyPayments = o.method !== 'third-party';

    /* Shopify Payments: percentage + 30¢ per order. */
    var processing = usesShopifyPayments ? orderTotal * cardRate + plan.fixed : 0;

    /* Third-party gateway: Shopify's per-plan third-party fee on the order,
     * plus whatever the outside gateway charges (user-supplied). */
    var thirdPartyFee = usesShopifyPayments ? 0 : orderTotal * plan.thirdParty;
    var gatewayFee = usesShopifyPayments ? 0 : orderTotal * o.gatewayRate + o.gatewayFixed;

    return {
      orderTotal: orderTotal,
      cardRate: cardRate,
      usesShopifyPayments: usesShopifyPayments,
      processing: processing,
      thirdPartyFee: thirdPartyFee,
      gatewayFee: gatewayFee,
      totalFees: processing + thirdPartyFee + gatewayFee,
      thirdPartyRate: plan.thirdParty,
      plan: plan
    };
  }

  function calcShopify(input) {
    var planKey = SHOPIFY.PLANS[input.plan] ? input.plan : 'basic';
    var method = input.method || 'shopify-standard';
    var o = {
      plan: planKey,
      method: method,
      price: clamp0(num(input.price)),
      shipping: clamp0(num(input.shipping)),
      cogs: clamp0(num(input.cogs)),
      shippingCost: clamp0(num(input.shippingCost)),
      gatewayRate: clamp0(num(input.gatewayRate)) / 100,
      gatewayFixed: clamp0(num(input.gatewayFixed)),
      orders: clamp0(num(input.orders)),
      billing: input.billing === 'yearly' ? 'yearly' : 'monthly'
    };
    var f = shopifyFees(o);
    var net = f.orderTotal - f.totalFees - o.cogs - o.shippingCost;
    var marginPct = o.price > 0 ? net / o.price : null;
    var effectiveFeePct = f.orderTotal > 0 ? f.totalFees / f.orderTotal : null;

    /* Subscription cost per order and monthly profit at the given volume. */
    var subscription = f.plan[o.billing];
    var subscriptionPerOrder = o.orders > 0 ? subscription / o.orders : null;
    var monthlyNet = o.orders > 0 ? net * o.orders - subscription : null;

    /* Break-even item price: fees, COGS and postage exactly covered. */
    var breakEven = null;
    var priceAtZero = bisect(function (p) {
      return shopifyNetAt(p, o);
    }, 0, 100000);
    if (isFinite(priceAtZero) && priceAtZero > 0) {
      breakEven = Math.max(0, round2(priceAtZero));
      var guard = 0;
      while (shopifyNetAt(breakEven, o) < 0 && guard < 10) {
        breakEven = round2(breakEven + 0.01);
        guard++;
      }
    } else if (priceAtZero <= 0) {
      breakEven = 0;
    }

    /* What every plan would net on this same order — the upgrade maths. */
    var comparison = Object.keys(SHOPIFY.PLANS).map(function (key) {
      var p = SHOPIFY.PLANS[key];
      var pf = shopifyFees({
        plan: key,
        method: method,
        price: o.price,
        shipping: o.shipping,
        gatewayRate: o.gatewayRate,
        gatewayFixed: o.gatewayFixed
      });
      var planNet = pf.orderTotal - pf.totalFees - o.cogs - o.shippingCost;
      var subCost = p[o.billing];
      return {
        key: key,
        label: p.label,
        cardRate: pf.cardRate,
        totalFees: pf.totalFees,
        net: planNet,
        subscription: subCost,
        subscriptionPerOrder: o.orders > 0 ? subCost / o.orders : null,
        monthlyNet: o.orders > 0 ? planNet * o.orders - subCost : null
      };
    });

    return {
      plan: planKey,
      planLabel: f.plan.label,
      method: method,
      billing: o.billing,
      orderTotal: f.orderTotal,
      cardRate: f.cardRate,
      processing: f.processing,
      thirdPartyFee: f.thirdPartyFee,
      thirdPartyRate: f.thirdPartyRate,
      gatewayFee: f.gatewayFee,
      totalFees: f.totalFees,
      cogs: o.cogs,
      shippingCost: o.shippingCost,
      net: net,
      marginPct: marginPct,
      effectiveFeePct: effectiveFeePct,
      breakEvenPrice: breakEven,
      subscription: subscription,
      subscriptionPerOrder: subscriptionPerOrder,
      monthlyNet: monthlyNet,
      orders: o.orders,
      comparison: comparison
    };
  }

  function shopifyNetAt(price, o) {
    var f = shopifyFees({
      plan: o.plan,
      method: o.method,
      price: price,
      shipping: o.shipping,
      gatewayRate: o.gatewayRate,
      gatewayFixed: o.gatewayFixed
    });
    return f.orderTotal - f.totalFees - o.cogs - o.shippingCost;
  }

  /* ---------------------------------------------------------- TikTok Shop */
  /* Source: seller-us.tiktok.com/university — Referral Fees by Category
   * (page updated 2026-12-01): 6% for most categories, 5% for fine-jewelry
   * sub-categories and all Pre-Owned. Fee base = customer payment + platform
   * discount − tax, and it includes shipping the customer pays.
   * Affiliate commission is set by the seller (1%–80%) and is paid to the
   * creator on the item revenue, without shipping or tax.                  */
  var TIKTOK = {
    STANDARD_RATE: 0.06,
    REDUCED_RATE: 0.05,
    AFFILIATE_MIN: 0.01,
    AFFILIATE_MAX: 0.8,
    HIGH_VALUE_THRESHOLD: 10000,
    HIGH_VALUE_RATE: 0.029
  };

  function calcTiktok(input) {
    var o = {
      price: clamp0(num(input.price)),
      shipping: clamp0(num(input.shipping)),
      referralRate: clamp0(num(input.referralRate)),
      affiliateRate: clamp0(num(input.affiliateRate)) / 100,
      cogs: clamp0(num(input.cogs)),
      shippingCost: clamp0(num(input.shippingCost)),
      adSpend: clamp0(num(input.adSpend)),
      orders: clamp0(num(input.orders))
    };
    var base = o.price + o.shipping;
    var referral = base * o.referralRate;
    var affiliate = o.price * o.affiliateRate;
    var net = base - referral - affiliate - o.cogs - o.shippingCost - o.adSpend;
    var marginPct = o.price > 0 ? net / o.price : null;
    var effectiveFeePct = base > 0 ? (referral + affiliate) / base : null;

    /* Break-even price: what the item must sell for to keep $0 after the
     * referral fee, creator commission, product cost, postage and ads. */
    var breakEvenPrice = null;
    var fixedPart = o.cogs + o.shippingCost + o.adSpend - o.shipping * (1 - o.referralRate);
    var variablePart = 1 - o.referralRate - o.affiliateRate;
    if (variablePart > 0.0001) {
      breakEvenPrice = Math.max(0, ceilCent(fixedPart / variablePart));
      var guard = 0;
      while (tiktokNetAt(breakEvenPrice, o) < 0 && guard < 10) {
        breakEvenPrice = round2(breakEvenPrice + 0.01);
        guard++;
      }
    }

    /* Highest creator commission that still leaves a profit at this price. */
    var headroom = base - referral - o.cogs - o.shippingCost - o.adSpend;
    var breakEvenAffiliate = o.price > 0 ? headroom / o.price : null;

    var warnings = [];
    if (o.affiliateRate > 0 && o.affiliateRate < TIKTOK.AFFILIATE_MIN) {
      warnings.push('TikTok Shop affiliate commission must be at least 1%.');
    }
    if (o.affiliateRate > TIKTOK.AFFILIATE_MAX) {
      warnings.push('TikTok Shop caps affiliate commission at 80%.');
    }
    if (net < 0) warnings.push('This order loses money — the fees and costs are above what the buyer pays.');
    if (base > TIKTOK.HIGH_VALUE_THRESHOLD && o.referralRate >= TIKTOK.STANDARD_RATE) {
      warnings.push(
        'Orders above $10,000 can qualify for the 2.9% high-value rate on the portion above the threshold — check the current policy.'
      );
    }

    return {
      feeBase: base,
      referralRate: o.referralRate,
      referralFee: referral,
      affiliateRate: o.affiliateRate,
      affiliateFee: affiliate,
      cogs: o.cogs,
      shippingCost: o.shippingCost,
      shippingCharged: o.shipping,
      adSpend: o.adSpend,
      net: net,
      marginPct: marginPct,
      effectiveFeePct: effectiveFeePct,
      breakEvenPrice: breakEvenPrice,
      breakEvenAffiliate: breakEvenAffiliate,
      orders: o.orders,
      monthlyRevenue: base * o.orders,
      monthlyNet: net * o.orders,
      warnings: warnings
    };
  }

  function tiktokNetAt(price, o) {
    var base = price + o.shipping;
    return base - base * o.referralRate - price * o.affiliateRate - o.cogs - o.shippingCost - o.adSpend;
  }

  /* ----------------------------------------------------------------- eBay */
  /* Source: ebay.com Seller Center — Understanding selling fees, and the
   * Selling fees help page (US, read 2026-12-10):
   *   Most categories        13.6% up to $7,500 per item, 2.35% above
   *   Books, movies, music   15.3% up to $7,500 per item, 2.35% above
   *   Trading cards          13.25% up to $7,500 per item, 2.35% above
   *   Sneakers over $150     8% of the sale, no per-order fee
   *   Jewelry & watches      15% up to $5,000, then 9% of the whole sale
   *   Per-order fee          $0.30 for orders of $10.00 or less, $0.40 above
   *   Insertion fee          first 250 listings a month free, then $0.35
   *   Promoted Listings      seller-set ad rate on the total sale, charged
   *                          only when the promoted item sells
   * The fee base is the total amount of the sale: item + handling + shipping
   * charged to the buyer (and sales tax, which this tool leaves out).      */
  var EBAY = {
    CATEGORIES: {
      most: { label: 'Most categories', rate: 0.136, threshold: 7500, above: 0.0235 },
      books: { label: 'Books, movies & music', rate: 0.153, threshold: 7500, above: 0.0235 },
      trading: { label: 'Trading cards', rate: 0.1325, threshold: 7500, above: 0.0235 },
      sneakers: { label: 'Sneakers over $150', rate: 0.08, threshold: 150, noPerOrder: true },
      jewelry: { label: 'Jewelry & watches', rate: 0.15, threshold: 5000, above: 0.09 },
      custom: { label: 'Custom category rate', rate: 0.136, threshold: 7500, above: 0.0235 }
    },
    PER_ORDER_LOW: 0.3,
    PER_ORDER_HIGH: 0.4,
    PER_ORDER_BREAK: 10,
    INSERTION_FEE: 0.35
  };

  /* One item's fee parts at a given sale total (item + shipping charged). */
  function ebayFees(o) {
    var cat = EBAY.CATEGORIES[o.category] || EBAY.CATEGORIES.most;
    var total = o.total;
    var rate = cat.rate;
    if (o.category === 'custom') rate = o.customRate;

    var fvf;
    if (o.category === 'sneakers' && total < cat.threshold) {
      /* Under $150 the normal most-categories rate applies. */
      var base = EBAY.CATEGORIES.most;
      fvf = Math.min(total, base.threshold) * base.rate;
      if (total > base.threshold) fvf += (total - base.threshold) * base.above;
    } else if (o.category === 'jewelry') {
      /* 15% up to $5,000, but 9% on the whole sale once it is above $5,000. */
      fvf = total <= cat.threshold ? total * rate : total * cat.above;
    } else if (cat.above !== undefined && o.category !== 'custom') {
      fvf = Math.min(total, cat.threshold) * rate;
      if (total > cat.threshold) fvf += (total - cat.threshold) * cat.above;
    } else {
      fvf = total * rate;
    }

    var noPerOrder = o.category === 'sneakers' && total >= cat.threshold;
    var perOrder = noPerOrder ? 0 : total <= EBAY.PER_ORDER_BREAK ? EBAY.PER_ORDER_LOW : EBAY.PER_ORDER_HIGH;
    var ad = total * o.adRate;
    var insertion = o.includeInsertion ? EBAY.INSERTION_FEE : 0;

    return {
      category: o.category,
      rate: rate,
      fvf: fvf,
      perOrder: perOrder,
      noPerOrder: noPerOrder,
      ad: ad,
      insertion: insertion,
      totalFees: fvf + perOrder + ad + insertion
    };
  }

  function calcEbay(input) {
    var category = EBAY.CATEGORIES[input.category] ? input.category : 'most';
    var o = {
      category: category,
      customRate: clamp0(num(input.customRate)) / 100,
      total: clamp0(num(input.price)) + clamp0(num(input.shipping)),
      price: clamp0(num(input.price)),
      shipping: clamp0(num(input.shipping)),
      cogs: clamp0(num(input.cogs)),
      shippingCost: clamp0(num(input.shippingCost)),
      adRate: clamp0(num(input.adRate)) / 100,
      includeInsertion: !!input.includeInsertion
    };
    var f = ebayFees(o);
    var net = o.total - f.totalFees - o.cogs - o.shippingCost;
    var marginPct = o.price > 0 ? net / o.price : null;
    var effectiveFeePct = o.total > 0 ? f.totalFees / o.total : null;

    var warnings = [];
    if (o.total <= 0) warnings.push('Enter an item price to see the fees.');
    if (o.category === 'sneakers' && o.total > 0 && o.total < 150) {
      warnings.push('Below $150 a sneaker sale pays the most-categories rate (13.6% + the per-order fee), not the 8% sneaker rate.');
    }
    if (net < 0) warnings.push('This sale loses money after fees and your costs.');

    /* Break-even item price: where net = 0 with shipping charged held fixed. */
    var breakEven = null;
    var atZero = bisect(function (p) {
      return ebayNetAt(p, o);
    }, 0, 100000);
    if (isFinite(atZero) && atZero > 0) {
      breakEven = Math.max(0, round2(atZero));
      var guard = 0;
      while (ebayNetAt(breakEven, o) < 0 && guard < 10) {
        breakEven = round2(breakEven + 0.01);
        guard++;
      }
    } else if (atZero <= 0) {
      breakEven = 0;
    }

    /* Highest Promoted Listings ad rate that still leaves $0 profit. */
    var headroom = o.total - f.fvf - f.perOrder - f.insertion - o.cogs - o.shippingCost;
    var maxAdRate = o.total > 0 ? headroom / o.total : null;

    return {
      category: category,
      categoryLabel: (EBAY.CATEGORIES[category] || EBAY.CATEGORIES.most).label,
      total: o.total,
      price: o.price,
      shipping: o.shipping,
      cogs: o.cogs,
      shippingCost: o.shippingCost,
      rate: f.rate,
      fvf: f.fvf,
      perOrder: f.perOrder,
      noPerOrder: f.noPerOrder,
      ad: f.ad,
      adRate: o.adRate,
      insertion: f.insertion,
      totalFees: f.totalFees,
      net: net,
      marginPct: marginPct,
      effectiveFeePct: effectiveFeePct,
      breakEvenPrice: breakEven,
      maxAdRate: maxAdRate,
      warnings: warnings
    };
  }

  function ebayNetAt(price, o) {
    var f = ebayFees({
      category: o.category,
      customRate: o.customRate,
      total: price + o.shipping,
      adRate: o.adRate,
      includeInsertion: o.includeInsertion
    });
    return price + o.shipping - f.totalFees - o.cogs - o.shippingCost;
  }

  /* -------------------------------------------------------- Amazon FBA */
  /* Sources: sell.amazon.com/pricing (referral fees, US, read 2026-12-10) and
   * the 2026 US FBA fulfillment rate card effective 15 January 2026, with the
   * 3.5% fuel and logistics surcharge added to fulfillment fees since 17 April
   * 2026 and the holiday peak card (15 Oct 2026 – 14 Jan 2027). Standard-size
   * tiers only; bulky and extra-large units are outside this calculator.
   * Fulfillment fee table: [max oz in band] -> [under $10, $10–$50, over $50]. */
  var FBA = {
    REFERRAL_MIN: 0.3,
    SURCHARGE: 0.035,
    PRO_MONTHLY: 39.99,
    INDIVIDUAL_PER_ITEM: 0.99,
    CLOSING_FEE_MEDIA: 1.8,
    CATEGORIES: {
      most: { label: 'Most categories', rate: 0.15, closing: 0 },
      electronics: { label: 'Consumer electronics & computers', rate: 0.08, closing: 0 },
      automotive: { label: 'Automotive & industrial', rate: 0.12, closing: 0 },
      clothing: { label: 'Clothing & accessories (5/10/17%)', rate: 0.17, bands: true, closing: 0 },
      media: { label: 'Books, music, video', rate: 0.15, closing: 1.8 },
      accessories: { label: 'Amazon Device Accessories', rate: 0.45, closing: 0 }
    },
    SMALL_STANDARD: {
      bands: [2, 4, 6, 8, 10, 12, 14, 16],
      rates: [
        [2.43, 3.32, 3.58], [2.49, 3.42, 3.68], [2.56, 3.45, 3.71], [2.66, 3.54, 3.8],
        [2.77, 3.68, 3.94], [2.82, 3.78, 4.04], [2.92, 3.91, 4.17], [2.95, 3.96, 4.22]
      ]
    },
    LARGE_STANDARD: {
      bands: [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48],
      rates: [
        [2.91, 3.73, 3.99], [3.13, 3.95, 4.21], [3.38, 4.2, 4.46], [3.78, 4.6, 4.86],
        [4.22, 5.04, 5.3], [4.6, 5.42, 5.68], [4.75, 5.57, 5.83], [5.0, 5.82, 6.08],
        [5.1, 5.92, 6.18], [5.28, 6.1, 6.36], [5.44, 6.26, 6.52], [5.85, 6.67, 6.93]
      ],
      over: [6.15, 6.97, 7.23]
    },
    SMALL_STANDARD_PEAK: {
      rates: [
        [2.62, 3.51, 3.77], [2.68, 3.61, 3.87], [2.76, 3.65, 3.91], [2.86, 3.74, 4.0],
        [2.98, 3.89, 4.15], [3.03, 3.99, 4.25], [3.14, 4.13, 4.39], [3.17, 4.18, 4.44]
      ]
    },
    LARGE_STANDARD_PEAK: {
      rates: [
        [3.15, 3.97, 4.23], [3.39, 4.21, 4.47], [3.66, 4.48, 4.74], [4.07, 4.89, 5.15],
        [4.52, 5.34, 5.6], [4.91, 5.73, 5.99], [5.07, 5.89, 6.15], [5.33, 6.15, 6.41],
        [5.47, 6.29, 6.55], [5.67, 6.49, 6.75], [5.84, 6.66, 6.92], [6.26, 7.08, 7.34]
      ],
      over: [6.69, 7.51, 7.77]
    },
    STORAGE_PER_CUFT: { standard: [0.78, 2.4] }
  };

  /* Fulfillment fee before the surcharge, plus the band it used. */
  function fbaFulfillment(o) {
    var large = o.size === 'large';
    var base = large ? FBA.LARGE_STANDARD : FBA.SMALL_STANDARD;
    var peak = large ? FBA.LARGE_STANDARD_PEAK : FBA.SMALL_STANDARD_PEAK;
    var table = o.peak ? peak.rates : base.rates;
    var priceCol = o.price < 10 ? 0 : o.price <= 50 ? 1 : 2;
    var weight = Math.max(0, o.weightOz);
    var maxOz = large ? 48 : 16;

    var fee = null;
    var band = '';
    for (var i = 0; i < base.bands.length; i++) {
      if (weight <= base.bands[i]) {
        fee = table[i][priceCol];
        band = (i === 0 ? 'up to ' : 'over ' + base.bands[i - 1] + ' to ') + base.bands[i] + ' oz';
        break;
      }
    }
    if (fee === null) {
      var overTable = o.peak ? peak.over : base.over;
      fee = overTable[priceCol] + Math.ceil((weight - maxOz) / 4) * 0.08;
      band = 'over ' + maxOz + ' oz (+$0.08 per 4 oz)';
    }
    return {
      base: round2(fee),
      band: band,
      priceBand: o.price < 10 ? 'under $10' : o.price <= 50 ? '$10–$50' : 'over $50',
      tier: large ? 'Large standard' : 'Small standard',
      weightOz: weight,
      overweight: weight > maxOz
    };
  }

  /* Clothing is banded on the whole price: 5% to $15, 10% to $20, 17% above. */
  function fbaReferral(price, cat) {
    if (!(price > 0)) return 0;
    var rate = cat.rate;
    if (cat.bands) rate = price <= 15 ? 0.05 : price <= 20 ? 0.10 : 0.17;
    return Math.max(price * rate, FBA.REFERRAL_MIN);
  }

  function calcFba(input) {
    var cat = FBA.CATEGORIES[input.category] || FBA.CATEGORIES.most;
    var o = {
      price: clamp0(num(input.price)),
      cogs: clamp0(num(input.cogs)),
      size: input.size === 'large' ? 'large' : 'small',
      weightOz: clamp0(num(input.weightOz)),
      category: input.category || 'most',
      peak: !!input.peak,
      surcharge: input.surcharge !== false,
      storage: clamp0(num(input.storage)),
      inbound: clamp0(num(input.inbound)),
      plan: input.plan === 'individual' ? 'individual' : 'professional',
      orders: clamp0(num(input.orders))
    };
    var fulfill = fbaFulfillment(o);
    var referral = fbaReferral(o.price, cat);
    var fulfillment = round2(fulfill.base * (o.surcharge ? 1 + FBA.SURCHARGE : 1));
    var closing = cat.closing;
    var planFee = o.plan === 'individual'
      ? FBA.INDIVIDUAL_PER_ITEM
      : o.orders > 0 ? FBA.PRO_MONTHLY / o.orders : 0;
    var totalFees = referral + fulfillment + closing + o.storage + o.inbound + planFee;
    var net = o.price - totalFees - o.cogs;
    var marginPct = o.price > 0 ? net / o.price : null;
    var roi = o.cogs > 0 ? net / o.cogs : null;
    var totalCost = o.cogs + totalFees;
    var roiOnTotal = totalCost > 0 ? net / totalCost : null;

    var warnings = [];
    if (o.price <= 0) warnings.push('Enter a sale price to see the fees.');
    if (o.size === 'small' && o.weightOz > 16) warnings.push('Small standard stops at 16 oz — at that weight Amazon bills the large-standard tier.');
    if (o.size === 'large' && o.weightOz > 320) warnings.push('Over 20 lb the unit leaves standard size; bulky fees are not modelled here.');
    if (net < 0) warnings.push('Fees and product cost are above the sale price — this unit loses money.');
    if (o.plan === 'professional' && o.orders <= 0) warnings.push('Enter units sold per month to spread the $39.99 Professional subscription.');

    var breakEven = null;
    var atZero = bisect(function (p) {
      return fbaNetAt(p, o);
    }, 0, 100000);
    if (isFinite(atZero) && atZero > 0) {
      breakEven = Math.max(0, round2(atZero));
      var guard = 0;
      while (fbaNetAt(breakEven, o) < 0 && guard < 10) {
        breakEven = round2(breakEven + 0.01);
        guard++;
      }
    } else if (atZero <= 0) {
      breakEven = 0;
    }

    return {
      price: o.price,
      cogs: o.cogs,
      size: o.size,
      weightOz: o.weightOz,
      category: o.category,
      categoryLabel: cat.label,
      referralRate: o.price > 0 ? referral / o.price : cat.rate,
      referral: referral,
      fulfillmentBase: fulfill.base,
      fulfillment: fulfillment,
      band: fulfill.band,
      tier: fulfill.tier,
      priceBand: fulfill.priceBand,
      surcharge: o.surcharge,
      surchargeAmount: round2(fulfillment - fulfill.base),
      peak: o.peak,
      closing: closing,
      storage: o.storage,
      inbound: o.inbound,
      plan: o.plan,
      planFee: planFee,
      orders: o.orders,
      totalFees: totalFees,
      net: net,
      marginPct: marginPct,
      roi: roi,
      roiOnTotal: roiOnTotal,
      breakEvenPrice: breakEven,
      maxProductCost: o.price - totalFees,
      monthlyProfit: o.orders > 0 ? net * o.orders : null,
      warnings: warnings
    };
  }

  function fbaNetAt(price, o) {
    var cat = FBA.CATEGORIES[o.category] || FBA.CATEGORIES.most;
    var fulfill = fbaFulfillment({ size: o.size, weightOz: o.weightOz, price: price, peak: o.peak });
    var referral = fbaReferral(price, cat);
    var fulfillment = round2(fulfill.base * (o.surcharge ? 1 + FBA.SURCHARGE : 1));
    var planFee = o.plan === 'individual'
      ? FBA.INDIVIDUAL_PER_ITEM
      : o.orders > 0 ? FBA.PRO_MONTHLY / o.orders : 0;
    return price - referral - fulfillment - cat.closing - o.storage - o.inbound - planFee - o.cogs;
  }

  /* ------------------------------------------------------ Break-even ROAS */
  /* Contribution before ads, break-even ROAS, target-profit ROAS and the
   * maximum cost per acquisition. ROAS is ad-attributed revenue ÷ ad spend. */
  function calcRoas(input) {
    var price = clamp0(num(input.price));
    var shipping = clamp0(num(input.shipping));
    var cogs = clamp0(num(input.cogs));
    var shippingCost = clamp0(num(input.shippingCost));
    var feePct = clamp0(num(input.feePct)) / 100;
    var fixedFee = clamp0(num(input.fixedFee));
    var returnRate = Math.min(clamp0(num(input.returnRate)) / 100, 0.99);
    var returnShipping = clamp0(num(input.returnShipping));
    var targetMargin = Math.min(clamp0(num(input.targetMargin)) / 100, 0.99);
    var actualRoas = clamp0(num(input.actualRoas));
    var orders = clamp0(num(input.orders));

    var grossRevenue = price + shipping;
    var revenue = grossRevenue * (1 - returnRate);
    var fees = revenue * feePct + fixedFee;
    var returnsCost = returnShipping * returnRate;
    var totalCosts = cogs + shippingCost + fees + returnsCost;
    var contribution = revenue - totalCosts;
    var marginPct = revenue > 0 ? contribution / revenue : null;

    var breakEvenRoas = contribution > 0 ? revenue / contribution : null;
    var targetRoas = null;
    if (contribution > targetMargin * revenue && revenue > 0) {
      targetRoas = revenue / (contribution - targetMargin * revenue);
    }
    var maxCpa = Math.max(0, contribution);

    var adSpendPerOrder = actualRoas > 0 ? revenue / actualRoas : null;
    var profitPerOrder = adSpendPerOrder === null ? null : contribution - adSpendPerOrder;
    var profitMargin = profitPerOrder !== null && revenue > 0 ? profitPerOrder / revenue : null;
    var monthlyRevenue = orders > 0 ? revenue * orders : null;
    var monthlyAdSpend = orders > 0 && adSpendPerOrder !== null ? adSpendPerOrder * orders : null;
    var monthlyProfit = orders > 0 && profitPerOrder !== null ? profitPerOrder * orders : null;

    var warnings = [];
    if (revenue <= 0) warnings.push('Enter a price to see the margin.');
    if (contribution <= 0) warnings.push('Contribution before ads is zero or negative — no ad spend can be profitable at this price.');
    if (profitPerOrder !== null && profitPerOrder < 0) warnings.push('At this ROAS the ads spend more than the order contributes: every ad-driven order loses money.');
    if (orders <= 0) warnings.push('Enter your monthly order volume for the monthly projection.');

    return {
      grossRevenue: grossRevenue,
      revenue: revenue,
      returnRate: returnRate,
      fees: fees,
      cogs: cogs,
      shippingCost: shippingCost,
      returnsCost: returnsCost,
      totalCosts: totalCosts,
      contribution: contribution,
      marginPct: marginPct,
      breakEvenRoas: breakEvenRoas,
      targetMargin: targetMargin,
      targetRoas: targetRoas,
      maxCpa: maxCpa,
      actualRoas: actualRoas > 0 ? actualRoas : null,
      adSpendPerOrder: adSpendPerOrder,
      profitPerOrder: profitPerOrder,
      profitMargin: profitMargin,
      orders: orders,
      monthlyRevenue: monthlyRevenue,
      monthlyAdSpend: monthlyAdSpend,
      monthlyProfit: monthlyProfit,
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
    SHOPIFY: SHOPIFY,
    TIKTOK: TIKTOK,
    calcEtsy: calcEtsy,
    etsyNetAt: etsyNetAt,
    calcKdp: calcKdp,
    kdpPrintingCost: kdpPrintingCost,
    kdpRoyaltyRate: kdpRoyaltyRate,
    kdpMinListPrice: kdpMinListPrice,
    calcShopify: calcShopify,
    shopifyCardRate: shopifyCardRate,
    shopifyNetAt: shopifyNetAt,
    calcTiktok: calcTiktok,
    tiktokNetAt: tiktokNetAt,
    EBAY: EBAY,
    calcEbay: calcEbay,
    ebayNetAt: ebayNetAt,
    FBA: FBA,
    calcFba: calcFba,
    fbaFulfillment: fbaFulfillment,
    fbaNetAt: fbaNetAt,
    calcRoas: calcRoas,
    calcPod: calcPod
  };
});
