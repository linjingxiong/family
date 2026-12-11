"""Receipt end-to-end test using a temporary shared family. --live uses the local OCR adapter."""
import base64
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect


ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4197"
OUT = ROOT / "artifacts"
LIVE = "--live" in sys.argv


def check(browser):
    sample = browser.new_page(device_scale_factor=3, viewport={"width": 390, "height": 844})
    coffee = base64.b64encode((ROOT / "public/images/coffee.jpg").read_bytes()).decode()
    sample.set_content(f"""<body style="padding:24px 12px;font:16px Microsoft YaHei">
    <b>美团外卖</b><h2>订单已完成</h2><br><h3>家园咖啡店</h3>
    <p style="display:flex;align-items:center;gap:12px"><img width="56" height="56" src="data:image/jpeg;base64,{coffee}">
    桂花拿铁 × 1 <b style="margin-left:auto">¥22.90</b></p>
    <hr><p>支付方式　微信支付</p><p>消费分类　餐饮美食</p><h2>实际扣款　¥22.90</h2></body>""")
    image = sample.screenshot()
    sample.close()
    page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="zh-CN")
    page.on("pageerror", lambda e: print("ERROR", e))
    page.set_default_timeout(6500)
    page.goto(URL)
    page.get_by_role("button",name="创建账号").click()
    page.get_by_label("用户名",exact=True).fill("小雨")
    page.get_by_label("密码",exact=True).fill("test26")
    page.get_by_role("button",name="注册并登录").click()
    page.get_by_label("家庭名称").fill("验收家庭")
    page.get_by_role("button", name="创建家庭").click()
    page.get_by_role("link", name="日常账本").click()
    if not LIVE:
        def recognize(route):
            route.fulfill(json={"text":json.dumps({"平台":"美团","商户":"家园咖啡店","支付方式":"微信支付","实际扣款":22.9,
                "消费分类":"餐饮美食","商品":[{"名称":"桂花拿铁","数量":1,"小计":22.9,"图片区域":[52,240,195,306]}]})})
        page.route("**/receipt-recognition", recognize)
    picker = page.locator(".receipt-intake input[type=file]")
    picker.wait_for(state="attached")
    timings = {}
    def record(request):
        if request.url.endswith("/receipt-recognition"):
            timings["sent"] = time.perf_counter()
            timings["size"] = len(request.post_data_buffer)
    page.on("request", record)
    page.on("response", lambda response: timings.update(received=time.perf_counter()) if response.url.endswith("/receipt-recognition") else None)
    start = time.perf_counter()
    picker.set_input_files({"name":"订单.png","mimeType":"image/png","buffer":image})
    page.locator(".rc-sheet").wait_for(timeout=115000)
    finish = time.perf_counter()
    print("截图 %d B，请求 %d B，准备 %.3f s，接口 %.3f s，结果显示 %.3f s，总计 %.3f s" %
          (len(image), timings["size"], timings["sent"]-start, timings["received"]-timings["sent"], finish-timings["received"], finish-start), flush=True)
    page.wait_for_timeout(650)
    page.screenshot(path=OUT/"integrated-review.png")

    expect(page.get_by_label("实际金额")).to_have_value("22.90")
    page.get_by_label("支出分类").select_option("food")
    page.get_by_role("button",name="确认入账").click()
    page.locator(".rc-row").wait_for()
    first_sent = timings["sent"]
    repeated = time.perf_counter()
    picker.set_input_files({"name":"同一张订单.png","mimeType":"image/png","buffer":image})
    expect(page.get_by_label("实际金额")).to_have_value("22.90")
    assert first_sent == timings["sent"], "重复上传不应再次调用识别服务"
    print("重复上传 %.3f s" % (time.perf_counter()-repeated),flush=True)
    page.keyboard.press("Escape")
    page.reload()
    row = page.locator(".rc-row")
    expect(row).to_have_count(1)
    assert row.locator(".rc-thumbs img").count()==1
    assert row.locator(".rc-thumbs i").count()==3
    assert row.locator(".rc-thumbs>*").evaluate_all("nodes=>nodes.every(el=>el.offsetWidth===45&&el.offsetHeight===45)")
    with page.expect_response(lambda reply: reply.url.endswith("/bills")) as update:
        row.get_by_label("修改分类").select_option("shop")
    assert update.value.ok
    expect(row.get_by_label("修改分类")).to_have_value("shop")
    with page.expect_response(lambda reply: reply.url.endswith("/bills")) as update:
        row.get_by_label("修改分类").select_option("food")
    assert update.value.ok
    expect(row.get_by_label("修改分类")).to_have_value("food")
    row.locator(".rc-name").click()
    expect(page.get_by_label("查看原始截图")).to_be_visible()
    page.get_by_label("5星",exact=True).click()
    page.get_by_label("消费评价").fill("桂花香很清爽。")
    page.get_by_role("button",name="保存评价").click()
    expect(page.get_by_text("评价已保存",exact=True).first).to_be_visible()
    page.screenshot(path=OUT/"integrated-detail.png")
    page.keyboard.press("Escape")
    page.reload()
    expect(page.locator(".rc-rating")).to_have_attribute("aria-label","5星")
    page.screenshot(path=OUT/"integrated-ledger.png")
    page.set_viewport_size({"width":390,"height":844})
    expect(row).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.screenshot(path=OUT/"integrated-mobile.png",full_page=True)


if __name__=="__main__":
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        server=subprocess.Popen([sys.executable,"-X","utf8","shared_server.py","--port","4197","--db",str(Path(temp)/"test.db"),"--receipt-loopback"],cwd=ROOT)
        try:
            for _ in range(40):
                if server.poll() is not None:
                    raise RuntimeError("测试服务启动失败")
                try:
                    urlopen(URL,timeout=.4).close()
                    break
                except OSError:
                    time.sleep(.15)
            with sync_playwright() as p:
                check(p.chromium.launch(channel="chrome"))
                print("截图识别、入账、分类修改、重新打开与评价验收通过")
        finally:
            server.terminate()
            server.wait(timeout=8)
