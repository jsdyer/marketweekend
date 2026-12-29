import { norm } from "./ui.mjs";

export const types = [
  { key: "farmers market, one day", name: "Farmers’ markets", period: "One day" },
  { key: "craft show, whole show", name: "Craft shows", period: "Whole show" },
  { key: "convention artist table, whole show", name: "Artist tables", period: "Whole convention" },
];

const dollars = new Intl.NumberFormat("en-CA", {
  style: "currency", currency: "CAD", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
export const money = n => Number.isInteger(n) ? dollars.format(n) : n.toLocaleString("en-CA", {
  style: "currency", currency: "CAD", minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const cents = n => Math.round(n * 100);
export const sales = (fee, margin) =>
  cents(margin) > 0 && Number.isFinite(+margin) ? Math.ceil(cents(fee) / cents(margin)) : null;
export const normalize = s => norm(s).replace(/(\d)\s*[x×]\s*(?=\d)/g, "$1x");
export function median(rows) {
  if (!rows.length) return null;
  const values = rows.map(row => cents(row.fee_compared_cad)).sort((a, b) => a - b);
  const half = Math.floor(values.length / 2);
  return (values[half] + values[Math.ceil(values.length / 2) - 1]) / 200;
}

export function select(rows, { type, region, search, budget, year, days, tax, sort }) {
  const query = normalize(search);
  const name = (a, b) => a.event.localeCompare(b.event, "en-CA");
  const by = {
    event: name,
    town: (a, b) => a.town.localeCompare(b.town, "en-CA"),
    high: (a, b) => b.fee_compared_cad - a.fee_compared_cad,
    low: (a, b) => a.fee_compared_cad - b.fee_compared_cad,
    checked: (a, b) => b.checked.localeCompare(a.checked),
  };
  return rows.filter(row =>
    row.type === type && (!region || row.province === region)
    && (!year || row.fee_year === year) && (!days || row.days === +days)
    && (!tax || row.sales_tax === tax)
    && (!budget || row.fee_compared_cad <= +budget)
    && (!query || normalize([row.event, row.town, row.space].join(" ")).includes(query))
  ).sort((a, b) => (by[sort] || name)(a, b) || name(a, b));
}

// Compare a matched event within its own pricing basis. No price trend from
// a different package, a tax clarification, a name change or a new check date.
export function difference(row, prior) {
  if (!prior) return "New listing in this edition";
  const terms = [];
  if (row.days !== prior.days) terms.push("duration");
  if (normalize(row.space) !== normalize(prior.space)) terms.push("space");
  if (row.sales_tax !== prior.sales_tax) terms.push("tax");
  const previous = money(prior.fee_compared_cad);
  if (terms.length) {
    return `Changed ${terms.join(", ")} · previously ${previous} for ${prior.days}d, ${prior.space || "space unspecified"}, tax ${prior.sales_tax}`;
  }
  const delta = cents(row.fee_compared_cad) - cents(prior.fee_compared_cad);
  if (row.fee_year !== prior.fee_year) return `Fee year updated from ${prior.fee_year} · previously ${previous}`;
  if (delta && row.fee_year === "no year") return `Undated listing · previously ${previous}`;
  if (delta) return `Guide edit · ${previous} → ${money(row.fee_compared_cad)} (${delta > 0 ? "+" : "−"}${money(Math.abs(delta) / 100)})`;
  if (row.fee_posted_cad !== prior.fee_posted_cad) return "Posted fee changed from " + money(prior.fee_posted_cad);
  if (row.source !== prior.source) return "Organizer link updated";
  return "";
}

export function compare(current, before) {
  const prior = new Map(before.map(row => [row.key, row]));
  const updates = new Map();
  for (const row of current) {
    const change = difference(row, prior.get(row.key));
    if (change) updates.set(row.key, change);
    prior.delete(row.key);
  }
  return { updates, absent: [...prior.values()] };
}

// Pin publisher-supplied examples to their original listings. They never enter
// the edition index, search, medians or change counts.
export function feeExamples(earlier, baseline) {
  return earlier.map(item => {
    const listing = baseline.find(row => row.key === item.key && row.fee_year === item.reference_year);
    if (!listing || listing.event !== item.event) throw Error("Missing reference listing.");
    const tax = item.hst_percent;
    const extra = tax != null && listing.sales_tax === "extra";
    const gross = price => Math.round(cents(price) * (100 + tax) / 100) / 100;
    if (extra && gross(listing.fee_posted_cad) !== listing.fee_compared_cad) {
      throw Error("Tax calculation disagrees with reference listing.");
    }
    const comparable = extra && /^\d{4}$/.test(item.fee_year)
      && /^\d{4}$/.test(listing.fee_year) && item.fee_year < listing.fee_year;
    const delta = comparable ? (cents(listing.fee_posted_cad) - cents(item.fee_posted_cad)) / 100 : null;
    return {item, listing, delta, total: extra ? gross(item.fee_posted_cad) : null};
  });
}
