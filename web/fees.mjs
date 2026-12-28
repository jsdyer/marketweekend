import { $, btn, cls, data, el, fail, link, opt } from "./ui.mjs";
import { compare, median, money, sales, select, types } from "./fees-model.mjs";

const path = "../data/booths/";
const pageSize = 20;
const fields = ["search", "budget", "region", "days", "year", "tax", "sort"];
const read = () => Object.fromEntries(fields.map(field => [field, $(field).value]));
const dayCount = n => n === 1 ? "1 day" : n + " days";
const feeYear = year => year === "no year" ? "Year not stated" : year;
const checked = stamp => stamp.replace("T", " ").replace("Z", " UTC");

function choices(id, values, label) {
  const control = $(id);
  const previous = control.value;
  control.options.length = 1;
  for (const value of [...new Set(values)].sort((a, b) =>
    String(a).localeCompare(String(b), "en-CA", {numeric: true}))) opt(control, value, label(value));
  control.value = previous;
  if (!control.value) control.selectedIndex = 0;
}

function feeRow(r, margin, change) {
  const organizer = link(r.event, r.source);
  organizer.title = "Open the organizer’s listing";
  const name = el("th", organizer, el("small", r.town + ", " + r.province));
  name.scope = "row";
  const term = cls("td", "terms", el("strong", dayCount(r.days)), el("small", r.space || "Space not stated"));
  const posted = cls("td", "posted", el("span", money(r.fee_posted_cad) + " posted"), el("small", "Tax " + r.sales_tax));
  const fee = cls("td", "amount", el("strong", money(r.fee_compared_cad)));
  const count = sales(r.fee_compared_cad, margin);
  if (count !== null) fee.append(el("small", count + (count === 1 ? " sale" : " sales")));
  const year = cls("td", "fee-year", feeYear(r.fee_year), el("small", "Checked ", el("time", r.checked)));
  if (change) name.append(cls("small", "delta", change));
  return el("tr", name, term, posted, fee, year);
}

