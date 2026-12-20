# Polaris-VI 分支验证

[Polaris 工作流](../../.github/workflows/polaris.yml)在向 `polaris` 分支推送、提交拉取请求或手动触发时运行。它在 Ubuntu 24.04 上用 Node.js 24、PHP 8.4 和 Playwright 1.62.1 的 Chromium 检查语法、时间计算、两份离线演示和下列模拟邮件流程。脚本会先校验 Roundcube 1.7.7 Complete 归档的 SHA-256，再补齐运行依赖。

工作流仅申请仓库内容读取权限，检出后不保留 Git 凭据。测试使用临时目录和模拟数据，无需设置仓库密钥，不上传截图、数据库或站点副本。

本分支日常推送只运行 Polaris 测试。向本仓库提交拉取请求时，无论来源是同仓分支还是外部派生仓库，都会额外运行上游的 [CI](../../.github/workflows/ci.yml)、[Unit](../../.github/workflows/tests.yml)、[E2E](../../.github/workflows/browser_tests.yml) 和 [Message Rendering](../../.github/workflows/message_rendering.yml)。也可以从 Actions 页面分别手动运行。这四组测试在本仓库中不会将失败日志或截图上传为构建产物。

## 本地环境

城市联系人测试向临时 SQLite 站点写入合成名片，覆盖城市字段、分页、跨用户隔离、无 Google 配置和收件人去重。离线演示另外验证六城顺序、星轨暂停、参会筛选、跨城勾选及手机写信。浏览器中的移动布局测试使用模拟视口。

所有命令从仓库根目录执行。按[仓库说明](../../README.md)补齐运行依赖。构建和时间测试使用 Node.js 24。浏览器验证需要 Playwright 1.62.1 和对应浏览器。模拟站点还需要可用的 PHP CLI、PDO SQLite、Sodium、OpenSSL、mbstring、intl、curl 等 Roundcube 依赖。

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
node tests/Polaris/accounts.cjs 1.7.7 elastic
node tests/Polaris/accounts.cjs 1.7.7 ui
node tests/Polaris/roundcube.cjs 1.7.7 all
```

设置 `POLARIS_PHP` 为启用了所需扩展的 PHP 可执行文件路径。Windows 免安装 PHP 也可以解压到测试目录的 `php/` 下，测试脚本会自动加载其 `ext/` 中的扩展。浏览器默认为 `chrome`，也可选择 `chromium`、`msedge`、`firefox` 或 `webkit`。`demo.cjs` 从命令行参数读取浏览器名称，其他脚本读取 `POLARIS_BROWSER`。

账户集成测试使用本机回环地址、模拟 IMAP 和测试专用 Guzzle 处理器。浏览器在本机拦截授权起始请求，检查真实生成的授权地址，再用示例授权码返回本地站点。不会登录真实 Google 账号或对外投递邮件。

| 检查项 | 主要内容 |
| --- | --- |
| `demo.cjs`、`accounts-demo.cjs` | 拦截外部 HTTP 请求，验证两份离线 HTML 的许可与来源对话框、邮箱交互及窄屏显示 |
| `api` | 组织收件箱、分页、CSRF、PKCE、拒绝授权、重复回调、账户校验、归属隔离、密文互换、跨账户邮件 ID、HTML 转文本、附件、MIME、发送去重、刷新及解绑 |
| `upgrade` | 从无 Polaris 表的 SQLite 数据库升级两次，检查现有用户偏好保留，再运行 API 测试 |
| `prefix` | 验证新建带表名前缀的 SQLite 数据库，确认没有生成第二套无前缀表 |
| `disabled` | Google 未配置时组织邮箱和收件箱接口仍可用 |
| `secure` | 用本机测试路由模拟上游 `use_secure_urls` 前缀重写，检查固定地址回调 |
| `elastic` | 使用上游 Elastic 主题绑定两个示例邮箱，打开邮件并进入回复界面 |
| `ui` | 绑定两个示例邮箱、切换及隔离草稿、带附件回复、打开组织邮箱新标签页、下载、归档和恢复、跨标签页解绑、重新登录、夜间模式及窄屏显示 |
| `roundcube.cjs` | 组织登录、筛选、对时、日历、信笺、纯文本、TinyMCE、星图选信、阅读框内速读、原生附件上传和移动布局 |
| `instruments.cjs` | 离线验证星图翻页与过期列表、Unicode 分段和自动推进、三种 PNG 的文件头和尺寸、切换账户时的附件隔离 |

测试范围限于本地浏览器、模拟邮件服务和 SQLite。WebKit 测试使用 Windows 版引擎，窄屏和触控采用模拟设备。真实 OAuth 客户端、外部投递、生产代理、MySQL 和 PostgreSQL 仍需部署方验证。

## 构建可部署包

在保留 `1.7.7` 标签和完整提交历史的仓库中，准备官方 Complete 压缩包。提交希望发布的改动后使用全新输出目录运行以下命令。

```sh
node tools/polaris-build.cjs package ../roundcubemail-1.7.7-complete.tar.gz dist/release
```

构建脚本校验官方归档和基线提交，从 Git 读取允许进入成品的文件。`prepare` 和 `package` 都会校验 Markdown 编辑器的 SHA-256。缺少新版文件时，它们会在临时目录中运行 `npm ci --ignore-scripts` 和 Rollup，需要访问 npm 或先填充缓存。首次升级只自动替换与官方 1.7.7 完整包一致的旧版脚本。若更改了插件依赖或代码，先复核新构建结果再更新构建脚本内的摘要。用 `npm audit --prefix plugins/markdown_editor` 单独检查插件依赖。

输出包括可运行目录、带运行依赖的 tar.gz 和源码 ZIP。源码包含测试与离线演示源码，安装包排除了这些内容。可把 `POLARIS_TEST_RELEASE` 指向新解压的运行目录，再执行上述账户测试。
