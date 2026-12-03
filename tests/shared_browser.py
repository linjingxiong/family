"""Exercise two household accounts and one non-member using separate cookie jars."""

import json
import re
import sqlite3
from contextlib import closing
from uuid import uuid4
from datetime import date, timedelta
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4183"
PASSWORD = "test26"


def register(page, name, avatar=None):
    page.goto(URL)
    page.get_by_role("button", name="创建账号").click()
    page.get_by_label("用户名", exact=True).fill(name)
    if avatar == "preset":
        bear = page.get_by_role("button", name="小熊头像")
        rabbit = page.get_by_role("button", name="小兔头像")
        bear.click()
        expect(bear).to_have_attribute("aria-pressed", "true")
        rabbit.click()
        expect(rabbit).to_have_attribute("aria-pressed", "true")
    if avatar == "upload":
        page.get_by_label("上传头像").set_input_files(ROOT / "public" / "images" / "dad.jpg")
        expect(page.get_by_text("已上传")).to_be_visible()
    page.get_by_label("密码").fill(PASSWORD)
    page.get_by_role("button", name="注册并登录").click()
    expect(page.get_by_role("heading", name="家庭管理")).to_be_visible()
    expect(page.get_by_role("dialog", name="设置你的第一个家庭")).to_be_visible()
    photo = page.request.get(f"{URL}/api/v1/session").json()["user"]["photo"]
    assert (photo == "/images/avatars/rabbit.webp" if avatar == "preset" else photo.startswith("data:image/jpeg;base64,") if avatar == "upload" else photo is None)


def verify_shared_budget(owner, member, outsider, family):
    endpoint = f"{URL}/api/v1/families/{family}"
    origin = {"Origin": URL}
    today = date.fromisoformat(owner.request.get(endpoint).json()["budgetDate"])
    closed_month = (today.replace(day=1)-timedelta(days=1)).isoformat()[:7]
    bill = {"id":"budget-expense", "type":"expense", "amount":7250, "category":"food",
            "date":closed_month+"-02", "account":"cash", "note":"结算账单"}
    assert owner.request.post(endpoint+"/bills", data=bill, headers=origin).ok
    owner.goto(f"{URL}/#budget")
    owner.get_by_role("button", name="上个月").click()
    owner.get_by_role("button", name="创建预算", exact=True).click()
    owner.get_by_role("button", name="分类 1，选择分类", exact=True).click()
    owner.get_by_role("button", name="餐饮美食", exact=True).click()
    owner.get_by_label("餐饮美食（元）").fill("100")
    owner.get_by_role("button", name="添加预算项").click()
    owner.get_by_role("button", name="分类 2，选择分类", exact=True).click()
    expect(owner.get_by_role("button",name="餐饮美食 已添加")).to_be_disabled()
    owner.get_by_role("button", name="日常购物", exact=True).click()
    owner.get_by_label("日常购物（元）").fill("20")
    owner.get_by_role("button", name="添加预算项").click()
    owner.get_by_role("button", name="分类 3，选择分类", exact=True).click()
    owner.get_by_role("dialog").screenshot(path=ROOT / "artifacts" / "shared-budget-category-menu.png", animations="disabled")
    owner.get_by_role("button", name="新增分类", exact=True).click()
    owner.get_by_label("分类名称", exact=True).fill("宠物用品")
    owner.get_by_role("button", name="添加", exact=True).click()
    owner.get_by_label("宠物用品（元）", exact=True).fill("10")
    expect(owner.locator(".budget-editor-total")).to_contain_text("¥130.00")
    owner.get_by_role("button", name="保存草稿").click()
    expect(owner.get_by_text("草稿", exact=True)).to_be_visible()
    category = next(c for c in member.request.get(endpoint).json()["categories"] if c["name"]=="宠物用品")
    assert category["icon"]=="tag"
    assert member.request.post(endpoint+"/bills",data={**bill,"id":"pet-expense","category":category["id"],"amount":500},headers=origin).ok
    rollback_id = "a"*32
    invalid = {"month":closed_month, "operation":"save", "version":1, "publish":False,
               "items":{rollback_id:100,"unrecognized":100}, "newCategories":[{"id":rollback_id,"name":"回滚测试分类"}]}
    assert owner.request.post(endpoint+"/budget",data=invalid,headers=origin).status==400
    assert all(item["id"]!=rollback_id for item in owner.request.get(endpoint).json()["categories"])
    expect(owner.get_by_text("草稿", exact=True)).to_be_visible()
    owner.get_by_role("button", name="编辑预算").click()
    owner.get_by_role("button", name="发布预算").click()
    expect(owner.get_by_text("已发布", exact=True)).to_be_visible()
    payload = {"month":closed_month,"operation":"transfer","from":"shop","to":"food","amount":500,"version":2}
    assert member.request.post(endpoint+"/budget", data={**payload,"amount":0}, headers=origin).status == 400
    assert outsider.request.post(endpoint+"/budget", data=payload, headers=origin).status == 404
    owner.get_by_role("button", name="分类调拨").click()
    owner.get_by_label("调出分类").select_option("shop")
    owner.get_by_label("调入分类").select_option("food")
    owner.get_by_label("调拨金额（元）").fill("5")
    owner.get_by_role("button", name="保存", exact=True).click()
    expect(owner.get_by_text("分类调拨已同步。")).to_be_visible()
    assert owner.request.post(endpoint+"/budget", data=payload, headers=origin).status == 409
    member.goto(f"{URL}/#budget")
    member.get_by_role("button", name="上个月").click()
    expect(member.get_by_text("已发布", exact=True)).to_be_visible()
    expect(member.get_by_role("button",name="编辑预算")).to_be_visible()
    expect(member.get_by_role("button",name="结算本月")).to_be_visible()
    member.get_by_role("button", name="结算本月").click()
    member.get_by_role("button", name="确认结算", exact=True).click()
    receipt = member.get_by_role("dialog", name="月度结算详情")
    expect(receipt).to_contain_text("¥52.50")
    receipt.screenshot(path=ROOT / "artifacts" / "shared-budget-settled.png", animations="disabled")
    settled = owner.request.post(endpoint+"/budget", headers=origin,
                                 data={"month":closed_month,"operation":"settle","version":3})
    assert settled.ok
    assert [item["total"] for item in settled.json()["ledger"]] == [5250]
    assert owner.request.post(endpoint+"/remove",data={"id":bill["id"],"version":1}, headers=origin).status==409
    expect(member.get_by_text("已结算",exact=True)).to_be_visible(timeout=9000)
    member.get_by_role("button",name="完成",exact=True).click()
    member.get_by_role("link",name="家庭预备池").click()
    expect(member.get_by_text(closed_month+" 分类结余转入",exact=True)).to_be_visible()
    expect(member.get_by_role("button",name="发起计划")).to_be_visible()


