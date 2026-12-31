# ｜留下世界一帧｜摄影集

摄影集现在有独立的「摄影」页 `photography.html`。访客从 `photography/contribute.html` 投稿；站长从 `owner.html` 按任务进入工作台；登录后可以创建相册、设置公开或私密，并增删照片。

## 结构

- `../photography.html`：公开摄影集。显示公开相册和已通过的访客照片；私密相册显示密码输入框，输入正确密码后才能查看。
- `contribute.html`：访客投稿页；带 `?view=albums`、`?view=upload`、`?view=pending`、`?view=published`、`?view=logs`、`?view=guestbook`、`?view=comments` 或 `?view=qa` 时变成站长工作台的对应任务视图（一次只显示一个面板）。不带 `view` 时显示完整访客投稿页与站长登录入口。
- `config.js`：Supabase 项目地址、publishable key、站长邮箱和存储桶名称。
- `setup.sql`：建表、存储桶、密码验证函数和 RLS 权限的一次性 SQL。
- `gallery-home.js`：摄影页相册展示、访客照片展示和私密相册解锁。
- `photography.css`：摄影集样式。
- `../visitor-name-guard.sql`：访客署名保护的 Supabase 更新脚本（与留言、评论共用，可重复执行）。

## 启用步骤

### 1. 运行 SQL

打开 [Supabase SQL Editor](https://supabase.com/dashboard/project/mxkhcswrdkqmqhrcwjxl/sql/new)，把 `setup.sql` 的全部内容粘贴进去，点击 **Run**。

这一步会创建或更新：

- `photography_photos`：署名、日期、标题、说明、所属相册、存储位置、审核状态
- `photography_albums`：相册标题、说明、公开/私密状态、加密保存的相册密码
- `photo_album_access`：访客输入相册密码后获得的两小时临时访问记录
- 公开存储桶 `photography-public`（保存已通过的访客投稿，以及少量旧版站长照片）
- 私有待审核桶 `photography-pending`（`visitors/`）
- 私有相册桶 `photography-albums`（`<album_id>/`，站长所有新上传的相册照片）
- 相册创建、修改、删除、密码验证、解锁和照片访问的数据库函数及 RLS 权限

SQL 不会删除已有照片，可以重复执行。升级时会把站长原来的照片归入默认公开相册「我的镜头」；站长第一次打开新版后台时，旧版公开存储的站长照片会自动迁移到私有相册桶，迁移完成后这个相册才可以设为私密。

### 2. 创建站长登录账号

这个账号是 **Supabase Authentication 里的项目用户**，不是登录 Supabase 网站的那个账号。

1. 在项目左侧打开 **Authentication → Users**。
2. 点击 **Add user**（或“Create a new user”）。
3. 邮箱填 `yangxinyu20070912@qq.com`，设置一个密码，并确认邮箱。
4. 之后可以在 `owner.html` 站长首页的「登录站长账号」里登录，也可以在 `photography/contribute.html?view=albums` 的登录框里登录。

也可以由站长在 Users 里发送邀请邮件。点击邀请链接后会先回到上传页并自动登录，页面会自动转到站长首页 `owner.html`，在「设置登录密码」里设置一次密码后，就可以一直用邮箱和密码登录。设置或修改登录密码只在 `owner.html` 的站长首页账号区进行。邀请链接使用的站点地址已在 Supabase 的 **Authentication → URL Configuration** 中配置为线上上传页，页面会自动把邀请 / 密码恢复链接转到站长首页。

如果要把站长邮箱改成别的地址，需要同时改两个地方：

- `photography/config.js` 里的 `ownerEmail`
- `photography/setup.sql` 里的 `photo_owner_email()` 函数

改完后重新运行 SQL，并使用新邮箱创建 Authentication 用户。

### 3. 开启 Anonymous Sign-Ins

私密相册的密码验证需要 Supabase Auth 给访客一个匿名会话。普通浏览和访客投稿不需要它，只有有人输入相册密码时才会用到。

1. 打开 Supabase Dashboard 的 **Authentication**。
2. 进入 **Sign In / Providers**（旧版界面里叫 **Providers**）。
3. 找到 **Anonymous Sign-Ins / 匿名登录**，打开开关并保存。
4. 如果项目设置了 CAPTCHA，请确认匿名登录没有被误拦截。

不要向任何人索要 Supabase 的 `service_role`、`sb_secret_` 或数据库密码；浏览器只使用 publishable key。

### 4. 测试一次

1. 打开 `owner.html`，进入“相册管理”（或直接打开 `photography/contribute.html?view=albums`）并登录站长工作台。
2. 在“相册管理”里新建一个公开相册，进入“上传我的照片”选择它并上传一张照片；刷新摄影页，应该能在对应相册里看到。
3. 新建一个私密相册并设置密码，再上传一张照片。摄影页应该只显示锁定卡片；输入错误密码不显示照片，输入正确密码后才显示。
4. 用无痕窗口作为访客在 `photography/contribute.html` 投递一张照片，再回到站长工作台的“投稿审核”，点击“通过并发布”。
5. 刷新摄影页，应该能在“访客的一帧”看到它。
6. 在站长工作台「已发布访客照片」里点击删除，确认后刷新摄影页，这张照片应从「访客的一帧」消失。

## 文件和隐私

- 访客照片先写入私有桶 `photography-pending`，未通过前不会出现在公开摄影集里，也不能被匿名读出。
- 通过审核时，站长浏览器会把照片复制到公开桶 `photography-public/visitors/`，再删除待审核副本。
- 站长可以在后台删除已发布的访客照片：会删除照片记录，并移除 `photography-public/visitors/` 里的对应文件；删除后摄影页不再展示。
- 站长相册照片写入私有桶 `photography-albums/<album_id>/`。公开相册的照片通过 RLS 允许访客读取并生成短期签名地址；私密相册的照片只有输入密码、获得两小时临时访问记录后才能读取。
- 站长原来保存在 `photography-public/owner/` 的照片会在首次打开新版相册管理时自动迁移到 `photography-albums/`，并从公开桶移除。
- 私密相册的密码只保存 bcrypt 哈希（`photography_albums.password_hash`），不会通过 API 返回，也不会保存在照片元数据里。修改密码或改为公开会让已有的临时访问记录失效。
- 照片可能带有拍摄设备写入的 EXIF 定位等信息；上传页要求投稿人确认自己拥有分享权，并提示不要上传不想公开的隐私信息。

## 依赖

`assets/vendor/supabase.min.js` 是 `@supabase/supabase-js` 2.121.0 的 UMD 构建，许可证见 `assets/vendor/supabase.LICENSE.txt`。
