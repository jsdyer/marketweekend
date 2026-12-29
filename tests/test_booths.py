from datetime import datetime, timezone, timedelta
import csv
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import booths as B


class BoothTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.folder = self.root / 'data/booths'
        self.url = 'https://markets.meadowtrove.com/data/canada-booth-fees-2026-27.csv'
        self.rows = [
            [t, 'Event, ' + str(i), 'City', 'BC', '1', '15', 'not stated', '15', '', 'no year',
             'https://example.ca/market', '2026-12-22'] for i, t in enumerate(B.TYPES)
        ]
        self.now = datetime(2026, 12, 28, tzinfo=timezone.utc)

    def catalogue(self, count):
        return (f'<table><tr><td><a href="#canada-booth-fees">Fees</a></td><td>{count}</td></tr></table>'
                f'<a href="{self.url}">CSV</a>').encode()

    def download(self, url):
        if url == B.CATALOGUE:
            return self.catalogue(len(self.rows))
        self.assertEqual(url, self.url)
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerows([B.FIELDS, *self.rows])
        return buffer.getvalue().encode('utf-8-sig')

    def check(self):
        self.now += timedelta(hours=24)
        return B.collect(self.folder, self.download, self.now)

    def test_earlier_prices_are_separate_from_the_original_guide(self):
        history = json.loads((B.DATA / "history.json").read_text())
        extra = json.loads((B.DATA / "earlier-fees.json").read_text())
        self.assertEqual(extra["license"], B.LICENSE)
        self.assertEqual(extra["edition"], history[0]["id"])
        baseline = {row["key"]: row for row in B.read_capture(B.DATA, history[0])}
        self.assertEqual(len(baseline), 171)
        for item in extra["fees"]:
            actual = baseline[item["key"]]
            self.assertEqual(actual["event"], item["event"])
            self.assertEqual(actual["fee_year"], item["reference_year"])
            self.assertLessEqual(actual["checked"], item["reported"])
        self.assertIn((None, 30.95), [(row["fee_year"], row["fee_posted_cad"]) for row in extra["fees"]])

    def test_catalogue_selects_newest_season_only_on_expected_host(self):
        new = self.url.replace('2026-27', '2027-28')
        bad = self.url.replace('2026-27', '2028-29').replace('.com/', '.com.example.org/')
        self.assertEqual(B.discover(self.catalogue(4) + f'<a href="{new}"></a><a href="{bad}"></a>'.encode()), (new, 4))
        with self.assertRaises(ValueError):
            B.discover(self.catalogue(3).replace(self.url.encode(), bad.encode()))

    def test_roundtrip_addition_reordering_price_change_and_archive_integrity(self):
        initial = self.check()
        self.rows.reverse()
        next_check = self.check()
        self.assertEqual(initial['id'], next_check['id'])
        self.assertNotEqual(initial['checkedAt'], next_check['checkedAt'])
        self.assertEqual(next_check['history'], 1)
        self.rows.append(self.rows[0].copy())
        self.rows[-1][1] = 'New event'
        self.assertEqual(self.check()['rows'], 4)
        self.rows[0][5] = self.rows[0][7] = '21'
        update = self.check()
        self.assertEqual(update['history'], 3)
        B.build_snapshots(self.root)
        self.assertEqual(json.loads((self.folder / 'current.json').read_text())['id'], update['id'])
        first = self.folder / 'archive' / (initial['id'] + '.csv')
        first.write_bytes(first.read_bytes()[:-5])
        with self.assertRaises(ValueError):
            B.build_snapshots(self.root)

    def test_partial_download_duplicate_and_invalid_fees_preserve_last_good_capture(self):
        self.check()
        saved = {p:p.read_bytes() for p in self.folder.rglob('*') if p.is_file()}
        with self.assertRaises(ValueError):
            B.collect(self.folder, lambda u: self.catalogue(8) if u == B.CATALOGUE else self.download(u), self.now)
        self.rows.append(self.rows[0].copy())
        with self.assertRaises(ValueError):
            self.check()
        self.rows.pop()
        for index, value in [(5, 'NaN'), (7, '13'), (4, '4'), (10, 'javascript:bad'), (11, '2100-02-04')]:
            original = self.rows[0][index]
            self.rows[0][index] = value
            with self.assertRaises(ValueError):
                self.check()
            self.rows[0][index] = original
        self.rows[0][1] = "Replacement name"
        with self.assertRaises(ValueError):
            self.check()
        self.assertEqual(saved, {p:p.read_bytes() for p in self.folder.rglob('*') if p.is_file()})

    def test_public_snapshot_is_reproducible(self):
        status = json.loads((B.DATA / 'status.json').read_text())
        history = json.loads((B.DATA / 'history.json').read_text())
        self.assertEqual(status, B.status_for(history, status['checkedAt']))
        current = B.read_capture(B.DATA, history[-1])
        self.assertEqual(len(current), sum(status['counts'].values()))
        self.assertEqual(len({row['key'] for row in current}), status['rows'])
