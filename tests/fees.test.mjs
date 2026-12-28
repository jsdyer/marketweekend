import test from "node:test";
import assert from "node:assert/strict";
import { compare, difference, median, money, sales, select, types } from "../web/fees-model.mjs";

const a = {
  key: "a", type: types[0].key, event: "Marché d’été", town: "Chambly",
  province: "QC", days: 1, space: "10 x 10 ft", fee_year: "2026", checked: "2026-10-10",
  sales_tax: "extra", fee_posted_cad: 10, fee_compared_cad: 11.50,
};
const b = { ...a, key: "b", event: "Craft Fest", type: types[1].key, days: 3 };
const c = { ...a, key: "c", event: "Night Market", fee_compared_cad: 15.01, province: "BC" };

test("filter the guide by category, organizer, space, tax, coverage, year and comparison budget", () => {
  const query = { type: a.type, sort: "low" };
  const choose = criteria => select([b, c, a], { ...query, ...criteria });
  assert.deepEqual(choose({}), [a, c]);
  assert.deepEqual(choose({search: "marche", budget: "11.50"}), [a]);
  assert.deepEqual(choose({search: "10×10", region: "BC", tax: "extra", year: "2026"}), [c]);
  assert.deepEqual(choose({days: 3}), []);
  assert.deepEqual(choose({budget: "11"}), []);
  assert.deepEqual(choose({sort: "high"}), [c, a]);
  assert.deepEqual(choose({days: 3, type: b.type}), [b]);
});

test("median and whole-sale estimates use cents and allow no results", () => {
  assert.equal(median([]), null);
  assert.equal(median([a, c]), 13.255);
  assert.equal(money(median([a, c])), "$13.26");
  assert.equal(sales(22.80, 10), 3);
  assert.equal(sales(0.14, 0.01), 14);
  assert.equal(sales(40, 0), null);
  assert.equal(sales(40, ""), null);
});

test("show an observed change only for a comparable listing", () => {
  assert.equal(difference(a, {...a, checked:"2026-12-31", space:"10x10 ft"}), "");
  assert.match(difference(a, {...a, days: 2, sales_tax:"included"}), /duration, tax/);
  assert.match(difference(a, {...a, fee_compared_cad: 12.50}), /−\$1/);
  const comparison = compare([a, c], [b, a]);
  assert.deepEqual(comparison.absent, [b]);
  assert.equal(comparison.updates.size, 1);
  assert.match(comparison.updates.get(c.key), /New listing/);
});
