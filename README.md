<img src="skins/polaris/images/polaris.svg" width="104" alt="北极星星轨信封">

# 北极星 · Polaris-VI Mail

[Polaris-VI Mail](https://github.com/tonytom08230919-sudo/polaris-mail) 是基于 [Roundcube Webmail 1.7.7](https://github.com/roundcube/roundcubemail/tree/1.7.7) 的组织邮件客户端。成员用已有的组织邮箱登录，可选接入多个个人 Gmail，在同一界面切换收件箱和发件身份。

[安装与升级](docs/POLARIS.md) · [接入 Gmail](docs/POLARIS.md#接入-gmail) · [主题指南](skins/polaris/README.md) · [安全反馈](docs/SECURITY.md) · [许可与署名](THIRD_PARTY_NOTICES.md)

![北极星夜间收件箱与六城通信台，使用虚构邮件](docs/images/polaris-desk.png)

## 全球通信台

默认显示郑州 CGO、上海 SHA、武汉 WUH、纽约 NYC、达卡 DAC 和洛杉矶 LAX。点地图标签或时钟切换城市，点城市名可以更换地点。星轨可以暂停，也会跟随系统的「减少动态效果」设置。

- **从城市写信**　点击「联系人」，在个人通讯录里跨城勾选收件人，再点「写信」。已有草稿中可从「全球对时」追加地址。操作不会自动发送邮件。[如何填写联系人城市](docs/POLARIS.md#按城市选择联系人)
- **跨时区开会**　点「参会」选城市，在「日程」选时长，再点「建议时段」。可以复制各地时间、插入正文或下载日历文件。绿色圆点表示当地处于预设工作时段，实际是否方便请向对方确认。

## 先试用

在源码根目录用 Node.js 24 运行下面的命令。离线体验使用虚构邮件，无需 PHP、邮箱密码或 Google 授权，也不会投递邮件。

```sh
node tools/pack-demo.cjs
```

在浏览器中打开生成的 HTML 文件。

| 文件 | 可以试什么 |
| --- | --- |
| `北极星-交互体验.html` | 体验六城通信台和示例联系人，在「星图」定位来信，用「逐段速读」浏览长信，写信时生成纪念邮戳 |
| `多邮箱-交互体验.html` | 模拟接入 Gmail、切换账号、继续各自的草稿，在发送前核对发件人 |

## 部署

已有 **Polaris-VI 完整安装包** 时，直接按[安装文档](docs/POLARIS.md#全新安装)配置。服务器需提供 PHP 8.1 或更高版本、支持的数据库及现有 IMAP 和 SMTP 服务。Web 根目录指向 `public_html/`。

从 Git 或源码 ZIP 开始时，将 [Roundcube 1.7.7 Complete](https://github.com/roundcube/roundcubemail/releases/download/1.7.7/roundcubemail-1.7.7-complete.tar.gz) 下载到仓库上一级。准备好 Node.js 24、npm 和 tar，在源码根目录执行下列命令。脚本校验完整包的 SHA-256，首次构建会通过 npm 按锁文件安装依赖，重新构建并校验 Markdown 编辑器。

```sh
node tools/polaris-build.cjs prepare ../roundcubemail-1.7.7-complete.tar.gz
```

组织邮箱保留原有的联系人、草稿和收发流程。管理员可按需配置 [Google OAuth](docs/POLARIS.md#管理员配置)。正在撰写的 Gmail 草稿与所选附件只保留在当前标签页中，刷新或离开前请另行保存。各邮箱单独展示，跨账号统一收件箱尚未启用。

> **账号交接提醒**　如果要把组织邮箱交给另一位成员，建议原使用者先在「邮箱账户」解除个人 Gmail 绑定，核对授权撤销状态后再退出登录。仅更改组织邮箱密码可能保留旧授权。[交接与授权核对](docs/POLARIS.md#账号交接)

## 开发与反馈

- `plugins/polaris_accounts/` 实现账户接入和[单邮箱分页接口](docs/POLARIS.md#收件箱接口)，`skins/polaris/` 提供桌面与移动界面。源码中的 `tests/Polaris/README.md` 说明如何测试与打包。
- 普通问题和功能建议请提交到[北极星分支 Issues](https://github.com/tonytom08230919-sudo/polaris-mail/issues)，使用示例数据并隐去身份信息。潜在漏洞请按[安全反馈指南](docs/SECURITY.md)私下报告。邮箱找回、账号停用和站点配置请联系所属组织的管理员。

### 仓库管理员

用 [GitHub CLI](https://cli.github.com/manual/gh_api) 登录管理员账号后，在源码根目录运行 `node tools/polaris-protect.cjs --check`。省略参数也只读。脚本仅管理本仓库的 `polaris` 默认分支及相关安全设置，不改变仓库可见性，Dependabot 告警仅核验。

确认后可运行 `node tools/polaris-protect.cjs --apply`。仅在没有保护时添加[分支保护](https://docs.github.com/en/rest/branches/branch-protection)，禁止强推和删除，管理员同样受限，仍可直接推送。公开仓库还会启用[私密漏洞报告](https://docs.github.com/en/rest/repos/repos#enable-private-vulnerability-reporting-for-a-repository)，并要求[所有外部贡献者的 Fork PR 工作流经审批后运行](https://docs.github.com/en/rest/actions/permissions#set-fork-pr-contributor-approval-permissions-for-a-repository)。脚本写入后会重新核验。退出码 `0` 表示通过，`2` 表示仍有缺项或需人工核对，`1` 表示请求或权限检查失败。

## 项目沿革与许可

本分支以 Roundcube `1.7.7`（`3b774bc6272db5eeb680a802d83eb75d86a6fbb6`）为基线。2026-12-19 引入北极星主题、Gmail 接入、多邮箱切换和配套数据库改动，2026-12-20 在 `1.7.7-pv.3` 更新分支标识、测试和安全说明。`1.7.7-pv.4` 加入六城通信台、城市联系人和界面动效。

Roundcube 采用 [GPL 第 3 版或更高版本](docs/LICENSE.md)，对皮肤和插件设有例外。主题、插件和素材的适用许可见[许可与署名](THIRD_PARTY_NOTICES.md)。以下保留上游的许可声明。

### Roundcube Webmail

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License (**with exceptions
for skins & plugins**) as published by the Free Software Foundation,
either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program. If not, see [www.gnu.org/licenses/][gpl].

This file forms part of the Roundcube Webmail Software for which the
following exception is added: Plugins and Skins which merely make
function calls to the Roundcube Webmail Software, and for that purpose
include it by reference shall not be considered modifications of
the software.

If you wish to use this file in another project or create a modified
version that will not be part of the Roundcube Webmail Software, you
may remove the exception above and use this source code under the
original version of the license.

For more details about licensing and the exceptions for skins and plugins
see [roundcube.net/license][license]

[gpl]: https://www.gnu.org/licenses/
[license]: https://roundcube.net/license
