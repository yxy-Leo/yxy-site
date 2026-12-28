# ｜留下世界一帧｜摄影集

摄影集挂在首页 `#photography`，访客和站长都从 `photography/contribute.html` 进入上传。

## 结构

- `../index.html#photography`：公开摄影集，只显示已通过的照片。
- `contribute.html`：访客投稿、站长登录、站长上传与审核。
- `config.js`：Supabase 项目地址、publishable key、站长邮箱。
- `setup.sql`：建表、存储桶和 RLS 权限的一次性 SQL。

## 启用步骤（只需要做一次）

### 1. 运行 SQL

打开 [Supabase SQL Editor](https://supabase.com/dashboard/project/mxkhcswrdkqmqhrcwjxl/sql/new)，把 `setup.sql` 的全部内容粘贴进去，点击 **Run**。

这一步会创建：

- 数据表 `photography_photos`（署名、拍摄日期、标题、说明、存储位置、审核状态）
- 公开存储桶 `photography-public`（`owner/` 和已通过的 `visitors/`）
- 私有待审核桶 `photography-pending`（`visitors/`）
- 对应的 Row Level Security 权限

SQL 不会删除已有数据，可以重复执行。

### 2. 创建站长登录账号

这个账号是 **Supabase Authentication 里的项目用户**，不是登录 Supabase 网站的那个账号。

1. 在项目左侧打开 **Authentication → Users**。
2. 点击 **Add user**（或“Create a new user”）。
3. 邮箱填 `yangxinyu20070912@qq.com`，设置一个密码，并确认邮箱。
4. 之后在 `photography/contribute.html` 的“站长后台”用这个邮箱和密码登录。

也可以由站长在 Users 里发送邀请邮件。点击邀请链接后会回到上传页并自动登录，站长后台会展开“设置登录密码”面板；设置一次密码后，就可以一直用邮箱和密码登录。邀请链接使用的站点地址已在 Supabase 的 **Authentication → URL Configuration** 中配置为线上上传页。

如果要把站长邮箱改成别的地址，需要同时改两个地方：

- `photography/config.js` 里的 `ownerEmail`
- `photography/setup.sql` 里的 `photo_owner_email()` 函数

改完后重新运行 SQL，并使用新邮箱创建 Authentication 用户。

访客不需要注册或登录，直接在上传页填写署名、日期和照片即可。建议在 Authentication 设置里关闭公开注册，只保留站长账号。

### 3. 测试一次

1. 打开 `photography/contribute.html`，登录站长后台。
2. 上传一张照片，确认它出现在首页“我的镜头”。
3. 用无痕窗口打开上传页，作为访客投递一张照片。
4. 回到站长后台，在“待审核投稿”里点击“通过并发布”。
5. 刷新首页，应该能在“访客的一帧”看到它。

## 文件和隐私

- 访客照片先写入私有桶 `photography-pending`，未通过前不会出现在公开摄影集里，也不能被匿名读出。
- 通过审核时，站长浏览器会把照片复制到公开桶 `photography-public/visitors/`，再删除待审核副本。
- 站长照片直接写到 `photography-public/owner/`，不会混进访客目录。
- 照片可能带有拍摄设备写入的 EXIF 定位等信息；上传页要求投稿人确认自己拥有分享权，并提示不要上传不想公开的隐私信息。

## 依赖

`assets/vendor/supabase.min.js` 是 `@supabase/supabase-js` 2.121.0 的 UMD 构建，许可证见 `assets/vendor/supabase.LICENSE.txt`。