def verify_shared_approval(owner, member, outsider, family, database):
    endpoint = f"{URL}/api/v1/families/{family}"
    origin = {"Origin": URL}
    member_id = member.request.get(f"{URL}/api/v1/session").json()["user"]["id"]
    with closing(sqlite3.connect(database)) as db, db:
        db.execute("UPDATE members SET role='成员' WHERE family=? AND user=?", (family, member_id))
    member.reload()
    owner.get_by_role("link", name="家庭计划").click()
    owner.get_by_role("button", name="发起计划").click()
    owner.get_by_label("计划名称").fill("周六去惠州泡温泉")
    owner.get_by_label("费用项目 1").fill("温泉门票")
    owner.get_by_label("费用金额（元） 1").fill("30")
    owner.get_by_role("button",name="添加明细").click()
    owner.get_by_label("费用项目 2").fill("交通")
    owner.get_by_label("费用金额（元） 2").fill("10")
    preview = owner.get_by_role("complementary",name="申请预览")
    expect(preview.locator(".plan-composer-amount")).to_have_text("申请金额¥40.00")
    server_today=date.fromisoformat(owner.request.get(endpoint).json()["budgetDate"])
    start=server_today.replace(day=28)
    end=(start+timedelta(days=6)).replace(day=3)
    owner.get_by_role("button",name="计划日期",exact=True).click()
    calendar=owner.get_by_role("group",name="选择出发和返回日期")
    calendar.get_by_role("button",name=start.isoformat(),exact=True).click()
    expect(calendar.get_by_role("button",name="确认日期")).to_be_disabled()
    calendar.get_by_role("button",name="日历下个月").click()
    calendar.get_by_role("button",name=end.isoformat(),exact=True).click()
    expect(calendar.get_by_role("button",name=end.isoformat(),exact=True)).to_have_attribute("aria-pressed","true")
    owner.screenshot(path=ROOT / "artifacts" / "shared-plan-date-range.png", animations="disabled")
    calendar.get_by_role("button",name="确认日期").click()
    def cover_candidates(route):
        route.fulfill(headers={"Access-Control-Allow-Origin":"*"}, json={"query":{"pages":[
            {"index":index,"imageinfo":[{"mime":"image/jpeg","width":1200,"height":650,
             "thumburl":f"https://upload.wikimedia.org/wikipedia/commons/{name}.jpg",
             "descriptionurl":f"https://commons.wikimedia.org/wiki/File:{name}.jpg",
             "extmetadata":{"Artist":{"value":"测试作者"},"LicenseShortName":{"value":"CC BY-SA 4.0"}}}]}
            for index,name in enumerate(("Hot-spring-hotel","Hot-spring-pool-first","Hot-spring-pool-second"),1)]}})
    owner.route("https://commons.wikimedia.org/w/api.php?*", cover_candidates)
    owner.route("https://upload.wikimedia.org/wikipedia/commons/*.jpg",
                lambda route: route.fulfill(path=ROOT / "public/images/plan-covers/hot-spring.webp",content_type="image/webp"))
    owner.get_by_label("使用「外出游玩」样式").check()
    owner.get_by_label("目的地").fill("惠州龙门")
    owner.get_by_label("活动（可选）").fill("温泉")
    expect(owner.get_by_alt_text("封面预览")).to_have_attribute("src","https://upload.wikimedia.org/wikipedia/commons/Hot-spring-pool-first.jpg")
    owner.get_by_role("button",name="更换封面").click()
    expect(owner.get_by_alt_text("封面预览")).to_have_attribute("src","https://upload.wikimedia.org/wikipedia/commons/Hot-spring-pool-second.jpg")
    owner.get_by_role("button",name="更换封面").click()
    expect(owner.get_by_text("温泉氛围示意图")).to_be_visible()
    for index,(title,description) in enumerate((("砂锅粥","泡完去吃你上次喜欢的那家"),("山景汤池","住处附近有露天汤池"),("睡到自然醒","午饭后再出发")),1):
        owner.get_by_role("button",name="添加小期待").click()
        owner.get_by_label(f"小期待标题 {index}").fill(title)
        owner.get_by_label(f"小期待说明 {index}").fill(description)
    owner.get_by_label("小期待配图 2").set_input_files(ROOT / "public/images/plan-covers/hot-spring.webp")
    expect(owner.get_by_text("更换照片",exact=True)).to_be_visible()
    owner.get_by_label("上传封面").set_input_files(ROOT / "public/images/plan-covers/hot-spring.webp")
    expect(owner.get_by_alt_text("封面预览")).to_have_attribute("src", re.compile("^data:image/jpeg;base64,"))
    for _ in range(3):
        owner.get_by_role("button",name="更换封面").click()
    expect(owner.get_by_text("温泉氛围示意图")).to_be_visible()
    owner.get_by_label("申请理由").fill("周末去龙门泡温泉，留出门票和交通费用。")
    expect(preview).to_contain_text("周六去惠州泡温泉")
    expect(preview.locator("img")).to_be_visible()
    owner.set_viewport_size({"width":1440,"height":1000})
    owner.get_by_role("dialog",name="发起家庭计划").screenshot(path=ROOT / "artifacts" / "shared-plan-composer-1440.png", animations="disabled")
    owner.set_viewport_size({"width":1260,"height":880})
    owner.get_by_role("button", name="提交审批").click()
    detail = owner.get_by_role("dialog", name="出行计划申请")
    expect(detail).to_contain_text("申请人不可为自己的计划投票")
    expect(detail.get_by_role("button", name="同意计划")).to_have_count(0)
    pending = owner.request.get(endpoint).json()
    plan = pending["plans"][0]
    assert plan["date"]==start.isoformat() and plan["endDate"]==end.isoformat()
    assert plan["costs"]==[{"name":"温泉门票","amount":3000},{"name":"交通","amount":1000}]
    assert plan["trip"]["cover"]=="atmosphere" and plan["trip"]["destination"]=="惠州龙门"
    assert plan["trip"]["highlights"][1]["photo"].startswith("data:image/jpeg;base64,")
    invalid = {**plan,"id":uuid4().hex,"operation":"save","submit":True,"amount":3999}
    assert owner.request.post(endpoint+"/plan",data=invalid,headers=origin).status==400
    assert owner.request.post(endpoint+"/plan",data={**invalid,"amount":4000,"endDate":"2000-01-01"},headers=origin).status==400
    assert sum(item["locked"] for item in pending["ledger"]) == 0
    vote = {"id":plan["id"], "operation":"vote", "yes":True}
    assert owner.request.post(endpoint+"/plan",data=vote,headers=origin).status==403
    assert outsider.request.post(endpoint+"/plan",data=vote,headers=origin).status==404
    cost_edit = {"id":plan["id"],"operation":"trip-costs","previous":plan["costs"],"costs":plan["costs"]}
    assert owner.request.post(endpoint+"/plan",data=cost_edit,headers=origin).status==403
    draft_id = uuid4().hex
    assert owner.request.post(endpoint+"/plan",data={**plan,"id":draft_id,"operation":"save","submit":False},headers=origin).ok
    cost_edit = {**cost_edit,"id":draft_id,"costs":[*plan["costs"],{"name":"餐费","amount":700}]}
    assert member.request.post(endpoint+"/plan",data=cost_edit,headers=origin).status==403
    edited = owner.request.post(endpoint+"/plan",data=cost_edit,headers=origin).json()
    assert next(item for item in edited["plans"] if item["id"] == draft_id)["amount"] == 4700
    assert owner.request.post(endpoint+"/plan",data=cost_edit,headers=origin).status==409
    member.get_by_role("button", name="前往审批").click()
    member.get_by_role("button",name="查看审批").click()
    trip_dialog = member.locator("dialog.theme-travel-modal")
    trip_dialog.get_by_role("button",name="查看完整路线").click()
    expect(trip_dialog.locator("iframe")).to_have_attribute("src",re.compile(r"https://www\.amap\.com/ssr/embed/search\?"))
    trip_dialog.get_by_role("button",name="关闭详情").click()
    trip_dialog.get_by_role("button",name=re.compile("家庭讨论")).click()
    trip_dialog.get_by_role("textbox",name="家庭讨论留言").fill("出发前记得带泳衣。")
    trip_dialog.get_by_role("button",name="发送讨论").click()
    expect(trip_dialog.get_by_text("出发前记得带泳衣。",exact=True)).to_be_visible()
    expect(trip_dialog.locator(".travel-compose")).to_have_attribute("aria-busy","false")
    expect(trip_dialog.get_by_role("textbox",name="家庭讨论留言")).to_have_value("")
    trip_dialog.get_by_label("添加留言图片").set_input_files(ROOT / "public/images/plan-covers/hot-spring.webp")
    expect(trip_dialog.get_by_role("button",name="移除已选图片 ×")).to_be_visible()
    trip_dialog.get_by_label("引用费用或小期待").select_option("costs:0")
    expect(trip_dialog.get_by_label("引用费用或小期待")).to_have_value("costs:0")
    trip_dialog.get_by_role("button",name="发送讨论").click()
    expect(trip_dialog.get_by_alt_text("家庭讨论附件")).to_be_visible()
    saved_trip = next(item for item in owner.request.get(endpoint).json()["plans"] if item["id"] == plan["id"])
    assert saved_trip["tripComments"][0]["body"] == "出发前记得带泳衣。"
    assert saved_trip["tripComments"][1]["reference"]["label"] == "温泉门票"
    assert saved_trip["tripComments"][1]["photo"].startswith("data:image/jpeg;base64,")
    trip_dialog.locator(".travel-message-reference").filter(has_text="温泉门票").click(timeout=8000)
    expect(trip_dialog.locator(".workspace-detail .detail-target")).to_contain_text("温泉门票")
    trip_dialog.get_by_role("button",name="关闭详情").click()
    owner_id = owner.request.get(f"{URL}/api/v1/session").json()["user"]["id"]
    switch_url = f"{URL}/api/v1/switch-account"
    assert member.request.post(switch_url,data={"id":owner_id},headers=origin).status==403
    def switch_dialog():
        trip_dialog.get_by_role("button", name="关闭").click()
        member.get_by_label("账号菜单").click()
        member.get_by_role("button",name="切换账号").click()
        return member.get_by_role("dialog",name="切换账号")
    switcher=switch_dialog()
    switcher.get_by_label("用户名").fill("林夏")
    switcher.get_by_label("密码").fill("incorrect-password")
    switcher.get_by_role("button",name="登录此账号").click()
    expect(switcher.get_by_role("alert")).to_contain_text("用户名或密码不正确")
    assert member.request.get(f"{URL}/api/v1/session").json()["user"]["id"]==member_id
    switcher.get_by_label("密码").fill(PASSWORD)
    switcher.get_by_role("button",name="登录此账号").click()
    expect(trip_dialog).to_contain_text("申请人不可为自己的计划投票")
    assert member.request.post(endpoint+"/plan",data=vote,headers={**origin,"X-Account-Id":member_id}).status==409
    switcher=switch_dialog()
    switcher.screenshot(path=ROOT / "artifacts" / "account-switcher-desktop.png", animations="disabled")
    switcher.get_by_role("button",name="林秋 切换").click()
    expect(trip_dialog.get_by_role("button",name="同意计划")).to_be_visible()
    assert member.request.get(f"{URL}/api/v1/session").json()["user"]["id"]==member_id
    assert owner.request.get(f"{URL}/api/v1/session").json()["user"]["id"]==owner_id
    trip_dialog.get_by_role("button",name="砂锅粥",exact=True).click()
    heart=trip_dialog.get_by_role("button",name="喜欢 砂锅粥")
    heart.click()
    expect(heart).to_have_attribute("aria-pressed","true")
    expect(heart).to_contain_text("1")
    trip_dialog.get_by_role("button",name="关闭详情").click()
    assert sum(item["locked"] for item in owner.request.get(endpoint).json()["ledger"])==0
    for width,height in ((1440,900),):
        member.set_viewport_size({"width":width,"height":height})
        assert trip_dialog.locator(".application-hero-cover").evaluate("(image) => image.complete && image.naturalWidth > 0")
        assert "linear-gradient" in trip_dialog.locator(".application-hero-cover").evaluate("(image) => getComputedStyle(image).maskImage")
        trip_dialog.screenshot(path=ROOT / "artifacts" / f"shared-trip-approval-{width}.png", animations="disabled")
    member.set_viewport_size({"width":1260,"height":880})
    expect(member.get_by_role("dialog")).to_contain_text(end.isoformat())
    expect(member.get_by_role("dialog")).to_contain_text("温泉门票")
    member.get_by_role("button",name="同意计划").click()
    receipt = member.get_by_role("status").filter(has_text="家庭计划已通过")
    expect(receipt).to_contain_text("¥40.00")
    expect(receipt).to_contain_text("¥12.50")
    receipt.screenshot(path=ROOT / "artifacts" / "shared-plan-approved.png", animations="disabled")
    trip_dialog.locator(".drawer-body").evaluate("(node) => {node.scrollTop=0}")
    trip_dialog.screenshot(path=ROOT / "artifacts" / "shared-trip-approval-passed.png", animations="disabled")
    assert member.request.post(endpoint+"/plan",data=vote,headers=origin).status==409
    expect(detail.get_by_text("家庭计划已通过")).to_be_visible(timeout=9000)
    detail.get_by_label("更换封面").set_input_files(ROOT / "public/images/plan-covers/hot-spring.webp")
    expect(detail.locator(".application-hero-cover")).to_have_attribute("src",re.compile("^data:image/jpeg;base64,"))
    expect(trip_dialog.locator(".application-hero-cover")).to_have_attribute("src",re.compile("^data:image/jpeg;base64,"),timeout=9000)

    other_plan = dict(id=uuid4().hex, operation="save", submit=True, name="第二项计划", reason="验证额度不足", description="",
                      category="food", amount=4000, date=plan["date"])
    assert owner.request.post(endpoint+"/plan",data=other_plan,headers=origin).ok
    extra_vote = member.request.post(endpoint+"/plan",data={**vote,"id":other_plan["id"]},headers=origin).json()
    assert next(item for item in extra_vote["plans"] if item["id"]==other_plan["id"])["status"]=="insufficient"
    assert sum(item["locked"] for item in extra_vote["ledger"])==4000
    owner.get_by_role("button",name="撤回计划").click()
    owner.get_by_role("button",name="确认撤回").click()
    expect(detail.get_by_text("计划已取消",exact=True)).to_be_visible()
    assert sum(item["locked"] for item in owner.request.get(endpoint).json()["ledger"])==0
    declined = {**other_plan,"id":uuid4().hex, "name":"待反对的计划"}
    assert owner.request.post(endpoint+"/plan",data=declined,headers=origin).ok
    rejected = member.request.post(endpoint+"/plan",data={**vote,"id":declined["id"],"yes":False},headers=origin).json()
    assert next(item for item in rejected["plans"] if item["id"]==declined["id"])["status"]=="rejected"
    assert sum(item["locked"] for item in rejected["ledger"])==0
    invite = owner.request.post(endpoint+"/invite",data={},headers=origin).json()["code"]
    assert outsider.request.post(f"{URL}/api/v1/join",data={"code":invite},headers=origin).ok
    three_person = {**other_plan,"id":uuid4().hex, "name":"三人家庭的计划"}
    assert owner.request.post(endpoint+"/plan",data=three_person,headers=origin).ok
    first = member.request.post(endpoint+"/plan",data={**vote,"id":three_person["id"]},headers=origin).json()
    assert next(item for item in first["plans"] if item["id"]==three_person["id"])["status"]=="voting"
    split = outsider.request.post(endpoint+"/plan",data={**vote,"id":three_person["id"],"yes":False},headers=origin).json()
    assert next(item for item in split["plans"] if item["id"]==three_person["id"])["status"]=="noConsensus"
    assert sum(item["locked"] for item in split["ledger"])==0


