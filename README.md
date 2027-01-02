# yxy-Leo · 杨新宇的个人网站

一个不依赖框架和构建工具的多页个人网站：纯 HTML / CSS / JavaScript。首页是入口与板块索引，各板块有独立页面；四个作品配有可以点击进入的网页互动体验，C语言复习平台可以直接在线使用。

## 先看效果

直接双击打开 `index.html`，或者在当前目录运行：

```powershell
python -m http.server 8765
```

然后访问 <http://127.0.0.1:8765>。

如果想在截图或录屏时关闭动效，可以在网址后面加 `?still=1`，例如：`http://127.0.0.1:8765/?still=1`。

如果想直接看作品的在线体验，可以从「作品」页卡片上的「试听演示 / 播放壁纸 / 开始演化 / 开始游戏 / 打开复习平台」进入：互动体验在 `demos/` 里的对应页面，C语言复习平台的在线地址是 <https://yxy-leo.github.io/c-review-platform/>。

## 文件结构

```
yxy-site/
├─ index.html          首页：主视觉 + 板块索引
├─ about.html          01 / 关于
├─ work.html           02 / 作品
├─ toolbox.html        03 / 工具箱
├─ notes.html          04 / 自留地：便签、日志、留言、评论与提问箱
├─ photography.html    05 / 摄影：相册与访客照片
├─ owner.html          06 / 站长入口：工作台任务总览
├─ contact.html        07 / 联系
├─ styles.css          基础样式：主题色、排版、响应式、动效
├─ pages.css           多页面布局、板块索引、站长工作台视图样式
├─ script.js           交互：主题切换、滚动显现、项目弹窗、复制邮箱等
├─ owner-home.js       站长首页账号区：登录、退出、设置登录密码
├─ visitor-name-guard.js   访客署名保护：拦截站长名字与别名
├─ visitor-name-guard.sql  启用访客署名保护的 Supabase 更新脚本（可重复执行）
├─ demos/              四个作品的在线体验页
│  ├─ audio.html / audio.js         双语音频播放器体验
│  ├─ wallpaper.html / wallpaper.js 动态壁纸体验
│  ├─ life.html / life.js           生命游戏体验
│  ├─ snake.html / snake.js         贪吃蛇体验
│  ├─ demo.css                      体验页共享样式
│  └─ demo.js                       体验页主题切换
├─ photography/        ｜留下世界一帧｜摄影集
│  ├─ contribute.html               访客投稿 + 站长工作台（?view=... 按任务切换）
│  ├─ contribute.js                 上传、登录、审核逻辑
│  ├─ gallery-home.js               摄影页相册与访客照片展示
│  ├─ config.js                     Supabase 项目与站长邮箱
│  ├─ photography.css               摄影集样式
│  ├─ setup.sql                     建表、存储桶和权限 SQL
│  └─ README.md                     摄影集启用说明
├─ journal/           自留地 · 日志与访客留言
│  ├─ journal-home.js               自留地页日志、留言、评论展示与提交
│  ├─ journal.css                   日志与留言样式
│  ├─ setup.sql                     日志、留言表和权限 SQL
│  └─ README.md                     日志与留言启用说明
├─ qa/                自留地 · 提问箱
│  ├─ qa-home.js                    提问、站长回答、访客留言展示与提交
│  ├─ qa.css                        提问箱样式
│  ├─ setup.sql                     提问、回答、留言表和权限 SQL
│  └─ README.md                     提问箱启用说明
├─ assets/
│  ├─ favicon.svg
│  ├─ yxy-mark.webp    首页的 Y 字母主视觉
│  ├─ audio-cover.webp 双语音频播放器配图
│  ├─ forest-spirits.webp 林间光灵壁纸配图
│  ├─ life-game-cover.webp 生命游戏配图
│  ├─ snake-cover.webp 贪吃蛇项目配图
│  ├─ c-review-cover.webp C语言复习平台配图
│  ├─ audio-demo.mp3   双语音频体验页使用的测试样本
│  ├─ forest-spirits-wallpaper.mp4 动态壁纸体验页使用的 16 秒原片
│  └─ vendor/
│     ├─ supabase.min.js   @supabase/supabase-js 2.121.0
│     └─ supabase.LICENSE.txt
├─ preview/
│  ├─ desktop.jpg      旧版单页桌面端首页截图（重构前）
│  └─ mobile.jpg       旧版单页移动端首页截图（重构前）
└─ README.md
```

