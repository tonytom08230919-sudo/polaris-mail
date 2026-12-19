# 北极星 · Polaris-VI 个人邮件系统

2.1 版是 Roundcube Webmail 的 Elastic 子主题。桌面版和移动版共用同一套模板。所有主题图片、地图数据与脚本都随包提供，图标字体沿用站内 Elastic 资源。

北极星分支内置邮箱账户功能。组织邮箱仍使用 Roundcube 的原生收发流程。Gmail 页共用通信台、阅读模式和写信工具。账户接入、草稿范围和部署步骤请查看[分支安装说明](../../docs/POLARIS.md)。

## 使用

**安排一次跨时区会议**

1. 打开收件箱。宽屏未选择邮件时右侧会显示「全球通信台」。点搜索框下方的「通信台」可以收起它，恢复星轨信封插图。读信时或在手机上，点同一按钮可打开独立面板。
2. 点城市名选择三个对时地点，或点地图上靠近城市的位置再选择要替换的一栏。选中已有城市会交换位置。浅色区域表示白昼，红色太阳标示估算的太阳直射点。红线只连接对时地点，不代表真实通信线路。
3. 拖动 UTC 刻度预览一天内的变化，或点「对时」，先选一个城市，再输入当地日期和时间。遇到夏令时跳过或重复的时刻，界面会提示重新选择或列出两个时差。点「回到现在」恢复实时显示。
4. 「建议时段」从当前时间和已选时间中较晚的一个开始，按 15 分钟步长查看未来七天。优先选择三地周一至周五 09:00–18:00 内最早的共同半小时。若没有交集，优先减少周末占用，再尽量缩短各地偏离工作时间的最大时长。它不读取个人日历，不考虑法定假期或值班安排。
5. 点「复制时间」，可得到含 UTC 与三地日期的文本。「日程」会固定当前分钟，填入名称和时长后可复制整段信息或下载 `.ics`。日历文件只包含单次事件，没有出席人、提醒或自动邀请。剪贴板不可用时，页面会提供已选中的文字。

**撰写与复核**

- 在写信页点「全球对时」，可把时间或日程插入正文。纯文本和 Roundcube 自带的 TinyMCE 都支持插入。插入点位于光标或选区末尾，保留原文。纯文本在下一次编辑前可「撤销插入」，富文本使用编辑器的撤销功能。
- 「任务信笺」备有工作通知、会议邀请、值班交接、确认回执。可直接编辑，也可用「下一处待填」依次选中 `〔占位符〕`。选好时间占位符后点「对时」，即可填入三地时间。信笺在当前弹窗内暂存，关闭弹窗前请将所需内容插入正文。
- 「发前检查」由本人点击后执行，查看收件人、主题、正文、未填占位符和可能漏加的附件。它不会验证地址能否投递，引用、签名、图片或特殊编辑器可能影响结果。检查不触发发送，也不改变原有发送确认流程。

**查找与阅读**

- 搜索框下的「全部、未读、已标记、有附件」沿用当前版本的 Roundcube 搜索条件。可叠加关键词。「全部」只清除类型限制，清空搜索框可移除关键词。
- 打开信件后点「阅读模式」，用 A− 和 A+ 缩放正文，点百分比恢复 100%。长信顶部会显示阅读进度。点「退出」或按 Esc 返回。HTML 来信保留原有内容结构。
- 登录页右下角的时间可在 UTC 与设备本地时间间切换。浏览器支持时，输入密码会显示大写锁定提示，切到后台时会重新遮住密码。

**数据范围**

通信台在浏览器中使用系统时间和时区库，不请求定位或外部地图。默认地点为上海、伦敦和纽约。主题仅把三个城市代号、通信台收起状态和阅读缩放比例存入本站的浏览器本地存储。共用同一浏览器配置的成员会共用这三项偏好。禁用本地存储仍可操作，刷新后偏好会重置。主题不会把草稿、日程名称、收件人或密码写入这些偏好。Roundcube 原有的登录、搜索、草稿自动保存和邮件处理照常运行。

## 安装

1. 保留 Roundcube 自带的 `skins/elastic/`。以 Roundcube 安装目录中的 `skins/` 为解压目标，解压 `polaris-roundcube.zip`。解压后的文件应为 `skins/polaris/meta.json`，与 `skins/elastic/meta.json` 同级。1.7 的站点入口通常位于 `public_html/`，主题目录在它的上一级。
2. 如果服务器配置了非空的 `$config['skins_allowed']`，在原有列表中追加 `'polaris'`。保持空列表的站点无需更改这一项。
3. 若只想让个人账号试用，登录后进入「设置 → 选项 → 用户界面 → 界面皮肤」，选择「北极星 · Polaris-VI」并保存。若要同时启用组织登录页，在 `config/config.inc.php` 已有的 PHP 代码中设置默认皮肤。

