"""Check Market Stall Real Prices and retain each changed CSV without altering old captures."""
import argparse
import csv
from collections import Counter
from datetime import date, datetime, timezone
from hashlib import sha256
from html.parser import HTMLParser
import io
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

DATA = Path(__file__).resolve().parents[1] / 'web/data/booths'
CATALOGUE = 'https://meadowtrove.com/open-data'
GUIDE = 'https://markets.meadowtrove.com/average-booth-fees-canada/'
LICENSE = 'https://creativecommons.org/licenses/by/4.0/'
FILE = re.compile(r'https://markets\.meadowtrove\.com/data/canada-booth-fees-(20\d\d)(?:-(\d\d|20\d\d))?\.csv')
TYPES = ('farmers market, one day', 'craft show, whole show', 'convention artist table, whole show')
FIELDS = 'type event town province days fee_posted_cad sales_tax fee_compared_cad space fee_year source checked'.split()
PROVINCES = set('AB BC MB NB NL NS NT NU ON PE QC SK YT'.split())
LIMIT = 4_000_000


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def download(url):
    if url != CATALOGUE and not FILE.fullmatch(url):
        raise ValueError('Unexpected source URL')
    request = Request(url, headers={'User-Agent': 'CoolCode.ca Market Weekend (https://coolcode.ca/marketweekend/)'})
    with build_opener(NoRedirect).open(request, timeout=35) as response:
        body = response.read(LIMIT + 1)
        length = int(response.headers.get('Content-Length', len(body)))
        if response.status != 200 or not body or len(body) > LIMIT or length != len(body):
            raise ValueError('Invalid or incomplete download')
        return body


def vintage(url):
    match = FILE.fullmatch(url)
    if not match:
        raise ValueError('Unexpected booth fee filename')
    start, end = match.groups()
    return int(start), int(end or start) % 100


class Catalogue(HTMLParser):
    """Tie the count to the booth-fee row and ignore other Meadow Trove datasets."""
    def __init__(self):
        super().__init__()
        self.links = set()
        self.counts = set()
        self.target = False
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.target = False
        elif tag == 'a':
            url = dict(attrs).get('href') or ''
            if url == '#canada-booth-fees':
                self.target = True
            if FILE.fullmatch(url):
                self.links.add(url)
        elif tag == 'td' and self.target:
            self.cell = ''

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data

    def handle_endtag(self, tag):
        if tag == 'td' and self.cell is not None:
            value = self.cell.strip().replace(',', '')
            if value.isdigit():
                self.counts.add(int(value))
                self.target = False
            self.cell = None
        if tag == 'tr':
            self.target = False


def discover(raw):
    parser = Catalogue()
    parser.feed(raw.decode('utf-8-sig'))
    parser.close()
    if not parser.links or len(parser.counts) != 1 or not min(parser.counts):
        raise ValueError('Missing seasonal CSV or ambiguous catalogue count')
    return max(parser.links, key=vintage), parser.counts.pop()


def organizer_url(url):
    parts = urlsplit(url)
    return (parts.scheme == 'https' and parts.hostname and parts.username is None
            and not re.search(r'[\s\\]', url))


def parse(raw, captured):
    reader = csv.DictReader(io.StringIO(raw.decode('utf-8-sig'), newline=''), strict=True)
    if sorted(reader.fieldnames or []) != sorted(FIELDS):
        raise ValueError('Unexpected CSV schema')
    rows = {}
    for item in reader:
        if None in item or any(v is None or (k != 'space' and not v.strip()) for k, v in item.items()):
            raise ValueError('Missing or extra field')
        row = {k: v.strip() for k, v in item.items()}
        if (row['type'] not in TYPES or row['province'] not in PROVINCES
                or row['sales_tax'] not in {'included', 'not stated', 'extra'}
                or not re.fullmatch(r'(?:20\d\d(?:-(?:\d\d|20\d\d))?|no year)', row['fee_year'])
                or not organizer_url(row['source'])
                or not re.fullmatch(r'[1-9]\d{0,2}', row['days'])
                or (row['type'] == TYPES[0] and row['days'] != '1')
                or not re.fullmatch(r'\d{4}-\d\d-\d\d', row['checked'])
                or date.fromisoformat(row['checked']) > captured):
            raise ValueError(f'Invalid booth data at row {reader.line_num}')
        row['days'] = int(row['days'])
        for field in ('fee_posted_cad', 'fee_compared_cad'):
            if not re.fullmatch(r'\d{1,7}(?:\.\d{1,2})?', row[field]):
                raise ValueError('Malformed CAD fee')
            row[field] = float(row[field])
        posted, compared = row['fee_posted_cad'], row['fee_compared_cad']
        if ((row['sales_tax'] != 'extra' and posted != compared)
                or not posted <= compared <= posted * 1.2 + .01):
            raise ValueError('Check comparison fee against posted fee and tax')
        key = [unicodedata.normalize('NFC', ' '.join(row[k].casefold().split()))
               for k in ('type', 'province', 'town', 'event')]
        row['key'] = sha256(json.dumps(key).encode()).hexdigest()[:24]
        if row['key'] in rows:
            raise ValueError('Duplicate or ambiguous event')
        rows[row['key']] = row
    if set(r['type'] for r in rows.values()) != set(TYPES):
        raise ValueError('Missing event category')
    return sorted(rows.values(), key=lambda r: r['key'])


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + '\n'


