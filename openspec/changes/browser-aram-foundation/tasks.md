# 里程碑任务与完整验收门槛

本文保留原设计的完整验收门槛；未勾选表示该项尚未全部验收，不表示没有实现。当前工程已有 3D 本地模拟、吉安娜社区模型、动画修正和自动测试。细分实现与验证见 `docs/implementation-status.md`、`../3d-fidelity-correction/tasks.md` 及 `../projectile-combat/tasks.md`。尚未运行 OpenSpec CLI。

## 0. 设计与风险关闭
- [ ] 0.1 确认浏览器原生路线、桌面优先和第一批英雄建议。
- [ ] 0.2 固定首个原作数据 build；重建 full 数据及对应地图 patch，列出逐英雄全量技能/天赋、地图禁用项、交互验收矩阵和未确认差异。
- [ ] 0.3 确定首个英雄素材来源、发布范围和云端转换工具版本。

## 1. M0 视觉与手感样片
- [ ] 1.1 建立最小云端工程和资源展示页；一个英雄模型、动画、地面、木桩可以在浏览器使用。
- [ ] 1.2 验证正常镜头清晰度、移动/普攻/施法动画与碰撞；记录截图、视频、体积和帧时间。
- [ ] 1.3 比较 20Hz/必要时 30Hz 的走 A 与高速弹道；据实决定模拟频率和预算。
- [ ] 1.4 若转换丢失关键表现，修复或替换管线后重验；未达标不得批量扩充英雄。

## 2. M1 可结束的人机战斗切片
- [ ] 2.1 建立纯模拟核心、固定时序、种子随机与命令/快照边界，完成无头与同运行时确定性测试；跨宿主检查单独控制精确重模拟回放开关。
- [ ] 2.2 单线导航、兵线、建筑目标和核心结算；能复现阻挡、绕行及同时致死场景。
- [ ] 2.3 三英雄基础技能、团队经验与基础 AI；1 人+9 AI 从开局到结算。
- [ ] 2.4 浏览器输入/镜头/HUD 与加载/异常提示；发布标明范围的人机预览。

## 3. M2 完整人机首版
- [ ] 3.1 六英雄逐项完成 QWE/D、允许的 R、七层天赋及关键互动；实验池与正式池分开。
- [ ] 3.2 三选一、超时补选、小池重复规则、治疗候选与选人 UI。
- [ ] 3.3 恢复球、泉水、视野草丛、复活、坐骑与地图特例按固定规则验收。
- [ ] 3.4 机器人集火/治疗/撤退/推线与伤害、治疗、死亡统计；连续十局稳定性检查。

## 4. M3 私人联机首版
- [ ] 4.1 常驻服务器执行同一模拟；创建/加入房间、临时身份、选人和全员加载流程。
- [ ] 4.2 指令验证、去重、快照插值、本玩家移动预测、队伍视野过滤与版本拒绝。
- [ ] 4.3 双浏览器和远端朋友实测；50/100/150ms RTT、重连、重复连接与恶意输入场景。
- [ ] 4.4 AI 接管、60 秒重连保留、房主迁移、明确服务器故障行为。

## 5. 云端交付验收
- [ ] 5.1 CI 与资产清单校验、不可变构建、源码/协议/内容版本关联。
- [ ] 5.2 常驻容器、WSS、健康检查、资源缓存、预览与生产隔离。
- [ ] 5.3 排空再发布与回滚演练；验证旧资源保留及客户端版本不一致提示。
- [ ] 5.4 在固定硬件与负载下记录性能/带宽/容量；按实测计算费用后开放朋友试玩。

完成标准：只有拥有对应测试/人工验收证据和可用链接的里程碑才能勾选完成。设计通过不等于实现完成。

### Moonbloom experimental player slot · feature/moonbloom-support, base 9962bbd

- Design → tech art. Add a healer with a pale head silhouette and purple petals. Source and rebuild steps in tools/moonbloom/README.md.
- Tech art → gameplay. Local public/models/moonbloom/sylvara.glb, 44,329 triangles and five clips. The lobby and battle share the rig. Only select the character when the build contains all assets.
- Gameplay → QA. src/sim.ts and tests/moonbloom.test.ts cover targeted damage, area healing, slow expiry and the level-three ultimate. 128 tests passed. Clean three-slot and private four-slot offline builds succeeded.
- QA → release. Headless Chromium WebGL, 1440×920, dist-offline/hots-aram-offline.html. Moonbloom-Lobby.png shows four cards and the animated model. Moonbloom-Training.png shows the player, HUD and R cooldown. At normal zoom the purple costume loses contrast on dark stone. Pending macOS and Windows hardware performance, ten-hero balance and visual review. No deployment.

### Moonbloom battle motion · 04.2 · base 87df5f9

- Art / engineering. In the original training camera, contact preceded arm extension, walking cut the cast short, and the character blended into stone. src/model-animation.ts and src/render.ts now retain planted hip rotation, allow running underneath spells, and use a 1.23 battle scale and restrained rim. The lobby keeps its original materials.
- Simulation / QA. src/sim.ts places basic contact five ticks after windup. Move, hold or an accepted spell interrupts an uncommitted hit. The first strike during approach also plants the feet. 131 tests passed. Vite production and standalone builds verified.
- QA / release. Moonbloom-Motion-04.2.mp4 shows default camera training at 20 fixed samples per second, low quality, center crop enlarged 2x. Two passes with identical inputs cover approach and stationary attacks, Q/W/E/R and running recovery. Moonbloom-Battle-04.2.png shows the uncropped Chromium WebGL2 battle at 1440×900 after right-click movement and Q, before waves. These are software-rendered checks, not hardware frame rates. Windows/macOS, crowded fights and balance remain open. Private playable Grayharbor-Moonbloom-04.2.html only.