## 在线体验

四个互动作品都可以从「作品」页卡片进入，也可以直接访问：

- `demos/audio.html`：双语音频播放器。使用项目里的测试样本，支持双耳 / 仅中文 / 仅英文和左右声道音量。
- `demos/wallpaper.html`：林间光灵动态壁纸。播放 16 秒循环原片，支持暂停、重播和全屏。
- `demos/life.html`：生命游戏网页版。按四邻域规则演化，支持随机重置、环绕边界、速度调节和周期检测。
- `demos/snake.html`：贪吃蛇网页版。35 × 21 场地、23 个抽象头像、金色边框食物、红色边框危险方块和越来越快的节奏。

C语言复习平台是独立仓库，在线地址：<https://yxy-leo.github.io/c-review-platform/>。内置 700 道整理自历年期末真题、模拟题和补充题库的题目，支持板块专练、全卷模拟、错题本、学习统计和题库导入导出；纯前端零依赖，离线双击 `index.html` 也能用。

这些是网页互动体验：音频使用 `assets/audio-demo.mp3`，贪吃蛇用抽象头像代替真实同学头像；桌面版原程序不随网页分发。

## 摄影集

「摄影」页展示了「留下世界一帧」摄影集，访客和站长都从 `photography/contribute.html` 进入上传：

- **访客**：填写署名、拍摄日期和照片，提交后进入待审核区，不需要注册登录。
- **站长**：用 Supabase Authentication 里的站长邮箱密码登录后，可以新建、编辑和删除自己的相册，上传或删除照片，设置相册公开或私密，审核/拒绝访客投稿，也可以删除已经发布的访客照片。
- **相册与私密**：相册照片存放在私有的 `photography-albums/<album_id>/`；公开相册在摄影页直接展示，私密相册需要输入站长设置的密码才能查看。访客待审核原片在私有的 `photography-pending/visitors/`，通过审核后复制到 `photography-public/visitors/`。
- 摄影页在「我的相册」和「访客的一帧」两个区域展示照片；私密相册在解锁前只显示锁定卡片。

摄影集使用的是 Supabase 免费后端。启用前需要在 SQL Editor 里运行 `photography/setup.sql`，在 Authentication 里创建站长账号，并开启 **Anonymous Sign-Ins**（供私密相册密码验证使用）。完整步骤见 [`photography/README.md`](photography/README.md)。

## 自留地 · 日志与留言

独立页面 `notes.html` 就是「04 / 自留地」：包含静态便签和「日志与留言」区域，左右分成两栏：

- **我的日志**：站长在站长后台通过「我的日志」表单发布标题、日期和正文，也可以逐篇删除。
- **访客留言**：访客在自留地页填写称呼和留言，点击发布后直接公开，不需要审核；站长可在后台的「访客留言管理」逐条删除，或使用「清空全部」。
- **日志和留言下的评论**：每条日志、每条访客留言下都可以展开评论区，填写称呼和评论后直接公开；站长可在后台的「评论管理」查看全部评论，逐条删除或清空。
- 日志和留言存在不同的数据表里：`journal_logs` 只有站长可写、公开可读；`guestbook_messages` 所有人可读可发布，但只有站长能删除。
- 评论存在 `journal_comments` 表里，通过 `target_type` + `target_id` 关联日志或留言；删除日志/留言时，数据库触发器会一并清理它下面的评论。

启用时，在 SQL Editor 里执行 `journal/setup.sql`。它依赖 `photography/setup.sql` 里的站长身份函数。完整步骤见 [`journal/README.md`](journal/README.md)。

## 自留地 · 提问箱

