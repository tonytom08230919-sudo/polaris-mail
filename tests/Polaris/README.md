# Polaris-VI 分支验证

所有命令从仓库根目录执行。首先按[仓库说明](../../README.md)补齐运行依赖。构建和时间测试使用 Node.js 24。浏览器验证使用 Playwright 1.62.1 以及 Chrome、Edge、Firefox 或 Playwright WebKit。需要可用的 PHP CLI、PDO SQLite、Sodium、OpenSSL、mbstring、intl、curl 等 Roundcube 依赖。

测试程序会把源码或 `POLARIS_TEST_RELEASE` 指定的已解压安装包复制到临时目录，并仅在临时副本中写入测试配置。请使用没有站点配置、第三方定制或生产数据的干净开发副本。测试数据置于 `temp/polaris-tests/`，可用 `POLARIS_TEST_ROOT` 改为外部绝对路径。临时副本含模拟授权记录，测试后可删除。

## 运行

```sh
node tools/pack-demo.cjs
node --test tests/Polaris/time.test.cjs
node tests/Polaris/demo.cjs chrome
node tests/Polaris/accounts-demo.cjs
node tests/Polaris/instruments.cjs
node tests/Polaris/accounts.cjs 1.7.7 api
node tests/Polaris/accounts.cjs 1.7.7 upgrade
node tests/Polaris/accounts.cjs 1.7.7 prefix
node tests/Polaris/accounts.cjs 1.7.7 disabled
node tests/Polaris/accounts.cjs 1.7.7 secure
node tests/Polaris/accounts.cjs 1.7.7 ui
node tests/Polaris/roundcube.cjs 1.7.7 all
```

设置 `POLARIS_PHP` 为启用了所需扩展的 PHP 可执行文件路径。Windows 免安装 PHP 也可以解压到测试目录的 `php/` 下，测试脚本会自动加载其 `ext/` 中的扩展。`POLARIS_BROWSER` 支持 `chrome`、`msedge`、`firefox` 和 `webkit`。`accounts-demo.cjs` 仅测试本地 HTML。其他账户测试使用本机回环地址、模拟 IMAP 和测试专用 Guzzle 处理器。浏览器在本机拦截授权起始请求，检查真实生成的授权地址，再用示例授权码返回本地站点。不会登录真实 Google 账号或对外投递邮件。

| 检查项 | 主要内容 |
| --- | --- |
| `api` | 组织收件箱、分页、CSRF、PKCE、拒绝授权、重复回调、账户校验、归属隔离、密文互换、跨账户邮件 ID、HTML 转文本、附件、MIME、发送去重、刷新及解绑 |
| `upgrade` | 从无 Polaris 表的 SQLite 数据库升级两次，检查现有用户偏好保留，再运行 API 测试 |
| `prefix` | 验证新建带表名前缀的 SQLite 数据库，确认没有生成第二套无前缀表 |
| `disabled` | Google 未配置时组织邮箱和收件箱接口仍可用 |
| `secure` | 用本机测试路由模拟上游 `use_secure_urls` 前缀重写，检查固定地址回调 |
| `ui` | 绑定两个示例邮箱、切换及隔离草稿、带附件回复、打开组织邮箱新标签页、下载、归档和恢复、跨标签页解绑、重新登录、夜间模式及窄屏显示 |
| `roundcube.cjs` | 组织登录、筛选、对时、日历、信笺、纯文本、TinyMCE、星图选信、阅读框内速读、原生附件上传和移动布局 |
| `instruments.cjs` | 离线验证星图翻页与过期列表、Unicode 分段和自动推进、三种 PNG 的文件头和尺寸、切换账户时的附件隔离 |

测试范围限于本地浏览器、模拟邮件服务和 SQLite。WebKit 测试使用 Windows 版引擎，窄屏和触控采用模拟设备。真实 OAuth 客户端、外部投递、生产代理、MySQL 和 PostgreSQL 仍需部署方验证。

## 构建可部署包

在保留 `1.7.7` 标签和完整提交历史的仓库中，准备官方 Complete 压缩包。提交希望发布的改动后使用全新输出目录运行以下命令。

```sh
node tools/polaris-build.cjs package ../roundcubemail-1.7.7-complete.tar.gz dist/release
```

构建脚本校验官方归档和基线提交，从 Git 读取允许进入成品的文件。输出包括可运行目录、带运行依赖的 tar.gz 和源码 ZIP。源码包含测试与离线演示源码，安装包排除了这些内容。可把 `POLARIS_TEST_RELEASE` 指向新解压的运行目录，再执行上述账户测试。
