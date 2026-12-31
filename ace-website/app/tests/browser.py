"""Optional integration test. Run from ace-website/app after npm test."""
from pathlib import Path
import json
import mimetypes
import subprocess
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

SITE = "http://127.0.0.1:4178"
RELAY = """
import {relay} from '../../ACE-Cloud/server.mjs';
const r=relay(':memory:','http://127.0.0.1:4178');
r.server.listen(0,'127.0.0.1',()=>{
  console.log(JSON.stringify([r.server.address().port,r.create()]));
});
"""

# Same on-wire format as the ACE companion, with disposable test data.
WRITE_COPIES = """
async () => {
 const s=JSON.parse(sessionStorage.getItem("ace-profile"));
 const post=async m=>{
   const r=await fetch(s.origin+'/api',{method:"POST",headers:{
      Authorization:'Bearer '+s.auth,'Content-Type':'application/json'
   },body:JSON.stringify(m)});
   if(!r.ok)throw Error('Upload failed');
   return r.json();
 };
 const slot='copy-'+(await post({op:'list'})).id;
 const bytes=Uint8Array.from(atob(s.key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt']);
 const utf=new TextEncoder();
 for(const rev of [1,2]) {
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const buf=await crypto.subtle.encrypt({
     name:'AES-GCM',iv,additionalData:utf.encode('ACE3/'+slot+'/'+rev)
   },key,utf.encode(JSON.stringify({test:rev})));
   const body=btoa(String.fromCharCode(...iv,...new Uint8Array(buf)))
     .replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
   await post({op:'write',slot,rev:rev-1,body});
 }
}
"""


def deliver(route):
    path = urlparse(route.request.url).path
    file = Path("dist") / path.lstrip("/")
    if file.is_dir():
        file /= "index.html"
    assert file.resolve().is_relative_to(Path("dist").resolve())
    kind = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
    route.fulfill(path=file, content_type="application/javascript" if file.suffix == ".js" else kind)


def check(browser, link):
    errors = []

    def new_page(locale="fr"):
        page = browser.new_page(locale=locale, viewport={"width": 390, "height": 844},
                                reduced_motion="reduce")
        page.set_default_timeout(6000)
        # The site is served from the test fixture, the relay uses real loopback HTTP.
        page.context.grant_permissions(["local-network-access"], origin=SITE)
        page.route(SITE + "/**", deliver)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        return page

    mobile = new_page("ar")
    mobile.goto(SITE + "/")
    mobile.wait_for_url(SITE + "/ar/")
    assert mobile.locator("html").get_attribute("dir") == "rtl"
    assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth")
    mobile.click("#menu")
    mobile.wait_for_selector("#navigation.open")
    mobile.keyboard.press("Escape")
    mobile.wait_for_selector("#navigation.open", state="hidden")
    mobile.locator("[data-start]").first.click()
    mobile.wait_for_selector(".article-view")
    mobile.click('[data-form="1"]')
    mobile.wait_for_selector(".duet.tablet")
    mobile.click("[data-send]")
    mobile.wait_for_selector(".startscreen")
    mobile.click('[data-pick="2"]')
    mobile.click("#save-look")
    mobile.reload()
    mobile.wait_for_selector('.sample[data-palette="2"]')
    mobile.goto(SITE + "/ar/search/")
    mobile.wait_for_selector("#total:not(:empty)")
    requests = []
    mobile.on("request", lambda r: requests.append(r.url))
    mobile.fill(".origin input", "Python")
    mobile.wait_for_selector("#matches a")
    assert "python.org" in mobile.locator("#matches a").first.get_attribute("href")
    mobile.fill(".origin input", "2+3*4")
    assert "١٤" in mobile.inner_text("#answer") or "14" in mobile.inner_text("#answer")
    mobile.fill(".origin input", "")
    mobile.click('[data-category="images"]')
    assert mobile.locator("#matches a").count() >= 3
    assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not requests, requests
    mobile.close()

    def connect(name, invitation):
        page = new_page()
        page.goto(SITE + "/account/")
        page.fill("[name=device]", name)
        page.fill("[name=invitation]", invitation)
        page.click("#signin button")
        page.wait_for_selector("#device-list .checkline")
        return page

    owner = connect("Owner", link)
    owner.click("#invite")
    owner.wait_for_selector("#secret:visible")
    guest = connect("Guest", owner.input_value("#secret"))
    assert not guest.is_visible("#invite")
    guest.evaluate(WRITE_COPIES)
    owner.click("#refresh")
    owner.wait_for_selector("#backup-list button")
    assert owner.locator("#events p").count() > 1
    for i, rev in enumerate([2, 1]):
        with owner.expect_download() as download:
            owner.locator("#backup-list button").nth(i).click()
        assert json.loads(download.value.path().read_text()) == {"test": rev}
    owner.click("#device-list button")
    owner.wait_for_selector("#backup-list button", state="detached")
    guest.click("#refresh")
    guest.wait_for_selector("#signin:visible")
    owner.reload()
    owner.wait_for_selector("#invite")
    owner.click("#backup")
    owner.wait_for_selector("#secret:visible")
    recovery = owner.input_value("#secret")
    owner.click("#logout")
    assert owner.evaluate("sessionStorage.getItem('ace-profile')") is None
    restored = connect("Restored", recovery)
    assert restored.is_visible("#invite")
    assert not errors, errors


if __name__ == "__main__":
    with subprocess.Popen(["node", "--input-type=module", "-e", RELAY],
                          stdout=subprocess.PIPE, text=True) as child:
        try:
            port, code = json.loads(child.stdout.readline())
            with sync_playwright() as pw:
                chromium = pw.chromium.launch()
                check(chromium, f"http://127.0.0.1:{port}/#{code}")
                chromium.close()
            print("OK - Mobile, RTL, themes, pairing, copies, alerts, revocation, recovery")
        finally:
            child.terminate()