def describe(raw, source, captured_at):
    vintage(source)
    rows = parse(raw, datetime.fromisoformat(captured_at).date())
    dates = [row['checked'] for row in rows]
    info = dict(id=sha256(raw).hexdigest(), capturedAt=captured_at, source=source,
                earliest=min(dates), latest=max(dates), rows=len(rows),
                counts=dict(Counter(r['type'] for r in rows)),
                provinces=len({r['province'] for r in rows}),
                fingerprint=sha256(encode(rows).encode()).hexdigest())
    return info, rows


def read_capture(folder, meta):
    if not re.fullmatch('[a-f0-9]{64}', meta['id']):
        raise ValueError('Invalid capture id')
    raw = (folder / 'archive' / (meta['id'] + '.csv')).read_bytes()
    info, rows = describe(raw, meta['source'], meta['capturedAt'])
    if info != meta:
        raise ValueError('Archived data and metadata disagree')
    return rows


def save(path, raw):
    tmp = path.with_suffix('.tmp')
    tmp.write_bytes(raw)
    tmp.replace(path)


def status_for(history, checked):
    return dict(history[-1], checkedAt=checked, history=len(history), guide=GUIDE,
                credit='Market Stall Real Prices', license=LICENSE)


def collect(folder=DATA, fetch=download, now=None, allow_change=False):
    url, expected = discover(fetch(CATALOGUE))
    raw = fetch(url)
    stamp = (now or datetime.now(timezone.utc)).isoformat(timespec='seconds').replace('+00:00', 'Z')
    info, rows = describe(raw, url, stamp)
    if len(rows) != expected:
        raise ValueError('Booth count disagrees with the catalogue')
    index = folder / 'history.json'
    status = folder / 'status.json'
    history = []
    if index.exists() or status.exists() or (folder / 'archive').exists():
        history = json.loads(index.read_text())
        prior = history[-1]
        previous = read_capture(folder, prior)
        previous_status = json.loads(status.read_text())
        if previous_status != status_for(history, previous_status['checkedAt']) or stamp < previous_status['checkedAt']:
            raise ValueError('Inconsistent or newer saved status')
        if vintage(url) < vintage(prior['source']):
            raise ValueError('Earlier season than last successful download')
        known = {r['key'] for r in previous}
        overlap = len(known.intersection(r['key'] for r in rows))
        if not allow_change and (overlap < .8 * len(known) or info['latest'] < prior['latest']
                                 or any(info['counts'][t] < .8 * prior['counts'][t] for t in TYPES)):
            raise ValueError('Review coverage before accepting this edition')
    if not history or (info['fingerprint'], url) != (prior['fingerprint'], prior['source']):
        if history and stamp <= prior['capturedAt']:
            raise ValueError('Capture time must advance for a changed edition')
        archive = folder / 'archive'
        archive.mkdir(parents=True, exist_ok=True)
        dest = archive / (info['id'] + '.csv')
        if dest.exists() and dest.read_bytes() != raw:
            raise ValueError('Stored file conflicts with this capture')
        if not dest.exists():
            save(dest, raw)
        history.append(info)
        save(index, encode(history).encode())
    result = status_for(history, stamp)
    save(status, encode(result).encode())
    print(f"Checked {result['rows']} fees across {result['provinces']} provinces and territories, {len(history)} captures.")
    return result


def build_snapshots(stage):
    """Prepare browser data offline from the original files retained in git."""
    folder = stage / 'data/booths'
    history = json.loads((folder / 'history.json').read_text())
    status = json.loads((folder / 'status.json').read_text())
    if not history or status != status_for(history, status['checkedAt']):
        raise ValueError('Invalid fee history or status')
    last = ''
    for meta in history:
        if not last < meta['capturedAt'] <= status['checkedAt']:
            raise ValueError('Capture dates out of order')
        last = meta['capturedAt']
        rows = read_capture(folder, meta)
        data = encode(dict(id=meta['id'], rows=rows))
        (folder / 'archive' / (meta['id'] + '.json')).write_text(data, encoding='utf-8')
    (folder / 'current.json').write_text(data, encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--allow-coverage-change', action='store_true', help='Allow a reviewed coverage shift')
    collect(allow_change=parser.parse_args().allow_coverage_change)
