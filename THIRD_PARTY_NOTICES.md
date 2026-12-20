# Polaris-VI Mail 许可与署名

北极星邮件系统在 [Roundcube Webmail 1.7.7](https://github.com/roundcube/roundcubemail/tree/1.7.7) 上开发。2026 年 12 月 19 日加入主题、多邮箱插件、账号数据表与离线演示。12 月 20 日更新视觉设计、测试、打包与发布说明，并加入六城通信台、按城市查找联系人及交互动效。完整修改记录见[项目源码](https://github.com/tonytom08230919-sudo/polaris-mail)。

## 程序

- Roundcube Webmail 由 Roundcube Webmail Team 和贡献者开发，采用 [GNU GPL 第 3 版或更高版本](LICENSE.md)。上游保留了对皮肤与插件的例外，详见 [README 中的原始声明](README.md)及 [Roundcube 许可说明](https://roundcube.net/license/)。
- 本分支对 Roundcube 的修改、`polaris_accounts` 插件及其离线演示中的插件代码按 GPL-3.0-or-later 分发。程序不提供担保。分发构建产物时，请一并提供对应版本的源代码、许可和署名。私有仓库链接仅对有权限的成员可用。
- 完整安装包中的 PHP 依赖、前端库、字体和其他上游插件保留各自的版权与许可。请保留原目录内的声明及随附许可文件。`pv.3` 在 1.7.7 的编辑器加载点加入嵌入内容过滤，并按 `plugins/markdown_editor/package-lock.json` 重新构建 Markdown 插件，包含 [markdown-it](https://github.com/markdown-it/markdown-it) 与 [CodeMirror](https://codemirror.net/) 等依赖。

## 主题、图形与数据

- `skins/polaris` 改编自 Aleksander Machniak 和 Roundcube Webmail Team 的 [Elastic 主题](https://github.com/roundcube/roundcubemail/tree/1.7.7/skins/elastic)。Polaris-VI 重新设计了登录页、配色、版式、插图与交互。主题及演示中相应的主题素材沿用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)，组织标识和另有许可的依赖除外。
- 组织名称与视觉意象参考 [Bryant-Xue / Polaris-VI](https://github.com/Bryant-Xue/Polaris-VI)。本站的全彩星轨信封和简化图标均为本项目重绘。组织名称和徽标的权利归相应权利人。使用代码或主题不代表获得 Polaris-VI 背书。其他组织部署时可在 `skins/polaris/meta.json` 中替换两个图标，并修改登录模板中的名称。
- 构成主义版式与日夜配色参考 [Bryant-Xue / CCCP Komari Theme](https://github.com/Bryant-Xue/cccp-komari-theme)。登录海报 `deep-space.webp` 由本项目使用 OpenAI 图像生成工具制作。
- 通信台陆地轮廓简化自 [Natural Earth 1:110m Land](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/)，使用[公有领域数据](https://www.naturalearthdata.com/about/terms-of-use/)。昼夜分界参考 [NOAA 太阳位置近似公式](https://gml.noaa.gov/grad/solcalc/solareqns.PDF)。
