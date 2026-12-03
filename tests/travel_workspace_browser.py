"""Desktop visual acceptance for the travel workspace on the running local server."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4182/?workspace=approval-themes"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page()
    for width, height in ((1920, 1080), (1440, 900), (1366, 768)):
        page.set_viewport_size({"width": width, "height": height})
        page.goto(URL)
        page.locator(".theme-gallery-entry").first.click()
        dialog = page.get_by_role("dialog")
        expect(dialog).to_be_visible()
        page.screenshot(path=ROOT / f"artifacts/travel-workspace-{width}.png", animations="disabled")
        for key, label in (("costs", "查看全部"), ("highlights", "共 6 项"), ("discussion", "家庭讨论"), ("route", "查看完整路线")):
            opener = dialog.locator(".travel-count") if key == "highlights" else dialog.get_by_role("button", name=label)
            opener.click()
            pane = dialog.locator(".workspace-detail")
            expect(pane).to_be_visible()
            bounds = pane.bounding_box()
            assert bounds["x"] >= 0 and bounds["y"] >= 0 and bounds["x"] + bounds["width"] <= width
            page.screenshot(path=ROOT / f"artifacts/travel-workspace-{key}-{width}.png", animations="disabled")
            pane.get_by_role("button", name="关闭详情").click()
            expect(pane).to_have_count(0)
            expect(dialog).to_be_visible()
        dialog.get_by_role("button", name="家庭讨论").click()
        pane = dialog.locator(".workspace-detail")
        pane.get_by_role("textbox", name="家庭讨论留言").fill("下次可以带上相机。")
        pane.get_by_role("button", name="发送讨论").click()
        expect(pane.get_by_text("下次可以带上相机。", exact=True)).to_be_visible()
        pane.get_by_role("heading").focus()
        page.keyboard.press("Escape")
        expect(pane).to_have_count(0)
        expect(dialog).to_be_visible()
        dialog.get_by_role("button", name="查看全部").click()
        for index in range(4):
            pane.get_by_role("button", name="添加费用").click()
            pane.get_by_label("费用名称").fill(f"新增费用 {index + 1}")
            pane.get_by_label("金额（元）").fill("25")
            pane.get_by_role("button", name="添加", exact=True).click()
        expect(pane.get_by_text("预计总费用 · 共 10 项")).to_be_visible()
        expect(dialog.get_by_role("button", name="申请总额 ¥1,300.00", exact=False)).to_be_visible()
        page.screenshot(path=ROOT / f"artifacts/travel-workspace-long-{width}.png", animations="disabled")
    browser.close()
