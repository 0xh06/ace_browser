"""Run after npm test. WebRTC uses browser-provided synthetic media only."""
from browser import SITE, deliver, subprocess, json, RELAY, sync_playwright
from zipfile import ZipFile
import sys


def studio(browser):
    page = browser.new_page(viewport={"width": 1280, "height": 880}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(8000)
    page.route(SITE + "/**", deliver)
    page.goto(SITE + "/creator/")
    page.wait_for_function("document.querySelector('#log').innerText.includes('Audit')")
    assert page.locator("iframe").get_attribute("sandbox") == "allow-scripts"
    page.click('[data-add="counter"]')
    page.click("#run")
    app = page.frame_locator("iframe")
    app.get_by_text("0", exact=True).click()
    app.get_by_text("1", exact=True).wait_for()
    page.select_option("#format", "extension")
    page.click("#save")
    with page.expect_download() as download:
        page.click("#pack")
    with ZipFile(download.value.path()) as archive:
        assert json.loads(archive.read("manifest.json"))["manifest_version"] == 3
        assert b"ACE.on" in archive.read("main.js")
    if "--shots" in sys.argv:
        page.screenshot(path="../../ACE/app/target/qa/one-creator.png")
    page.set_viewport_size({"width": 375, "height": 812})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    print("Creator OK")
    page.close()


def rooms(browser, url, code):
    def join(name, token):
        page = browser.new_page()
        page.set_default_timeout(14000)
        page.goto(url)
        page.fill('#pair [name="invite"]', url + "/#" + token)
        page.fill('#pair [name="name"]', name)
        page.click("#pair button")
        page.wait_for_selector("#desk:visible")
        return page

    owner = join("Owner", code)
    owner.click('[data-view="devices"]')
    owner.get_by_text("Inviter un appareil").click()
    owner.wait_for_selector("#feed textarea")
    guest = join("Guest", owner.input_value("#feed textarea").split("#")[1])
    for page in [guest, owner]:
        page.click('[data-view="rooms"]')
        page.locator("#status").filter(has_text="connecté").wait_for()
        page.click("#room summary")
    owner.select_option('#speak select', "slide")
    owner.fill('#speak [name="text"]', "Diapositive de test")
    owner.click("#speak button")
    guest.get_by_text("Présentation · Diapositive de test").first.wait_for()
    owner.click("#call")
    guest.click("#offer button")
    for page in [guest, owner]:
        page.wait_for_selector("#stream[data-live]")
        assert page.locator("#stream").evaluate("(el)=>el.videoWidth")>0
    owner.click("#hangup")
    guest.wait_for_selector("#stream[data-live]",state="detached")
    # Use a synthetic canvas in place of a desktop capture, never the host display.
    owner.evaluate("""() => {
      const canvas=document.createElement("canvas");
      canvas.width=512; canvas.height=288;
      const ctx=canvas.getContext("2d");
      setInterval(()=>ctx.fillText(String(performance.now()),20,40),100);
      navigator.mediaDevices.getDisplayMedia=async()=>canvas.captureStream(10);
    }""")
    owner.click("#share-screen")
    guest.click("#offer button")
    guest.wait_for_selector("#stream[data-live]")
    assert guest.locator("#stream").evaluate("(el)=>el.videoWidth") == 512
    guest.click("#hangup")
    print("Rooms, slides, video and synthetic screen share OK")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        studio(browser)
        with subprocess.Popen(["node", "--input-type=module", "-e", RELAY],
                              stdout=subprocess.PIPE, text=True) as child:
            try:
                port, code = json.loads(child.stdout.readline())
                rooms(browser, f"http://127.0.0.1:{port}", code)
            finally:
                child.terminate()
        browser.close()