def verify_dashboard(owner, family):
    endpoint = f"{URL}/api/v1/families/{family}"
    origin = {"Origin": URL}
    today = owner.request.get(endpoint).json()["budgetDate"]
    assert owner.request.post(endpoint+"/budget",headers=origin,data={
        "month":today[:7],"operation":"save","publish":True,"version":None,
        "items":{"food":10000,"shop":20000}
    }).ok
    assert owner.request.post(endpoint+"/bills",headers=origin,data={
        "id":"dashboard-food","type":"expense","amount":3200,"category":"food","date":today,
        "account":"cash","note":"周末早餐"
    }).ok
    assert owner.request.post(endpoint+"/plan",headers=origin,data={
        "operation":"save","id":uuid4().hex,"name":"周末短途旅行","reason":"全家一起出游",
        "description":"","category":"travel","amount":3000,"date":today,"submit":True
    }).ok
    for width,height in [(1440,900),(390,844)]:
        owner.set_viewport_size({"width":width,"height":height})
        owner.goto(f"{URL}/#home")
        owner.reload()
        expect(owner.locator(".reserve-hero")).to_contain_text("¥52.50")
        expect(owner.locator(".dash-top>.home-budget-card").first).to_contain_text("¥268.00")
        expect(owner.locator(".budget-ring-card")).to_contain_text("¥300.00")
        expect(owner.get_by_role("button", name="记一笔", exact=True)).to_be_visible()
        expect(owner.get_by_role("button", name="退出登录")).to_have_count(0)
        menu = owner.locator("summary[aria-label='账号菜单']")
        menu.click()
        themes = owner.get_by_role("group", name="主题配色")
        expect(themes.get_by_role("button")).to_have_count(7)
        for name, palette in (("烟梅紫","plum"),("深松绿","forest"),("陶土红","clay"),("墨蓝灰","slate"),("古铜棕","bronze"),("雾青","teal")):
            option = themes.get_by_role("button", name=name, exact=True)
            option.click()
            expect(option).to_have_attribute("aria-pressed","true")
            assert owner.locator("html").get_attribute("data-palette")==palette
        themes.get_by_role("button", name="深松绿", exact=True).click()
        owner.screenshot(path=ROOT / "artifacts" / f"shared-theme-picker-{width}.png", animations="disabled")
        owner.reload()
        expect(owner.locator(".dashboard-plans")).to_contain_text("周末短途旅行")
        assert owner.locator("html").get_attribute("data-palette")=="forest"
        assert owner.locator(".shared-home-record").evaluate("(node)=>getComputedStyle(node).backgroundColor")=="rgb(53, 93, 76)"
        assert owner.locator(".ring-progress").evaluate("(node)=>getComputedStyle(node).stroke")=="rgb(53, 93, 76)"
        assert owner.locator(".column.latest .column-bars i:nth-child(2)").evaluate("(node)=>getComputedStyle(node).backgroundColor").startswith("color(srgb")
        menu.click()
        themes.get_by_role("button", name="经典紫", exact=True).click()
        assert owner.locator("html").get_attribute("data-palette") is None
        owner.keyboard.press("Escape")
        expect(themes).to_be_hidden()
        expect(owner.locator(".dashboard-plans")).to_contain_text("周末短途旅行")
        expect(owner.locator(".dashboard-recent")).to_contain_text("周末早餐")
        expect(owner.locator(".dashboard-trend")).to_be_visible()
        assert owner.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        owner.screenshot(path=ROOT / "artifacts" / f"shared-dashboard-{width}.png", full_page=True, animations="disabled")
        owner.locator(".dashboard-recent").get_by_role("button",name="周末早餐").click()
        expect(owner.get_by_role("dialog",name="账单详情")).to_be_visible()
        owner.keyboard.press("Escape")
        owner.get_by_role("button", name="记一笔",exact=True).click()
        expect(owner.get_by_role("dialog",name="快速记账")).to_be_visible()
        owner.keyboard.press("Escape")
    owner.set_viewport_size({"width":1440,"height":900})
    owner.get_by_role("link",name="财务分析").click()
    expect(owner.get_by_role("heading",name="财务分析",exact=True)).to_be_visible()


