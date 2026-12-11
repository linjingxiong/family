"""Capture every page and run the local prototype's browser acceptance flow."""
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4180/"
ARTIFACTS = Path(__file__).resolve().parents[1] / "artifacts"
PAGES = {
    "home": "你好，Lawrence 家庭", "book": "日常账本", "budget": "月度预算",
    "pool": "家庭预备池", "plans": "家庭计划", "approval": "审批中心",
    "analysis": "财务分析", "settings": "家庭设置",
}


def assert_centered(dialog, width, height):
    box = dialog.bounding_box()
    assert box, box
    assert abs(box["x"] + box["width"] / 2 - width / 2) < 3, box
    assert abs(box["y"] + box["height"] / 2 - height / 2) < 3, box


def capture(browser):
    for width, height in [(1440, 900), (1536, 1024), (390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height}, locale="zh-CN", reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda response: errors.append(response.url) if response.status >= 400 else None)
        for route, title in PAGES.items():
            page.goto(f"{BASE}#{route}")
            expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), route
            page.screenshot(path=ARTIFACTS / f"{route}-{width}.png", full_page=True, animations="disabled")
        page.goto(f"{BASE}#approval")
        page.locator(".approval-queue .plan-row").first.click()
        modal = page.get_by_role("dialog")
        expect(modal).to_be_visible()
        expect(modal).to_have_class("drawer centered-modal approval-modal")
        box = modal.bounding_box()
        assert box and abs(width - box["x"] - box["width"] - 16) < 3, box
        page.screenshot(path=ARTIFACTS / f"approval-modal-{width}.png", animations="disabled")
        page.keyboard.press("Escape")
        expect(page.get_by_role("dialog")).to_have_count(0)
        page.goto(f"{BASE}#plans")
        page.get_by_role("button", name="发起计划", exact=True).click()
        expect(modal).to_have_class("drawer centered-modal plan-form-modal")
        expect(modal.get_by_role("heading", name="发起家庭计划")).to_be_visible()
        assert_centered(modal, width, height)
        if width == 390:
            body = modal.locator(".drawer-body")
            body.evaluate("(node) => node.scrollTop = node.scrollHeight")
            assert body.evaluate("(node) => node.scrollTop > 0")
            expect(modal.get_by_role("button", name="提交审批")).to_be_in_viewport()
            body.evaluate("(node) => node.scrollTop = 0")
        page.screenshot(path=ARTIFACTS / f"plan-form-{width}.png", animations="disabled")
        page.keyboard.press("Escape")
        expect(modal).to_have_count(0)
        page.goto(f"{BASE}#book")
        page.locator(".book-card .bill-row").first.click()
        expect(modal.get_by_role("heading", name="账单详情")).to_be_visible()
        assert_centered(modal, width, height)
        page.screenshot(path=ARTIFACTS / f"bill-detail-modal-{width}.png", animations="disabled")
        modal.get_by_role("button", name="删除账单").click()
        expect(modal.get_by_role("heading", name="删除这笔账单？")).to_be_visible()
        assert_centered(modal, width, height)
        page.keyboard.press("Escape")
        expect(modal).to_have_count(0)
        assert not errors, errors
        page.close()


