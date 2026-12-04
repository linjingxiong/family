"""Template platform browser and API acceptance, backed by an isolated SQLite file."""
from contextlib import closing
from pathlib import Path
import re
import secrets
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.request import urlopen
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from shared_server import SCHEMA, db_open, password_hash, budget_today
from template_platform import SCHEMA as TEMPLATE_SCHEMA, bootstrap, manage

URL = "http://127.0.0.1:4188"
ORIGIN = {"Origin": URL}
ADMIN = "1" * 32
MEMBER = "2" * 32
OTHER = "3" * 32
FAMILY = "4" * 32
PRIVATE = "5" * 32
PASSWORD = "template26"

def seed(path,publish=False):
    with closing(db_open(path)) as db, db:
        db.executescript(SCHEMA)
        db.executescript(TEMPLATE_SCHEMA)
        bootstrap(db)
        salt = secrets.token_bytes(16)
        for key, username in ((ADMIN,"模板设计员"),(MEMBER,"体验家人"),(OTHER,"其他家庭用户")):
            db.execute("INSERT OR IGNORE INTO users (id,email,name,salt,password) VALUES (?,?,?,?,?)",
                       (key,username,username,salt,password_hash(PASSWORD,salt)))
        db.execute("INSERT OR IGNORE INTO families VALUES (?,?)",(FAMILY,"模板验收家庭"))
        db.execute("INSERT OR IGNORE INTO families VALUES (?,?)",(PRIVATE,"另一家庭"))
        for family, user in ((FAMILY,ADMIN),(FAMILY,MEMBER),(PRIVATE,OTHER)):
            db.execute("INSERT OR IGNORE INTO members VALUES (?,?,?)",(family,user,"管理员"))
        last_closed_month=(budget_today().replace(day=1).toordinal()-1)
        from datetime import date
        month=date.fromordinal(last_closed_month).isoformat()[:7]
        db.execute("INSERT OR IGNORE INTO monthly_budgets VALUES (?,?,?,?,?,?,?)",(FAMILY,month,"settled","{}","[]",None,1))
        db.execute("INSERT OR IGNORE INTO budget_surpluses (family,month,amount,before_total,actor,date) VALUES (?,?,?,?,?,?)",
                   (FAMILY,month,300000,0,ADMIN,budget_today().isoformat()))
        if publish:
            import json
            for key in ("travel","grocery","movie"):
                row=db.execute("SELECT draft,revision FROM approval_templates WHERE id=?",(key,)).fetchone()
                if not db.execute("SELECT 1 FROM approval_template_releases WHERE template=?",(key,)).fetchone():
                    manage(db,dict(operation="publish",id=key,revision=row["revision"],draft=json.loads(row["draft"]),audience="all"))

def login(page,user):
    page.goto(URL)
    page.get_by_label("用户名",exact=True).fill(user)
    page.get_by_label("密码",exact=True).fill(PASSWORD)
    page.get_by_role("button",name="登录",exact=True).click()
    expect(page.locator(".shared-account")).to_be_visible()
    deferrals=page.get_by_role("button",name="稍后设置",exact=True)
    if deferrals.count():
        deferrals.first.click()
    close=page.get_by_role("button",name="关闭",exact=True)
    if close.count():
        close.first.click()

def shot(page,name):
    page.screenshot(path=str(ROOT/"artifacts"/("templates-"+name+".png")),animations="disabled",timeout=12000)

def post(page,path,data):
    return page.request.post(URL+"/api/v1/"+path,data=data,headers=ORIGIN)

def feed(page,path):
    response=page.request.get(URL+"/api/v1/"+path)
    assert response.ok,response.text()
    return response.json()

