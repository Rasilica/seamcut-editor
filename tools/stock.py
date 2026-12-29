"""Fetch optional portrait references only on explicit invocation."""
import argparse
import json
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def read(request, limit):
    with build_opener(NoRedirect).open(request, timeout=15) as response:
        data = response.read(limit+1)
    if len(data) > limit:
        raise ValueError('Response too large')
    return data


def photo(url):
    parts = urlsplit(url)
    if parts.scheme != 'https' or parts.netloc != 'images.pexels.com':
        raise ValueError('Unexpected photo address')
    data = read(Request(url), 8000000)
    if not data.startswith(b'\xff\xd8\xff'):
        raise ValueError('Expected JPEG')
    return data


def video(topic, used):
    query = urlencode(dict(query=topic, orientation='portrait', per_page=12))
    request = Request('https://api.pexels.com/v1/videos/search?'+query,
                      headers={'Authorization': os.environ.get('PEXELS_API_KEY','')})
    items = json.loads(read(request, 1000000))['videos']
    for item in sorted(items, key=lambda v: v['duration'] < 9):
        if type(item['id']) is not int or item['id'] in used:
            continue
        files = [f for f in item['video_files'] if f['file_type']=='video/mp4'
                 and 360 <= f['width'] <= 1080 and f['height'] > f['width']]
        for f in sorted(files, key=lambda f: abs(f['width']-720)):
            url = urlsplit(f['link'])
            if url.scheme!='https' or url.netloc not in ('videos.pexels.com','player.vimeo.com'):
                continue
            data = read(Request(f['link']), 32000000)
            if data[4:8] == b'ftyp':
                return data, [item['id'], str(item['user']['name'])[:100]]
    raise ValueError('No matching video')


def fetch(topics, key):
    records = []
    images = []
    for i, topic in enumerate(topics):
        query = urlencode(dict(query=topic, orientation='portrait', per_page=3))
        request = Request('https://api.pexels.com/v1/search?'+query, headers={'Authorization':key})
        choices = json.loads(read(request, 500000))['photos']
        item = next((p for p in choices if p['id'] not in [r['id'] for r in records]), None)
        if not item:
            raise ValueError('No unique photo for '+topic)
        name = str(i+1)+'-'+re.sub(r'[^\w-]', '-', topic)[:48]+'.jpg'
        images.append(photo(item['src']['portrait']))
        records.append(dict(file=name, query=topic, id=item['id'], photographer=item['photographer'],
                            source=item['url'], license='https://www.pexels.com/license/'))
    folder = Path(tempfile.mkdtemp(prefix='seamcut-stock-', dir='.'))
    (folder/'credits.json').write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding='utf8')
    for record, data in zip(records, images):
        (folder/record['file']).write_bytes(data)
    return folder


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('topics', nargs='+')
    args = parser.parse_args()
    if len(args.topics)>3 or any(not t.strip() or len(t)>100 for t in args.topics):
        parser.error('Supply 1–3 topics, 1–100 characters each')
    if not os.getenv('PEXELS_API_KEY'):
        parser.error('Set PEXELS_API_KEY')
    try:
        print(fetch(args.topics, os.environ['PEXELS_API_KEY']))
    except (ValueError, KeyError, OSError, TypeError) as error:
        parser.error('Check Pexels access, results and local storage ('+type(error).__name__+')')