「自留地」页面的日志与留言下面新增了提问箱：

- **提问**：访客填写问题，可以选择「匿名提问」或「署名提问」；署名时需要填写自己的称呼，同样不能冒用站长名字。提问提交后直接公开，不需要审核。
- **回答**：每条提问下只有站长能回答。站长在 `owner.html` 的「提问箱」里发布、修改或删除回答；未回答的问题显示「等待站长回答…」。每个提问最多一条站长回答。
- **留言**：访客可以点开任意一条提问下的「留言」，匿名或署名留言；留言直接公开，站长可以在工作台逐条删除。
- **管理**：站长可以删除整条提问（会连同它的回答和留言一起删除），也可以单独删除回答或访客留言。

数据表：`qa_questions`（提问）、`qa_answers`（站长回答）、`qa_comments`（访客留言）。启用时在 SQL Editor 执行 `qa/setup.sql`，它依赖 `photography/setup.sql` 的 `public.is_photo_owner()` 和 `visitor-name-guard.sql` 的署名保护函数。完整步骤见 [`qa/README.md`](qa/README.md)。

## 站长工作台

`owner.html` 是站长任务总览，按任务拆成独立视图，不用再翻过其他面板：

| 任务 | 直达地址 |
| --- | --- |
| 相册管理 | `photography/contribute.html?view=albums` |
| 上传我的照片 | `photography/contribute.html?view=upload` |
| 投稿审核 | `photography/contribute.html?view=pending` |
| 已发布访客照片 | `photography/contribute.html?view=published` |
| 我的日志 | `photography/contribute.html?view=logs` |
| 访客留言 | `photography/contribute.html?view=guestbook` |
| 评论管理 | `photography/contribute.html?view=comments` |
| 提问箱 | `photography/contribute.html?view=qa` |

每个 `view` 只显示对应的面板；带 `view` 的页面顶部会显示「站长工作台导航」，可以随时切换到其他任务，也可以回 `owner.html` 站长首页（未登录时只显示登录框）。没有 `view` 参数时，`photography/contribute.html` 仍然是访客投稿页。

站长首页 `owner.html` 同时包含「登录与登录密码」账号区：未登录时可以直接用站长邮箱和密码登录；登录后显示当前登录邮箱和「退出登录」，并可以在这里的设置登录密码表单里设置或修改密码。登录状态和站长工作台共用，登录一次后进入各个任务视图无需再次登录。设置登录密码只在站长首页提供；通过邀请邮件或密码恢复邮件登录时，工作台会自动把链接转到站长首页并提示设置密码。

## 访客署名保护

访客在留言、评论、提问、提问下的留言和摄影投稿里填写署名时，不能使用站长的名字或常见别名：`yxy`、`Leo`、`Anderson`、`Yang Xinyu`、`杨新宇`，以及 `yxy-Leo`、`Anderson Leo` 等组合（不区分大小写、全半角和常见分隔符）。`Leon` 等更长的普通名字不会被误拦。

前端会在发布前给出提示；Supabase 的插入策略也会用 `public.is_reserved_visitor_name()` 做同样的校验，绕过网页直接写接口也会被拒绝。站长自己的相册照片不受影响；已经存在的历史内容不会被自动修改。

已经执行过旧版 SQL 的库，在 SQL Editor 运行一次 `visitor-name-guard.sql` 即可启用（可重复执行，不会修改已有数据）。重新执行更新后的 `photography/setup.sql` 和 `journal/setup.sql` 也会带上这条规则。

## 可以继续调整的地方

### 1. 联系方式

当前联系区展示的是 GitHub 主页 `https://github.com/yxy-Leo` 和邮箱 `yangxinyu20070912@qq.com`。

打开 `script.js`，修改文件顶部的配置：

```js
const SITE_CONFIG = {
  email: 'yangxinyu20070912@qq.com',     // 填入真实邮箱后，会自动显示邮箱相关按钮
  github: 'https://github.com/yxy-Leo',   // 填上后会自动显示 GitHub 入口
  wechat: ''                              // 填上后会自动显示微信号
};
```