def run(browser, database):
    owner, member, outsider = [browser.new_page(viewport={"width": 1260, "height": 880}) for _ in range(3)]
    errors = []
    for page in (owner, member, outsider):
        page.on("pageerror", lambda error: errors.append(str(error)))
    register(owner, "林夏", "preset")
    owner.screenshot(path=ROOT / "artifacts" / "shared-onboarding-family.png", animations="disabled")
    owner.set_viewport_size({"width": 390, "height": 844})
    expect(owner.get_by_role("dialog").get_by_role("button", name="创建家庭")).to_be_in_viewport()
    owner.screenshot(path=ROOT / "artifacts" / "shared-onboarding-mobile.png", animations="disabled")
    owner.set_viewport_size({"width": 1260, "height": 880})
    owner.get_by_label("家庭名称").fill("同步测试家庭")
    owner.get_by_role("button", name="创建家庭").click()
    expect(owner.get_by_role("heading", name="你好，同步测试家庭")).to_be_visible()
    expect(owner.locator(".ledger-opening")).to_contain_text("同步测试家庭的账本")
    expect(owner.get_by_role("button", name="记第一笔")).to_be_visible()
    expect(owner.locator(".home-reserve-zero")).to_contain_text("各分类未用额度会转入这里")
    expect(owner.locator(".home-budget-card")).to_contain_text("尚未设置")
    expect(owner.get_by_role("dialog")).to_have_count(0)
    owner.get_by_role("button", name="开始设置").click()
    wizard = owner.get_by_role("dialog", name="设置家庭目标")
    expect(wizard).to_be_visible()
    expect(wizard.get_by_role("button", name="下一步")).to_be_disabled()
    wizard.get_by_role("button", name="稍后设置").click()
    owner.get_by_role("button", name="开始设置").click()
    wizard.get_by_role("radio", name="家庭旅行").check()
    wizard.get_by_role("button", name="下一步").click()
    expect(wizard.get_by_label("目标名称")).to_have_value("家庭旅行")
    wizard.get_by_label("目标金额（元）").fill("3600")
    wizard.get_by_label("希望完成的日期").fill((date.today()+timedelta(days=60)).isoformat())
    wizard.get_by_role("button", name="下一步").click()
    expect(wizard.get_by_text("每月参考储蓄")).to_be_visible()
    expect(wizard.get_by_text("¥3,600.00")).to_be_visible()
    owner.screenshot(path=ROOT / "artifacts" / "shared-goal-confirm.png")
    wizard.get_by_role("button", name="保存目标").click()
    expect(owner.get_by_role("heading", name="你好，同步测试家庭")).to_be_visible()
    expect(owner.get_by_role("dialog")).to_have_count(0)
    expect(owner.locator(".goal-card")).to_contain_text("家庭旅行")
    owner.get_by_role("link", name="日常账本").click()
    expect(owner.get_by_text("账本还是空的")).to_be_visible()
    expect(owner.get_by_role("button", name="清除筛选")).to_have_count(0)
    owner.reload()
    expect(owner.locator(".goal-card")).to_contain_text("¥3,600.00")
    owner.get_by_role("link", name="首页", exact=True).click()
    expect(owner.get_by_role("link", name="查看流程")).to_have_count(0)
    expect(owner.locator(".sidebar").get_by_text("月度预算")).to_be_visible()
    expect(owner.get_by_role("link", name="首页", exact=True)).to_have_attribute("aria-current", "page")
    family = owner.get_by_label("当前家庭").input_value()
    owner.get_by_role("link", name="家庭管理").click()
    owner.get_by_role("button", name="生成邀请码").click()
    code = owner.get_by_label("一次性邀请码（7 天有效）").input_value()
    assert code

    register(member, "林秋", "upload")
    member.get_by_role("button", name="用邀请码加入").click()
    member.get_by_label("邀请码").fill(code)
    member.get_by_role("button", name="加入家庭").click()
    expect(member.get_by_role("heading", name="你好，同步测试家庭")).to_be_visible()
    expect(member.get_by_role("status")).to_contain_text("已加入「同步测试家庭」")
    expect(member.get_by_role("dialog")).to_have_count(0)
    member.reload()
    expect(member.get_by_role("button", name="记第一笔")).to_be_visible()
    expect(member.get_by_role("dialog")).to_have_count(0)
    expect(member.locator(".goal-card")).to_contain_text("¥3,600.00")
    expect(member.get_by_role("button", name="编辑目标")).to_be_visible()
    member.get_by_role("link", name="家庭管理").click()
    expect(member.get_by_role("button", name="生成邀请码")).to_be_visible()
    member.get_by_role("link", name="首页", exact=True).click()
    register(outsider, "其他家庭")
    outsider.get_by_role("button", name="稍后设置").click()
    outsider.reload()
    expect(outsider.get_by_role("button", name="继续设置家庭")).to_be_visible()
    expect(outsider.get_by_role("dialog")).to_have_count(0)
    outsider.get_by_role("button", name="继续设置家庭").click()
    outsider.get_by_role("button", name="用邀请码加入").click()
    outsider.get_by_label("邀请码").fill(code)
    outsider.get_by_role("button", name="加入家庭").click()
    expect(outsider.get_by_role("alert")).to_contain_text("已使用")
    assert outsider.request.get(f"{URL}/api/v1/families/{family}").status == 404
    origin = {"Origin": URL}
    assert outsider.request.post(f"{URL}/api/v1/families/{family}/bills", data={}, headers=origin).status == 404
    assert member.request.post(f"{URL}/api/v1/families/{family}/invite", data={}, headers=origin).status == 201
    assert member.request.post(f"{URL}/api/v1/families/{family}/goal", data={}, headers=origin).status == 400

    owner.get_by_role("link", name="日常账本").click()
    owner.get_by_role("button", name="记第一笔").click()
    owner.get_by_label("金额（元）").fill("32.60")
    owner.get_by_label("分类", exact=True).select_option("food")
    owner.get_by_role("button", name="日期、账户与备注").click()
    owner.get_by_label("备注").fill("共享早餐")
    owner.get_by_role("button", name="保存", exact=True).click()
    expect(owner.get_by_role("button", name="共享早餐")).to_contain_text("32.60")
    expect(owner.locator(".just-saved")).to_contain_text("共享早餐")
    owner.get_by_label("搜索账单").fill("无匹配文字")
    expect(owner.get_by_role("button", name="清除筛选")).to_be_visible()
    owner.get_by_role("button", name="清除筛选").click()
    expect(member.get_by_role("button", name="共享早餐")).to_contain_text("32.60", timeout=9000)
    member.screenshot(path=ROOT / "artifacts" / "shared-home.png")
    member.set_viewport_size({"width": 390, "height": 844})
    assert member.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    member.screenshot(path=ROOT / "artifacts" / "shared-home-mobile.png")
    member.get_by_role("button", name="展开导航").click()
    member.get_by_role("link", name="日常账本").click()
    expect(member.get_by_role("heading", name="日常账本")).to_be_visible()
    member.set_viewport_size({"width": 1260, "height": 880})
    member.get_by_role("button", name="共享早餐").click()
    expect(member.get_by_role("dialog")).to_contain_text("林夏")
    expect(member.get_by_role("button", name="编辑账单")).to_have_count(0)
    member.get_by_role("button", name="关闭").click()
    member.screenshot(path=ROOT / "artifacts" / "shared-ledger.png")
    state = member.request.get(f"{URL}/api/v1/families/{family}").json()
    bill = state["bills"][0]
    path = f"{URL}/api/v1/families/{family}/bills"
    assert member.request.post(path, data=bill, headers=origin).status == 403
    assert owner.request.post(path, data=bill, headers={"Origin":"https://example.test"}).status == 403
    owner.get_by_role("button", name="共享早餐").click()
    owner.get_by_role("button", name="编辑账单").click()
    owner.get_by_label("金额（元）").fill("34.00")
    owner.get_by_role("button", name="保存", exact=True).click()
    expect(member.get_by_role("button", name="共享早餐")).to_contain_text("34.00", timeout=9000)
    assert owner.request.post(path, data=bill, headers=origin).status == 409
    expect(member.get_by_role("button", name="退出登录")).to_have_count(0)
    member.locator("summary[aria-label='账号菜单']").click()
    member.get_by_role("button", name="退出登录").click()
    expect(member.get_by_role("heading", name="登录家有余")).to_be_visible()
    member.screenshot(path=ROOT / "artifacts" / "shared-login.png")
    assert member.request.get(f"{URL}/api/v1/families/{family}").status == 401
    member.get_by_label("用户名", exact=True).fill("林秋")
    member.get_by_label("密码").fill(PASSWORD)
    member.get_by_role("button", name="登录", exact=True).click()
    expect(member.get_by_role("heading", name="你好，同步测试家庭")).to_be_visible()
    expect(member.get_by_role("button", name="共享早餐")).to_contain_text("34.00")
    member.goto(URL)
    expect(member.get_by_role("heading", name="你好，同步测试家庭")).to_be_visible()
    owner.get_by_role("button", name="共享早餐").click()
    owner.get_by_role("button", name="删除账单").click()
    owner.get_by_role("button", name="确认删除").click()
    expect(member.get_by_role("button", name="共享早餐")).to_have_count(0, timeout=9000)
    assert member.request.get(f"{URL}/api/v1/families/{family}").json()["hasRecordedBill"]
    member.evaluate("""() => Object.keys(localStorage).filter(k => k.startsWith('jiayouyu.onboarding.v1.'))
        .forEach(k => localStorage.removeItem(k))""")
    member.reload()
    expect(member.get_by_role("heading", name="你好，同步测试家庭")).to_be_visible()
    expect(member.get_by_role("dialog")).to_have_count(0)
    verify_shared_budget(owner, member, outsider, family)
    verify_shared_approval(owner, member, outsider, family, database)
    verify_dashboard(owner, family)
    verify_life_calendar(owner, member, family)
    assert not errors, errors


