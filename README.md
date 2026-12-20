# Market Weekend

By Jeffrey Dyer · [Open Market Weekend](https://coolcode.ca/marketweekend/)

Pick a date to see published farmers’ market hours in Vancouver, Ottawa and Halifax. Check closures and save a visit to your calendar.

<!-- coolcode:guide -->
Try December 26, 2026. Riley Park lists a holiday closure. Select the next published date or save a planned visit with the operator link.
<!-- /coolcode:guide -->

## Plan a weekend

Choose a city to compare that weekend’s Saturday and Sunday. A weekday selection previews the weekend ahead. The arrows move by one week from the highlighted Saturday or Sunday. “Scheduled” counts markets on the seasonal calendar, “to confirm” counts regular hours without individual date confirmation and “closed” counts holiday exceptions. A day with no listings falls outside the selected schedules.

For [Vancouver on December 26](https://coolcode.ca/marketweekend/#day=2026-12-26&city=Vancouver%2C+BC), select **Next date** on the Riley Park card to skip two holiday closures and go directly to January 9. The general list below includes all markets in the selected city. As before, the URL fragment preserves the selected visit date and city.

## Coverage and privacy

Market operators publish seasonal dates, regular hours and holiday closures. The page links to original publishers and explains the limitations beside the results. Data entered in the controls is handled in the browser. Only non-sensitive, shareable selections use URL fragments. Following an external link contacts its publisher. The standard CoolCode aggregate counter receives the tool ID.

## Expand or customize

Edit web/config.json. Each record needs inclusive ISO dates, weekday (Sunday is 0), local hours, an IANA zone, closure dates and an operator URL. Set regular for a recurring pattern without individual date confirmation. Bound it to a short review window. Verify all entries before advancing reviewed. Update the coverage text when adding cities.

## Check and publish

Use Python 3.12 and Node 24. From the repository root, run the following commands.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Preview at http://localhost:8000/. The build uses the checked-in edition offline. Push tested changes to main using the CoolCode noreply identity. GitHub Pages uses Actions. Pull requests test without publishing. Run the Pages workflow manually to republish. A failed check leaves the previous deployment available.

This is a reviewed reference edition. Update the sources and review dates in a commit when coverage changes. There is no scheduled scraper.
