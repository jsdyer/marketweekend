# Market Weekend

By Jeffrey Dyer · [Plan a visit](https://coolcode.ca/marketweekend/) · [Compare Canadian vendor booth fees](https://coolcode.ca/marketweekend/vendor-fees/)

Check farmers’ market hours and closures in Vancouver, Ottawa and Halifax, or compare vendor booth fees across Canada.

<!-- coolcode:guide -->
Enter $10 left per sale to compare the 51 sales needed to cover a Toronto Comic Arts Festival table in 2025 with 54 in 2027, including HST.
<!-- /coolcode:guide -->

## Plan a weekend

Choose a city to compare that weekend’s Saturday and Sunday. A weekday selection previews the weekend ahead. The arrows move by one week from the highlighted Saturday or Sunday. “Scheduled” counts markets on the seasonal calendar, “to confirm” counts regular hours without individual date confirmation and “closed” counts holiday exceptions. A day with no listings falls outside the selected schedules.

For [Vancouver on December 26](https://coolcode.ca/marketweekend/#day=2026-12-26&city=Vancouver%2C+BC), select **Next date** on the Riley Park card to skip two holiday closures and go directly to January 9. The general list below includes all markets in the selected city. As before, the URL fragment preserves the selected visit date and city.

## Compare vendor fees

Select a farmers’ market day, a craft show booth or a convention artist table. Each of the last two covers the **entire event**. Search by event, space or town and filter by province, budget, days, tax or fee year. For example, find Yarmouth Farmers' Market in the first capture. Its organizer posted $20 before tax. The guide uses $22.80 for comparison, so three sales at $10 contribution per sale cover that amount. This covers only the booth fee, excluding other fixed expenses.

Adapted from [Market Stall Real Prices](https://markets.meadowtrove.com/average-booth-fees-canada/) by Meadow Trove under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [open data catalogue](https://meadowtrove.com/open-data#canada-booth-fees) describes each field. CoolCode groups and filters the data, calculates medians and sales counts, and compares saved editions. Prices are CAD for the smallest regular space in the guide. The sample covers events that publish prices and misses many small sales. Space, eligibility, years and durations vary. A listed fee does not indicate current availability.

The comparison amount uses the guide’s fee_compared_cad field. It includes added tax only when the publisher reports extra tax. With no tax information it repeats the posted fee. A median is the middle sorted comparison amount or the mean of the two middle amounts within one type. Sales needed rounds the comparison amount divided by the amount left per sale after direct costs up to a whole sale. Check the original organizer before applying.

## Capture history and privacy

Each row carries the guide’s organizer check date. Fee year, guide check date and the time CoolCode checked the CSV are independent. Select a saved edition to see that coverage. Compare it with an earlier capture to see which listings changed. A recheck alone does not count as a fee change. Rows match by event type, province, town and event name, ignoring case and extra whitespace. Renames can appear as an addition and an absence. Missing rows do not establish closure. Changes to duration, space or tax treatment get separate flags. The 27 December 2026 edition is the baseline (captured 28 December at 03:11 UTC). Changes between captures can reflect corrections or changes in coverage. A capture date does not establish the effective date of a fee.

Filters, margins and text stay in the browser. URL fragments identify the visit planner’s date and city or open the fee history section. Following an external link contacts its publisher. The standard CoolCode aggregate counter receives the tool ID.

### Selected fee years

[Compare two Ontario listings](https://coolcode.ca/marketweekend/vendor-fees/#fee-history) using the additional figures supplied by Meadow Trove on 28 December 2026 under CC BY 4.0. Both use the 2027 prices and organizer links saved in the baseline edition. A Toronto Comic Arts Festival artist table cost $450 plus HST in 2025 and $475 plus HST for 2027. At 13% HST the totals are $508.50 and $536.75. No 2026 price is inferred. St. Catharines Farmers’ Market listed $30.95 for one day with no year or weekday specified. The Saturday price for 2027 is $34.16. No increase or percentage is calculated for this pair. The supplemental prices are excluded from the saved editions, medians and search totals.

## Expand or customize

Edit web/config.json to change the visit planner. Each record needs inclusive ISO dates, weekday (Sunday is 0), local hours, an IANA zone, closure dates and an operator URL. Set regular for a recurring pattern without individual date confirmation. Bound it to a short review window. Verify all entries before advancing reviewed. Update the coverage text when adding cities.

Vendor fees refresh daily at 11:37 UTC and on manual dispatch of pages.yml. The weekly schedule guard covers that workflow and itself. Run `python3 scripts/booths.py` from the project root for the same download. It reads the catalogue and selects the newest matching seasonal CSV on the guide’s own host. A new CSV with the same fields and types requires no code edit. For source changes, review the catalogue and update the allowed host, filename pattern, fields and type rules in scripts/booths.py and the labels in web/fees-model.mjs, then run the checks below. Review large legitimate coverage shifts manually before running with --allow-coverage-change. This switch only overrides comparisons with previous coverage.

To add a documented earlier fee, append an entry in web/data/booths/earlier-fees.json using the matching event key and fee year in the baseline archive. Give the posted price, period, tax information and publisher date. Use a null year for an undated observation. Only compare amounts with known years and matching terms. Rebuild and test as below. No collection or archive edits are needed for these annotations.

Keep web/data/booths/archive/ and history.json together. Identical rows, including reordered downloads, update only the successful check in status.json. Each distinct capture retains its original CSV, row count, source URL and UTC time. The offline build validates saved files and produces JSON for the browser. A failed download, invalid row, count mismatch or failed test stops publication. Commit the reviewed data along with any source changes and publish as below. The market-hours schedule remains a manually reviewed reference.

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

Preview at http://localhost:8000/. The build uses the checked-in edition offline. Push tested changes to main using the CoolCode noreply identity. GitHub Pages uses Actions. Pull requests test without publishing. Run the Pages workflow manually to refresh and republish. A failed check leaves the previous deployment available.
