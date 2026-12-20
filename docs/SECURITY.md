# 北极星 · Polaris-VI Mail 安全反馈

**请勿在公开 Issue、Pull Request 或讨论区披露漏洞细节、真实邮件或凭据。** 若线上账号可能受影响，请先通过所属组织的私密渠道联系站点管理员，处理会话与授权，再单独报告软件问题。

## 富文本编辑器

Roundcube 1.7.7 完整包使用 TinyMCE 5.10.9。请关注厂商针对 [iframe](https://github.com/tinymce/tinymce/security/advisories/GHSA-438c-3975-5x3f) 和 [object、embed](https://github.com/tinymce/tinymce/security/advisories/GHSA-5359-pvf2-pw78) 的安全公告。自 `1.7.7-pv.3` 起，北极星在原生编辑器中禁用媒体嵌入，过滤这三类元素，并限制编辑区内部的内容安全策略。普通图片、链接与附件仍可使用。此措施降低已知风险，依赖本身仍需随兼容版本升级。请勿单独替换 npm 版本号或忽略版本告警。

## 私下报告北极星分支问题

适用于北极星主题、Gmail 接入、邮箱切换、数据库改动和分支安装包。请写明所用的 Polaris-VI 版本或提交号、Roundcube 版本和运行环境。即使问题只出现在旧版本中，也请标明具体版本。

1. 打开[本仓库的安全页面](https://github.com/tonytom08230919-sudo/roundcubemail-polaris/security)。如果显示 **Report a vulnerability**，可通过该入口[私下报告](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately)。
2. 如果没有此按钮，组织成员可以使用与维护者已有的私密联系渠道。外部报告者可在[本仓库 Issues](https://github.com/tonytom08230919-sudo/roundcubemail-polaris/issues/new) 只发一句「请提供安全问题的私密报告渠道」，等取得联系后再传递细节。
3. 如需直接通过 GitHub 私下协作，可新建一个仅用于本次报告的**私有**仓库，确认只有本人可见后，[邀请](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/inviting-collaborators-to-a-personal-repository)本项目维护账号 [@tonytom08230919-sudo](https://github.com/tonytom08230919-sudo)。对方接受后再在该私有仓库内开 Issue 并提及维护者。请勿邀请维护者进入生产仓库或存有其他资料的仓库。

私下报告时请说明影响、发生条件和使用虚构数据的最小复现步骤。请勿附真实用户数据、生产环境配置、Cookie、OAuth 回调链接或令牌。需要排查日志时请先[脱敏](POLARIS.md#日志脱敏)。

## Roundcube 上游问题

如果确认问题也影响原版 Roundcube，请遵循 [Roundcube 官方安全策略](https://github.com/roundcube/roundcubemail/security/policy)提供的渠道。上游支持版本见 [Roundcube 下载页](https://roundcube.net/download/)。若暂时无法判断归属，可以先私下报告给北极星维护者。