def run_flow(browser):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="zh-CN")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def navigate(route):
        page.goto(f"{BASE}#{route}")
        expect(page.get_by_role("heading", name=PAGES[route], exact=True)).to_be_visible()

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def fill(label, value):
        page.get_by_label(label, exact=True).fill(value)

    def select(label, value):
        page.get_by_label(label, exact=True).select_option(value)

    def detail(title):
        if page.url.endswith("#approval"):
            page.locator(".approval-queue .plan-row").filter(has_text=title).click()
        else:
            page.locator(".plan-card").filter(has_text=title).get_by_role("button", name="查看").click()

    navigate("book")
    click("快速记账")
    fill("金额（元）", "17.08")
    select("分类", "food")
    fill("备注", "联动测试零食")
    click("保存")
    page.get_by_role("textbox", name="搜索账单").fill("联动测试零食")
    expect(page.get_by_role("button", name="联动测试零食")).to_be_visible()
    page.get_by_role("button", name="联动测试零食").click()
    click("编辑账单")
    fill("金额（元）", "18.10")
    click("保存")
    expect(page.get_by_role("button", name="联动测试零食")).to_contain_text("18.10")
    page.reload()
    expect(page.get_by_role("button", name="联动测试零食")).to_be_visible()
    page.get_by_role("button", name="联动测试零食").click()
    click("删除账单")
    click("确认删除")
    expect(page.get_by_role("button", name="联动测试零食")).to_have_count(0)

    navigate("plans")
    click("发起计划")
    fill("计划名称", "家庭手作活动")
    select("计划分类", "fun")
    fill("费用项目 1", "手作课")
    fill("费用金额（元） 1", "230")
    click("计划日期")
    click("日历下个月")
    click("2026-12-21")
    click("2026-12-22")
    expect(page.get_by_role("button", name="2026-12-21", exact=True)).to_have_attribute("aria-pressed", "true")
    page.screenshot(path=ARTIFACTS / "local-plan-date-range.png", animations="disabled")
    click("确认日期")
    fill("申请理由", "周末一起参加手作课")
    click("保存草稿")
    expect(page.get_by_role("dialog")).to_contain_text("草稿")
    click("编辑申请")
    expect(page.get_by_role("dialog")).to_have_class("drawer centered-modal plan-form-modal")
    expect(page.get_by_label("计划名称")).to_have_value("家庭手作活动")
    click("提交审批")
    pending = page.get_by_role("dialog")
    expect(pending).to_contain_text("待审批")
    expect(pending).to_contain_text("¥9,850.00")
    expect(pending.get_by_role("button", name="同意计划")).to_have_count(0)
    click("关闭")

    navigate("approval")
    detail("元旦家庭旅行")
    click("同意计划")
    expect(page.get_by_role("dialog")).to_contain_text("已批准")
    expect(page.get_by_role("dialog")).to_contain_text("¥3,000.00")
    approval = page.locator(".approval-confirmed")
    expect(approval).to_contain_text("家庭计划已通过")
    expect(approval).to_contain_text("已锁定额度")
    expect(approval.locator(".approval-confirmed-votes .avatar")).to_have_count(2)
    approval.screenshot(path=ARTIFACTS / "ritual-approval-confirmed.png", animations="disabled")
    page.screenshot(path=ARTIFACTS / "approval-completed.png", animations="disabled")
    click("完成")
    page.get_by_role("button", name="切换为爸爸", exact=True).click()
    navigate("plans")
    detail("元旦家庭旅行")
    click("开始执行")
    click("记录消费")
    fill("金额（元）", "3100")
    click("保存")
    expect(page.get_by_role("alert")).to_contain_text("追加申请")
    fill("金额（元）", "2800")
    fill("备注", "旅行订金")
    click("保存")
    expect(page.get_by_role("dialog")).to_contain_text("旅行订金")
    click("执行结算")
    click("确认结算")
    expect(page.get_by_role("dialog")).to_contain_text("已完成")
    click("关闭")

    navigate("budget")
    click("结算本月")
    click("确认结算")
    expect(page.get_by_role("dialog")).to_contain_text("¥2,750.00")
    settlement = page.get_by_role("dialog", name="月度结算详情")
    expect(settlement.locator(".settlement-ticket")).to_contain_text("本月已转入家庭预备池")
    expect(settlement.locator(".settlement-balances")).to_contain_text("转入后总额")
    settlement.screenshot(path=ARTIFACTS / "ritual-monthly-settlement.png", animations="disabled")
    click("关闭")
    navigate("pool")
    expect(page.get_by_text("2026-11 分类结余转入").first).to_be_visible()
    navigate("analysis")
    click("按年")
    expect(page.get_by_role("img", name="12月", exact=False).first).to_be_visible()
    navigate("settings")
    click("创建家庭")
    fill("家庭名称", "独立测试家庭")
    fill("你的姓名", "成员甲")
    click("保存")
    cover = page.locator(".ledger-opening")
    expect(cover.get_by_role("heading", name="独立测试家庭的账本")).to_be_visible()
    expect(cover.get_by_role("button", name="记第一笔")).to_be_visible()
    cover.screenshot(path=ARTIFACTS / "ritual-ledger-opening.png", animations="disabled")
    click("开始设置")
    expect(page.get_by_role("dialog", name="设置家庭目标")).to_be_visible()
    click("稍后设置")
    expect(page.get_by_role("heading", name="你好，独立测试家庭")).to_be_visible()
    page.goto(f"{BASE}#book")
    expect(page.get_by_text("还没有账单")).to_be_visible()
    expect(page.locator(".receipt-intake-art")).to_have_js_property("naturalWidth",384)
    page.screenshot(path=ARTIFACTS / "receipt-import-empty.png", animations="disabled")
    assert not errors, errors
    page.close()


