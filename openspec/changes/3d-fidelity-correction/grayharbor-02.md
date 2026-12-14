# 灰港潮汐 · GRAYHARBOR 02

以 PR #13 的 018b43e 为基线。此次调整只改变角色外观、头像和大厅镜头，保留游戏世界中的移动单位、命中半径和技能参数。

## 原始参考

沿用项目内猎手的面部、布料和金属贴图，参考旧版全身渲染检查发际、颈部和足底位置。以下链接指向大都会艺术博物馆的藏品页，可用于查看不同工艺和轮廓。发布包没有打包馆藏图片。

- [纽伦堡甲胄](https://www.metmuseum.org/art/collection/search/35922) 用于观察护腿的纵向棱线和膝盖分段。
- [Giraut-Sirie 晚装外套](https://www.metmuseum.org/art/collection/search/158966) 用于参考盘绳刺绣的走向。术士衣缘用较宽的亮边保证远景可读。
- [Pingat 斗篷](https://www.metmuseum.org/art/collection/search/156111)、[Fortuny 晚装披风](https://www.metmuseum.org/art/collection/search/84605)和 [Fortuny 披风](https://www.metmuseum.org/art/collection/search/157474) 用于比较领口、肩线和下摆。

## 美术交接

| 角色 | 变更与文件 | 复核重点 |
| --- | --- | --- |
| 灰港猎手 | `src/ranger-art.ts` 和 `public/models/grayharbor/pathfinder.glb` 同步缩小头发和面部，延长腿部，重做弧面腿甲、靴面和皮带 | 侧转查看下颌与衣领。跑动时观察护甲边界和鞋底 |
| 霜棱术士 | `src/prism-warden.ts` 加入雪鸮面具、分片披肩和随腿抬起的前襟 | 跑动和施法交替时检查腰带边缘。布片由关节驱动，仍可能短暂重叠 |
| 破晓卫士 | `src/guardian-art.ts` 降低手臂位置、收窄装备、延长护胫并加宽靴底 | 正面应能看清胸徽和腰线。动作中至少一只脚着地 |

三张头像由 `tools/art/portrait.html` 使用大厅灯光和待机姿态导出。修改模型后重新导出，逐个核对选角卡和入场头像。全身镜头的视角收至 24 度，同时降低俯角。

## 验收与发布

用 `npm run check`、`npm test`、`npm run build`、`npm run build:offline` 复核。在线静态目录为 `dist/`，离线入口为 `dist-offline/hots-aram-offline.html`。CI 归档构建，站点单独发布。发布负责人以 PR 最新提交和大厅版本号核对交付。

美术检查使用同一固定镜头比对三名角色。编辑器画面仅证明网格外观。实机复核需在大厅切换三个角色，再进入训练场查看落脚、动作和 HUD。保留 macOS 和 Windows 实机帧时间及显存测试为待办。