def run(browser):
    a=browser.new_page(viewport={"width":1680,"height":1000})
    b=browser.new_page(viewport={"width":1440,"height":900})
    c=browser.new_page(viewport={"width":1366,"height":768})
    login(a,"模板设计员");login(b,"体验家人");login(c,"其他家庭用户")
    assert b.request.get(URL+"/api/v1/template-admin").status==403
    assert c.request.get(URL+"/api/v1/families/"+FAMILY+"/templates").status==404
    a.get_by_role("link",name="模板管理",exact=True).click()
    expect(a.get_by_role("heading",name="模板管理")).to_be_visible()
    a.get_by_role("button",name="基础组件库",exact=True).click()
    expect(a.locator(".tpl-library-grid").first).to_be_visible()
    shot(a,"library-1680")
    a.get_by_role("button",name="模板列表",exact=True).click()

    for name,scope,targets in (("旅游出游","指定家庭",FAMILY),("日常买菜","全部家庭",""),("电影之夜","指定账户",MEMBER)):
        card=a.locator(".tpl-record-grid article").filter(has=a.get_by_role("heading",name=name,exact=True))
        card.get_by_role("button",name="打开设计器").click()
        expect(a.locator(".tpl-editor")).to_be_visible()
        a.get_by_role("button",name="模板设置",exact=True).click()
        a.get_by_label("简介").fill("和家人一起安排"+name+"，清楚记录这次计划。")
        a.get_by_role("button",name="保存",exact=True).click()
        expect(a.get_by_text("草稿已保存",exact=True)).to_be_visible()
        a.get_by_role("button",name="内容",exact=True).click()
        shot(a,name+"-1680")
        if name=="旅游出游":
            a.get_by_role("button",name="布局",exact=True).click()
            for width,height in ((1648,928),(1920,1080),(1440,900),(1280,800)):
                a.set_viewport_size({"width":width,"height":height})
                assert a.locator(".tpl-editor-grid").evaluate("(node)=>node.scrollWidth<=node.clientWidth+1")
                bounds=a.locator(".tpl-browser-viewport").bounding_box()
                assert abs(bounds["width"]/bounds["height"]-1.6)<.008,(width,height,bounds)
                a.evaluate("document.fonts.ready")
                shot(a,"travel-designer-"+str(width))
            a.set_viewport_size({"width":1680,"height":1000})
            selected=a.locator(".tpl-design-node.selected")
            expect(selected).to_have_count(1)
            a.get_by_role("button",name="锁定组件",exact=True).click()
            expect(a.get_by_label("组件间距（px）")).to_be_disabled()
            a.get_by_role("button",name="解锁组件",exact=True).click()
            a.get_by_label("左列比例").fill("45")
            a.get_by_label("左列比例").press("Enter")
            expect(a.get_by_label("右列比例")).to_have_value("55")
            a.get_by_label("圆角（px）").fill("12")
            a.get_by_label("圆角（px）").press("Enter")
            assert a.locator('[data-layout-id="details"]').evaluate("(node)=>node.style.borderRadius")=="12px"
            a.get_by_role("button",name="预览",exact=True).click()
            expect(a.get_by_role("dialog",name="提案预览").locator(".tpl-design-node")).to_have_count(0)
            a.get_by_role("button",name="返回设计",exact=True).click()
            a.get_by_label("画布尺寸",exact=True).select_option("custom")
            canvasDialog=a.get_by_role("dialog",name="自定义画布尺寸")
            canvasDialog.get_by_label("宽度（px）").fill("1200")
            canvasDialog.get_by_label("高度（px）").fill("600")
            canvasDialog.get_by_role("button",name="应用").click()
            bounds=a.locator(".tpl-browser-viewport").bounding_box()
            assert abs(bounds["width"]/bounds["height"]-2)<.015,bounds
        a.get_by_role("button",name="发布",exact=True).click()
        panel=a.get_by_role("dialog",name="发布审批模板")
        panel.get_by_label("发布范围").select_option(label=scope)
        if targets:
            panel.get_by_role("textbox").fill(targets)
        panel.get_by_role("button",name="确认发布").click()
        expect(a.get_by_text("模板已发布",exact=True)).to_be_visible()
        a.get_by_role("button",name="返回模板中心").click()

    ids=lambda page,family:{item["id"] for item in feed(page,"families/"+family+"/templates")}
    assert ids(a,FAMILY)=={"travel","grocery"}
    assert ids(b,FAMILY)=={"travel","grocery","movie"}
    assert ids(c,PRIVATE)=={"grocery"}

    a.get_by_role("button",name="新建模板").click()
    palette=a.locator(".tpl-palette")
    a.get_by_role("button",name="查看完整示例").click()
    expect(a.locator(".tpl-stage").get_by_role("heading",name="惠州 · 龙门温泉之旅")).to_be_visible()
    a.get_by_role("button",name="手机端").click()
    assert a.locator(".tpl-frame").evaluate("(node)=>node.offsetWidth")==375
    shot(a,"reference-phone-1680")
    a.get_by_role("button",name="桌面端").click()
    a.get_by_label("示例主题").select_option("cinema")
    expect(a.locator(".tpl-stage").get_by_role("heading",name="周末观影之夜")).to_be_visible()
    shot(a,"reference-movie-1680")
    a.get_by_label("示例主题").select_option("market")
    expect(a.locator(".tpl-stage").get_by_role("heading",name="今日晚餐 · 新鲜食材采购")).to_be_visible()
    shot(a,"reference-grocery-1680")
    a.locator(".tpl-stage-menu summary").click()
    a.get_by_role("button",name="结构",exact=True).click()
    expect(a.locator(".tpl-stage .tpl-node")).to_have_count(0)
    palette.get_by_role("button",name="主题封面",exact=True).click()
    palette.get_by_role("button",name="垂直布局",exact=True).click()
    palette.get_by_role("button",name="高级组件").click()
    palette.get_by_role("button",name="金额",exact=True).click()
    a.get_by_role("button",name="上移 布局容器",exact=True).click()
    a.get_by_role("button",name="撤销",exact=True).click()
    a.get_by_role("button",name="重做",exact=True).click()
    a.get_by_role("button",name="撤销",exact=True).click()
    a.locator(".tpl-stage").get_by_role("button",name="金额",exact=True).click()
    a.get_by_role("button",name="数据",exact=True).click()
    expect(a.get_by_label("计入申请总额")).to_be_checked()
    a.get_by_label("所属布局").select_option(label="主画布")
    palette.get_by_role("button",name="下拉选择",exact=True).click()
    a.context.grant_permissions(["geolocation"])
    a.context.set_geolocation({"latitude":23.129,"longitude":113.264})
    a.route("https://nominatim.openstreetmap.org/reverse?**",lambda route:route.fulfill(json={"address":{"city":"广州市","city_district":"越秀区"}}))
    palette.get_by_role("button",name="路线地图",exact=True).drag_to(a.locator(".tpl-drop-target"))
    expect(a.get_by_text("广州市 · 越秀区",exact=True)).to_be_visible()
    expect(a.locator(".tpl-map-viewport iframe")).to_have_attribute("src",re.compile("openstreetmap.org/export/embed"))
    a.get_by_text("广州市 · 越秀区",exact=True).scroll_into_view_if_needed()
    shot(a,"local-map-1680")
    a.locator(".tpl-stage-menu summary").click()
    a.locator(".tpl-stage-tools").get_by_role("button",name="800px").click()
    a.get_by_label("画布宽度（px）").fill("580")
    a.get_by_label("画布宽度（px）").press("Tab")
    assert a.locator(".tpl-frame").evaluate("(node)=>node.offsetWidth")==580
    a.get_by_label("画布缩放").fill("75")
    a.get_by_label("画布缩放").press("Enter")
    assert a.locator(".tpl-frame").evaluate("(node)=>node.offsetWidth")==580
    assert abs(a.locator(".tpl-frame").bounding_box()["width"]-435)<2
    a.get_by_label("画布缩放").fill("100")
    a.get_by_label("画布缩放").press("Enter")
    a.get_by_role("button",name="结构树",exact=True).click()
    tree=a.locator(".tpl-tree").first
    tree.get_by_role("button",name="路线地图",exact=True).drag_to(tree.get_by_role("button",name="拖入 布局容器",exact=True))
    expect(tree.locator("ul").get_by_role("button",name="路线地图",exact=True)).to_be_visible()
    tree.get_by_role("button",name="下拉选择",exact=True).drag_to(tree.get_by_role("button",name="拖入 布局容器",exact=True))
    tree.get_by_role("button",name="布局容器",exact=True).click()
    a.get_by_role("button",name="布局",exact=True).click()
    a.get_by_role("button",name="水平排列",exact=True).click()
    a.get_by_label("组件间距（px）").fill("12")
    a.get_by_label("组件间距（px）").press("Tab")
    tree.get_by_role("button",name="路线地图",exact=True).click()
    a.get_by_label("宽度模式").select_option("fill")
    a.get_by_label("横向填充权重").fill("45")
    a.get_by_label("横向填充权重").press("Tab")
    tree.get_by_role("button",name="下拉选择",exact=True).click()
    a.get_by_label("宽度模式").select_option("fill")
    a.get_by_label("横向填充权重").fill("55")
    a.get_by_label("横向填充权重").press("Tab")
    row=a.locator(".tpl-stage .tpl-flow-row")
    expect(row).to_be_visible()
    def child_ratio(node):
        return node.evaluate("(node)=>node.children[0].offsetWidth/(node.children[0].offsetWidth+node.children[1].offsetWidth)")
    assert abs(child_ratio(row)-.45)<.03
    divider=row.get_by_role("button",name="调整 路线地图 和 下拉选择 的比例")
    divider.scroll_into_view_if_needed()
    point=divider.bounding_box()
    a.mouse.move(point["x"]+point["width"]/2,point["y"]+point["height"]/2)
    a.mouse.down()
    a.mouse.move(point["x"]+point["width"]/2+45,point["y"]+point["height"]/2,steps=4)
    a.mouse.up()
    assert child_ratio(row)>.49
    a.get_by_role("button",name="撤销",exact=True).click()
    assert abs(child_ratio(row)-.45)<.03
    shot(a,"layout-designer-1680")
    a.get_by_role("button",name="手机端").click()
    assert row.evaluate("(node)=>getComputedStyle(node).flexDirection")=="column"
    a.get_by_role("button",name="桌面端").click()
    a.get_by_role("button",name="基础模块",exact=True).click()
    palette.get_by_role("button",name="选择投票",exact=True).drag_to(a.locator(".tpl-drop-target"))
    a.locator(".tpl-stage").get_by_role("button",name="添加候选项").click()
    candidates=a.get_by_label("候选项（每行一个）")
    candidates.fill("周六上午\n周日下午")
    candidates.press("Tab")
    expect(a.locator(".tpl-stage .tpl-poll")).to_contain_text("周六上午")
    a.get_by_role("button",name="模板设置",exact=True).click()
    a.get_by_label("模板名称").fill("周末家庭花事")
    a.get_by_label("分类").fill("家庭生活")
    a.get_by_role("button",name="浅紫日常",exact=True).click()
    a.get_by_role("button",name="保存",exact=True).click()
    expect(a.get_by_text("草稿已保存",exact=True)).to_be_visible()
    a.get_by_role("button",name="返回模板中心").click()
    a.reload()
    card=a.locator(".tpl-record-grid article").filter(has=a.get_by_role("heading",name="周末家庭花事",exact=True))
    card.get_by_role("button",name="打开设计器").click()
    expect(a.locator(".tpl-stage").get_by_role("heading",name="金额",exact=True)).to_be_visible()
    a.get_by_role("button",name="发布",exact=True).click()
    a.get_by_role("button",name="确认发布").click()
    expect(a.get_by_text("模板已发布",exact=True)).to_be_visible()
    fourth=next(item for item in feed(b,"families/"+FAMILY+"/templates") if item["snapshot"]["name"]=="周末家庭花事")
    assert len(fourth["snapshot"]["amountSources"])==1
    assert fourth["snapshot"]["canvasWidth"]==580

    b.get_by_role("link",name="审批模板",exact=True).click()
    fourth_card=b.locator(".tpl-record-grid article").filter(has=b.get_by_role("heading",name="周末家庭花事",exact=True))
    fourth_card.get_by_role("button",name="使用模板").click()
    choice_form=b.get_by_role("dialog",name="填写家庭提案")
    assert choice_form.locator(".tpl-canvas").evaluate("(node)=>node.offsetWidth")==580
    assert abs(child_ratio(choice_form.locator(".tpl-flow-row"))-.45)<.03
    shot(b,"layout-proposal-1440")
    choice_form.get_by_label("提案名称").fill("自定义选项草稿")
    expect(choice_form.get_by_text("无法获取当前位置，仍可手动填写地址",exact=True)).to_be_visible(timeout=9000)
    choice_form.get_by_label("地图地址").fill("广州图书馆")
    choice_form.get_by_role("button",name="查看地址").click()
    expect(choice_form.locator(".tpl-map-caption")).to_contain_text("广州图书馆")
    choice_form.get_by_role("button",name="新增选项").click()
    choice_form.get_by_label("新选项名称").fill("周日早上")
    choice_form.get_by_role("button",name="添加并选中").click()
    expect(choice_form.get_by_label("下拉选择")).to_have_value("周日早上")
    choice_form.get_by_role("button",name="保存草稿").click()
    expect(choice_form).to_have_count(0)
    b.reload()
    b.get_by_role("button",name="自定义选项草稿").click()
    expect(choice_form.get_by_label("下拉选择")).to_have_value("周日早上")
    expect(choice_form.locator(".tpl-map-caption")).to_contain_text("广州图书馆")
    choice_form.get_by_role("button",name="关闭",exact=True).click()
    card=b.locator(".tpl-record-grid article").filter(has=b.get_by_role("heading",name="日常买菜",exact=True))
    card.get_by_role("button",name="收藏 日常买菜").click()
    expect(card.get_by_role("button",name="取消收藏 日常买菜")).to_be_visible()
    shot(b,"center-1440")
    card.get_by_role("button",name="预览",exact=True).click()
    expect(b.get_by_text("新鲜番茄",exact=True)).to_be_visible()
    shot(b,"grocery-preview-1440")
    b.get_by_role("button",name="用此模板创建").click()
    form=b.get_by_role("dialog",name="填写家庭提案")
    expect(form.get_by_text("新鲜番茄",exact=True)).to_have_count(0)
    form.get_by_label("提案名称").fill("周末做番茄炒蛋")
    form.get_by_label("申请理由").fill("周末在家吃晚饭。")
    form.get_by_role("button",name="日期",exact=True).click()
    date_panel=form.get_by_role("group",name="选择日期",exact=True)
    date_panel.get_by_role("button",name=budget_today().isoformat(),exact=True).click()
    date_panel.get_by_role("button",name="确认日期").click()
    form.get_by_role("button",name="添加一项").click()
    form.get_by_label("名称",exact=True).fill("鸡蛋")
    form.get_by_label("数量",exact=True).fill("2")
    form.get_by_label("单价（元）").fill("8.35")
    form.get_by_role("button",name="完成",exact=True).click()
    expect(form.locator(".tpl-proposal-footer")).to_contain_text("¥16.70")
    form.get_by_role("button",name="保存草稿").click()
    b.reload()
    b.get_by_role("button",name="周末做番茄炒蛋").click()
    form=b.get_by_role("dialog",name="填写家庭提案")
    expect(form.get_by_text("鸡蛋",exact=True)).to_be_visible()
    form.get_by_role("button",name="预览提案").click()
    b.get_by_role("button",name="发起审批",exact=True).click()
    review=b.get_by_role("dialog",name="家庭提案审批")
    expect(review.get_by_text("周末做番茄炒蛋")).to_be_visible()
    review.get_by_role("button",name="家庭讨论",exact=False).click()
    review.get_by_role("textbox",name="家庭讨论留言").fill("顺便买点葱。")
    review.get_by_role("button",name="发送讨论").click()
    expect(review.get_by_text("顺便买点葱。",exact=True)).to_be_visible()
    shot(b,"proposal-discussion-1440")
    review.get_by_role("button",name="关闭详情").click()
    endpoint="families/"+FAMILY
    plan=next(plan for plan in feed(b,endpoint)["plans"] if plan["name"]=="周末做番茄炒蛋")
    assert plan["amount"]==1670 and plan["costs"]==[{"name":"鸡蛋","amount":1670}]
    assert plan["templateProposal"]["version"]==1
    assert post(b,endpoint+"/proposals",{"id":plan["id"],"submit":True}).json()["submitted"] is True
    assert post(b,endpoint+"/plan",{"id":plan["id"],"operation":"vote","yes":True}).status==403
    a.goto(URL+"/#approval")
    a.get_by_role("button",name="查看审批").click()
    approval=a.get_by_role("dialog",name="家庭提案审批")
    approval.get_by_role("button",name="同意计划").click()
    expect(approval.get_by_role("status").filter(has_text="家庭计划已通过")).to_be_visible()
    shot(a,"proposal-approved-1680")

    data=next(item for item in feed(a,"template-admin") if item["id"]=="grocery")
    release=post(a,"template-admin",{"operation":"publish","id":"grocery","revision":data["revision"],"draft":dict(data["draft"],name="日常买菜新版"),"audience":"all"}).json()
    assert release["release"]["version"]==2
    assert post(a,"template-admin",{"operation":"archive","id":"grocery","revision":release["revision"]}).ok
    assert "grocery" not in ids(b,FAMILY)
    history=next(item for item in feed(a,endpoint)["plans"] if item["id"]==plan["id"])
    assert history["templateProposal"]["snapshot"]["name"]=="日常买菜" and history["status"]=="approved"
    assert history["tripComments"][0]["body"]=="顺便买点葱。"
    assert sum(row["locked"] for row in feed(a,endpoint)["ledger"])==1670
    plan_action=endpoint+"/plan"
    assert post(a,plan_action,{"operation":"template-start","id":plan["id"]}).status==403
    assert post(b,plan_action,{"operation":"template-start","id":plan["id"]}).ok
    b.goto(URL+"/#plans")
    b.get_by_role("button",name="查看详情").click()
    b.get_by_role("button",name="记录计划消费").click()
    b.get_by_label("金额（元）",exact=True).fill("10.25")
    b.get_by_role("button",name="保存",exact=True).click()
    review=b.get_by_role("dialog",name="家庭提案审批")
    expect(review.get_by_text("实际净支出",exact=False)).to_contain_text("¥10.25")
    registered=next(item for item in feed(a,endpoint)["bills"] if item.get("plan")==plan["id"])
    assert post(b,endpoint+"/remove",{"id":registered["id"],"version":1}).status==409
    payment=dict(registered,id=uuid4().hex,amount=1000,version=None)
    assert post(b,plan_action,{"operation":"template-payment","id":plan["id"],"bill":payment}).status==409
    sid=uuid4().hex
    assert post(b,plan_action,{"operation":"template-supplement","id":plan["id"],"supplement":sid,"amount":500,"reason":"多买一份配菜"}).ok
    assert post(b,plan_action,{"operation":"template-complete","id":plan["id"]}).status==409
    assert post(b,plan_action,{"operation":"template-supplement-vote","id":plan["id"],"supplement":sid,"yes":True}).status==403
    assert post(a,plan_action,{"operation":"template-supplement-vote","id":plan["id"],"supplement":sid,"yes":True}).ok
    assert post(b,plan_action,{"operation":"template-payment","id":plan["id"],"bill":payment}).ok
    assert post(b,plan_action,{"operation":"template-payment","id":plan["id"],"bill":payment}).ok
    assert post(b,plan_action,{"operation":"template-complete","id":plan["id"]}).ok
    refund=dict(registered,id=uuid4().hex,type="refund",amount=200,refundOf=registered["id"],version=None)
    assert post(b,plan_action,{"operation":"template-payment","id":plan["id"],"bill":refund}).ok
    result=feed(a,endpoint)
    assert sum(row["locked"] for row in result["ledger"])==0
    assert sum(row["total"] for row in result["ledger"])==298175
    assert len([item for item in result["bills"] if item.get("plan")==plan["id"]])==3
    free_schema={"name":"周末散步","category":"家庭生活","themeId":"lavender","budgetMode":"none","amountSources":[],
                 "components":[{"id":"note","type":"text","version":1,"config":{"title":"一起去散步"}}]}
    free=post(a,"template-admin",{"operation":"create","draft":free_schema}).json()
    publish={"operation":"publish","id":free["id"],"revision":free["revision"],"draft":free_schema,"audience":"all"}
    assert post(a,"template-admin",{**publish,"draft":dict(free_schema,budgetMode="funded")}).status==400
    assert post(a,"template-admin",publish).ok
    free_id=uuid4().hex
    assert post(b,endpoint+"/proposals",{"id":free_id,"template":free["id"],"version":1,"submit":True,"values":{},
                "meta":{"title":"周末散步","category":"home","reason":"一起出门走走"}}).ok
    assert post(b,plan_action,{"operation":"vote","id":free_id,"yes":True}).status==403
    assert post(a,plan_action,{"operation":"vote","id":free_id,"yes":True}).ok
    state=feed(a,endpoint)
    assert any(item["id"]==free_id and item["amount"]==0 and item["status"]=="approved" for item in state["plans"])
    assert not any(row.get("ref")==free_id for row in state["ledger"])
    proposal_api=endpoint+"/proposals"
    fourth_source=fourth["snapshot"]["amountSources"][0]
    expensive={"id":uuid4().hex,"template":fourth["id"],"version":fourth["version"],"submit":True,
               "values":{fourth_source:500000},"meta":{"title":"额度不足测试","category":"home","reason":"校验重新申请"}}
    assert post(b,proposal_api,expensive).ok
    assert post(a,plan_action,{"operation":"vote","id":expensive["id"],"yes":True}).ok
    assert next(item for item in feed(a,endpoint)["plans"] if item["id"]==expensive["id"])["status"]=="insufficient"
    assert post(a,proposal_api,{**expensive,"retry":True}).status==403
    assert post(b,proposal_api,{**expensive,"retry":True,"values":{fourth_source:1000}}).ok
    assert post(a,plan_action,{"operation":"vote","id":expensive["id"],"yes":True}).ok
    assert next(item for item in feed(b,endpoint)["plans"] if item["id"]==expensive["id"])["amount"]==1000
    poll_id=next(item["id"] for item in fourth["snapshot"]["components"] if item["type"]=="poll")
    assert post(b,plan_action,{"operation":"template-poll","id":expensive["id"],"component":poll_id,"index":1}).ok
    assert post(b,plan_action,{"operation":"template-poll","id":expensive["id"],"component":poll_id,"index":2}).status==400
    voted=next(item for item in feed(b,endpoint)["plans"] if item["id"]==expensive["id"])
    assert voted["templatePolls"][poll_id][MEMBER]==1
    a.goto(URL+"/#plans")
    a.locator(".plan-card").filter(has=a.get_by_role("heading",name="额度不足测试",exact=True)).get_by_role("button",name="查看详情").click()
    final_review=a.get_by_role("dialog",name="家庭提案审批")
    assert final_review.locator(".tpl-canvas").evaluate("(node)=>node.offsetWidth")==580
    assert abs(child_ratio(final_review.locator(".tpl-flow-row"))-.45)<.03
    shot(a,"layout-approval-1680")
    for number in (0,1,3,10):
        values={"expenses":[{"name":"长标题测试 · 家庭旅行费用明细 "+str(i+1),"detail":"","amount":100} for i in range(number)]}
        result=post(b,proposal_api,{"id":uuid4().hex,"template":"travel","version":1,"submit":False,"values":values,
                                    "meta":{"title":"清单条数测试 "+str(number),"category":"travel","reason":""}})
        assert result.ok,result.text()
    b.set_viewport_size({"width":1366,"height":768})
    b.goto(URL+"/#templates")
    b.get_by_role("button",name="清单条数测试 10").click()
    modal=b.get_by_role("dialog",name="填写家庭提案")
    modal.get_by_role("button",name="出行日期",exact=True).click()
    calendar=modal.get_by_role("group",name="选择日期",exact=True)
    day=budget_today().isoformat()
    calendar.get_by_role("button",name=day,exact=True).click()
    shot(b,"range-calendar-1366")
    calendar.get_by_role("button",name="确认日期").click()
    member_toggle=modal.get_by_role("button",name="体验家人",exact=True)
    expect(modal.get_by_text("从「模板验收家庭」选择")).to_be_visible()
    expect(modal.get_by_role("button",name="其他家庭用户",exact=True)).to_have_count(0)
    member_toggle.click()
    expect(member_toggle).to_have_attribute("aria-pressed","true")
    expect(modal.get_by_text("共 10 项",exact=True)).to_be_visible()
    expect(modal.locator(".tpl-proposal-footer")).to_contain_text("¥10.00")
    assert modal.bounding_box()["height"]<=768*.92+1
    modal.get_by_text("共 10 项",exact=True).scroll_into_view_if_needed()
    shot(b,"long-list-1366")
    a.goto(URL+"/#template-admin")
    a.set_viewport_size({"width":1648,"height":928})
    a.get_by_role("button",name="新建模板").click()
    palette=a.locator(".tpl-palette")
    palette.get_by_role("button",name="高级组件").click()
    for module,target in (("家庭成员",".tpl-stage-empty"),("地点",".tpl-drop-target"),("选择投票",".tpl-drop-target")):
        palette.get_by_role("button",name=module,exact=True).drag_to(a.locator(target))
    expect(a.locator(".tpl-stage .tpl-detail-card")).to_have_count(3)
    shot(a,"editor-components-empty-1648")
    a.get_by_role("button",name="添加候选项").click()
    candidates=a.get_by_label("候选项（每行一个）")
    candidates.fill("周六上午\n周日下午")
    candidates.press("Tab")
    a.get_by_role("button",name="预览",exact=True).click()
    preview=a.get_by_role("dialog",name="提案预览")
    expect(preview.locator(".tpl-vote-card")).to_contain_text("周日下午")
    expect(preview.locator(".tpl-detail-card")).to_have_count(3)
    shot(a,"editor-components-preview-1648")
    print("模板设计、四主题发布、范围隔离、费用、草稿、历史版本、留言、候选投票和审批闭环通过。")

if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1] in ("--seed","--preview"):
        path=Path(sys.argv[2])
        path.parent.mkdir(parents=True,exist_ok=True)
        seed(path,publish=sys.argv[1]=="--preview")
        sys.exit(0)
    with TemporaryDirectory() as directory:
        path=Path(directory)/"test.sqlite3"
        seed(path)
        server=subprocess.Popen([sys.executable,"-X","utf8","shared_server.py","--db",str(path),"--port","4188","--template-admin",ADMIN],
                                cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            deadline=monotonic()+10
            while True:
                try:
                    with urlopen(URL,timeout=.5): break
                except OSError:
                    if monotonic()>deadline or server.poll() is not None: raise
                    sleep(.15)
            with sync_playwright() as p:
                browser=p.chromium.launch(channel="chrome")
                run(browser)
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=8)
