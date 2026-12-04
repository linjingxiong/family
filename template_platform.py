"""Template versions, releases and proposal values for the shared ledger."""
import base64
import binascii
import json
import re
import secrets
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).parent
CATALOG = json.loads((ROOT / "template-catalog.json").read_text(encoding="utf-8"))
TYPES = CATALOG["types"]
MONEY_TYPES = ("amount", "product-list", "expense-list")
KEY = re.compile(r"[a-zA-Z0-9_-]{1,60}")
SCHEMA = """
CREATE TABLE IF NOT EXISTS approval_templates (
 id TEXT PRIMARY KEY, draft TEXT NOT NULL, revision INTEGER NOT NULL, updated TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS approval_template_versions (
 template TEXT NOT NULL REFERENCES approval_templates(id), version INTEGER NOT NULL,
 snapshot TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY(template,version)
);
CREATE TABLE IF NOT EXISTS approval_template_releases (
 template TEXT PRIMARY KEY REFERENCES approval_templates(id), version INTEGER NOT NULL,
 audience TEXT NOT NULL, targets TEXT NOT NULL, active INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS approval_proposals (
 family TEXT NOT NULL REFERENCES families(id), id TEXT NOT NULL, actor TEXT NOT NULL REFERENCES users(id),
 template TEXT NOT NULL, version INTEGER NOT NULL, content TEXT NOT NULL, submitted INTEGER NOT NULL,
 PRIMARY KEY(family,id)
);
CREATE TABLE IF NOT EXISTS approval_template_favorites (
 actor TEXT NOT NULL REFERENCES users(id), template TEXT NOT NULL REFERENCES approval_templates(id),
 PRIMARY KEY(actor,template)
);
CREATE TABLE IF NOT EXISTS template_plan_movements (
 family TEXT NOT NULL, plan TEXT NOT NULL, bill TEXT NOT NULL, kind TEXT NOT NULL,
 total INTEGER NOT NULL, locked INTEGER NOT NULL, before_total INTEGER NOT NULL, before_locked INTEGER NOT NULL,
 actor TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL, note TEXT NOT NULL, PRIMARY KEY(family,bill),
 FOREIGN KEY(family,plan) REFERENCES family_plans(family,id)
);
"""

class TemplateError(ValueError):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status

def require(condition, message, status=400):
    if not condition:
        raise TemplateError(status, message)

def string(value, limit, minimum=0):
    require(isinstance(value, str) and minimum <= len(value.strip()) <= limit, "请检查文本字段的长度。")
    return value.strip()

def timestamp():
    return datetime.now(timezone.utc).isoformat()

