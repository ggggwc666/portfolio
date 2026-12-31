# 我的作品集 · Portfolio

一个可以直接上传自己作品的单页作品集：纸感底色、衬线大标题、拼贴相纸卡片的版式，拿来就能用。

## 在线地址

- 豆包云端（现在就能访问）：https://vcn8uu58efdx.doubao.link/app/app_17n0ftju4dv
- GitHub Pages（需在仓库 Settings → Pages 里把 Source 设为 `Deploy from a branch`，Branch 选 `main` / `root`，保存后 1 分钟生效）：https://ggggwc666.github.io/portfolio/

## 仓库里有什么

| 路径 | 说明 |
| --- | --- |
| `index.html` | 作品集页面，HTML / CSS / JS 全内联，无外部依赖 |
| `assets/` | 两件内置作品的封面 |
| `works/doodle/` | 涂鸦大乱斗 · Doodle Mayhem（第一人称涂鸦射击） |
| `works/gesichter/` | 包豪斯表情 · 互动工作台（p5.js） |

## 怎么用

1. 直接打开 `index.html`，或访问上面的在线地址。
2. 点「上传作品」，拖入图片即可（超过 2000px 或 2.5MB 会自动压成 WebP）。
3. 作品卡片上点「试玩 ▶」，两件内置作品会在站内直接打开。
4. 换电脑或换浏览器前，用「导出备份」把作品导出成 JSON，再在新环境里导入。

## 说明

- 你上传的作品存在浏览器本地（IndexedDB），**清缓存会丢**，记得定期导出备份。
- 内置作品可以编辑、可以删除，删掉之后不会自己回来。
- `.github/workflows/import-portfolio.yml` 是从豆包云端把文件取回仓库的导入脚本（只在它自己被修改时触发）；取回时会去掉平台注入的外壳，所以仓库里的 `index.html` 与本地原件逐字节一致（已用 SHA256 校对全部 14 个文件）。