```php
$config['skin'] = 'polaris';
```

如果已有用户自行选过其他皮肤，他们可以在「用户界面」中切换。主题无需编译，也无需改动 IMAP、SMTP 或认证插件。

从 1.0 升级时，先备份站点上的 `skins/polaris/` 及本地定制，再将新版同名目录完整替换到位。若仍显示旧插图，刷新浏览器及站点静态资源缓存。站点若指定了自己的 `blankpage_url`，主题会保留其内容，仍可通过「通信台」按钮打开面板。

## 站点名称与语言

如页面标题仍使用原站点名称，可按需调整以下配置。省略这些设置就保留站点现有值。

```php
$config['product_name'] = '北极星个人邮件系统';
$config['language'] = 'zh_CN';
```

登录页的中文标题、成员提示和 UTC 时钟属于品牌设计。底栏按站点的 `display_product_info` 配置显示产品信息，预览图采用 `0`。登录表单、服务器列表、报错与账户验证由 Roundcube 提供。成员提示是界面文字，实际访问权限由邮件服务器和认证系统决定。

## 检查与回退

- 在新的浏览器会话里打开站点，检查徽标、海报和登录按钮。进入邮箱后检查收信、读信和撰写界面。在登录页右上角或邮箱菜单内可切换日间和夜间模式。
- 页面缺少样式时，先核对目录层级与读权限，再检查 `skins/elastic/` 的原版 CSS、JS 与本主题的 `styles/polaris.css` 能否加载。使用 Roundcube 1.7 默认静态资源路由时，也需确保 Web 服务器可正确处理 `static.php/skins/…`。
- 回退时将默认皮肤设回 `elastic`，个人偏好中选过本主题的用户也可单独切回。保留原皮肤目录，直到相关用户完成切换。

## 自定义

| 文件 | 作用 |
| --- | --- |
| `templates/login.html`、`styles/access.css` | 登录页组织抬头、成员提示、表单排版和响应式海报 |
| `images/deep-space.webp` | 登录页方形深空通信海报 |
| `images/polaris.svg` | 站点徽标与页签图标，路径由 `meta.json` 中的 `skin_logo` 指定，会优先于站点的通用徽标 |
| `images/horizon.svg`、`watermark.html` | 文件夹栏山脊与空白阅读区插图 |
| `styles/polaris.css` | 日夜配色、邮件列表、正文间距、写信、联系人与设置 |
| `access.js`、`interface.js` | UTC 时钟、密码显隐、界面文字。简体中文下补充常用控件译名，其他语言保留系统翻译 |
| `time.js`、`atlas.js`、`map.js`、`desk.js` | 城市表、时区与日程计算、陆地轮廓、昼夜图及通信台 |
| `controls.js`、`mail.js`、`reading.js`、`writer.js` | 共用控件、原生邮箱接口、阅读模式与信笺内容 |
| `styles/desk.css`、`styles/mail.css`、`styles/writer.css` | 通信台、快捷筛选、阅读与写信工具的日夜样式 |

主题沿用 Elastic 的邮件处理、移动导航和插件接口。修改模板前可参阅 [Roundcube 子主题说明](https://github.com/roundcube/roundcubemail/wiki/Skins#extending-skins-elastic)。

## 设计与署名

- 通信台陆地轮廓由 [Natural Earth 1:110m Land](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/) 简化而成，采用[公有领域数据](https://www.naturalearthdata.com/about/terms-of-use/)，仅绘制陆地。昼夜分界借鉴 [NOAA 太阳位置近似公式](https://gml.noaa.gov/grad/solcalc/solareqns.PDF)，用于对时示意。日历文件采用 [iCalendar RFC 5545](https://www.rfc-editor.org/rfc/rfc5545) 的 UTC 事件格式。

- 组织名称与视觉意象参考 [Bryant-Xue / Polaris-VI](https://github.com/Bryant-Xue/Polaris-VI)。本分支的星轨信封标识为重绘图形，组织标识的权利归相应权利人。
- 视觉参考 [Bryant-Xue / CCCP Komari Theme](https://github.com/Bryant-Xue/cccp-komari-theme) 的工程纸色、斜切图形及昼夜配色。登录海报为本项目使用 OpenAI 内置图像生成工具制作，侧栏与阅读区图形为独立 SVG 绘制。
- 主题模板基于 [Roundcube Webmail Skin “Elastic”](https://github.com/roundcube/roundcubemail/tree/1.7.7/skins/elastic)，原作者 Aleksander Machniak 和 Roundcube Webmail Team。改动包括登录页布局、样式、界面文字和插图。主题适用 [Creative Commons Attribution-ShareAlike 3.0](https://creativecommons.org/licenses/by-sa/3.0/)，上文单独列出的组织标识除外。Elastic 自带 Bootstrap、Font Awesome、Roboto 等依赖仍按原许可使用。
