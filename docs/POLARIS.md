# 北极星 · Polaris-VI Mail 安装与使用

本分支基于 [Roundcube 1.7.7](https://github.com/roundcube/roundcubemail/tree/1.7.7)。组织邮箱仍由站点自己的 IMAP 和 SMTP 服务提供。成员先登录组织邮箱，再按需绑定个人 Gmail。站点不提供新邮箱注册或邮件服务器。

## 全新安装

1. 使用 **Complete 完整安装包**，解压到新目录。从 Git 或源码 ZIP 开始时，先按[仓库说明](../README.md)准备依赖。服务器需要 PHP 8.1 以上、[Roundcube 所需扩展](INSTALL.md#requirements)以及一种 PDO 数据库驱动。Gmail 绑定另需 PHP Sodium 和可验证 Google HTTPS 证书的 CA 证书库。
2. 站点根目录指向 `public_html/`。仅让 PHP 服务账户写入 `logs/`、`temp/` 以及所用的 SQLite 文件和父目录。数据库、配置、日志与密钥放在公开目录外。生产环境使用 HTTPS，代理正确传递协议、域名、站点子路径和 Cookie。完成安装后保持 `enable_installer` 关闭。
3. 把 `config/config.inc.php.sample` 复制为 `config/config.inc.php`，填写真实的 `db_dsnw`、`imap_host`、`smtp_host` 和 `des_key`。按组织服务商指定的加密方式和端口连接，核对证书，不关闭证书校验。样例已启用 `polaris` 皮肤和 `polaris_accounts`。已有配置不要用样例覆盖。
4. 默认会话加密方法需要独立的 24 字符随机密钥。全新安装可在服务器本地执行 `php -r "echo bin2hex(random_bytes(12)), PHP_EOL;"` 生成，填入 `des_key`。已有站点保留原值。请勿把密钥粘贴到聊天、工单或版本库。
5. 新建空的 MySQL、MariaDB 或 PostgreSQL 数据库后，在应用根目录执行 `php bin/initdb.sh --dir=SQL` **一次**。SQLite 会在第一次连接时自动建表，可直接执行下一步。新库已包含两张 Polaris 表。
6. 执行 `php bin/polaris-db.php --check`。收到 `Polaris account tables OK.` 后，访问首页登录组织邮箱。未配置 Google 时仍能正常收发组织邮件，账户中心会说明 Gmail 尚未启用。

基本站点配置示例如下。请按站点实际情况改写 `config/config.inc.php` 中的对应选项，并保留其余配置。

```php
$config['product_name'] = '北极星 · Polaris-VI 个人邮件系统';
$config['language'] = 'zh_CN';
$config['skin'] = 'polaris';
$config['plugins'] = ['archive', 'zipdownload', 'polaris_accounts'];
$config['imap_host'] = 'ssl://imap.example.org:993';
$config['smtp_host'] = 'tls://smtp.example.org:587';
$config['smtp_user'] = '%u';
$config['smtp_pass'] = '%p';
$config['session_samesite'] = 'Lax';
```

浏览器从 Google 顶层跳转回来时需要原登录会话。使用 `SameSite=Strict` 或对回调路径错误重写时可能无法取回会话。开启 `use_secure_urls` 时保留 Roundcube 的服务器重写规则。插件会为该会话发起的授权回调转入正确的安全路径，Google 端仍登记下面的固定地址。

## 北极星版本间升级

先确认当前版本，备份站点文件及配置，记录自行改动过的模板和静态资源。增量包以 Roundcube 根目录为解压目标，按目录结构合并。若有本地定制，先对照差异再合并。

| 当前版本 | 对应增量包 | 升级后检查 |
| --- | --- | --- |
| `1.7.7-pv.3` | `1.7.7-pv.4-update-from-pv.3.zip` | 检查六城地图和「联系人」，确认 `polaris_accounts` 插件与主题同时更新 |
| `1.7.7-pv.2` | `1.7.7-pv.3-update-from-pv.2.zip` | 核对全彩徽标与页签图标，试写富文本邮件，启用 Markdown 插件时再检查预览 |
| `1.7.7-pv.1` | `1.7.7-pv.2-update-from-pv.1.zip` | 按[主题指南](../skins/polaris/README.md)试用星图、速读和邮戳，再升级到 `pv.3` |

以上更新均无需执行数据库升级或重新绑定 Gmail。跨多个版本时依次安装增量包。更新后清理模板和静态资源缓存，在新的浏览器会话中验证登录和邮箱切换。如需回退，恢复对应版本的备份并刷新缓存。若缺少匹配的增量包，可按下节使用完整包升级。

`pv.3` 同时更新了 Markdown 编辑器的构建依赖，并在[原生富文本编辑器](SECURITY.md#富文本编辑器)中限制外部媒体嵌入。升级时请一并部署 `program/include/rcmail_action.php` 和 `program/js/polaris_editor.js`，并确认服务器可提供新脚本。音视频可作为附件发送。

## 从已有站点升级

- 先备份数据库、站点文件、配置和已有密钥。把完整分支放入新目录。若原版不是 1.7.7，先核对[上游升级说明](UPGRADING.md)，在测试副本完成相应的 Roundcube 核心升级，保留原有插件依赖和 `db_prefix`。
- 迁移站点配置，保留已有插件名单，在配置末尾将 `polaris_accounts` 加入名单，设置 `$config['skin'] = 'polaris';`。原有用户若选过别的主题，可以在个人设置中切换。
- 在新目录运行下面两条命令。第一条仅在缺少两张表时添加，遇到不完整结构会报告错误。已有数据库请勿重新导入核心建库脚本。

```sh
php bin/polaris-db.php --install
php bin/polaris-db.php --check
```

切流量前验证登录和原有邮箱收发。回退时可切回原站点和原配置。停用插件只会隐藏入口，如需撤销访问应先解绑。不要在没有备份时删除绑定表或加密密钥。若还升级了上游核心，按对应版本的数据库回退计划操作。

## 接入 Gmail

### 管理员配置

1. 在 [Google Cloud](https://console.cloud.google.com/) 建立或选择项目，[启用 Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com)，配置 Google Auth Platform 的品牌、受众和数据访问。面向外部用户测试时，把实际测试账号加入测试用户。
2. 创建 **Web 应用** 类型的 OAuth 2.0 客户端。授权重定向 URI 必须和配置完全一致，包括协议、域名、端口、站点路径、尾部斜杠以及查询参数。站点安装在子目录时保留该路径。不要把每次会话变化的安全路径放入 Google 控制台。详见 [Google Web 服务器授权流程](https://developers.google.com/identity/protocols/oauth2/web-server)。
3. 按下表为运行 PHP 的服务配置环境变量。可以使用部署平台的密钥管理功能，确保 PHP-FPM、Apache 或容器工作进程能读到它们。只在管理员终端设置变量不会自动影响已经运行的服务。可选的本地覆盖文件为 `plugins/polaris_accounts/config.inc.php`，模板是同目录的 `config.inc.php.dist`。
4. 重新加载 PHP 服务。用一个测试组织账号和一个 Google 测试用户完成授权，再检查接入、切换和解绑。组织邮箱始终通过原有服务收发，Gmail 通过 Google API 收发。

| 服务端变量 | 值 |
| --- | --- |
| `POLARIS_GOOGLE_CLIENT_ID` | Web 应用的客户端 ID |
| `POLARIS_GOOGLE_CLIENT_SECRET` | 该应用的客户端密钥 |
| `POLARIS_GOOGLE_REDIRECT_URI` | 例如 `https://mail.example.org/?_task=polaris&_action=callback` |
| `POLARIS_MAIL_KEY` | 独立的 32 字节随机值的标准 Base64 编码，同一部署的所有应用实例使用相同值 |

在服务器本地生成一次 `POLARIS_MAIL_KEY`，存入密钥管理系统并单独备份。不要每次启动都重新生成。

```sh
php -r "echo base64_encode(random_bytes(32)), PHP_EOL;"
```

### 上线前核对

- **受众与审核**　插件申请 `openid`、`email` 和 [`gmail.modify`](https://developers.google.com/workspace/gmail/api/auth/scopes)，并请求离线访问以刷新授权。`gmail.modify` 属于受限权限，可以读取、管理和发送邮件。插件通过垃圾箱处理删除操作。发布项目源码不会替部署站点完成 Google 应用验证。
- **授权与数据流**　站点服务器会处理 Gmail 正文、附件和授权令牌。上线前按实际用户范围核对 [Google 的受限权限验证与豁免条件](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)。团队人数少不能单独证明符合内部应用豁免，尤其是接入个人 Gmail 时。未获豁免且经服务器处理受限数据的应用需按要求完成验证和安全评估。
- **配置与日志**　使用 HTTPS，保持凭据和数据库备份在代码库及公开目录之外。检查反向代理、Web 服务器、应用和监控平台的[日志脱敏设置](#日志脱敏)。在测试账号上核对登录、收件、发件人、切换和解绑。离线体验或模拟 API 测试不能替代站点授权验证。

### 成员操作

- 登录组织账号，打开「邮箱账户 → 接入 Gmail → 前往 Google」，在 Google 页面选择账号并授权。重复操作可以绑定另一个 Gmail。重新选择同一 Google 账号会更新原绑定，重新授权时若选错账号会被拒绝。
- 点击当前邮箱地址切换。手机上可使用收件箱顶部的切换按钮。不同标签页可以打开不同 Gmail。选择组织邮箱时会回到原生 Roundcube 收件箱。
- Gmail 支持文件夹、个人标签浏览、当前文件夹内的 Gmail 搜索、筛选、分页、星标、已读、归档和垃圾箱。打开未读邮件时会标为已读。正文优先显示纯文本，HTML 转为文字，远程图片不自动加载。正文特别长时会提示在 Gmail 查看。
- 可写纯文本邮件、回复、抄送、密送和上传附件。发件人固定为已验证的当前 Gmail。最多 50 个收件地址，用逗号分隔。最多 10 个附件、合计 12 MiB，单个下载上限 12 MiB。PHP、反向代理或 Gmail 自身限制可能更低。建议校验 `upload_max_filesize`、`post_max_size`、请求体上限及内存配置。
- 每个 Gmail 在当前标签页暂存一份编辑中的草稿和选中的附件。切换 Gmail 后可点「继续写信」。离开、刷新或重新授权会丢失本页草稿，有草稿时可在新标签页打开组织邮箱。Gmail 云端草稿暂不支持写入。组织邮箱仍使用原来的草稿机制。
- 在「邮箱账户」中可重新授权或解除绑定。解绑先删除当前用户的本地授权。如果已不存在同一 Google 账号的其他本站绑定，再请求 Google 撤销授权。若未能确认撤销，可在 [Google 账号的第三方连接](https://myaccount.google.com/connections) 中手动核查。Gmail 中的邮件不随解绑删除。

### 账号交接

Gmail 绑定跟随 Roundcube 的本地用户记录。如果以后把同一个组织邮箱交给新成员，保留的有效授权可能仍可用。建议在交接前完成以下核对。

1. 原使用者在「邮箱账户」逐一解除个人 Gmail 绑定，确认状态。若提示需手动撤销，请在 [Google 账号的第三方连接](https://myaccount.google.com/connections) 核对。若同一个 Google 账号还用于其他本站绑定，先确认撤销对这些绑定的影响。
2. 原使用者退出各设备上的邮箱，管理员按站点的会话管理流程使旧会话失效，并确认原有个人绑定已清理。原使用者无法登录时，请由管理员协助核对。
3. 新成员登录后先查看「邮箱账户」，再按需接入自己的 Gmail。若仍有旧绑定，先联系管理员处理。

## 按城市选择联系人

在 Roundcube「通讯录」里打开「个人通讯录」并编辑联系人，填好电子邮箱，在家庭或工作地址的「城市」栏中填写城市名。回到通信台，按城市查找并选择收件人。郑州、郑州市、Zhengzhou 和 CGO 都可匹配郑州。匹配忽略英文大小写，读取 vCard `ADR` 中的城市字段。街道、省份、备注和邮箱域名都不参与匹配。同一联系人有多个有效邮箱时，可分别选择。

此功能依赖 `polaris_accounts` 插件和当前登录成员可见的本地 SQL 个人地址簿。无需配置 Google。切到 Gmail 后，仍查同一本个人通讯录。查询不会访问 Google 联系人、LDAP 或其他成员的地址簿。若站点隐藏个人地址簿或禁用联系人列表、搜索等操作，接口返回 `contacts_unavailable`。

客户端向 `rcmail.env.polaris_accounts.api` 发送带当前会话 `_token` 的 POST 请求，指定 `op=contacts` 和通信台城市代码 `city`。返回的 `data.contacts` 只包含匹配的姓名与邮箱。响应禁止缓存。单页默认 15 个邮箱，`limit` 最大为 25。每次最多解析 50 张候选名片，即使本页为空，`nextCursor` 仍可能指向下一批。继续查找时用同一城市和页大小，将它作为 `cursor` 传回。游标与当前用户和会话绑定，值为 `null` 表示查找结束。编辑通讯录后建议从第一页重新查询。

## 收件箱接口

`Polaris\Accounts\InboxSource::inbox(?string $cursor, int $limit): array` 定义单个邮箱的收件箱。`OrganizationInbox` 适配当前登录用户的组织 IMAP 收件箱，`GmailInbox` 适配单个 Gmail。两者都返回 `InboxPage` 的第 1 版格式。当前界面只打开用户选中的邮箱。

同源、已登录的 Roundcube 页面可使用 `rcmail.env.polaris_accounts.api`。以 POST 表单提交，携带当前 `rcmail.env.request_token`。不要把令牌写入链接或日志。`op=accounts` 列出当前用户能访问的账号，`op=inbox` 只读取指定来源。`primary` 代表组织邮箱，其他 ID 是服务端生成的随机绑定标识。组织收件箱无需 Google 配置。

```js
async function inboxPage(account, cursor = '') {
    const response = await fetch(rcmail.env.polaris_accounts.api, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        body: new URLSearchParams({
            _token: rcmail.env.request_token,
            op: 'inbox',
            account,
            cursor,
            limit: '15'
        })
    });
    if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('登录会话已结束');
    }
    const data = await response.json();
    if (!data.ok) throw new Error(data.error);
    return data.data;
}
```

| 字段 | 含义 |
| --- | --- |
| `schema`、`provider`、`accountId` | 协议版本 1、来源 `imap` 或 `gmail`、当前用户下的账号标识 |
| `messages[]` | 当前页的邮件摘要 |
| `messages[].key` | 同一用户下用于去重的来源键，含账号、邮件 ID，IMAP 还含 INBOX 与 UIDVALIDITY |
| `id`、`threadId` | 来源邮件 ID、可为空的会话 ID，所有操作必须同时携带账号 |
| `from`、`to`、`subject`、`snippet` | 显示文本，组织摘要可能没有预览。渲染时使用纯文本 |
| `receivedAt` | Unix 秒。Gmail 取 internalDate，组织邮箱取 IMAP 头摘要的时间戳 |
| `unread`、`starred`、`hasAttachments` | 未读、星标、是否有附件。元数据不明确时附件字段为 `null` |
| `nextCursor` | 下一页的不透明游标。`null` 表示没有下一页。单页默认 15 封，最多 25 封 |

游标与会话、来源、查询、页大小绑定。会话、筛选条件或 IMAP UIDVALIDITY 改变后从第一页重新读取。未来合并时为每个来源分别保存游标和未展示的邮件，按时间归并并按 `key` 去重。邮箱有变化时重新取第一页。当前没有跨账号聚合结果、全局未读数或后台同步任务。正文和回复继续按原始来源分派。

## 日志脱敏

- OAuth 回调的查询字符串可能含 `code` 和 `state`。代理、Web 服务器和监控平台应避免记录完整回调 URL、请求体、`Authorization`、`Cookie`、`Set-Cookie` 及令牌。生产环境关闭敏感调试转储，限制日志和备份的访问范围及保留时间。
- 排查问题时只摘录必要的错误类型、状态码、组件版本和触发步骤。用 `user@example.org` 等虚构数据替代真实地址、域名、账号及邮件标识，去掉正文、附件、密钥和授权信息。截图也要检查地址栏、侧栏和通知区。
- 发生凭据泄露时先通知站点管理员，按泄露的凭据类型撤销授权、使会话失效或安排密钥轮换。不要直接覆盖 `POLARIS_MAIL_KEY`，否则已有绑定可能无法解密。涉及代码缺陷时按[安全反馈指南](SECURITY.md)私下报告。

## 存储与排错

- 账户表以登录组织用户为边界。Gmail 地址、Google 用户标识和访问、刷新令牌由 XChaCha20-Poly1305 加密，密文绑定到用户、账号、Google 客户端和记录版本。数据库另存加密随机数、版本、随机账号 ID 和带密钥的 Google 标识摘要。插件不把访问令牌交给浏览器。站点服务端会处理邮件正文、附件和授权，部署方应按数据范围设置访问控制、备份和日志保留策略。
- 另一张表存储有效期 10 分钟的一次性授权记录，以及有效期 24 小时的发送去重记录。下次请求创建记录时清理过期项。授权使用 PKCE 和一次性 state，回调核验当前用户、会话、Google 的已验证邮箱及 Gmail 资料。
- **未配置 Google** 时先检查 PHP 服务环境、Sodium、32 字节密钥及固定回调地址。**无法解密** 时检查原有加密密钥和 Google 客户端 ID，勿直接覆盖数据库。**授权过期** 时用相同 Google 账号重新授权。
- **重复提交或发送结果不明确** 时先核对相应 Gmail 的「已发送」。服务端不会自动重试超时的发信请求。去重保护针对同一提交键，不保证跨页面新建请求的全局去重。
- 账号列表、消息摘要、邮件正文和附件都按请求获取。插件不在站点数据库中建立邮件全文副本。用户在离线演示中看到的账号和邮件均为示例，与正式安装包隔离。
