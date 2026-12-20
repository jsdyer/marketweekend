export const add = (d, n) =>
  new Date(Date.parse(d + "T12:00Z") + 86400000 * n).toISOString().slice(0, 10);
export const weekday = (d) => new Date(d + "T12:00Z").getUTCDay();
export function status(m, d) {
  if (d < m.start || d > m.end || weekday(d) !== m.weekday) return "";
  if (m.exceptions.includes(d)) return "Holiday closure";
  return m.regular ? "Regular hours · confirm date" : "On seasonal calendar";
}
// Keep Sunday with the Saturday just passed. Weekdays preview the weekend ahead.
export function weekend(d) {
  const day = weekday(d);
  const saturday = add(d, day === 0 ? -1 : 6 - day);
  return [saturday, add(saturday, 1)];
}

export function summary(markets, d) {
  const totals = { scheduled: 0, regular: 0, closed: 0 };
  for (const market of markets) {
    const label = status(market, d);
    if (!label) continue;
    if (label === "Holiday closure") totals.closed++;
    else if (market.regular) totals.regular++;
    else totals.scheduled++;
  }
  return totals;
}

export function nextDates(m, after, limit = 5) {
  const start = after < m.start ? m.start : add(after, 1);
  const dates = [];
  const first = add(start, (m.weekday - weekday(start) + 7) % 7);
  for (let s = first; s <= m.end && dates.length < limit; s = add(s, 7)) {
    if (status(m, s) !== "Holiday closure") dates.push(s);
  }
  return dates;
}
function utc(d, h, zone) {
  if (zone === "America/Vancouver" && d >= "2026-03-09")
    return new Date(d + "T" + h + ":00-07:00");
  const guess = Date.parse(d + "T" + h + ":00Z"),
    parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(guess)
        .map((p) => [p.type, p.value]),
    );
  return new Date(
    2 * guess -
      Date.parse(
        parts.year +
          "-" +
          parts.month +
          "-" +
          parts.day +
          "T" +
          parts.hour +
          ":" +
          parts.minute +
          "Z",
      ),
  );
}
const stamp = (d) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z",
  esc = (s) => s.replace(/[\\,;]/g, "\\$&").replace(/\r?\n/g, "\\n");
export function calendar(m, d) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CoolCode//Market Weekend//EN",
    "BEGIN:VEVENT",
    "UID:" + d + "-" + m.name.replace(/[^a-z0-9]/gi, "") + "@coolcode.ca",
    "DTSTAMP:" + stamp(new Date()),
    "DTSTART:" + stamp(utc(d, m.opens, m.zone)),
    "DTEND:" + stamp(utc(d, m.closes, m.zone)),
    "SUMMARY:" + esc(m.name + " • check operator"),
    "LOCATION:" + esc(m.place + ", " + m.city),
    "URL:" + m.url,
    "DESCRIPTION:Confirm hours at " + m.url,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
