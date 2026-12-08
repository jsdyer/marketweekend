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
