# NOTICE · 第三方内容与署名

学汇的代码以 MIT 许可开源；应用内的课程内容与开放教材整理内容按 `LICENSE-CONTENT`（CC BY-NC-SA 4.0）提供。
本文件列出随仓库分发的第三方开放内容的来源、作者与许可，供署名与核对。

## OpenStax 开放教材

以下教材来自 [OpenStax](https://openstax.org)（莱斯大学发起的非营利开放教材项目），教材原文版权归 OpenStax 及其作者所有。
学汇仅对公开阅读页做结构化提取（段落、列表、提示框、随堂练习），**未改写英文原文**；界面、学习工具与中文课程信息由学汇提供。
学汇与 OpenStax 无关联，也不代表其认可本应用；OpenStax 名称归 OpenStax 所有。

| 教材（OpenStax 原名） | 作者 | 许可 | 原书页面 | 快照归档 |
| --- | --- | --- | --- | --- |
| Introduction to Python Programming | Udayan Das、Aubrey Lawson、Chris Mayfield、Narges Norouzi、Yamuna Rajasekhar、Reed Kanemaru | [Creative Commons Attribution-NonCommercial-ShareAlike License 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | https://openstax.org/details/books/introduction-python-programming | 20260604.144757@29976fd |
| Principles of Data Science | Dr. Shaun V. Ault、Dr. Soohyun Nam Liao、Larry Musolino、Wisam Bukaita、Aeron Zentner | [Creative Commons Attribution-NonCommercial-ShareAlike License 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | https://openstax.org/details/books/principles-data-science | 20260604.144757@6551843 |
| Calculus Volume 1 | Gilbert Strang、Joseph Lakey、Elaine A. Terry、Alfred K. Mulzet、Sheri J. Boyd、Joyati Debnath、Michelle Merriweather、David Smith、Nicoleta Virginia Bila、Valeree Falduto、Kirsten R. Messer、William Radulovich、Erica M. Rutter、David Torain、Edwin “Jed” Herman、Catherine Abbott、Julie Levandosky、David McCune | [Creative Commons Attribution-NonCommercial-ShareAlike License 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | https://openstax.org/details/books/calculus-volume-1 | 20260604.144757@8dbc2ce |
| Introductory Statistics 2e | Barbara Illowsky、Susan Dean、Daniel Birmajer、Bryan Blount、Sheri Boyd、Matthew Einsohn、Nancy Foreman、James Helmreich、Lynette Kenyon、Sheldon Lee、Jeff Taub | [Creative Commons Attribution-NonCommercial-ShareAlike License 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | https://openstax.org/details/books/introductory-statistics-2e | 20260604.144757@1f6a358 |
| Physics | Paul Peter Urone、Roger Hinrichs、Fatih Gozuacik、Denise Pattison、Catherine Tabor | [Creative Commons Attribution License 4.0](https://creativecommons.org/licenses/by/4.0/) | https://openstax.org/details/books/physics | 20260604.144757@dfdfd7a |
| Chemistry 2e | Paul Flowers、Don Frantz、Paul Hooker、George Kaminski、Jennifer Look、Carol Martinez、Andrew Eklund、Mark Blaser、Klaus Theopold、Richard Langley、Tom Sorensen、Allison Soult、Troy Milliken、Vicki Moravec、Jason Powell、Emad El-Giar、Simon Bott、Don Carpenetti、William R. Robinson, PhD | [Creative Commons Attribution-NonCommercial-ShareAlike License 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | https://openstax.org/details/books/chemistry-2e | 20260604.144757@3be4b60 |
| Principles of Economics 3e | Steven A. Greenlaw、David Shapiro、Daniel MacDonald、Eric Dodge、Cynthia Gamez、Andres Jauregui、Diane Keenan、Amyaz Moledina、Craig Richardson、Ralph Sonenshine | [Creative Commons Attribution-NonCommercial-ShareAlike License 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | https://openstax.org/details/books/principles-economics-3e | 20260604.144757@d5cadb4 |
| Prealgebra 2e | Lynn Marecek、MaryAnne Anthony-Smith、Andrea Honeycutt Mathis | [Creative Commons Attribution-NonCommercial-ShareAlike License 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | https://openstax.org/details/books/prealgebra-2e | 20260604.144757@38cae45 |

快照生成时间：2026-12-28T04:15:47.284Z；生成脚本：`scripts/fetch_open_courses.mjs`（`npm run courses:fetch`）。
各教材的完整许可声明（OpenStax `license_text`）见 `src/data/open-catalog.json` 中每门课程的 `source.licenseText` 字段。

其中 *Physics* 采用 CC BY 4.0 许可，其余教材采用 CC BY-NC-SA 4.0 许可。

## 学汇自制内容

学汇示例课程的文字、配音脚本、幻灯片、示例视频与图标由 FENGTANG 制作，采用 CC BY-NC-SA 4.0 许可。
按仓库约定，示例视频与海报（`public/media/`，约 22 MB）不提交进仓库，克隆后运行 `npm run media` 可重新生成；生成脚本 `scripts/generate_media.py` 以 MIT 许可提供。

## 运行时依赖

- React、React DOM、lucide-react、Vite、Electron、electron-builder、Playwright 等依赖遵循各自的开源许可（MIT / Apache-2.0 / ISC 等）。