async function start() {
  const [status, snapshots] = await Promise.all([data(path + "status.json"), data(path + "history.json")]);
  if (!snapshots.length || snapshots.at(-1).id !== status.id || snapshots.at(-1).capturedAt !== status.capturedAt) {
    throw Error("The edition list is updating. Please reload.");
  }
  const cache = new Map();
  async function rowsAt(meta) {
    if (!meta) return null;
    if (!/^[0-9a-f]{64}$/.test(meta.id)) throw Error("Invalid edition.");
    if (!cache.has(meta.id)) {
      const batch = await data(path + "archive/" + meta.id + ".json");
      if (batch.id !== meta.id || batch.rows.length !== meta.rows) throw Error("Incomplete edition.");
      cache.set(meta.id, batch.rows);
    }
    return cache.get(meta.id);
  }
  let active = types[0], rows, comparisons, generation = 0, visible = pageSize;
  function draw(reset = true) {
    if (reset) visible = pageSize;
    const filters = {...read(), type: active.key};
    const matched = select(rows, filters);
    const absent = comparisons ? select(comparisons.absent, filters) : [];
    const changed = matched.filter(r => comparisons?.updates.has(r.key));
    const list = comparisons && $("changes").checked ? changed : matched;
    const margin = $("margin").validity.valid ? $("margin").value : "";
    $("result-heading").textContent = active.name + " · " + list.length;
    $("filtered").textContent = list.length
      ? `${money(median(list))} median · ${active.period} · ${list.filter(r => r.sales_tax === "not stated").length} with tax unstated`
        + (margin ? " · " + money(+margin) + " left per sale" : "")
      : "No matching fees. Clear a filter or choose another event type.";
    $("observations").textContent = comparisons
      ? `${changed.length} new or updated · ${absent.length} no longer listed. Each edition uses its own prices for filtering.`
      : "";
    $("absent").hidden = !absent.length;
    $("absent-title").textContent = `${absent.length} missing from this edition`;
    $("absent-list").replaceChildren(...absent.map(r => el("li",
      link(r.event, r.source), ` · ${r.town}, ${r.province} · ${money(r.fee_compared_cad)} for ${dayCount(r.days)} · ${r.checked}`)));
    const table = el("table");
    table.setAttribute("aria-label", active.name + " · comparison fees in CAD, " + active.period);
    const headings = ["Event and source", "Coverage", "Posted fee", "Compared", "Fee year"];
    table.append(el("thead", el("tr", ...headings.map(text => el("th", text)))),
      el("tbody", ...list.slice(0, visible).map(r => feeRow(r, margin, comparisons?.updates.get(r.key)))));
    $("fee-results").replaceChildren(...(list.length ? [table] : []));
    $("show-more").hidden = list.length <= visible;
    $("show-more").textContent = "Show " + Math.min(Math.max(list.length - visible, 0), pageSize) + " more · " + list.length + " total";
  }

  function choose(group) {
    if (active !== group) $("days").value = "";
    active = group;
    const basis = rows.concat(comparisons?.absent || []).filter(r => r.type === group.key);
    choices("days", basis.map(r => r.days), dayCount);
    [...$("fee-type").children].forEach((button, i) => {
      button.setAttribute("aria-pressed", String(types[i] === group));
    });
    draw();
  }

  function editionOptions() {
    const pick = $("compare"), i = +$("edition").value;
    pick.replaceChildren();
    for (let j = i - 1; j >= 0; j--) opt(pick, j, checked(snapshots[j].capturedAt));
    opt(pick, "", "No comparison");
    $("compare-label").hidden = i === 0;
    $("changes").checked = false;
  }

  async function load() {
    const run = ++generation;
    const meta = snapshots[+$("edition").value];
    const previous = $("compare").value === "" ? null : snapshots[+$("compare").value];
    $("error").textContent = "";
    $("fee-results").setAttribute("aria-busy", "true");
    try {
      const [batch, before] = await Promise.all([rowsAt(meta), rowsAt(previous)]);
      if (run !== generation) return;
      rows = batch;
      comparisons = before ? compare(rows, before) : null;
      $("changes-toggle").hidden = !comparisons;
      $("fee-coverage").textContent = `${meta.rows} listings · checked by guide ${meta.earliest} to ${meta.latest}`;
      $("download").href = path + "archive/" + meta.id + ".csv";
      $("original").href = meta.source;
      $("edition-fields").hidden = snapshots.length === 1;
      $("checked").textContent = (snapshots.length === 1 ? "First capture " + checked(meta.capturedAt) + ". Changes will appear after a new edition. " : "")
        + "Last CSV check " + checked(status.checkedAt) + ".";
      $("fee-type").replaceChildren(...types.map(group => {
        const typeRows = rows.filter(r => r.type === group.key);
        const button = btn("", () => choose(group), group === active);
        button.append(el("span", group.name), el("strong", money(median(typeRows))),
          el("small", group.period), el("small", typeRows.length + " listings"));
        return button;
      }));
      const all = rows.concat(comparisons?.absent || []);
      choices("region", all.map(r => r.province), v => v);
      choices("tax", all.map(r => r.sales_tax), v => v[0].toUpperCase() + v.slice(1));
      choices("year", all.map(r => r.fee_year), feeYear);
      choose(active);
      $("fee-results").removeAttribute("aria-busy");
      $("fee-app").hidden = false;
    } catch (error) {
      if (run === generation) {
        $("fee-app").hidden = true;
        fail(error);
      }
    }
  }

  for (let i = snapshots.length - 1; i >= 0; i--) {
    opt($("edition"), i, checked(snapshots[i].capturedAt));
  }
  $("edition").onchange = () => { editionOptions(); load(); };
  $("compare").onchange = () => { $("changes").checked = false; load(); };
  $("filters").onsubmit = event => event.preventDefault();
  $("filters").oninput = $("changes").onchange = $("sort").onchange = () => draw();
  $("filters").onreset = () => {
    $("changes").checked = false;
    $("sort").selectedIndex = 0;
    requestAnimationFrame(() => draw());
  };
  $("show-more").onclick = () => {
    const start = visible;
    visible += pageSize;
    draw(false);
    $("fee-results").querySelectorAll("tbody th a")[start]?.focus();
  };
  editionOptions();
  await load();
}

start().catch(fail);
