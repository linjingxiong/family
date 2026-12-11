"""Loopback account and shared-ledger server. Python 3.12+."""

import argparse
import base64
from calendar import monthrange
import binascii
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
import hashlib
import hmac
import ipaddress
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import unquote, urlsplit
import template_platform as templates
from receipt_recognition import MAX_BODY, ReceiptError, recognize_receipt


ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
WEEK = 7 * 24 * 3600
CATEGORIES = [
    {"id": "food", "name": "餐饮美食", "icon": "food", "tone": "peach"},
    {"id": "shop", "name": "日常购物", "icon": "shop", "tone": "purple"},
    {"id": "travel", "name": "交通出行", "icon": "car", "tone": "blue"},
    {"id": "fun", "name": "休闲娱乐", "icon": "game", "tone": "rose"},
    {"id": "home", "name": "家庭生活", "icon": "home", "tone": "mint"},
]
ACCOUNTS = [{"id": "card", "name": "家庭银行卡"}, {"id": "cash", "name": "现金"}]
SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS merchant_reviews (
  family TEXT NOT NULL, member TEXT NOT NULL, merchant TEXT NOT NULL,
  stars INTEGER NOT NULL, comment TEXT NOT NULL, PRIMARY KEY(family, member, merchant)
);
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt BLOB NOT NULL, password BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, owner TEXT REFERENCES users(id) NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS session_accounts (
 token TEXT REFERENCES sessions(token) ON DELETE CASCADE, owner TEXT REFERENCES users(id), expires INTEGER NOT NULL,
 PRIMARY KEY(token,owner)
);
CREATE TABLE IF NOT EXISTS families (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS family_calendar (
 family TEXT NOT NULL REFERENCES families(id), id TEXT NOT NULL, content TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(family,id)
);
CREATE TABLE IF NOT EXISTS members (
 family TEXT REFERENCES families(id), user TEXT REFERENCES users(id), role TEXT NOT NULL,
 PRIMARY KEY(family,user)
);
CREATE TABLE IF NOT EXISTS invites (
 token TEXT PRIMARY KEY, family TEXT REFERENCES families(id) NOT NULL, expires INTEGER NOT NULL, used_by TEXT REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS bills (
 family TEXT REFERENCES families(id), id TEXT, author TEXT REFERENCES users(id) NOT NULL,
 content TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, removed INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(family,id)
);
CREATE TABLE IF NOT EXISTS family_goals (
 family TEXT PRIMARY KEY REFERENCES families(id), kind TEXT NOT NULL, name TEXT NOT NULL,
 amount INTEGER NOT NULL, target_date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS family_categories (
 family TEXT NOT NULL REFERENCES families(id), id TEXT NOT NULL, name TEXT NOT NULL, name_key TEXT NOT NULL,
 PRIMARY KEY(family,id), UNIQUE(family,name_key)
);
CREATE TABLE IF NOT EXISTS monthly_budgets (
 family TEXT NOT NULL REFERENCES families(id), month TEXT NOT NULL, status TEXT NOT NULL,
 items TEXT NOT NULL, changes TEXT NOT NULL, snapshot TEXT, version INTEGER NOT NULL,
 PRIMARY KEY(family,month)
);
CREATE TABLE IF NOT EXISTS budget_surpluses (
 family TEXT NOT NULL, month TEXT NOT NULL, amount INTEGER NOT NULL,
 before_total INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL,
 before_locked INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(family,month), FOREIGN KEY(family,month) REFERENCES monthly_budgets(family,month)
);
CREATE TABLE IF NOT EXISTS family_plans (
 family TEXT NOT NULL REFERENCES families(id), id TEXT NOT NULL, content TEXT NOT NULL,
 PRIMARY KEY(family,id)
);
CREATE TABLE IF NOT EXISTS plan_locks (
 family TEXT NOT NULL, id TEXT PRIMARY KEY, plan TEXT NOT NULL, kind TEXT NOT NULL,
 locked INTEGER NOT NULL, before_total INTEGER NOT NULL, before_locked INTEGER NOT NULL,
 actor TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL, note TEXT NOT NULL,
 FOREIGN KEY(family,plan) REFERENCES family_plans(family,id)
);
CREATE TABLE IF NOT EXISTS failures (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY);
"""


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def db_open(path):
    db = sqlite3.connect(path, timeout=8)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def token_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=32768, r=8, p=1, maxmem=64 * 1024**2)


def checked(data, key, limit, minimum=1):
    value = data.get(key)
    if not isinstance(value, str) or not minimum <= len(value.strip()) <= limit:
        raise RequestError(400, "请检查输入内容和长度。")
    return value.strip()


def membership(db, family, user):
    record = db.execute("SELECT role FROM members WHERE family=? AND user=?", (family, user)).fetchone()
    if record is None:
        raise RequestError(404, "未找到此家庭。")
    return record["role"]


def family_list(db, user):
    return [dict(row) for row in db.execute(
        "SELECT f.id, f.name, m.role FROM families f JOIN members m ON f.id=m.family WHERE m.user=? ORDER BY f.name",
        (user,),
    )]


def session_view(db, token, user, now):
    accounts = [dict(row) for row in db.execute(
        """SELECT u.id,u.name,u.photo FROM session_accounts a JOIN users u ON a.owner=u.id
        WHERE a.token=? AND a.expires>? AND a.owner<>? ORDER BY u.name,u.id""",
        (token, now, user["id"]),
    )]
    return {"user":dict(user), "families":family_list(db,user["id"]), "accounts":accounts}


def fetch_family(db, family, user):
    membership(db, family, user)
    name = db.execute("SELECT name FROM families WHERE id=?", (family,)).fetchone()[0]
    members = [dict(row, active=True) for row in db.execute(
        "SELECT u.id,u.name,u.photo,m.role FROM users u JOIN members m ON u.id=m.user WHERE m.family=? ORDER BY m.role,u.name",
        (family,),
    )]
    bills = []
    for row in db.execute("SELECT content,version FROM bills WHERE family=? AND removed=0", (family,)):
        item = json.loads(row["content"])
        bills.append(dict(item, version=row["version"]))
    goal = db.execute("SELECT kind,name,amount,target_date AS targetDate FROM family_goals WHERE family=?", (family,)).fetchone()
    has_recorded_bill = db.execute("SELECT 1 FROM bills WHERE family=? LIMIT 1", (family,)).fetchone() is not None
    return {"id": family, "name": name, "demo": False, "members": members, "goal": dict(goal) if goal else None,
            "hasRecordedBill": has_recorded_bill,
            "reviews": [dict(row) for row in db.execute(
                "SELECT member,merchant,stars,comment FROM merchant_reviews WHERE family=?", (family,))],
            "categories": family_categories(db, family), "accounts": ACCOUNTS, "bills": bills,
            "plans": read_plans(db, family), "budgets": read_budgets(db, family), "ledger": read_ledger(db, family),
            "calendar": [dict(json.loads(row["content"]),version=row["version"]) for row in db.execute(
                "SELECT content,version FROM family_calendar WHERE family=? ORDER BY rowid",(family,))],
            "budgetDate": budget_today().isoformat(), "processed": []}


BUDGET_CAP = 99_999_999_999


def write_calendar(db, family, data):
    operation = data.get("operation")
    event = data.get("event") if operation == "save" else data
    if operation not in ("save","remove") or not isinstance(event,dict):
        raise RequestError(400,"日历操作无效。")
    key = checked(event,"id",32)
    if not re.fullmatch(r"[a-f0-9]{32}",key):
        raise RequestError(400,"日期编号无效。")
    prior = db.execute("SELECT version FROM family_calendar WHERE family=? AND id=?",(family,key)).fetchone()
    version = event.get("version")
    if prior and (type(version) is not int or version != prior["version"]) or not prior and (version is not None or operation == "remove"):
        raise RequestError(409,"日期已变更，请关闭后重新打开。")
    if operation == "remove":
        db.execute("DELETE FROM family_calendar WHERE family=? AND id=?",(family,key))
        return
    day = checked(event,"date",10)
    kind, repeat, theme = event.get("kind"), event.get("repeat"), event.get("theme")
    if (not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}",day) or date.fromisoformat(day).year < 1900
            or kind not in ("ritual","anniversary","birthday") or repeat not in ("none","weekly","monthly","yearly")
            or theme not in (None,"dinner","movie","outdoor")):
        raise RequestError(400,"请检查日期、类型与重复设置。")
    record = dict(id=key,title=checked(event,"title",40),date=day,kind=kind,repeat=repeat,note=checked(event,"note",200,0))
    if theme:
        record["theme"]=theme
    db.execute("""INSERT INTO family_calendar (family,id,content) VALUES (?,?,?)
        ON CONFLICT(family,id) DO UPDATE SET content=excluded.content,version=family_calendar.version+1""",
        (family,key,json.dumps(record,ensure_ascii=False)))


def family_categories(db, family):
    return CATEGORIES + [dict(row, icon="tag", tone="purple") for row in db.execute(
        "SELECT id,name FROM family_categories WHERE family=? ORDER BY rowid", (family,)
    )]


def add_budget_categories(db, family, submitted, items, names):
    if not isinstance(submitted, list):
        raise RequestError(400, "新增分类格式无效。")
    name_keys = {name.casefold() for name in names.values()}
    for item in submitted:
        if not isinstance(item, dict):
            raise RequestError(400, "新增分类格式无效。")
        key = checked(item, "id", 32)
        name = checked(item, "name", 24)
        normalized = name.casefold()
        if not re.fullmatch(r"[a-f0-9]{32}", key) or key in names or key not in items:
            raise RequestError(400, "新增分类格式无效。")
        if normalized in name_keys:
            raise RequestError(409, "分类名称已存在，请选择已有分类。")
        db.execute("INSERT INTO family_categories VALUES (?,?,?,?)", (family, key, name, normalized))
        names[key] = name
        name_keys.add(normalized)


def budget_today():
    return datetime.now(timezone(timedelta(hours=8))).date()


def read_budgets(db, family):
    return [
        dict(month=row["month"], status=row["status"], items=json.loads(row["items"]),
             changes=json.loads(row["changes"]), version=row["version"],
             snapshot=json.loads(row["snapshot"]) if row["snapshot"] is not None else None)
        for row in db.execute("SELECT * FROM monthly_budgets WHERE family=? ORDER BY month", (family,))
    ]


def read_surpluses(db, family):
    return [
        dict(id="surplus-" + row["month"], kind="MONTHLY_SURPLUS", ref=row["month"],
             total=row["amount"], locked=0, beforeT=row["before_total"], beforeL=row["before_locked"],
             actor=row["actor"], date=row["date"], note=row["month"] + " 分类结余转入")
        for row in db.execute("SELECT * FROM budget_surpluses WHERE family=? ORDER BY rowid", (family,))
    ]


def read_plans(db, family):
    return [json.loads(row["content"]) for row in db.execute(
        "SELECT content FROM family_plans WHERE family=? ORDER BY rowid", (family,)
    )]


def read_ledger(db, family):
    locks = [
        dict(id=row["id"], kind=row["kind"], ref=row["plan"], total=0, locked=row["locked"],
             beforeT=row["before_total"], beforeL=row["before_locked"], actor=row["actor"],
             date=row["date"], note=row["note"])
        for row in db.execute("SELECT * FROM plan_locks WHERE family=? ORDER BY rowid", (family,))
    ]
    movements = [dict(id="movement-"+row["bill"],kind=row["kind"],ref=row["plan"],total=row["total"],
                      locked=row["locked"],beforeT=row["before_total"],beforeL=row["before_locked"],
                      actor=row["actor"],date=row["date"],note=row["note"])
                 for row in db.execute("SELECT * FROM template_plan_movements WHERE family=? ORDER BY rowid",(family,))]
    return sorted(read_surpluses(db, family)+locks+movements, key=lambda item: item["date"])


def pool_amounts(db, family):
    total = db.execute("SELECT COALESCE(SUM(amount),0) FROM budget_surpluses WHERE family=?", (family,)).fetchone()[0]
    locked = db.execute("SELECT COALESCE(SUM(locked),0) FROM plan_locks WHERE family=?", (family,)).fetchone()[0]
    movement=db.execute("SELECT coalesce(sum(total),0),coalesce(sum(locked),0) FROM template_plan_movements WHERE family=?",(family,)).fetchone()
    return total+movement[0], locked+movement[1]


def template_plan_held(db,family,key):
    locks=db.execute("SELECT coalesce(sum(locked),0) FROM plan_locks WHERE family=? AND plan=?",(family,key)).fetchone()[0]
    movements=db.execute("SELECT coalesce(sum(locked),0) FROM template_plan_movements WHERE family=? AND plan=?",(family,key)).fetchone()[0]
    return locks+movements


def write_template_payment(db,family,actor,plan,data):
    if not plan.get("templateProposal"):
        raise RequestError(409,"这项计划不是模板提案。")
    if not isinstance(data,dict) or data.get("type") not in ("expense","refund"):
        raise RequestError(400,"请选择计划消费或关联退款。")
    key=plan["id"]
    clean=dict(data,category=plan["category"],plan=None)
    bill=normalize_bill(clean,actor,family_categories(db,family))
    bill["plan"]=key
    refund=bill["type"]=="refund"
    if refund:
        bill["refundOf"]=checked(data,"refundOf",64)
    old=db.execute("SELECT content,removed FROM bills WHERE family=? AND id=?",(family,bill["id"])).fetchone()
    if old:
        if not old["removed"] and json.loads(old["content"])==bill:
            return
        raise RequestError(409,"账单编号已使用。")
    amount=bill["amount"]
    if refund:
        entries=[json.loads(row["content"]) for row in db.execute("SELECT content FROM bills WHERE family=? AND removed=0",(family,))]
        source=next((item for item in entries if item["id"]==bill["refundOf"] and item.get("plan")==key and item["type"]=="expense"),None)
        repaid=sum(item["amount"] for item in entries if item.get("plan")==key and item["type"]=="refund" and item.get("refundOf")==bill["refundOf"])
        if plan["status"] not in ("executing","completed","cancelled") or not source or amount+repaid>source["amount"]:
            raise RequestError(409,"退款须对应本计划的原支出，且不得超出剩余可退金额。")
        total_delta=amount
        locked_delta=amount if plan["status"]=="executing" else 0
    else:
        if plan["status"]!="executing":
            raise RequestError(409,"请先开始执行计划。")
        if amount>template_plan_held(db,family,key):
            raise RequestError(409,"金额超出剩余批准额度，须先通过追加审批。")
        total_delta=locked_delta=-amount
    total,locked=pool_amounts(db,family)
    db.execute("INSERT INTO bills (family,id,author,content) VALUES (?,?,?,?)",(family,bill["id"],actor,templates.packed(bill)))
    now=datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds")
    db.execute("INSERT INTO template_plan_movements VALUES (?,?,?,?,?,?,?,?,?,?,?)",
               (family,key,bill["id"],"PLAN_REFUND" if refund else "PLAN_EXPENSE",total_delta,locked_delta,
                total,locked,actor,now,bill["note"] or plan["name"]))


def add_plan_entry(db, family, plan, actor, kind, amount, total, locked, note):
    now = datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds")
    db.execute("INSERT INTO plan_locks VALUES (?,?,?,?,?,?,?,?,?,?)",
               (family, secrets.token_hex(16), plan, kind, amount, total, locked, actor, now, note))


def read_trip_image(data, key, limit):
    upload = checked(data, key, limit)
    prefix = "data:image/jpeg;base64,"
    try:
        image = base64.b64decode(upload[len(prefix):], validate=True) if upload.startswith(prefix) else b""
    except binascii.Error:
        image = b""
    if not image.startswith(b"\xff\xd8\xff") or not image.endswith(b"\xff\xd9"):
        raise RequestError(400, "图片无效。")
    return upload


def read_trip_fields(trip):
    if not isinstance(trip, dict):
        raise RequestError(400, "出游信息无效。")
    result = dict(destination=checked(trip, "destination", 60), activity=checked(trip, "activity", 30, 0))
    highlights = trip.get("highlights", [])
    if not isinstance(highlights, list) or len(highlights) > 8:
        raise RequestError(400, "最多添加八项小期待。")
    if highlights:
        result["highlights"] = []
    for item in highlights:
        if not isinstance(item, dict):
            raise RequestError(400, "小期待格式无效。")
        highlight = dict(title=checked(item, "title", 32), detail=checked(item, "detail", 70, 0))
        if "photo" in item:
            highlight["photo"] = read_trip_image(item, "photo", 38_000)
        result["highlights"].append(highlight)
    cover = trip.get("cover")
    if cover is None:
        return result
    if cover == "atmosphere":
        return {**result, "cover": cover}
    if not isinstance(cover, dict):
        raise RequestError(400, "封面无效。")
    if "upload" in cover:
        upload = read_trip_image(cover, "upload", 100_000)
        return {**result, "cover": {"upload": upload}}
    photo = {field: checked(cover, field, limit) for field, limit in
             (("url", 1000), ("page", 1000), ("author", 180), ("license", 60))}
    if (not re.match(r"https://(?:upload|thumb)\.wikimedia\.org/wikipedia/commons/", photo["url"])
            or not photo["page"].startswith("https://commons.wikimedia.org/wiki/File:")
            or not re.fullmatch(r"CC BY(?:-SA)? [234]\.\d|CC0|Public domain", photo["license"], re.I)):
        raise RequestError(400, "请选择有效的图片来源。")
    return {**result, "cover": photo}


def write_plan(db, family, actor, data, *, allow_template_edit=False, allow_zero_budget=False):
    key = checked(data, "id", 32)
    if not re.fullmatch(r"[a-f0-9]{32}", key):
        raise RequestError(400, "计划编号无效。")
    operation = data.get("operation")
    row = db.execute("SELECT content FROM family_plans WHERE family=? AND id=?", (family, key)).fetchone()
    plan = json.loads(row["content"]) if row else None
    if operation == "save":
        if plan and plan.get("templateProposal") and not allow_template_edit:
            raise RequestError(409, "模板提案须通过模板服务修改。")
        if plan and (plan["author"] != actor or plan["status"] not in ("draft", "insufficient")):
            raise RequestError(409, "该计划当前无法修改。")
        name, reason = checked(data, "name", 40), checked(data, "reason", 250)
        description = checked(data, "description", 500, 0)
        category, amount, target = checked(data, "category", 32), data.get("amount"), checked(data, "date", 10)
        submit = data.get("submit")
        if (category not in {item["id"] for item in family_categories(db, family)}
                or type(amount) is not int or not (0 if allow_zero_budget else 1) <= amount <= BUDGET_CAP
                or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", target)
                or type(submit) is not bool):
            raise RequestError(400, "请检查计划分类、金额和日期。")
        departure = date.fromisoformat(target)
        end_date, costs = data.get("endDate"), data.get("costs")
        details = {}
        if end_date is not None or costs is not None:
            end_date = checked(data, "endDate", 10)
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", end_date) or date.fromisoformat(end_date) < departure:
                raise RequestError(400, "返回日期须在出发日期当天或之后。")
            if not isinstance(costs, list) or not costs and not allow_zero_budget:
                raise RequestError(400, "请填写至少一项费用明细。")
            normalized = []
            for row in costs:
                if not isinstance(row, dict) or type(row.get("amount")) is not int or not 0 < row["amount"] <= BUDGET_CAP:
                    raise RequestError(400, "每项费用须填写有效的金额。")
                normalized.append(dict(name=checked(row, "name", 40), amount=row["amount"]))
            if sum(row["amount"] for row in normalized) != amount:
                raise RequestError(400, "申请金额须与费用合计一致。")
            details = dict(endDate=end_date, costs=normalized)
        elif plan and ("costs" in plan or "endDate" in plan):
            raise RequestError(409, "请刷新页面后编辑计划日期和费用明细。")
        trip = data.get("trip") if "trip" in data else (plan or {}).get("trip")
        if trip is not None:
            details["trip"] = read_trip_fields(trip)
            if plan and "tripComments" in plan:
                details["tripComments"] = plan["tripComments"]
        voters = [item["user"] for item in db.execute(
            "SELECT user FROM members WHERE family=? AND user<>? ORDER BY user", (family, actor)
        )] if submit else []
        plan = dict(id=key, name=name, category=category, amount=amount, author=actor, date=target,
                    reason=reason, description=description, status="voting" if submit else "draft",
                    ballot=dict(members=voters, votes={}), supplements=[], **details)
    elif not plan:
        raise RequestError(404, "未找到此计划。")
    elif operation == "trip-costs":
        if not plan.get("trip") or actor != plan["author"] or plan["status"] not in ("draft", "insufficient"):
            raise RequestError(403, "当前无法编辑费用。")
        if data.get("previous") != (plan.get("costs") or []):
            raise RequestError(409, "费用已更新，请查看最新明细后再保存。")
        rows = data.get("costs")
        if not isinstance(rows, list) or not 1 <= len(rows) <= 100:
            raise RequestError(400, "请填写 1 至 100 项费用。")
        costs = []
        for item in rows:
            if not isinstance(item, dict) or type(item.get("amount")) is not int or not 0 < item["amount"] <= BUDGET_CAP:
                raise RequestError(400, "每项费用须填写有效的金额。")
            costs.append(dict(name=checked(item, "name", 40), amount=item["amount"]))
        amount = sum(item["amount"] for item in costs)
        if amount > BUDGET_CAP:
            raise RequestError(400, "费用总额超过上限。")
        plan.update(costs=costs, amount=amount, endDate=plan.get("endDate") or plan["date"])
    elif operation in ("trip-comment", "trip-comment-react"):
        if not (plan.get("trip") or plan.get("templateProposal")):
            raise RequestError(409, "此计划没有旅行讨论。")
        comments = plan.setdefault("tripComments", [])
        message = checked(data, "message", 32)
        if not re.fullmatch(r"[a-f0-9]{32}", message):
            raise RequestError(400, "留言编号无效。")
        existing = next((item for item in comments if item["id"] == message), None)
        if operation == "trip-comment":
            if existing:
                return
            if len(comments) >= 500:
                raise RequestError(409, "此计划已达到留言数量上限。")
            item = dict(id=message, author=actor, body=checked(data, "body", 500, 0),
                        at=datetime.now(timezone.utc).isoformat())
            if data.get("photo") is not None:
                if sum("photo" in comment for comment in comments) >= 30:
                    raise RequestError(409, "此计划已达到留言图片数量上限。")
                item["photo"] = read_trip_image(data, "photo", 38_000)
            reference = data.get("reference")
            if reference is not None:
                if not isinstance(reference, dict):
                    raise RequestError(400, "留言引用无效。")
                kind, index = reference.get("kind"), reference.get("index")
                fields = {"costs": (plan.get("costs") or [], "name"),
                          "highlights": ((plan.get("trip") or {}).get("highlights") or [], "title")}
                if kind not in ("costs", "highlights") or type(index) is not int:
                    raise RequestError(400, "留言引用无效。")
                entries, field = fields[kind]
                if not 0 <= index < len(entries) or entries[index][field] != reference.get("label"):
                    raise RequestError(409, "引用的内容已修改，请重新选择。")
                item["reference"] = dict(kind=kind, index=index, label=entries[index][field])
            component=data.get("templateReference")
            if component is not None:
                require_proposal=plan.get("templateProposal")
                target=next((node for node in templates.nodes(require_proposal["snapshot"]["components"]) if node["id"]==component),None) if require_proposal else None
                if not target or target["type"] not in ("image-content-list","product-list","expense-list","route-map"):
                    raise RequestError(400,"引用的提案模块无效。")
                item["templateReference"]=target["id"]
            if not item["body"] and "photo" not in item and "reference" not in item and "templateReference" not in item:
                raise RequestError(400, "请填写留言或上传图片。")
            if data.get("replyTo") is not None:
                reply = checked(data, "replyTo", 32)
                if not any(comment["id"] == reply for comment in comments):
                    raise RequestError(400, "要回复的留言不存在。")
                item["replyTo"] = reply
            comments.append(item)
        else:
            reaction = data.get("reaction")
            if not existing or reaction not in (None, "like", "heart"):
                raise RequestError(400, "请选择有效的留言和回应。")
            reactions = existing.setdefault("reactions", {})
            if reaction is None:
                reactions.pop(actor, None)
            else:
                reactions[actor] = reaction
    elif operation == "template-poll":
        proposal=plan.get("templateProposal")
        if not proposal or plan["status"] not in ("voting","approved"):
            raise RequestError(409,"这项提案当前无法选择候选。")
        component, index=data.get("component"),data.get("index")
        poll=next((item for item in templates.nodes(proposal["snapshot"]["components"]) if item["id"]==component and item["type"]=="poll"),None)
        config=poll["config"] if poll else {}
        source=config.get("optionsRef")
        options=proposal["values"].get(source,[]) if source else config.get("options",[])
        if type(index) is not int or not 0<=index<len(options):
            raise RequestError(400,"候选项无效。")
        plan.setdefault("templatePolls",{}).setdefault(component,{})[actor]=index
    elif operation == "trip-cover":
        if actor != plan["author"] or not plan.get("trip") or plan["status"] not in ("voting", "approved"):
            raise RequestError(403, "当前无法更换这项计划的封面。")
        plan["trip"]["cover"] = {"upload": read_trip_image(data, "upload", 100_000)}
    elif operation == "trip-reaction":
        highlights = (plan.get("trip") or {}).get("highlights", [])
        index, liked = data.get("index"), data.get("liked")
        if actor == plan["author"] or plan["status"] not in ("voting", "approved") or actor not in plan["ballot"]["members"]:
            raise RequestError(403, "当前无法对这项计划添加期待。")
        if type(index) is not int or not 0 <= index < len(highlights) or type(liked) is not bool:
            raise RequestError(400, "请选择有效的小期待。")
        item = highlights[index]
        hearts = [user for user in item.get("hearts", []) if user != actor]
        if liked:
            hearts.append(actor)
        item["hearts"] = hearts
    elif operation == "vote":
        ballot = plan["ballot"]
        if actor == plan["author"] or actor not in ballot["members"]:
            raise RequestError(403, "只有申请人以外的有效投票成员可以审批。")
        if plan["status"] != "voting" or actor in ballot["votes"]:
            raise RequestError(409, "此申请已结束或你已投过票。")
        yes = data.get("yes")
        if type(yes) is not bool:
            raise RequestError(400, "请选择同意或反对。")
        ballot["votes"][actor] = yes
        needed = len(ballot["members"])//2+1
        approved = sum(ballot["votes"].values())
        opposed = len(ballot["votes"])-approved
        if approved >= needed:
            total, locked = pool_amounts(db, family)
            if plan["amount"]==0 and (plan.get("templateProposal") or {}).get("snapshot",{}).get("budgetMode")=="none":
                plan["status"]="approved"
            elif total-locked < plan["amount"]:
                plan["status"] = "insufficient"
            else:
                add_plan_entry(db, family, key, actor, "APPLICATION_LOCK", plan["amount"], total, locked,
                               "计划批准 · " + plan["name"])
                plan["status"] = "approved"
        elif opposed >= needed:
            plan["status"] = "rejected"
        elif len(ballot["votes"]) == len(ballot["members"]):
            plan["status"] = "noConsensus"
    elif operation == "template-payment":
        if plan["amount"]==0:
            raise RequestError(409,"无需预算的提案不能关联计划款项。")
        write_template_payment(db,family,actor,plan,data.get("bill"))
    elif operation in ("template-start","template-complete"):
        if not plan.get("templateProposal") or plan["author"]!=actor:
            raise RequestError(403,"只有模板提案申请人可执行此操作。")
        if operation=="template-start":
            if plan["status"]=="executing":
                return
            if plan["status"]!="approved":
                raise RequestError(409,"审批通过后才能开始执行。")
            plan["status"]="executing"
        else:
            if plan["status"]=="completed":
                return
            if plan["status"]!="executing" or any(item["status"] in ("draft","voting") for item in plan["supplements"]):
                raise RequestError(409,"当前无法结算计划。")
            held=template_plan_held(db,family,key)
            if held:
                total,locked=pool_amounts(db,family)
                add_plan_entry(db,family,key,actor,"APPLICATION_RELEASE",-held,total,locked,"计划结算 · "+plan["name"])
            plan["status"]="completed"
    elif operation in ("template-supplement","template-supplement-vote","template-supplement-withdraw"):
        if plan["amount"]==0:
            raise RequestError(409,"无需预算的提案不能追加额度。")
        if not plan.get("templateProposal") or plan["status"] not in ("approved","executing"):
            raise RequestError(409,"该计划当前不能处理追加审批。")
        sid=checked(data,"supplement",32)
        if not re.fullmatch(r"[a-f0-9]{32}",sid):
            raise RequestError(400,"追加编号无效。")
        item=next((entry for entry in plan["supplements"] if entry["id"]==sid),None)
        if operation=="template-supplement":
            if actor!=plan["author"]:
                raise RequestError(403,"只有申请人可以发起追加。")
            if item:
                return
            if any(entry["status"]=="voting" for entry in plan["supplements"]):
                raise RequestError(409,"请先处理待审批的追加。")
            amount=data.get("amount")
            if type(amount) is not int or not 0<amount<=BUDGET_CAP:
                raise RequestError(400,"追加金额无效。")
            voters=[row["user"] for row in db.execute("SELECT user FROM members WHERE family=? AND user<>? ORDER BY user",(family,actor))]
            plan["supplements"].append(dict(id=sid,amount=amount,reason=checked(data,"reason",250),author=actor,status="voting",ballot=dict(members=voters,votes={})))
        elif not item or item["status"]!="voting":
            raise RequestError(409,"追加审批已结束或不存在。")
        elif operation=="template-supplement-withdraw":
            if actor!=plan["author"]:
                raise RequestError(403,"只有申请人可以撤回追加。")
            item["status"]="cancelled"
        else:
            ballot=item["ballot"]
            if actor not in ballot["members"] or actor in ballot["votes"]:
                raise RequestError(403,"当前成员无法对这项追加投票。")
            choice=data.get("yes")
            if type(choice) is not bool:
                raise RequestError(400,"请选择同意或反对。")
            ballot["votes"][actor]=choice
            needed=len(ballot["members"])//2+1
            yes_count=sum(ballot["votes"].values())
            no_count=len(ballot["votes"])-yes_count
            if yes_count>=needed:
                total,locked=pool_amounts(db,family)
                if total-locked<item["amount"]:
                    item["status"]="insufficient"
                else:
                    add_plan_entry(db,family,key,actor,"APPLICATION_LOCK",item["amount"],total,locked,"追加批准 · "+plan["name"])
                    item["status"]="approved"
            elif no_count>=needed:
                item["status"]="rejected"
            elif len(ballot["votes"])==len(ballot["members"]):
                item["status"]="noConsensus"
    elif operation == "cancel":
        if plan["author"] != actor:
            raise RequestError(403, "只有申请人可以撤回这项计划。")
        if plan["status"] not in ("draft", "voting", "approved", "insufficient") and not (plan.get("templateProposal") and plan["status"]=="executing"):
            raise RequestError(409, "该计划当前无法撤回。")
        if plan["status"] == "approved" or plan.get("templateProposal") and plan["status"]=="executing":
            total, locked = pool_amounts(db, family)
            held=template_plan_held(db,family,key)
            if held:
                add_plan_entry(db, family, key, actor, "APPLICATION_RELEASE", -held, total, locked,
                               "计划撤回 · " + plan["name"])
        for item in plan["supplements"]:
            if item["status"] in ("draft","voting","insufficient"):
                item["status"]="cancelled"
        plan["status"] = "cancelled"
    else:
        raise RequestError(400, "计划操作无效。")
    db.execute("""INSERT INTO family_plans VALUES (?,?,?)
        ON CONFLICT(family,id) DO UPDATE SET content=excluded.content""",
        (family, key, json.dumps(plan, ensure_ascii=False)))


def budget_snapshot(db, family, month, items):
    spent = dict.fromkeys(items, 0)
    for record in db.execute("SELECT content FROM bills WHERE family=? AND removed=0", (family,)):
        bill = json.loads(record["content"])
        category = bill.get("category")
        if category not in spent or not bill["date"].startswith(month) or bill.get("plan"):
            continue
        if bill["type"] == "expense":
            spent[category] += bill["amount"]
        elif bill["type"] == "refund":
            spent[category] -= bill["amount"]
    return [
        dict(id=key, limit=limit, spent=spent[key], left=max(0, limit-spent[key]), over=max(0, spent[key]-limit))
        for key, limit in items.items()
    ]


def write_budget(db, family, actor, data):
    month = checked(data, "month", 7)
    if not re.fullmatch(r"[0-9]{4}-(?:0[1-9]|1[0-2])", month) or month.startswith("0000"):
        raise RequestError(400, "月份格式无效。")
    operation = data.get("operation")
    row = db.execute("SELECT * FROM monthly_budgets WHERE family=? AND month=?", (family, month)).fetchone()
    if row and row["status"] == "closed":
        if operation == "settle":
            return
        raise RequestError(409, "此月预算已结算，保留历史记录。")
    version = data.get("version")
    if (row and (type(version) is not int or version != row["version"])) or (not row and version is not None):
        raise RequestError(409, "预算已被更新，请关闭窗口后重新打开。")
    today = budget_today()
    status = row["status"] if row else "draft"
    changes = json.loads(row["changes"]) if row else []
    snapshot = None
    names = {item["id"]: item["name"] for item in family_categories(db, family)}
    if operation == "save":
        submitted = data.get("items")
        publish = data.get("publish")
        if (not isinstance(submitted, dict)
                or any(type(value) is not int or not 0 <= value <= BUDGET_CAP for value in submitted.values())
                or type(publish) is not bool):
            raise RequestError(400, "请检查各分类的预算金额。")
        add_budget_categories(db, family, data.get("newCategories", []), submitted, names)
        if not submitted.keys() <= names.keys():
            raise RequestError(400, "请选择本家庭已有的分类。")
        items = submitted
        if publish and not any(items.values()):
            raise RequestError(400, "请设置至少一个类别的预算。")
        if publish:
            status = "active"
        text = "发布月度预算" if publish else "调整分类预算" if row else "创建预算草稿"
    elif operation == "transfer" and row and status == "active":
        items = json.loads(row["items"])
        source, target, amount = data.get("from"), data.get("to"), data.get("amount")
        if (not isinstance(source, str) or not isinstance(target, str)
                or source == target or source not in items or target not in items
                or type(amount) is not int or not 0 < amount <= items[source]
                or items[target] + amount > BUDGET_CAP):
            raise RequestError(400, "请检查调拨分类和来源额度。")
        items[source] -= amount
        items[target] += amount
        text = f"{names[source]} → {names[target]} ¥{amount // 100:,}.{amount % 100:02d}"
    elif operation == "settle" and row and status == "active":
        year, month_number = map(int, month.split("-"))
        if today < date(year, month_number, monthrange(year, month_number)[1]):
            raise RequestError(400, "已发布预算可在当月最后一天或之后结算。")
        items = json.loads(row["items"])
        snapshot = budget_snapshot(db, family, month, items)
        amount = sum(item["left"] for item in snapshot)
        before, locked = pool_amounts(db, family)
        recorded_at = datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds")
        db.execute("INSERT INTO budget_surpluses VALUES (?,?,?,?,?,?,?)", (family, month, amount, before, actor, recorded_at, locked))
        status, text = "closed", "月度预算已结算"
    else:
        raise RequestError(400, "请先创建或发布该月预算。")

    changes.append(dict(date=today.isoformat(), text=text))
    db.execute("""INSERT INTO monthly_budgets VALUES (?,?,?,?,?,?,?)
        ON CONFLICT(family,month) DO UPDATE SET status=excluded.status,items=excluded.items,
        changes=excluded.changes,snapshot=excluded.snapshot,version=excluded.version""",
        (family, month, status, json.dumps(items), json.dumps(changes, ensure_ascii=False),
         json.dumps(snapshot) if snapshot is not None else None, (row["version"] if row else 0) + 1))


def normalize_receipt(receipt):
    if not isinstance(receipt, dict) or not isinstance(receipt.get("items"), list) or len(receipt["items"]) > 200:
        raise RequestError(400, "商品明细无效或超过 200 项。")

    def price(value):
        if value is not None and (type(value) is not int or not 0 <= value <= 99_999_999_999):
            raise RequestError(400, "请检查商品金额。")
        return value

    result = {"merchant": checked(receipt, "merchant", 120), "discount": price(receipt.get("discount")), "items": []}
    for field in ("branch", "platform", "payment"):
        result[field] = checked(receipt, field, 200, 0)
    for field in ("merchantIcon", "platformIcon"):
        if receipt.get(field):
            result[field] = read_trip_image(receipt, field, 24000)
    for item in receipt["items"]:
        if not isinstance(item, dict):
            raise RequestError(400, "请检查商品信息。")
        clean = {"name": checked(item, "name", 200), "qty": checked(item, "qty", 32, 0),
                 "unit": price(item.get("unit")), "subtotal": price(item.get("subtotal"))}
        if item.get("spec"):
            clean["spec"] = checked(item, "spec", 200)
        if item.get("image"):
            clean["image"] = read_trip_image(item, "image", 24000)
        result["items"].append(clean)
    return result


def normalize_bill(data, user, categories):
    category, kind = data.get("category"), data.get("type")
    amount, date = data.get("amount"), checked(data, "date", 16)
    if type(amount) is not int or not 0 < amount <= 99_999_999_999:
        raise RequestError(400, "金额必须为正数，最多两位小数。")
    try:
        datetime.strptime(date, "%Y-%m-%dT%H:%M" if "T" in date else "%Y-%m-%d")
    except ValueError as exc:
        raise RequestError(400, "请选择有效的交易日期。") from exc
    account, target = data.get("account"), data.get("toAccount")
    accounts = {a["id"] for a in ACCOUNTS}
    if not isinstance(account, str) or account not in accounts:
        raise RequestError(400, "请选择账户。")
    if kind == "transfer" and (not isinstance(target, str) or target not in accounts or target == account):
        raise RequestError(400, "请选择不同的转出和转入账户。")
    if kind in ("expense", "refund") and not any(c["id"] == category for c in categories):
        raise RequestError(400, "请选择账单分类。")
    if kind not in ("expense", "income", "transfer", "refund") or data.get("plan"):
        raise RequestError(400, "共享账本仅接受日常账单。")
    result = {"id": checked(data, "id", 64), "type": kind, "amount": amount, "date": date,
              "category": kind if kind in ("income", "transfer") else category, "member": user,
              "account": account, "note": checked(data, "note", 100, 0)}
    if kind == "transfer":
        result["toAccount"] = target
    if "receipt" in data:
        result["receipt"] = normalize_receipt(data["receipt"])
    if data.get("attachment"):
        raise RequestError(400, "当前共享账本阶段支持文字账单。")
    return result


class Handler(BaseHTTPRequestHandler):
    def respond(self, status, body, media, cookie=None):
        self.send_response(status)
        self.send_header("Content-Type", media)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob: https://upload.wikimedia.org https://thumb.wikimedia.org; "
                         "connect-src 'self' https://commons.wikimedia.org https://nominatim.openstreetmap.org; frame-src https://www.amap.com https://www.openstreetmap.org; "
                         "style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        if cookie is not None:
            age = WEEK if cookie else 0
            secure = "; Secure" if self.server.public_origin else ""
            self.send_header("Set-Cookie", f"family_session={cookie}; Path={self.server.public_path}; HttpOnly; SameSite=Strict; Max-Age={age}{secure}")
        self.end_headers()
        try:
            self.wfile.write(body)
        except ConnectionError:
            pass

    def send_json(self, status, value, cookie=None):
        self.respond(status, json.dumps(value, ensure_ascii=False).encode(), "application/json; charset=utf-8", cookie)

    def session_token(self):
        try:
            token = SimpleCookie(self.headers.get("Cookie", "")).get("family_session")
            return token_hash(token.value) if token else ""
        except CookieError:
            return ""

    def do_GET(self):
        self.dispatch()

    def do_POST(self):
        self.dispatch()

    def dispatch(self):
        port = self.server.server_port
        host = self.headers.get("Host")
        route = urlsplit(self.path)
        try:
            configured_origin = self.server.public_origin
            if configured_origin:
                if host != urlsplit(configured_origin).netloc:
                    raise RequestError(403, "请使用正式访问地址。")
            elif host not in (f"127.0.0.1:{port}", f"localhost:{port}"):
                raise RequestError(403, "请使用本机部署地址。")
            origin = configured_origin or "http://" + host
            if self.command == "GET" and not route.path.startswith("/api/"):
                return self.static(route)
            receipt_route = re.fullmatch(r"/api/v1/families/([a-f0-9]{32})/receipt-recognition", route.path)
            if receipt_route and self.command == "POST":
                return self.recognize_family_receipt(receipt_route[1], origin)
            with closing(db_open(self.server.database)) as db, db:
                data = {}
                if self.command == "POST":
                    if self.headers.get("Origin") != origin or self.headers.get_content_type() != "application/json":
                        raise RequestError(403, "请求来源无效。")
                    length = int(self.headers.get("Content-Length", "0"))
                    is_plan = bool(re.fullmatch(r"/api/v1/families/[^/]+/(?:plan|proposals)|/api/v1/template-admin", route.path))
                    is_bill = bool(re.fullmatch(r"/api/v1/families/[a-f0-9]{32}/bills", route.path))
                    if not 0 < length <= (524_288 if is_bill else 245_760 if is_plan else 32_768):
                        raise RequestError(413, "请求内容过大。")
                    data = json.loads(self.rfile.read(length))
                    if not isinstance(data, dict):
                        raise RequestError(400, "请求内容无效。")
                    db.execute("BEGIN IMMEDIATE")
                else:
                    db.execute("BEGIN")
                result, cookie, status = self.api(db, route.path.removeprefix("/api/v1/"), data)
                if isinstance(result, dict) and "user" in result and "families" in result:
                    result["templateAdmin"] = result["user"]["id"] in self.server.template_admins
                    if self.server.preview_accounts:
                        result["previewAccounts"] = [dict(row) for row in db.execute("SELECT id,name FROM users ORDER BY id")
                                                     if row["id"] in self.server.preview_accounts]
            self.send_json(status, result, cookie)
        except (RequestError, templates.TemplateError, ReceiptError) as error:
            self.send_json(error.status, {"error": str(error)})
        except (ValueError, UnicodeError):
            self.send_json(400, {"error": "请求内容无效。"})
        except sqlite3.Error as error:
            self.log_error("Database operation failed: %s", error.__class__.__name__)
            self.send_json(503, {"error": "本地数据库暂时无法处理请求，请重试。"})

    def recognize_family_receipt(self, family, origin):
        if self.headers.get("Origin") != origin or self.headers.get_content_type() != "application/json":
            raise RequestError(403, "请求来源无效。")
        with closing(db_open(self.server.database)) as db:
            session = db.execute("SELECT owner FROM sessions WHERE token=? AND expires>?",
                                 (self.session_token(), int(time.time()))).fetchone()
            if session is None:
                raise RequestError(401, "请先登录。")
            expected = self.headers.get("X-Account-Id")
            if expected is not None and expected != session["owner"]:
                raise RequestError(409, "当前账号已变更，请刷新页面。")
            membership(db, family, session["owner"])
        length = int(self.headers.get("Content-Length", "0"))
        if not 0 < length <= MAX_BODY:
            raise RequestError(413, "请求内容过大。")
        data = json.loads(self.rfile.read(length))
        self.send_json(200, recognize_receipt(data, self.server.receipt_loopback))

    def static(self, route):
        public = bool(self.server.public_origin)
        if (route.path == "/" and not route.query
                or public and (route.path == "/index.html"
                               or route.path == "/" and route.query != "workspace=shared")):
            self.send_response(302)
            self.send_header("Location", self.server.public_path + "?workspace=shared")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        folder = DIST.resolve()
        path = (folder / unquote(route.path).lstrip("/")).resolve() if route.path != "/" else folder / "index.html"
        if not path.is_relative_to(folder) or not path.is_file():
            raise RequestError(404, "资源不存在。")
        self.respond(200, path.read_bytes(), mimetypes.guess_type(path)[0] or "application/octet-stream")

    def api(self, db, route, data):
        now = int(time.time())
        key = self.session_token()
        user = db.execute(
            "SELECT u.id,u.name,u.photo,s.expires FROM sessions s JOIN users u ON s.owner=u.id WHERE s.token=? AND s.expires>?",
            (key, now),
        ).fetchone()
        if self.command == "POST" and route in ("register", "login"):
            return self.authenticate(db, route, data, now, key)
        if route == "preview-login":
            if not self.server.preview_accounts:
                raise RequestError(404, "本机体验登录未启用。")
            if self.command == "GET":
                accounts = [dict(row) for row in db.execute("SELECT id,name FROM users ORDER BY id")
                            if row["id"] in self.server.preview_accounts]
                return accounts,None,200
            target=checked(data,"id",32)
            if target not in self.server.preview_accounts:
                raise RequestError(403,"只能选择体验账号。")
            account=db.execute("SELECT id,name,photo FROM users WHERE id=?",(target,)).fetchone()
            if account is None:
                raise RequestError(404,"此体验账号不存在。")
            if user is not None:
                if user["id"]==target:
                    return session_view(db,key,account,now),None,200
                return self.activate_account(db,key,user,dict(account,expires=now+WEEK),now)
            token=secrets.token_urlsafe(32)
            db.execute("INSERT INTO sessions VALUES (?,?,?)",(token_hash(token),target,now+WEEK))
            return session_view(db,token_hash(token),account,now),token,200
        if user is None:
            raise RequestError(401, "请先登录。")
        actor = user["id"]
        expected = self.headers.get("X-Account-Id")
        if expected is not None and expected != actor:
            raise RequestError(409, "当前账号已变更，请刷新页面。")
        profile = {field:user[field] for field in ("id","name","photo")}
        if route == "template-admin":
            if actor not in self.server.template_admins:
                raise RequestError(403,"只有配置的模板平台管理员可以管理模板。")
            if self.command == "GET":
                result=[templates.admin_view(db,row) for row in db.execute("SELECT * FROM approval_templates ORDER BY updated DESC")]
                return result,None,200
            return templates.manage(db,data),None,200
        if self.command == "GET" and route == "session":
            return session_view(db,key,profile,now), None, 200
        if self.command == "POST" and route == "switch-login":
            return self.authenticate(db, "login", data, now, key, user)
        if self.command == "POST" and route == "switch-account":
            target = checked(data, "id", 32)
            if target == actor:
                return session_view(db,key,profile,now), None, 200
            account = db.execute(
                """SELECT u.id,u.name,u.photo,a.expires FROM session_accounts a JOIN users u ON a.owner=u.id
                WHERE a.token=? AND a.owner=? AND a.expires>?""",(key,target,now)
            ).fetchone()
            if account is None:
                raise RequestError(403, "这个账号需要重新登录。")
            return self.activate_account(db, key, user, account, now)
        if self.command == "POST" and route == "logout":
            db.execute("DELETE FROM sessions WHERE token=?", (key,))
            return {}, "", 200
        if self.command == "POST" and route == "families":
            name, family = checked(data, "name", 30), secrets.token_hex(16)
            db.execute("INSERT INTO families VALUES (?,?)", (family, name))
            db.execute("INSERT INTO members VALUES (?,?,?)", (family, actor, "管理员"))
            return {"family": family}, None, 201
        if self.command == "POST" and route == "join":
            code = checked(data, "code", 50)
            invite = db.execute("SELECT family FROM invites WHERE token=? AND expires>? AND used_by IS NULL",
                                (token_hash(code), now)).fetchone()
            if invite is None:
                raise RequestError(400, "邀请码无效、已使用或已过期。")
            family = invite["family"]
            if db.execute("SELECT 1 FROM members WHERE family=? AND user=?", (family, actor)).fetchone():
                raise RequestError(409, "你已加入这个家庭。")
            db.execute("INSERT INTO members VALUES (?,?,?)", (family, actor, "管理员"))
            db.execute("UPDATE invites SET used_by=? WHERE token=?", (actor, token_hash(code)))
            return {"family": family}, None, 200
        match = re.fullmatch(r"families/([a-f0-9]{32})(?:/(invite|bills|reviews|remove|goal|budget|plan|calendar|templates|proposals))?", route)
        if not match:
            raise RequestError(404, "接口不存在。")
        family, action = match.groups()
        role = membership(db, family, actor)
        if action in ("templates","proposals"):
            result=templates.family_api(db,family,actor,self.command,action,data,write_plan,read_trip_image,budget_today().isoformat())
            return result,None,200
        if self.command == "GET" and action is None:
            return fetch_family(db, family, actor), None, 200
        if self.command == "POST" and action == "reviews":
            row = db.execute("SELECT content FROM bills WHERE family=? AND id=? AND removed=0",
                             (family, checked(data, "id", 64))).fetchone()
            merchant = json.loads(row["content"]).get("receipt", {}).get("merchant") if row else None
            stars = data.get("stars")
            if not merchant or type(stars) is not int or not 1 <= stars <= 5:
                raise RequestError(400, "请检查商家和评分。")
            db.execute("""INSERT INTO merchant_reviews VALUES (?,?,?,?,?)
                        ON CONFLICT(family,member,merchant) DO UPDATE SET stars=excluded.stars,comment=excluded.comment""",
                       (family, actor, merchant, stars, checked(data, "comment", 200, 0)))
            return fetch_family(db, family, actor), None, 200
        if self.command == "POST" and action == "invite":
            if role != "管理员":
                raise RequestError(403, "只有家庭管理员可以生成邀请码。")
            code = secrets.token_urlsafe(18)
            db.execute("INSERT INTO invites VALUES (?,?,?,NULL)", (token_hash(code), family, now + WEEK))
            return {"code": code}, None, 201
        if self.command == "POST" and action == "goal":
            if role != "管理员":
                raise RequestError(403, "只有家庭管理员可以设置目标。")
            kind, name = checked(data, "kind", 12), checked(data, "name", 40)
            target, amount = checked(data, "targetDate", 10), data.get("amount")
            if kind not in ("buffer", "travel", "purchase", "other") or type(amount) is not int or not 0 < amount <= 99_999_999_999:
                raise RequestError(400, "请检查目标类型和金额。")
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", target) or date.fromisoformat(target) < date.today():
                raise RequestError(400, "请选择今天或之后的目标日期。")
            db.execute("""INSERT INTO family_goals VALUES (?,?,?,?,?)
                ON CONFLICT(family) DO UPDATE SET kind=excluded.kind, name=excluded.name,
                amount=excluded.amount, target_date=excluded.target_date""", (family, kind, name, amount, target))
            return fetch_family(db, family, actor), None, 200
        if self.command == "POST" and action == "plan":
            write_plan(db, family, actor, data)
            return fetch_family(db, family, actor), None, 200
        if self.command == "POST" and action == "calendar":
            write_calendar(db, family, data)
            return fetch_family(db, family, actor), None, 200
        if self.command == "POST" and action == "budget":
            if role != "管理员":
                raise RequestError(403, "只有家庭管理员可以修改或结算预算。")
            write_budget(db, family, actor, data)
            return fetch_family(db, family, actor), None, 200
        if self.command == "POST" and action in ("bills", "remove"):
            self.write_bill(db, family, actor, action, data)
            return fetch_family(db, family, actor), None, 200
        raise RequestError(405, "此接口不支持当前操作。")

    def activate_account(self, db, previous, current, account, now):
        linked = {row["owner"]:row["expires"] for row in db.execute(
            "SELECT owner,expires FROM session_accounts WHERE token=? AND expires>?",(previous,now))}
        linked[current["id"]] = current["expires"]
        linked.pop(account["id"], None)
        token = secrets.token_urlsafe(32)
        key = token_hash(token)
        db.execute("DELETE FROM sessions WHERE expires<=? OR token=?", (now,previous))
        db.execute("INSERT INTO sessions VALUES (?,?,?)",(key,account["id"],account["expires"]))
        db.executemany("INSERT INTO session_accounts VALUES (?,?,?)",
                       [(key,owner,expiry) for owner,expiry in linked.items()])
        profile = {field:account[field] for field in ("id","name","photo")}
        return session_view(db,key,profile,now), token, 200

    def authenticate(self, db, route, data, now, previous, current=None):
        identity = checked(data, "username", 150)
        login_key = identity.casefold()
        if route == "register" and (len(identity) > 25 or not re.fullmatch(r"[\w.-]+", identity)):
            raise RequestError(400, "用户名最多 25 个字符，可使用汉字、字母、数字、下划线、点或短横线。")
        password = data.get("password")
        if not isinstance(password, str) or not 6 <= len(password) <= 128:
            raise RequestError(400, "密码长度须为 6 到 128 个字符。")
        limit_key = self.client_address[0]
        if self.server.public_origin:
            try:
                limit_key = str(ipaddress.ip_address(self.headers.get("X-Real-IP", "")))
            except ValueError:
                raise RequestError(403, "无法识别请求来源。") from None
        failure = db.execute("SELECT count FROM failures WHERE key=? AND expires>?", (limit_key, now)).fetchone()
        if failure and failure["count"] >= 12:
            return {"error": "尝试次数过多，请 15 分钟后重试。"}, None, 429
        account = db.execute("SELECT * FROM users WHERE username=? OR (username IS NULL AND email=?)",
                             (login_key, identity.lower())).fetchone()
        if route == "register":
            if account:
                return {"error": "该用户名已注册，请换一个或登录。"}, None, 409
            name, photo = identity, registration_photo(data.get("photo"))
            salt, owner = secrets.token_bytes(16), secrets.token_hex(16)
            db.execute("INSERT INTO users (id,email,name,salt,password,username,photo) VALUES (?,?,?,?,?,?,?)",
                       (owner, owner+"@username.invalid", name, salt, password_hash(password, salt), login_key, photo))
        else:
            digest = password_hash(password, account["salt"] if account else bytes(16))
            if not account or not hmac.compare_digest(digest, account["password"]):
                db.execute("INSERT OR REPLACE INTO failures VALUES (?,?,?)",
                           (limit_key, 1 + (failure["count"] if failure else 0), now + 900))
                return {"error": "用户名或密码不正确。"}, None, 401
            owner, name, photo = account["id"], account["name"], account["photo"]
        if current is not None:
            return self.activate_account(db,previous,current,dict(id=owner,name=name,photo=photo,expires=now+WEEK),now)
        db.execute("DELETE FROM sessions WHERE expires<=? OR token=?", (now, previous))
        token = secrets.token_urlsafe(32)
        db.execute("INSERT INTO sessions VALUES (?,?,?)", (token_hash(token), owner, now + WEEK))
        return {"user": {"id": owner, "name": name, "photo": photo},
                "families": family_list(db, owner), "accounts":[]}, token, 200

    def write_bill(self, db, family, actor, action, data):
        target = checked(data, "id", 64)
        row = db.execute("SELECT * FROM bills WHERE family=? AND id=?", (family, target)).fetchone()
        if row and json.loads(row["content"]).get("plan"):
            raise RequestError(409,"关联计划的账单须通过计划退款处理。")
        version = data.get("version")
        categories = family_categories(db, family) if action == "bills" else []
        if row and row["author"] != actor:
            raise RequestError(403, "只能编辑或删除自己记录的账单。")
        if row and not row["removed"] and action == "bills" and version is None:
            if json.loads(row["content"]) == normalize_bill(data, actor, categories):
                return
        if row and (row["removed"] or type(version) is not int or row["version"] != version):
            raise RequestError(409, "账单已变化，请刷新后重试。")
        if row is None and (action == "remove" or version is not None):
            raise RequestError(404, "账单已不存在。")
        previous_month = json.loads(row["content"])["date"][:7] if row else ""
        proposed_month = checked(data, "date", 16)[:7] if action != "remove" else ""
        if db.execute("SELECT 1 FROM monthly_budgets WHERE family=? AND status='closed' AND month IN (?,?)",
                      (family, previous_month, proposed_month)).fetchone():
            raise RequestError(409, "此月预算已结算，历史账单保留原记录。")
        if action == "remove":
            db.execute("UPDATE bills SET removed=1,version=version+1 WHERE family=? AND id=?", (family, target))
            return
        content = json.dumps(normalize_bill(data, actor, categories), ensure_ascii=False)
        if row:
            db.execute("UPDATE bills SET content=?,version=version+1 WHERE family=? AND id=?", (content, family, target))
        else:
            db.execute("INSERT INTO bills(family,id,author,content) VALUES (?,?,?,?)", (family, target, actor, content))


def registration_photo(value):
    if value is None or value == "":
        return None
    if value in (
        "/images/mom.jpg", "/images/dad.jpg", "/images/daughter.jpg",
        "/images/avatars/bear.webp", "/images/avatars/rabbit.webp",
    ):
        return value
    prefix = "data:image/jpeg;base64,"
    if isinstance(value, str) and value.startswith(prefix) and len(value) <= 28_000:
        try:
            decoded = base64.b64decode(value[len(prefix):], validate=True)
            if decoded.startswith(bytes.fromhex("ffd8ff")) and decoded.endswith(bytes.fromhex("ffd9")):
                return value
        except (ValueError, binascii.Error):
            pass
    raise RequestError(400, "头像无效，请重新选择或上传。")


def upgrade_users(db):
    with db:
        db.execute("BEGIN IMMEDIATE")
        columns = {row["name"] for row in db.execute("PRAGMA table_info(users)")}
        if "username" not in columns:
            db.execute("ALTER TABLE users ADD COLUMN username TEXT")
        if "photo" not in columns:
            db.execute("ALTER TABLE users ADD COLUMN photo TEXT")
        db.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username)")


def upgrade_member_defaults(db):
    with db:
        db.execute("BEGIN IMMEDIATE")
        migration = db.execute("INSERT OR IGNORE INTO schema_migrations VALUES (?)", ("all-existing-members-default-admin",))
        if migration.rowcount:
            db.execute("UPDATE members SET role='管理员' WHERE role='成员'")


def upgrade_surplus_balances(db):
    with db:
        db.execute("BEGIN IMMEDIATE")
        columns = {row["name"] for row in db.execute("PRAGMA table_info(budget_surpluses)")}
        if "before_locked" not in columns:
            db.execute("ALTER TABLE budget_surpluses ADD COLUMN before_locked INTEGER NOT NULL DEFAULT 0")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4182)
    parser.add_argument("--db", type=Path, default=ROOT / "data" / "family.sqlite3")
    parser.add_argument("--public-origin", default="", help="HTTPS origin served by the trusted local reverse proxy")
    parser.add_argument("--public-path", default="/", help="URL path prefix stripped by the reverse proxy")
    parser.add_argument("--template-admin", action="append", default=[], help="Existing account ID with template platform privileges")
    parser.add_argument("--template-preview-login", action="store_true", help="Allow passwordless login to the two disposable template preview accounts")
    parser.add_argument("--receipt-loopback", action="store_true", help="Use the local receipt test API when no provider key is configured")
    args = parser.parse_args()
    if args.receipt_loopback and args.public_origin:
        parser.error("--receipt-loopback is only available for local testing")
    if not re.fullmatch(r"/(?:[a-zA-Z0-9_-]+/)*", args.public_path):
        parser.error("--public-path must begin and end with a slash")
    origin = urlsplit(args.public_origin)
    if args.template_preview_login and (args.public_origin or args.public_path!="/" or args.db.name!="template-platform-preview.sqlite3"):
        parser.error("--template-preview-login requires the local template-platform-preview.sqlite3 database and no public origin")
    if args.public_origin and (origin.scheme != "https" or not origin.hostname or origin.username
                               or origin.path or origin.query or origin.fragment):
        parser.error("--public-origin must be an HTTPS origin without a path")
    if not (DIST / "index.html").is_file():
        parser.error("run npm run build first")
    args.db.parent.mkdir(parents=True, exist_ok=True)
    with closing(db_open(args.db)) as db:
        db.executescript(SCHEMA)
        db.executescript(templates.SCHEMA)
        upgrade_users(db)
        upgrade_member_defaults(db)
        upgrade_surplus_balances(db)
        with db:
            templates.bootstrap(db)
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.database = args.db
        server.receipt_loopback = args.receipt_loopback
        server.public_origin = args.public_origin
        server.public_path = args.public_path
        server.template_admins = set(args.template_admin)
        server.preview_accounts = {"1"*32,"2"*32} if args.template_preview_login else set()
        print(f"家有余共享账本 · http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