def run_tour(browser):
    url = urlsplit(BASE)
    demo_url = urlunsplit(url._replace(query="workspace=demo", fragment="home"))
    for width, height in [(1440, 900), (390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        errors, api_calls = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: api_calls.append(request.url) if "/api/" in request.url else None)
        page.goto(demo_url)
        storage_before = page.evaluate("JSON.stringify(localStorage)")
        expect(page.get_by_role("link", name="流程演示")).to_have_count(0)
        page.goto(urlunsplit(url._replace(query="workspace=tour", fragment="")))
        expected = (
            "设置你的第一个家庭", "从第一笔开始", "想先完成哪件事？",
            "把目标写成金额和日期", "确认你的家庭目标", "家庭目标已保存", "快速记账",
            "日常账本", "家庭计划审批", "你的同意已记录", "家庭计划已通过", "家庭预备池",
        )
        for i, label in enumerate(expected, start=1):
            screen = page.get_by_role("dialog") if i in (1, 3, 4, 5, 7, 9, 10, 11) else page
            if i in (10, 11):
                expect(screen.get_by_role("status")).to_contain_text(label)
            else:
                expect(screen.get_by_role("heading", name=label, exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), (width, i)
            if i == 6:
                expect(page.locator(".goal-card")).to_contain_text("家庭旅行")
                expect(page.get_by_role("dialog")).to_have_count(0)
                page.get_by_role("button", name="下一步：体验审批").click()
                expect(page.get_by_role("dialog", name="家庭计划审批")).to_be_visible()
                page.get_by_role("button", name="上一步").click()
                page.get_by_role("button", name="体验记账").click()
                continue
            if i == 8:
                expect(page.locator(".book-card .just-saved")).to_contain_text("32.60")
            if i == 10:
                expect(page.get_by_role("dialog").get_by_role("status")).to_contain_text("还差 1 票")
            if i == 11:
                expect(page.get_by_role("dialog").locator(".fund-effect")).to_contain_text("1,300.00")
            if i == 12:
                expect(page.locator(".hero-breakdown")).to_contain_text("1,200.00")
            if i in (1, 2, 5, 6, 7, 9, 10, 11):
                page.screenshot(path=ARTIFACTS / f"tour-{i:02}-{width}.png", animations="disabled")
            if i < len(expected):
                expect(page.get_by_role("button", name="下一步")).to_be_in_viewport()
                page.get_by_role("button", name="下一步").click()
        page.get_by_role("button", name="上一步").click()
        expect(page.get_by_role("status")).to_contain_text("家庭计划已通过")
        page.get_by_role("button", name="下一步").click()
        page.get_by_role("button", name="重播").click()
        expect(page.get_by_role("dialog", name="设置你的第一个家庭")).to_be_visible()
        page.get_by_role("button", name="退出演示").click()
        expect(page.get_by_role("heading", name=PAGES["home"])).to_be_visible()
        assert page.evaluate("JSON.stringify(localStorage)") == storage_before
        assert not errors and not api_calls, (errors, api_calls)
        page.close()


if __name__ == "__main__":
    ARTIFACTS.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        capture(browser)
        run_flow(browser)
        run_tour(browser)
        print(f"Page screenshots, business workflow and guided tour passed on Chrome {browser.version}.")
        browser.close()