def verify_life_calendar(owner, member, family):
    endpoint = f"{URL}/api/v1/families/{family}"
    origin = {"Origin": URL}
    day = owner.request.get(endpoint).json()["budgetDate"]
    owner.set_viewport_size({"width":1440,"height":900})
    owner.get_by_role("link",name="生活日历").click()
    expect(owner.get_by_role("heading",name="生活日历")).to_be_visible()
    if date.fromisoformat(day).weekday()==3:
        expect(owner.get_by_role("heading",name="周四加餐")).to_be_visible()
        owner.locator(".life-today img").evaluate("(image) => image.decode()")
        for icon in owner.locator(".life-calendar .has-art img").all():
            icon.evaluate("(image) => image.decode()")
        assert owner.request.get(endpoint).json()["calendar"]==[]
        owner.set_viewport_size({"width":1920,"height":1080})
        owner.screenshot(path=ROOT / "artifacts" / "life-calendar-first-look.png",animations="disabled")
        owner.set_viewport_size({"width":1440,"height":900})
    owner.get_by_role("button",name="添加日期").click()
    form = owner.get_by_role("dialog",name="添加日期")
    form.get_by_label("名称").fill("结婚纪念日")
    form.get_by_label("类型").select_option("anniversary")
    form.get_by_label("重复").select_option("yearly")
    form.get_by_role("button",name="保存日期").click()
    expect(owner.get_by_role("button",name=day+" 结婚纪念日")).to_be_visible()
    event = owner.request.get(endpoint).json()["calendar"][0]
    assert event["date"]==day and event["repeat"]=="yearly"
    assert owner.request.post(f"{URL}/api/v1/families/{uuid4().hex}/calendar",data={"operation":"save","event":event},headers=origin).status==404
    member.goto(URL+"?workspace=shared#calendar")
    expect(member.get_by_role("button",name=day+" 结婚纪念日")).to_be_visible(timeout=9000)
    owner.get_by_role("button",name="周",exact=True).click()
    assert owner.locator(".life-day").count()==7
    owner.get_by_role("button",name="月",exact=True).click()
    assert 28<=owner.locator(".life-day").count()<=42
    owner.get_by_role("button",name="发起计划").click()
    draft=owner.get_by_role("dialog",name="发起家庭计划")
    expect(draft.get_by_label("计划名称")).to_have_value("结婚纪念日")
    expect(draft.locator('input[name="date"]')).to_have_value(day)
    draft.get_by_role("button",name="关闭").click()
    owner.locator(".life-theme").filter(has_text="周四加餐").click()
    form=owner.get_by_role("dialog",name="添加日期")
    expect(form.get_by_label("重复")).to_have_value("weekly")
    form.get_by_role("button",name="保存日期").click()
    dinner = owner.request.get(endpoint).json()["calendar"][-1]
    expect(owner.get_by_role("button",name="编辑",exact=False).filter(has_text="周四加餐")).to_be_visible()
    assert owner.request.post(endpoint+"/calendar",data={"operation":"save","event":{**event,"version":0}},headers=origin).status==409
    next_dinner=(date.fromisoformat(dinner["date"])+timedelta(days=7)).isoformat()
    if next_dinner[:7]==dinner["date"][:7]:
        owner.get_by_role("button",name=next_dinner+" 周四加餐").click()
    owner.locator(".life-today img").evaluate("(image) => image.decode()")
    owner.screenshot(path=ROOT / "artifacts" / "life-calendar-desktop.png",animations="disabled")
    assert owner.request.post(endpoint+"/calendar",data={"operation":"remove","id":dinner["id"],"version":dinner["version"]},headers=origin).ok
    expect(member.get_by_role("button",name=re.compile(r"\d{4}-\d{2}-\d{2}.*周四加餐(?!（推荐）)$"))).to_have_count(0,timeout=9000)


if __name__ == "__main__":
    (ROOT / "artifacts").mkdir(exist_ok=True)
    with TemporaryDirectory(prefix="shared-family-test-") as tmp:
        with (ROOT / "artifacts" / "shared-test-server.log").open("w", encoding="utf-8") as log:
            server = subprocess.Popen([sys.executable, "-X", "utf8", "shared_server.py", "--port", "4183",
                                       "--db", str(Path(tmp) / "households.sqlite3")], cwd=ROOT, stdout=log, stderr=log)
            try:
                limit = monotonic() + 8
                while True:
                    try:
                        with urlopen(URL, timeout=.4):
                            break
                    except OSError:
                        if server.poll() is not None or monotonic() >= limit:
                            raise
                        sleep(.15)
                with sync_playwright() as p:
                    browser = p.chromium.launch(channel="chrome")
                    run(browser, Path(tmp) / "households.sqlite3")
                    print(f"Three isolated browser sessions passed on Chrome {browser.version}.")
                    browser.close()
            finally:
                server.terminate()
                server.wait(timeout=8)