def packed(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

def nodes(items):
    for item in items:
        yield item
        yield from nodes(item.get("children", []))

def validate_layout(raw):
    require(isinstance(raw,dict),"布局属性无效。")
    result={}
    for key,options in {
        "direction":("column","row","grid","collapse"),
        "widthMode":("fixed","fill","hug","ratio"),
        "heightMode":("fixed","fill","hug","ratio"),
        "alignItems":("start","center","end","stretch"),
        "justifyItems":("start","center","end","between"),
    }.items():
        if key in raw:
            require(raw[key] in options,"布局模式无效。")
            result[key]=raw[key]
    for key,minimum,maximum in (
        ("width",24,1600),("height",24,1600),("minWidth",0,1600),("maxWidth",24,1600),
        ("minHeight",0,1600),("maxHeight",24,1600),("gap",0,96),("columns",1,6),("weight",1,100),
        ("aspectWidth",1,100),("aspectHeight",1,100),("paddingTop",0,96),("paddingRight",0,96),
        ("paddingBottom",0,96),("paddingLeft",0,96),
        ("cornerRadius",0,48),("cornerTopLeft",0,48),("cornerTopRight",0,48),
        ("cornerBottomRight",0,48),("cornerBottomLeft",0,48),("borderWidth",0,12),
        ("backgroundOpacity",0,100),("shadowX",-40,40),("shadowY",-40,40),("shadowBlur",0,80),("shadowSpread",-20,30),
    ):
        if key in raw:
            require(type(raw[key]) is int and minimum<=raw[key]<=maximum,"布局数值超出范围。")
            result[key]=raw[key]
    for key in ("stack","shadow"):
        if key in raw:
            require(type(raw[key]) is bool,"布局开关设置无效。")
            result[key]=raw[key]
    for key in ("backgroundColor","borderColor","shadowColor"):
        if key in raw:
            require(isinstance(raw[key],str) and re.fullmatch(r"#[0-9a-fA-F]{6}",raw[key]),"颜色设置无效。")
            result[key]=raw[key]
    return result

def validate_template(raw):
    require(isinstance(raw, dict), "模板结构无效。")
    name = string(raw.get("name"), 60, 1)
    description = string(raw.get("description", ""), 300)
    category = string(raw.get("category"), 40, 1)
    theme = raw.get("themeId")
    require(isinstance(theme, str) and theme in CATALOG["themes"], "未知主题。")
    found = {}
    def validate_list(items, depth=0):
        require(isinstance(items, list) and len(items) <= 40 and depth <= 4, "模块数量或嵌套深度超出限制。")
        result = []
        for item in items:
            require(isinstance(item, dict), "模块结构无效。")
            key, kind = item.get("id"), item.get("type")
            require(isinstance(key, str) and KEY.fullmatch(key) and key not in found and len(found)<80, "模块编号重复或无效。")
            require(isinstance(kind, str) and kind in TYPES and type(item.get("version")) is int and item["version"]==1, "模块类型或版本不受支持。")
            config = item.get("config")
            require(isinstance(config, dict), "模块属性无效。")
            clean = {}
            if "layout" in config:
                clean["layout"]=validate_layout(config["layout"])
            for field, limit in {"label":80,"title":100,"subtitle":180,"tag":40,"text":1000,"placeholder":120,"mapAddress":100}.items():
                if field in config:
                    clean[field] = string(config[field], limit)
            for field in ("required","expandable","allowTitleEdit","allowImageUpload","showDescription","inputOnly","locked"):
                if field in config:
                    require(type(config[field]) is bool, "开关配置无效。")
                    clean[field] = config[field]
            for field, maximum in (("columns",4),("previewCount",10),("maxItems",30),("maxLength",1000),("radius",24),("height",300)):
                if field in config:
                    value = config[field]
                    require(type(value) is int and 1 <= value <= maximum, "数值配置超出范围。")
                    clean[field] = value
            for field, values in {"variant":("cards","list","scroll"),"align":("left","center","bottom"),"aspect":("wide","landscape","square")}.items():
                if field in config:
                    require(config[field] in values, "显示样式无效。")
                    clean[field] = config[field]
            if "metric" in config:
                value=config["metric"]
                require(type(value) in (float,int) and 0<=value<=1000000,"组件数值无效。")
                clean["metric"]=value
            if "series" in config:
                value=config["series"]
                require(isinstance(value,list) and len(value)<=20 and all(type(entry) in (float,int) and 0<=entry<=1000000 for entry in value),"图表数据无效。")
                clean["series"]=value
            for field in ("dateRef","locationRef","originRef","destinationRef","optionsRef","metaDate","metaPlace","metaMembers","metricRef"):
                if config.get(field):
                    value = config[field]
                    require(isinstance(value,str) and KEY.fullmatch(value), "引用编号无效。")
                    clean[field] = value
            if "assetId" in config:
                asset = config["assetId"]
                require(isinstance(asset,str) and asset in CATALOG["assets"], "素材不存在。")
                clean["assetId"] = asset
            if "options" in config:
                options = config["options"]
                require(isinstance(options,list) and len(options)<=20, "选项数量无效。")
                clean["options"] = list(dict.fromkeys(string(value,60,1) for value in options))
            if "ratio" in config:
                ratio = config["ratio"]
                require(isinstance(ratio,list) and len(ratio) in (2,3,4) and all(type(n) is int and 1 <= n <= 12 for n in ratio), "布局比例无效。")
                clean["ratio"] = ratio
            entry = dict(id=key,type=kind,version=1,config=clean)
            found[key] = entry
            if kind=="layout-container":
                entry["children"] = validate_list(item.get("children",[]),depth+1)
            else:
                require(not item.get("children"), "只有布局容器可以包含子模块。")
            result.append(entry)
        return result
    components = validate_list(raw.get("components"))
    dates = ("date-picker","date-range","date-time")
    for item in found.values():
        for field, allowed in {"dateRef":dates,"metaDate":dates,"locationRef":("location-picker",),"metaPlace":("location-picker",),
                               "originRef":("location-picker",),"destinationRef":("location-picker",),"optionsRef":("image-content-list",),
                               "metaMembers":("member-picker",),"metricRef":("amount",)}.items():
            reference = item["config"].get(field)
            if reference:
                require(found.get(reference,{}).get("type") in allowed, "数据绑定引用了无效模块。")
    sources = raw.get("amountSources")
    require(isinstance(sources,list) and all(isinstance(k,str) and found.get(k,{}).get("type") in MONEY_TYPES for k in sources)
            and len(set(sources))==len(sources), "请检查申请金额来源。")
    budget_mode=raw.get("budgetMode","funded")
    require(budget_mode in ("funded","none"),"请选择有效的预算方式。")
    result=dict(name=name,description=description,category=category,themeId=theme,components=components,amountSources=sources)
    if budget_mode=="none":
        result["budgetMode"]="none"
    if "canvasWidth" in raw:
        width=raw["canvasWidth"]
        require(type(width) is int and 360<=width<=1000,"画布宽度须在 360 至 1000 像素之间。")
        result["canvasWidth"]=width
    if "rootLayout" in raw:
        result["rootLayout"]=validate_layout(raw["rootLayout"])
    if "background" in raw:
        background=raw["background"]
        require(isinstance(background,dict),"模板背景无效。")
        clean={}
        if "assetId" in background:
            asset=background["assetId"]
            require(isinstance(asset,str) and asset in CATALOG["assets"],"背景素材不存在。")
            clean["assetId"]=asset
        if "photo" in background:
            photo=background["photo"]
            prefix="data:image/jpeg;base64,"
            require(isinstance(photo,str) and len(photo)<=100_000 and photo.startswith(prefix),"模板背景图片无效。")
            try:
                data=base64.b64decode(photo[len(prefix):],validate=True)
            except binascii.Error:
                data=b""
            require(data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9"),"模板背景图片无效。")
            clean["photo"]=photo
        require(not ("photo" in clean and "assetId" in clean),"请选择一种背景图片来源。")
        if "fit" in background:
            require(background["fit"] in ("cover","contain","custom"),"模板背景大小无效。")
            clean["fit"]=background["fit"]
        for key,lower,upper in (("scale",25,300),("top",0,100),("bottom",0,100)):
            if key in background:
                value=background[key]
                require(type(value) is int and lower<=value<=upper,"模板背景数值超出范围。")
                clean[key]=value
        if "photo" in clean or "assetId" in clean:
            result["background"]=clean
    return result

def bootstrap(db):
    for raw in json.loads((ROOT/"starter-templates.json").read_text(encoding="utf-8")):
        key = raw["id"]
        if db.execute("SELECT 1 FROM approval_templates WHERE id=?",(key,)).fetchone():
            continue
        snapshot=validate_template(raw)
        # Seed as editable drafts. A platform administrator chooses release scope.
        db.execute("INSERT INTO approval_templates VALUES (?,?,?,?)",(key,packed(snapshot),1,timestamp()))

def get_record(db,key):
    row=db.execute("SELECT * FROM approval_templates WHERE id=?",(key,)).fetchone()
    require(row is not None,"找不到模板。",404)
    return row

def admin_view(db,row):
    key=row["id"]
    release=db.execute("SELECT * FROM approval_template_releases WHERE template=?",(key,)).fetchone()
    versions=[dict(version=x["version"],created=x["created"]) for x in db.execute(
        "SELECT version,created FROM approval_template_versions WHERE template=? ORDER BY version DESC",(key,))]
    usage=db.execute("SELECT count(*) FROM approval_proposals WHERE template=? AND submitted=1",(key,)).fetchone()[0]
    return dict(id=key,revision=row["revision"],updated=row["updated"],draft=json.loads(row["draft"]),versions=versions,usage=usage,
                release=dict(version=release["version"],active=bool(release["active"]),audience=release["audience"],targets=json.loads(release["targets"])) if release else None)

def version_at(db,key,version):
    require(type(version) is int and version > 0,"版本编号无效。")
    row=db.execute("SELECT snapshot FROM approval_template_versions WHERE template=? AND version=?",(key,version)).fetchone()
    require(row is not None,"找不到发布版本。",404)
    return json.loads(row["snapshot"])

def manage(db,data):
    operation=data.get("operation")
    if operation=="create":
        draft=validate_template(data.get("draft"))
        key=secrets.token_hex(16)
        db.execute("INSERT INTO approval_templates VALUES (?,?,?,?)",(key,packed(draft),1,timestamp()))
        return admin_view(db,get_record(db,key))
    key=string(data.get("id"),60,1)
    row=get_record(db,key)
    if operation=="copy":
        raw=json.loads(row["draft"])
        raw["name"]=raw["name"][:55]+" · 副本"
        return manage(db,{"operation":"create","draft":raw})
    require(type(data.get("revision")) is int and data["revision"]==row["revision"],"草稿已更新，请重新打开模板。",409)
    if operation in ("save","publish","restore"):
        draft=version_at(db,key,data.get("version")) if operation=="restore" else validate_template(data.get("draft"))
        db.execute("UPDATE approval_templates SET draft=?,revision=revision+1,updated=? WHERE id=?",(packed(draft),timestamp(),key))
        if operation=="publish":
            require(draft["components"],"发布前请添加模块。")
            require(draft.get("budgetMode")=="none" or draft["amountSources"],"发布前请添加金额来源，或选择无需预算。")
            audience=data.get("audience")
            require(audience in ("all","accounts","families"),"请选择发布范围。")
            targets=data.get("targets",[])
            require(isinstance(targets,list) and len(targets)<=100 and all(isinstance(x,str) and re.fullmatch(r"[a-f0-9]{32}",x) for x in targets)
                    and (audience=="all" or bool(targets)),"请填写有效的发布对象编号。")
            targets=list(dict.fromkeys(targets)) if audience!="all" else []
            for target in targets:
                table="users" if audience=="accounts" else "families"
                require(db.execute(f"SELECT 1 FROM {table} WHERE id=?",(target,)).fetchone() is not None,"发布对象不存在。")
            version=db.execute("SELECT coalesce(max(version),0)+1 FROM approval_template_versions WHERE template=?",(key,)).fetchone()[0]
            db.execute("INSERT INTO approval_template_versions VALUES (?,?,?,?)",(key,version,packed(draft),timestamp()))
            db.execute("""INSERT INTO approval_template_releases VALUES (?,?,?,?,1)
                ON CONFLICT(template) DO UPDATE SET version=excluded.version,audience=excluded.audience,targets=excluded.targets,active=1""",
                (key,version,audience,packed(targets)))
    elif operation=="archive":
        db.execute("UPDATE approval_template_releases SET active=0 WHERE template=?",(key,))
        db.execute("UPDATE approval_templates SET revision=revision+1,updated=? WHERE id=?",(timestamp(),key))
    else:
        require(False,"模板操作无效。")
    return admin_view(db,get_record(db,key))

def visible(db,actor,family):
    result=[]
    for row in db.execute("SELECT * FROM approval_template_releases WHERE active=1 ORDER BY template"):
        scope, targets=row["audience"],json.loads(row["targets"])
        if scope=="all" or scope=="accounts" and actor in targets or scope=="families" and family in targets:
            key,version=row["template"],row["version"]
            favorite=db.execute("SELECT 1 FROM approval_template_favorites WHERE actor=? AND template=?",(actor,key,)).fetchone()
            result.append(dict(id=key,version=version,snapshot=version_at(db,key,version),favorite=bool(favorite)))
    return result

def date_value(value,kind):
    pattern=r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}" if kind=="date-time" else r"\d{4}-\d{2}-\d{2}"
    require(isinstance(value,str) and re.fullmatch(pattern,value),"请选择有效日期。")
    (datetime if kind=="date-time" else date).fromisoformat(value)
    return value

def proposal_values(snapshot,raw,members,read_image,strict):
    require(isinstance(raw,dict),"提案数据无效。")
    components=list(nodes(snapshot["components"]))
    singles=[item["id"] for item in components if item["type"]=="date-picker"]
    ranges=[item["id"] for item in components if item["type"]=="date-range"]
    if len(singles)==len(ranges)==1:
        primary,legacy=ranges[0],singles[0]
        raw_value=raw.get(primary,raw.get(legacy))
        raw={**raw,primary:raw_value,legacy:raw_value}
    output={}
    costs=[]
    sources=[] if snapshot.get("budgetMode")=="none" else snapshot["amountSources"]
    def money(value,limit=99_999_999_999):
        require(type(value) is int and 0 <= value <= limit,"请输入有效金额。")
        return value
    def photo(value):
        return read_image({"photo":value},"photo",38_000)
    for item in components:
        key,kind,config=item["id"],item["type"],item["config"]
        value=raw.get(key)
        if value in (None,"",[]):
            require(not(strict and config.get("required")),f"请填写「{config.get('label') or TYPES[kind][0]}」。")
            continue
        if kind=="choice":
            options=config.get("options",[])
            if isinstance(value,str):
                value=string(value,60,1)
                require(value in options,"请选择有效选项。")
            else:
                require(isinstance(value,dict),"选项数据无效。")
                custom=value.get("custom")
                require(isinstance(custom,list) and len(custom)<=20,"最多新增 20 个选项。")
                custom=list(dict.fromkeys(string(entry,60,1) for entry in custom))
                require(not any(entry in options for entry in custom),"新增选项与预设重复。")
                selected=string(value.get("selected",""),60)
                require(not selected or selected in options or selected in custom,"请选择有效选项。")
                require(not(strict and config.get("required")) or selected,"请选择必填选项。")
                value=dict(selected=selected,custom=custom)
        elif kind=="route-map":
            require(isinstance(value,dict),"地图地点无效。")
            address=string(value.get("address",""),100,1)
            lat,lon=value.get("lat"),value.get("lon")
            value=dict(address=address)
            if lat is not None or lon is not None:
                require(type(lat) in (int,float) and type(lon) in (int,float) and -90<=lat<=90 and -180<=lon<=180,
                        "地图坐标无效。")
                value.update(lat=lat,lon=lon)
        elif kind in ("input","text-area","location-picker"):
            value=string(value,config.get("maxLength",500 if kind=="text-area" else 100))
        elif kind=="hero-cover":
            require(isinstance(value,dict),"封面数据无效。")
            custom={}
            if config.get("allowTitleEdit") and value.get("title"):
                custom["title"]=string(value["title"],100,1)
            if config.get("allowImageUpload") and value.get("photo"):
                custom["photo"]=photo(value["photo"])
            value=custom
        elif kind=="date-time" or kind=="date-picker" and isinstance(value,str):
            value=date_value(value,kind)
        elif kind in ("date-range","date-picker"):
            require(isinstance(value,(dict,str)),"日期范围无效。")
            start,end=(value,value) if isinstance(value,str) else (value.get("start"),value.get("end"))
            clean={}
            if start:
                clean["start"]=date_value(start,kind)
            if end:
                clean["end"]=date_value(end,kind)
            elif start:
                clean["end"]=clean["start"]
                end=start
            require(not strict or (start and end and start<=end),"请选择有效的起止日期。")
            value=clean
        elif kind=="member-picker":
            require(isinstance(value,list) and len(value)<=len(members) and all(isinstance(k,str) and k in members for k in value),"成员无效。")
            value=list(dict.fromkeys(value))
        elif kind=="amount":
            value=money(value)
            if key in sources and value:
                costs.append(dict(name=(config.get("label") or "申请金额")[:40],amount=value))
        elif kind in ("expense-list","product-list","image-content-list"):
            require(isinstance(value,list) and len(value)<=config.get("maxItems",30),"清单条目超出上限。")
            clean=[]
            for row in value:
                require(isinstance(row,dict),"清单数据无效。")
                name=string(row.get("name",""),60,1 if strict else 0)
                entry=dict(name=name,detail=string(row.get("detail",""),180))
                if row.get("photo"):
                    entry["photo"]=photo(row["photo"])
                amount=0
                if kind=="product-list":
                    quantity=row.get("quantity",1)
                    require(type(quantity) is int and 1<=quantity<=10000,"数量须为正整数。")
                    price=money(row.get("price",0))
                    amount=money(quantity*price)
                    entry.update(quantity=quantity,price=price)
                if kind=="expense-list":
                    amount=money(row.get("amount",0))
                if kind!="image-content-list":
                    entry["amount"]=amount
                if key in sources and amount:
                    costs.append(dict(name=name[:40] or config.get("label","费用")[:40],amount=amount))
                clean.append(entry)
            value=clean
        else:
            continue
        output[key]=value
    require(sum(it["amount"] for it in costs)<=99_999_999_999,"申请总额超出上限。")
    return output,costs

def family_api(db,family,actor,method,action,data,write_plan,read_image,today):
    if method=="GET":
        if action=="templates":
            return visible(db,actor,family)
        if action=="proposals":
            return [dict(id=r["id"],template=r["template"],version=r["version"],**json.loads(r["content"])) for r in db.execute(
                "SELECT * FROM approval_proposals WHERE family=? AND actor=? AND submitted=0 ORDER BY rowid DESC",(family,actor))]
    if action=="templates" and data.get("operation")=="favorite":
        key=string(data.get("template"),60,1)
        require(any(item["id"]==key for item in visible(db,actor,family)),"模板不可用。",404)
        require(type(data.get("favorite")) is bool,"收藏操作无效。")
        if data["favorite"]:
            db.execute("INSERT OR IGNORE INTO approval_template_favorites VALUES (?,?)",(actor,key))
        else:
            db.execute("DELETE FROM approval_template_favorites WHERE actor=? AND template=?",(actor,key))
        return visible(db,actor,family)
    require(action=="proposals","接口不存在。",404)
    key=data.get("id")
    require(isinstance(key,str) and re.fullmatch(r"[a-f0-9]{32}",key),"提案编号无效。")
    row=db.execute("SELECT * FROM approval_proposals WHERE family=? AND id=?",(family,key)).fetchone()
    previous_plan=None
    if row:
        require(row["actor"]==actor,"只能操作自己的提案。",403)
        if row["submitted"]:
            require(data.get("submit") is True,"提案已提交。",409)
            if data.get("retry") is not True:
                return {"id":key,"submitted":True}
            original=db.execute("SELECT content FROM family_plans WHERE family=? AND id=?",(family,key)).fetchone()
            require(original is not None,"原提案不存在。",404)
            previous_plan=json.loads(original["content"])
            require(previous_plan["status"]=="insufficient","只有额度不足的提案可以重新发起。",409)
    template,version=(row["template"],row["version"]) if row else (data.get("template"),data.get("version"))
    require(isinstance(template,str) and type(version) is int,"模板版本无效。")
    if not row:
        require(any(x["id"]==template and x["version"]==version for x in visible(db,actor,family)),
                "模板版本当前不可用，请从模板中心重新选择。",409)
    snapshot=version_at(db,template,version)
    members={r["user"] for r in db.execute("SELECT user FROM members WHERE family=?",(family,))}
    submit=data.get("submit")
    require(type(submit) is bool,"请指定保存草稿或提交。")
    values,costs=proposal_values(snapshot,data.get("values"),members,read_image,submit)
    meta=data.get("meta")
    require(isinstance(meta,dict),"提案信息无效。")
    title=string(meta.get("title",""),40,1 if submit else 0)
    reason=string(meta.get("reason",""),250,1 if submit else 0)
    category=string(meta.get("category",""),32,1 if submit else 0)
    content=dict(snapshot=snapshot,values=values,meta=dict(title=title,reason=reason,category=category))
    if submit:
        no_budget=snapshot.get("budgetMode")=="none"
        require(no_budget or bool(costs),"请填写大于零的申请金额。")
        start=end=today
        participants=[]
        for item in nodes(snapshot["components"]):
            value=values.get(item["id"])
            if not value:
                continue
            if item["type"]=="member-picker":
                participants=list(dict.fromkeys(participants+value))
            if item["type"] in ("date-range","date-picker") and isinstance(value,dict):
                start,end=value["start"],value["end"]
            elif item["type"] in ("date-picker","date-time"):
                start=end=value[:10]
        require(previous_plan or not db.execute("SELECT 1 FROM family_plans WHERE family=? AND id=?",(family,key)).fetchone(),"提案编号已存在。",409)
        write_plan(db,family,actor,dict(operation="save",id=key,name=title,reason=reason,description="",category=category,
              date=start,endDate=end,amount=sum(it["amount"] for it in costs),costs=costs,submit=True),
              allow_template_edit=bool(previous_plan),allow_zero_budget=no_budget)
        plan=json.loads(db.execute("SELECT content FROM family_plans WHERE family=? AND id=?",(family,key)).fetchone()[0])
        plan.update(templateProposal=dict(template=template,version=version,snapshot=snapshot,values=values),participants=participants)
        if previous_plan and previous_plan.get("tripComments"):
            plan["tripComments"]=previous_plan["tripComments"]
        db.execute("UPDATE family_plans SET content=? WHERE family=? AND id=?",(packed(plan),family,key))
    db.execute("""INSERT INTO approval_proposals VALUES (?,?,?,?,?,?,?)
               ON CONFLICT(family,id) DO UPDATE SET content=excluded.content,submitted=excluded.submitted""",
               (family,key,actor,template,version,packed(content),int(submit)))
    return {"id":key,"submitted":submit}

