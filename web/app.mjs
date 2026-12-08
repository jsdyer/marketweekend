import {
  $,
  num,
  norm,
  params,
  state,
  el,
  cls,
  link,
  btn,
  opt,
  bar,
  data,
  fail,
  save,
  table,
  today,
} from "./ui.mjs";
import * as M from "./model.mjs";

data("config.json")
  .then(({ markets, reviewed }) => {
    let d = $("date"),
      c = $("city"),
      q = params(),
      sat = () => M.add(today(), (6 - M.weekday(today()) + 7) % 7);
    for (let city of new Set(markets.map((x) => x.city))) opt(c, city);
    c.value = q.get("city") || "";
    d.value = q.get("day") || sat();
    if (!d.value) d.value = sat();
    let fmt = (s) =>
      new Date(s + "T12:00Z").toLocaleDateString("en-CA", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
    function jump(s) {
      d.value = s;
      draw();
    }
    function draw() {
      if (!d.value) return;
      state({ day: d.value, city: c.value });
      let list = markets.filter((m) => !c.value || m.city === c.value),
        cards = $("cards");
      cards.replaceChildren();
      $("heading").textContent = fmt(d.value);
      for (let m of list) {
        let label = M.status(m, d.value);
        if (!label) continue;
        let closed = label === "Holiday closure",
          a = el(
            "article",
            cls("span", "tag", label),
            el("h2", m.name),
            el("strong", m.city),
            el("p", m.place),
          );
        if (!closed) a.append(cls("p", "big", m.opens + " – " + m.closes));
        a.append(
          el(
            "p",
            link("Check operator schedule ↗", m.url),
            " · ",
            link(
              "Map",
              "https://www.openstreetmap.org/search?query=" +
                encodeURIComponent(m.place + ", " + m.city),
            ),
          ),
        );
        if (!closed)
          a.append(
            btn("Save to calendar", () =>
              save(
                "market-" + d.value + ".ics",
                M.calendar(m, d.value),
                "text/calendar",
              ),
            ),
          );
        cards.append(a);
      }
      if (!cards.children.length)
        cards.append(
          el(
            "p",
            "No published match here. Try the dates below or browse all schedules.",
          ),
        );
      let dates = new Set();
      for (let m of list) {
        let s = d.value < m.start ? m.start : M.add(d.value, 1),
          n = 0;
        while (s <= m.end && n < 5) {
          let v = M.status(m, s);
          if (v && v !== "Holiday closure") {
            dates.add(s);
            n++;
          }
          s = M.add(s, 1);
        }
      }
      $("upcoming").replaceChildren(
        ...[...dates]
          .sort()
          .slice(0, 5)
          .map((s) => btn(fmt(s), () => jump(s))),
      );
      if (!dates.size)
        $("upcoming").textContent =
          "No later dates in the reviewed schedules. Check the operator or choose an earlier date.";
    }
    $("sources").append(
      ...markets.map((m) =>
        el(
          "p",
          link(m.name, m.url),
          " · " +
            m.start +
            " to " +
            m.end +
            (m.regular ? " (review window)" : "") +
            (m.exceptions.length ? " · Closed " + m.exceptions.join(", ") : ""),
        ),
      ),
    );
    $("review").textContent =
      "Schedules reviewed " +
      reviewed +
      ". Check the operator before travelling.";
    d.onchange = c.onchange = draw;
    $("prev").onclick = () => jump(M.add(d.value || today(), -1));
    $("next").onclick = () => jump(M.add(d.value || today(), 1));
    $("sat").onclick = () => jump(sat());
    draw();
    document.body.id = "ready";
  })
  .catch(fail);
