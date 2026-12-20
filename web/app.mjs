import {
  $,
  params,
  state,
  el,
  cls,
  link,
  btn,
  opt,
  data,
  fail,
  save,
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
    if (!c.value) c.value = "";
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
    const short = (s) =>
      new Date(s + "T12:00Z").toLocaleDateString("en-CA", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    function jump(s, fromResults = false) {
      d.value = s;
      draw();
      if (fromResults) {
        $("heading").focus({ preventScroll: true });
        $("heading").scrollIntoView();
      }
    }
    function weekendStrip(list) {
      const pair = M.weekend(d.value);
      pair.forEach((day, index) => {
        const button = $(index ? "sunday" : "saturday");
        const { scheduled, regular, closed } = M.summary(list, day);
        const lines = [
          scheduled && scheduled + " scheduled",
          regular && regular + " to confirm",
          closed && closed + " closed",
        ].filter(Boolean);
        button.setAttribute("aria-pressed", String(day === d.value));
        button.replaceChildren(
          el("strong", short(day)),
          el("span", lines.join(" · ") || "No listings"),
        );
        button.onclick = () => jump(day);
      });
      const anchor = pair[1] === d.value ? pair[1] : pair[0];
      $("back-week").onclick = () => jump(M.add(anchor, -7));
      $("forward-week").onclick = () => jump(M.add(anchor, 7));
    }
    function draw() {
      if (!d.value) return;
      state({ day: d.value, city: c.value });
      let list = markets.filter((m) => !c.value || m.city === c.value),
        cards = $("cards");
      weekendStrip(list);
      cards.replaceChildren();
      $("heading").textContent = fmt(d.value);
      for (let m of list) {
        let label = M.status(m, d.value);
        if (!label) continue;
        let closed = label === "Holiday closure",
          a = el(
            "article",
            cls("span", "tag", label),
            el("h3", m.name),
            el("strong", m.city),
            el("p", m.place),
          );
        a.className = closed ? "closed" : m.regular ? "regular" : "scheduled";
        if (!closed) a.append(cls("p", "big", m.opens + " – " + m.closes));
        a.append(
          el(
            "p",
            link("Check operator schedule", m.url),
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
        if (closed) {
          const [next] = M.nextDates(m, d.value, 1);
          if (next)
            a.append(btn("Next date · " + short(next), () => jump(next, true)));
        }
        cards.append(a);
      }
      if (!cards.children.length)
        cards.append(
          el(
            "p",
            "No published match here. Try the dates below or browse all schedules.",
          ),
        );
      const dates = new Set(list.flatMap((m) => M.nextDates(m, d.value)));
      $("upcoming").replaceChildren(
        ...[...dates]
          .sort()
          .slice(0, 5)
          .map((s) => btn(fmt(s), () => jump(s, true))),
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
