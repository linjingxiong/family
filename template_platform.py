"""Template versions, releases and proposal values for the shared ledger."""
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
            for field, limit in {"label":80,"title":100,"subtitle":180,"tag":40,"text":1000,"placeholder":120}.items():
                if field in config:
                    clean[field] = string(config[field], limit)
            for field in ("required","expandable","allowTitleEdit","allowImageUpload","showDescription"):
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
            for field in ("dateRef","locationRef","originRef","destinationRef","optionsRef","metaDate","metaPlace","metaMembers"):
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
                               "metaMembers":("member-picker",)}.items():
            reference = item["config"].get(field)
            if reference:
                require(found.get(reference,{}).get("type") in allowed, "数据绑定引用了无效模块。")
    sources = raw.get("amountSources")
    require(isinstance(sources,list) and all(isinstance(k,str) and found.get(k,{}).get("type") in MONEY_TYPES for k in sources)
            and len(set(sources))==len(sources), "请检查申请金额来源。")
    return dict(name=name,description=description,category=category,themeId=theme,components=components,amountSources=sources)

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
            require(draft["components"] and draft["amountSources"],"发布前请添加可填写的金额来源。")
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
    output={}
    costs=[]
    def money(value,limit=99_999_999_999):
        require(type(value) is int and 0 <= value <= limit,"请输入有效金额。")
        return value
    def photo(value):
        return read_image({"photo":value},"photo",38_000)
    for item in nodes(snapshot["components"]):
        key,kind,config=item["id"],item["type"],item["config"]
        value=raw.get(key)
        if value in (None,"",[]):
            require(not(strict and config.get("required")),f"请填写「{config.get('label') or TYPES[kind][0]}」。")
            continue
        if kind in ("input","text-area","choice","location-picker"):
            value=string(value,config.get("maxLength",500 if kind=="text-area" else 100))
            if kind=="choice":
                require(value in config.get("options",[]),"请选择有效选项。")
        elif kind=="hero-cover":
            require(isinstance(value,dict),"封面数据无效。")
            custom={}
            if config.get("allowTitleEdit") and value.get("title"):
                custom["title"]=string(value["title"],100,1)
            if config.get("allowImageUpload") and value.get("photo"):
                custom["photo"]=photo(value["photo"])
            value=custom
        elif kind in ("date-picker","date-time"):
            value=date_value(value,kind)
        elif kind=="date-range":
            require(isinstance(value,dict),"日期范围无效。")
            start,end=value.get("start"),value.get("end")
            clean={}
            if start:
                clean["start"]=date_value(start,kind)
            if end:
                clean["end"]=date_value(end,kind)
            require(not strict or (start and end and start<=end),"请选择有效的起止日期。")
            value=clean
        elif kind=="member-picker":
            require(isinstance(value,list) and len(value)<=len(members) and all(isinstance(k,str) and k in members for k in value),"成员无效。")
            value=list(dict.fromkeys(value))
        elif kind=="amount":
            value=money(value)
            if key in snapshot["amountSources"] and value:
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
                if key in snapshot["amountSources"] and amount:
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
        require(bool(costs),"请填写大于零的申请金额。")
        start=end=today
        participants=[]
        for item in nodes(snapshot["components"]):
            value=values.get(item["id"])
            if not value:
                continue
            if item["type"]=="member-picker":
                participants=list(dict.fromkeys(participants+value))
            if item["type"]=="date-range":
                start,end=value["start"],value["end"]
            if item["type"] in ("date-picker","date-time"):
                start=end=value[:10]
        require(previous_plan or not db.execute("SELECT 1 FROM family_plans WHERE family=? AND id=?",(family,key)).fetchone(),"提案编号已存在。",409)
        write_plan(db,family,actor,dict(operation="save",id=key,name=title,reason=reason,description="",category=category,
              date=start,endDate=end,amount=sum(it["amount"] for it in costs),costs=costs,submit=True),allow_template_edit=bool(previous_plan))
        plan=json.loads(db.execute("SELECT content FROM family_plans WHERE family=? AND id=?",(family,key)).fetchone()[0])
        plan.update(templateProposal=dict(template=template,version=version,snapshot=snapshot,values=values),participants=participants)
        if previous_plan and previous_plan.get("tripComments"):
            plan["tripComments"]=previous_plan["tripComments"]
        db.execute("UPDATE family_plans SET content=? WHERE family=? AND id=?",(packed(plan),family,key))
    db.execute("""INSERT INTO approval_proposals VALUES (?,?,?,?,?,?,?)
               ON CONFLICT(family,id) DO UPDATE SET content=excluded.content,submitted=excluded.submitted""",
               (family,key,actor,template,version,packed(content),int(submit)))
    return {"id":key,"submitted":submit}

