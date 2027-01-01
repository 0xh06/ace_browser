"""Assemble the shared ACE shell with a pinned Chromium runtime."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
RUNTIME = '45.8.3'
HASHES = {
    'darwin-arm64': '84f1ec67f762bcdefc201c230cbbf289259e9e095ff7327094f6a3c9776a9cb2',
    'darwin-x64': 'f95e531c5e2c6ecc4f867b9b8f3e5d636115e4f4cd55b34acc74ff43e6119a5b',
    'linux-x64': '274b637d90afc70e027efac2423161769b4ccc953c3af248d0287af6e6fe5d4c',
    'win32-x64': 'ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600',
}


def shell():
    html = (ROOT / 'ui/index.html').read_text(encoding='utf8')
    build = (ROOT / 'build.rs').read_text()
    for key, path in re.findall(r'\.replace\(\s*"([^"]+)",\s*include_str!\("([^"]+)"\),?\s*\)', build):
        html = html.replace(key, (ROOT / path).read_text(encoding='utf8'))
    for suffix in ['', '-night']:
        photo = ROOT / '../../ace-website/app/public/images' / f'alpes{suffix}.webp'
        html = html.replace('http://acewall.localhost/' + photo.name, 'data:image/webp;base64,' + base64.b64encode(photo.read_bytes()).decode())
    for module in ['editor', 'cloud-panel']:
        script = (ROOT / 'ui' / (module + '.js')).read_text(encoding='utf8')
        html = html.replace('</body>', '<script>' + script + '</script></body>')
    assert not re.search(r'/\*[A-Z-]+\*/', html)
    return html.replace('{{VERSION}}', VERSION)


def package(platform):
    cache = ROOT / 'target/aurora'
    cache.mkdir(exist_ok=True, parents=True)
    filename = f'electron-v{RUNTIME}-{platform}.zip'
    archive = cache / filename
    if not archive.exists():
        url = f'https://github.com/electron/electron/releases/download/v{RUNTIME}/{filename}'
        subprocess.run(['curl', '--fail', '--location', '--retry', '3', '-o', archive, url], check=True)
    with archive.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != HASHES[platform]:
            raise ValueError(f'Invalid runtime checksum for {platform}')
    out = ROOT / f'release/local-{VERSION}'
    out.mkdir(exist_ok=True, parents=True)
    target = out / f'ACE-{VERSION}-{platform}.zip'
    mac = platform.startswith('darwin')
    prefix = 'ACE.app/Contents/Resources' if mac else 'resources'
    with zipfile.ZipFile(archive) as src, zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=3) as dst:
        for info in src.infolist():
            path = info.filename.replace('Electron.app/', 'ACE.app/', 1)
            if path == prefix + '/default_app.asar' or path.startswith('ACE.app/Contents/_CodeSignature/'):
                continue
            if path == 'ACE.app/Contents/Info.plist':
                props = plistlib.loads(src.read(info))
                props.update(CFBundleName='ACE', CFBundleDisplayName='ACE',
                             CFBundleIdentifier='app.acebrowser.aurora',
                             CFBundleShortVersionString=VERSION, CFBundleVersion=VERSION)
                props.pop('ElectronAsarIntegrity', None)
                dst.writestr(path, plistlib.dumps(props))
                continue
            if path in ('electron', 'electron.exe'):
                path = path.replace('electron', 'ACE')
            with src.open(info) as stream:
                entry = zipfile.ZipInfo(path, info.date_time)
                entry.create_system = info.create_system
                entry.external_attr = info.external_attr
                entry.compress_type = zipfile.ZIP_DEFLATED
                with dst.open(entry, 'w') as sink:
                    shutil.copyfileobj(stream, sink, 1024 * 1024)
        base = prefix + '/app/'
        for name in ('main.cjs', 'preload.cjs'):
            dst.write(ROOT / 'aurora' / name, base + name)
        dst.writestr(base+'package.json', json.dumps(dict(name='ace-aurora', productName='ACE Aurora',
                                                        version=VERSION, main='main.cjs')))
        dst.writestr(base+'shell.html', shell())
    with zipfile.ZipFile(target) as built:
        assert built.testzip() is None
        assert base+'shell.html' in built.namelist()
    print(target, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('platform', choices=HASHES, nargs='+')
    for selected in parser.parse_args().platform:
        package(selected)
