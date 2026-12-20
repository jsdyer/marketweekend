import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../web/model.mjs";
test("additional season, closure and local time", () => {
  let m = {
    name: "Test",
    place: "Road",
    city: "Delta",
    weekday: 6,
    start: "2026-12-01",
    end: "2026-12-31",
    exceptions: ["2026-12-26"],
    opens: "10:00",
    closes: "12:00",
    zone: "America/Vancouver",
    url: "https://example.org",
  };
  assert.equal(M.status(m, "2026-12-26"), "Holiday closure");
  assert.equal(M.status(m, "2027-01-02"), "");
  assert.match(M.calendar(m, "2026-12-12"), /20261212T170000Z/);
});

test("preview the weekend ahead and keep Saturday and Sunday paired", () => {
  const pair = ["2026-12-26", "2026-12-27"];
  for (const d of ["2026-12-21", ...pair]) assert.deepEqual(M.weekend(d), pair);
  assert.deepEqual(M.weekend("2026-12-31"), ["2027-01-02", "2027-01-03"]);
});

test("distinguish planned hours, regular hours and holiday closures", () => {
  const market = {
    weekday: 6, start: "2026-12-01", end: "2027-01-16", exceptions: [],
  };
  const winter = { ...market, exceptions: ["2026-12-26", "2027-01-02"] };
  const markets = [market, winter, { ...market, regular: true }];
  assert.deepEqual(M.summary(markets, "2026-12-26"), {
    scheduled: 1, regular: 1, closed: 1,
  });
  assert.deepEqual(M.summary(markets, "2026-12-27"), {
    scheduled: 0, regular: 0, closed: 0,
  });
  assert.deepEqual(M.nextDates(winter, "2026-12-26"), ["2027-01-09", "2027-01-16"]);
  assert.deepEqual(M.nextDates(winter, "2026-10-12", 1), ["2026-12-05"]);
  assert.deepEqual(M.nextDates(winter, "2027-01-16"), []);
});
