学汇内容许可 · Content License
================================

Copyright (c) 2026 FENGTANG

除下方列明的第三方开放内容外，学汇自制的内容——包括示例课程文字与口播稿
（src/data/seed.json）、界面文案、图标、示例视频与海报（由 scripts/generate_media.py
生成，不随仓库提交）——均采用：

  Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International
  （署名—非商业性使用—相同方式共享 4.0 国际，CC BY-NC-SA 4.0）
  https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode

你可以自由地：
  - 共享：以任何媒介或格式复制、发行本内容；
  - 改编：重混、转换、再创作。
但必须遵守以下条件：
  - 署名：注明原作者 FENGTANG 与来源（学汇 XueHui），并附许可链接；
  - 非商业：不得将本内容用于商业目的；
  - 相同方式共享：改编后的内容须以相同许可发布；
  - 不得附加额外法律条款或技术限制。

--------------------------------------------------------------------
一、开放教材整理内容（OpenStax）

以下文件属于对 OpenStax 开放教材的结构化整理，随仓库分发：

  - src/data/open-catalog.json
  - public/courses/open-*.js
  - NOTICE.md 中的署名清单

教材原文版权归 OpenStax 及其作者所有，原文按各自的 Creative Commons 许可发布。
当前收录 84 本：80 本为 CC BY-NC-SA 4.0，4 本为 CC BY 4.0（含 *Physics* 与 *Statistics*）。
逐书作者、许可名称、原书页面与归档版本见 NOTICE.md 与 src/data/open-catalog.json 中每门课程的 source 字段。

学汇的改动说明（CC 许可要求注明是否修改）：
  - 仅从 OpenStax 公开阅读页提取段落、列表、提示框、术语与随堂单选题，
    去除图片、MathML 排版标记与页面导航，并将数学公式线性化为文本；
  - 英文正文未做翻译、改写或删节性概括；课程中文标题、简介、学习目标、
    要点摘要与界面由学汇补充；
  - 未使用 OpenStax 的标识暗示背书；OpenStax 名称归 OpenStax 所有，
    学汇与 OpenStax 无关联。

对上述整理内容的再分发，须保留 NOTICE.md 中的完整署名、许可链接与改动说明；
其中源自 CC BY-NC-SA 4.0 教材的部分继续按 CC BY-NC-SA 4.0 提供，源自
CC BY 4.0 教材的部分按 CC BY 4.0 提供。

--------------------------------------------------------------------
二、MIT OpenCourseWare 开放课程整理内容

以下文件属于对 MIT OpenCourseWare 公开课程页面的结构化整理，随仓库分发：

  - src/data/ocw-catalog.json
  - public/courses/ocw-*.js
  - NOTICE.md 中的 MIT OCW 署名清单

课程原文版权归 Massachusetts Institute of Technology 及其教师所有，
按 Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International
（CC BY-NC-SA 4.0）许可发布：https://creativecommons.org/licenses/by-nc-sa/4.0/

学汇的改动说明（CC 许可要求注明是否修改）：
  - 仅从 ocw.mit.edu 公开课程页面提取标题、段落、列表、表格与代码块，
    去除导航、视频、音频与图片；
  - 英文正文未做翻译、改写或删节性概括；课程中文标题、简介与界面由学汇补充；
  - 未使用 MIT 标识暗示背书；MIT 与 MIT OpenCourseWare 名称归各自权利人所有，
    学汇与 MIT 无关联。

对上述整理内容的再分发，须保留 NOTICE.md 中的完整署名、许可链接与改动说明。

--------------------------------------------------------------------
三、Chemistry LibreTexts 开放教材整理内容

以下文件属于对 Chemistry LibreTexts 公开教材页面的结构化整理，随仓库分发：

  - src/data/libretexts-catalog.json
  - public/courses/libretexts-*.js
  - NOTICE.md 中的 LibreTexts 署名清单

教材原文版权归 Chemistry LibreTexts 及各原作者所有。学汇通过公开 MindTouch API
逐页核验许可标签，仅收录明确标注 CC BY-NC-SA 3.0/4.0 或 CC BY 3.0/4.0 的页面；
license:ck12、license:ccbysa 等其他许可页面一律排除。逐页许可与署名见
NOTICE.md 及 src/data/libretexts-catalog.json 中每门课程的 source 字段。

学汇的改动说明（CC 许可要求注明是否修改）：
  - 仅从 chem.libretexts.org 公开页面提取标题、段落、列表、提示框与代码块，
    去除导航、视频、音频、图片与页面控件；
  - 英文正文未做翻译、改写或删节性概括；课程中文标题、简介与界面由学汇补充；
  - 未使用 LibreTexts 标识暗示背书；学汇与 LibreTexts 无关联。

对上述整理内容的再分发，须保留 NOTICE.md 中的完整署名、逐页许可链接与改动说明。

--------------------------------------------------------------------
四、代码

源代码采用 MIT License，详见 LICENSE 文件。

--------------------------------------------------------------------
五、第三方依赖与素材

React、React DOM、lucide-react、Vite、Electron、electron-builder、Playwright
等依赖遵循各自的开源许可。完整清单见 NOTICE.md 与 package-lock.json。
