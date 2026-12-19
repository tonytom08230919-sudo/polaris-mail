# 北极星 · Polaris-VI Mail

本仓库是 [Roundcube Webmail 1.7.7](https://github.com/roundcube/roundcubemail/tree/1.7.7) 的独立开发分支。登录组织邮箱后，可在「邮箱账户」接入多个 Gmail。点当前邮箱地址切换，组织邮箱继续使用原有 IMAP、SMTP、联系人及草稿功能。

[安装与升级](docs/POLARIS.md) · [Google 授权](docs/POLARIS.md#接入-gmail) · [收件箱接口](docs/POLARIS.md#收件箱接口) · [主题说明](skins/polaris/README.md)

在组织邮箱和 Gmail 中都可以试试新版工具。在列表点「星图」浏览本页来信，在「阅读模式」里逐段读长信，或在写信时点「邮戳」制作带城市、日期和题字的纪念图片。三项功能均在浏览器内处理。

开发测试和打包流程见源码目录中的 `tests/Polaris/README.md`。完整安装包仅提供运行所需内容。

### 从源码准备运行环境

已有完整安装包时，直接按[安装说明](docs/POLARIS.md)配置组织邮件服务。Git 源码不包含第三方运行时依赖。将 [Roundcube 1.7.7 Complete](https://github.com/roundcube/roundcubemail/releases/download/1.7.7/roundcubemail-1.7.7-complete.tar.gz) 放到仓库上一级，在仓库根目录执行以下命令。需要 Node.js 和 tar。

```sh
node tools/polaris-build.cjs prepare ../roundcubemail-1.7.7-complete.tar.gz
node tools/pack-demo.cjs
```

第一条命令校验上游完整包的 SHA-256 并补齐缺少的依赖。第二条生成「多邮箱-交互体验.html」和「北极星-交互体验.html」。在浏览器中打开即可离线试用，示例消息不会投递。

### 分支维护

上游基线为 `3b774bc6272db5eeb680a802d83eb75d86a6fbb6`。账户实现集中在 `plugins/polaris_accounts/`，界面位于 `skins/polaris/`。分支还集成了默认配置、建表脚本、旧库升级命令和 SQLite 前缀处理。统一收件箱已预留单账户分页协议，当前界面按邮箱分别展示。

## Roundcube Webmail
[roundcube.net](https://roundcube.net)

[![Tests Status](https://github.com/roundcube/roundcubemail/actions/workflows/tests.yml/badge.svg?branch=master)](https://github.com/roundcube/roundcubemail/actions/workflows/tests.yml)


INTRODUCTION
------------
Roundcube Webmail is a browser-based multilingual IMAP client with an
application-like user interface. It provides full functionality you expect
from an email client, including MIME support, address book, folder management,
message searching and spell checking. Roundcube Webmail is written in PHP and
requires the MariaDB, MySQL, PostgreSQL or SQLite database. With its plugin API it
is easily extendable and the user interface is fully customizable using skins.

The code designed to run on a webserver is mainly written in PHP and Javascript.
It includes a custom framework with an IMAP library derived from [IlohaMail][iloha]
and requires a set of external libraries (see composer.json and jsdeps.json files).


RELEASES
--------

Roundcubemail follows the semantic versioning rules for releases. For more details please read
[the RELEASE_MANAGEMENT file](docs/RELEASE_MANAGEMENT.md).


INSTALLATION
------------
For detailed instructions on how to install Roundcube webmail on your server,
please refer to the [INSTALL.md](docs/INSTALL.md) document in the same directory as this document.

If you're updating an older version of Roundcube please follow the steps
described in the [UPGRADING.md](docs/UPGRADING.md) file.


BROWSER SUPPORT
---------------
Roundcube uses jQuery 3.x (and other libs) for its client and therefore
inherits the browser support from there. This currently includes:

- Chrome: (Current - 1) and Current
- Edge: (Current - 1) and Current
- Firefox: (Current - 1) and Current, ESR
- Safari: (Current - 1) and Current
- Opera: Current


LICENSE
-------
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


CONTRIBUTION
------------
Want to help make Roundcube the best webmail solution ever?
Roundcube is open source software. Our developers and contributors all
are volunteers and we're always looking for new additions and resources.
For more information visit [roundcube.net/contribute][contrib]


CONTACT
-------
For bug reports or feature requests please refer to the tracking system
at [Github][githubissues] or subscribe to our mailing list.
See [roundcube.net/support][support] for details.

You're always welcome to send a message to the project admin:
hello(at)roundcube(dot)net


[iloha]:        https://sourceforge.net/projects/ilohamail/
[gpl]:          https://www.gnu.org/licenses/
[license]:      https://roundcube.net/license
[contrib]:      https://roundcube.net/contribute
[support]:      https://roundcube.net/support
[githubissues]: https://github.com/roundcube/roundcubemail/issues