邮箱按钮在 `contact.html` 里默认是隐藏的；`SITE_CONFIG.email` 填入地址后，页面会自动显示“写信给我”、复制邮箱按钮和邮箱列表项。如果更换了 GitHub 用户名，记得同步修改 `contact.html` 联系区里“来 GitHub 找我”按钮的链接。

### 2. 文案

- 姓名、简介：搜索 `杨新宇`、`YANG XINYU`。
- 首页主标语：搜索 `index.html` 里的 `把好奇心写进代码`。
- 每个页面的标题、简介：分别打开 `about.html`、`work.html` 等对应页面修改。
- 「自留地」里的三条小念头在 `NOTES` 区块。
- 如果不想展示某个项目，可以直接删除对应的 `<article class="project-card">`，并删除 `script.js` 里 `PROJECTS` 中对应的条目。

### 3. 配色

在 `styles.css` 开头的 `:root` 和 `[data-theme="dark"]` 中修改：

- `--accent`：主强调色（目前是荧光黄绿）
- `--orange`：辅助色
- `--paper` / `--ink`：底色与文字色
- 项目缩略图里的蓝色在 `--blue`

## 已实现的功能

- 响应式布局：从 360px 手机到宽屏桌面
- 浅色 / 深色主题，跟随系统偏好并记住手动选择
- 多页面板块分类：首页只保留主视觉与板块索引，关于 / 作品 / 工具 / 自留地 / 摄影 / 站长 / 联系各有独立页面
- 首页字母主视觉 3D 倾斜、鼠标跟随光晕
- 滚动显现、顶部阅读进度、导航自动高亮
- 站长工作台按任务分视图：相册、上传、投稿审核、已发布访客照片、日志、留言、评论可分别直达，一次只显示一个面板
- 五个项目各自的「项目笔记」弹窗，支持 Esc、点击遮罩关闭
- 五个作品都可以在线访问：分声道试听、动态壁纸视频、生命游戏、网页贪吃蛇，以及 C语言复习平台在线版
- 摄影集「留下世界一帧」：访客投稿、站长上传与审核、站长自建公开/私密相册与照片增删、密码解锁
- 自留地「日志与留言」：站长发布/删除日志、访客免审核留言、每条日志和留言下免审核评论、站长逐条删除或清空全部留言与评论
- 自留地「提问箱」：访客匿名或署名提问、每条提问只有站长可以回答、每条提问下访客可以匿名或署名留言；站长工作台可发布/修改/删除回答、删除提问与留言
- 访客署名保护：留言、评论、提问、提问下的留言和摄影投稿不允许冒用站长的名字或别名（前端提示 + Supabase 数据库策略双重拦截）
- 独立「06 / 站长入口」页面：顶部「站长」导航直达，集中提供站长账号登录、退出、设置登录密码，以及相册、照片、投稿审核、日志、留言、评论、提问箱的按任务直达入口
- 配置邮箱后支持一键复制邮箱，带提示条
- 移动端全宽下拉菜单
- 支持 `prefers-reduced-motion`（减少动态效果）
- 无外部字体、无构建步骤；Supabase 客户端已随仓库打包，不走外部 CDN

## 部署

这是一个纯静态站点，部署时把整个 `yxy-site` 文件夹上传即可。常见选择：

- **GitHub Pages**：新建仓库，上传这些文件，在 Settings → Pages 中选择从 `main` 分支根目录发布。
- **Vercel / Netlify / Cloudflare Pages**：直接拖入文件夹或连接 Git 仓库，不需要构建命令，输出目录用根目录。
- **自己的服务器**：把文件放进任意静态目录（Nginx、Caddy 等）。

部署后建议：

1. 确认联系区显示的是你当前可用的联系方式（GitHub 或邮箱）；
2. 打开页面检查一下移动端菜单和项目弹窗；
3. 如果绑定了域名，可以把 `index.html` 里的 `og:` 信息补上完整网址和分享图。

---

Built with curiosity. 保留所有好奇。
