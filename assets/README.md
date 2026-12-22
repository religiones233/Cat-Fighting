# 首批试玩资产

本批用于一间地牢的战斗原型。第三方素材采购费用为 0。

| 内容 | 文件 | 来源或规格 |
| --- | --- | --- |
| 地牢瓦片 | [tiny-dungeon.png](./tilesets/kenney/tiny-dungeon.png) | Kenney Tiny Dungeon，16 × 16 网格，CC0 1.0。附 [许可原文](./tilesets/kenney/License.txt) |
| 盔甲小猫 | [armored-kitten.png](./sprites/armored-kitten.png) | 项目生成素材，48 × 48 透明 PNG，默认朝右 |
| 锈壳虫 | [rust-beetle.png](./sprites/rust-beetle.png) | 项目生成素材，32 × 32 透明 PNG，默认朝左 |
| 攻击预警 | [telegraphs.json](./effects/telegraphs.json) | 项目配置，包含冲锋矩形、砸地圆形和挥砍扇形的颜色、描边和提示形状 |
| 反馈音效 | [audio/](./audio/) | 四条项目合成 WAV，单声道 PCM、16 位、22,050 Hz |

## 接入约定

- 瓦片按 16 × 16 网格切分。角色 PNG 开启最近邻缩放，参照 [精灵配置](./sprites/sprites.json) 设置脚底锚点和朝向。首批角色各一张静态图，配置中的位移幅度和周期供 Phaser 制作待机和行走的轻微起伏，左右视向可镜像。
- 用 Phaser Graphics 按战斗逻辑提供的区域绘制预警。矩形沿冲锋方向，圆形对应砸地点，扇形对应攻击者朝向。进度环和箭头是视觉提示，实际范围与蓄力时长由战斗逻辑提供。
- 将 `sword-hit.wav` 接到剑击命中，`player-hurt.wav` 接到玩家受伤，`enemy-windup.wav` 接到敌人开始蓄力，`level-up.wav` 接到获得技能点。首次交互后解锁音频，对密集命中做并发限制。

## 来源记录

- Tiny Dungeon 由 Kenney 制作。保留未改动的瓦片图和许可文本。Kenney 官方下载未响应成功，本次取自附带 CC0 许可记录的公开副本。 [Kenney 原始资源页](https://kenney.nl/assets/tiny-dungeon) · [实际取得的公开副本](https://github.com/pipecat-ai/pipecat-godot-demo/blob/main/assets/kenney/tiny-dungeon.png)
- 两张角色图使用内置 ImageGen 同图生成，再按角色切分并用最近邻缩小，保留透明通道。短音效使用波形合成。

### 生成提示

> Make a ready-to-use set of two original 2D game sprites for a low-resolution hand-pixeled 3/4 top-down dungeon roguelite, on a genuinely transparent canvas. Two separate figures, wide empty gutter, level feet, simple crisp readable silhouettes, no scenery, no checkerboard baked in, no text, no shadows outside the silhouettes. Left: gray-and-white kitten knight, old silver plate armor, open helmet with the kitten ears sticking through, a deep red cape, tiny short sword, full-body front three-quarter view. Right: small six-legged rust-colored armored beetle with rusty orange shell and dark brown legs, distinct from hero. Use clusters of flat, opaque colors and sparse details; readable in a 32–48 pixel sprite. No gradients, glow, antialiased illustration or franchise references.
