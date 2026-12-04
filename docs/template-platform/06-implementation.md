# 实现与验收

沿用 React、Vite、Python 共享账本与 SQLite。模板管理独立于家庭角色；提案提交通过现有计划写入与投票服务，金额按整数分在服务端重新汇总。历史计划保存当时的模板结构和值。

## 本地启动

在项目根目录执行：

```powershell
npm.cmd ci
npm.cmd run build
python -X utf8 tests/template_platform_browser.py --preview data/template-platform-preview.sqlite3
python -X utf8 shared_server.py --port 4189 --db data/template-platform-preview.sqlite3 --template-admin 11111111111111111111111111111111 --template-preview-login
```

- 管理端 http://127.0.0.1:4189/#template-admin ，用 `模板设计员` 登录。
- 家庭端 http://127.0.0.1:4189/#templates ，用 `体验家人` 登录。
- 体验版直接点选账号登录，也可从右上角切换。此入口仅对独立体验库和两个体验账号开放。普通共享账本仍使用密码登录，启动时可用 `--template-admin <现有账户编号>` 授权。
- 新安装的正常账本会有三套可编辑草稿，管理员发布后家庭成员可见。体验数据库才会预发布。

## 已验收

- 同一组件注册表、渲染器和草稿契约支撑三套模板。三套均在浏览器中打开设计器、修改、保存并发布，另通过设计器组合并发布「周末家庭花事」。
- 独立发布权限、家庭访问范围、成员与账户发布范围、历史版本保留、草稿恢复、服务端金额、重复提交、家庭讨论、审批锁定、额度不足后重新申请。
- 计划执行、关联支出与退款、超额拦截、追加审批、结算释放及幂等入账。共享日常预算继续排除计划账单。
- 构建和类型检查用 `npm.cmd run build`，9 项领域测试用 `npm.cmd test`。模板端到端测试用 `python -X utf8 tests/template_platform_browser.py`。截图保存在项目的 `artifacts/templates-*.png`，覆盖 1920×1080、1680×1000、1440×900 和 1366×768。

## 素材与待扩展

封面和示例缩略图存于 `public/images/template-platform/`，由内置 imagegen 生成后转为 WebP。提示词以横向生活杂志摄影为目标，买菜使用菜篮、番茄、青菜、鸡蛋及自然光，观影使用爆米花、场记板与暖色影院灯光。缩略图为单件食材或原创虚构电影场景。旅行复用项目现有封面及照片。

实时天气、真实起终点驾车路线计算、后台自定义资源上传、素材授权记录、行级收藏、条件显示、计划定时及通知推送、完整使用统计面板尚待扩展。高德目的地嵌入提供外链作为后备，平台未部署到公网。

