# Cat-Fighting

装甲小猫网页动作肉鸽。第一版 Demo 使用 Phaser 4、TypeScript 和 Vite。

## 本地试玩

在项目根目录运行：

```powershell
npm ci
npm run dev
```

打开 Vite 输出的本地网址。使用 WASD、方向键或触屏摇杆移动，攻击会自动触发。一局共十波，每波从 20 秒起逐步延长到 60 秒，倒计时期间持续刷新敌人。击败敌人获得经验和技能点，受伤时走近掉落的医疗包即可回血。波次结束后可花费技能点三选一。击败锈钟守卫并结束第三波后，从机械、生物和虚空中选择一条进化方向。

`npm test` 运行战斗规则测试。`npm run build` 执行类型检查并输出静态构建。

| 目录 | 内容 |
| --- | --- |
| [docs/](./docs/) | [游戏设计](./docs/GAME-DESIGN.md)、[技术方案](./docs/TECHNICAL-PLAN.md)和[开发约定](./docs/CONTRIBUTING.md) |
| [agents/](./agents/) | 游戏设计、项目管理、编程、美术和音频的 Codex 角色配置 |
| [assets/](./assets/) | 首批试玩的瓦片、角色精灵、攻击预警、音效和来源记录 |
| [src/](./src/) | Demo 的战斗规则、界面与 Phaser 场景 |
| local/ | 本地服务器配置与旧站点文件，已加入 Git 忽略规则 |

角色配置集中保存在 agents/。需要注册为 Codex 自定义 agent 时，将对应的 TOML 放入项目的 .codex/agents/。
