# Gemini 哈基米桌宠（Antigravity 原生插件）

面向 **Google Antigravity 2.0（macOS）** 的专属全身 Q 版 **Gemini 哈基米** 透明悬浮桌面宠物。

100% 基于 Antigravity 官方原生插件（`hooks.json` + `Sidecar`）与 macOS 原生 Swift 透明悬浮窗打造：**零前端注入、零客户端魔改、随反重力同生共死自动启停**，内置全状态 **37 段独立（38 槽位）24fps 硬件解码透明视频动画（HEVC-with-Alpha `.mov`）**、不重复加权随机动作池（支持单视频独立倍速）、真实拖拽甩抛重力弹跳与桌底自由漫游！

---

## ✨ 核心特性

- **100% 官方原生插件架构**：直接安装至 `~/.gemini/config/plugins/gemini-pet/`，可在反重力「自定义 / 插件」页随时开关，不修改任何客户端文件或签名。
- **随反重力同生共死（三重防残留保险）**：
  - 反重力启动 → 官方 Sidecar（`restart_policy: "always"`）自动拉起原生 Swift 悬浮窗；
  - 反重力关闭或禁用插件 → 通过 `SIGTERM` + 父进程 `DispatchSource` PID 监控 + `NSWorkspace` 应用退出监听三重保障秒退，零僵尸进程。
- **反重力内独立显示/隐藏开关 + 独立控制中心**：
  - 在反重力对话右侧辅助栏（`AUX_PANE`）打开 **「哈基米桌宠」** 面板，或在 **桌宠右键菜单 / macOS 顶部菜单栏四角星图标** 打开原生控制中心窗口；
  - 一键切换 **显示/隐藏桌宠**、**全桌面置顶 / 仅反重力前台显示**、缩放比例、气泡/角标开关、甩抛物理开关、桌底自由漫游、勿扰模式，并支持单独点播动作库里的任意一段动画。
- **全状态 37 段独立（38 槽位）透明视频动画 + 多视频随机权重池**（内置即用，含 5 段搞笑死鱼眼整活彩蛋，支持单视频独立 `speed` 播放倍速！）：
  - `idle`（待机，**14 段**加权随机）：自然呼吸 `breathe`、东张西望 `look_around`、悠闲哼歌 `hum_music`、举手伸懒腰 `stretch`、打哈欠 `yawn`、360° 转圈展示 `spin_showcase`、提裙屈膝礼 `curtsy_bow`、扑玩自己猫尾 `tail_play`、轻敲屏幕 `tap_screen`、召唤彩虹四角星 `star_magic`、大口吃发光 Token 饼干 `eat_token`、偷吃零食被抓包 `snack_caught`、照小镜子 `mirror_check`、**抱胸飞机耳死鱼眼凝视 `side_eye_judge`（6s）**
  - `walk`（桌底漫游，**2 段**随机，向左走自动镜像翻转）：轻快小碎步 `stroll`、魔法漂浮小步 `float_walk`
  - `working`（敲命令/写代码，**5 段**随机）：抱星辰电脑敲代码 `typing`、思考再敲 `coding_think`、喝咖啡续命 `sip_coffee`、羽毛笔星光记笔记 `take_notes`、**偷偷托腮摸鱼被抓包惊醒狂敲 `pretend_work`（8s）**
  - `thinking`（模型思考中，**2 段**随机）：托腮歪头思考 `ponder`、**CPU 过载蚊香眼冒蒸汽重启 `brain_overload`（6s）** + 头顶 `?`
  - `reading`（读文件/查网页，**2 段**随机）：捧星辰魔法书翻页 `flip_book`、**死鱼眼偷看《如何装糖 哄用户开心》 `deadpan_book`（6s）**
  - `alert`（任务完成/待查收，**3 段**随机）：星光蹦跳欢呼 `cheer`、挥手招手 `beckon`、元气敬礼 `salute_done` + **头顶跳动感叹号 `!`**（点击 `!` 一键把反重力切回前台！）
  - `error`（工具报错，**3 段**随机）：俏皮挠头耸肩 `oops_shrug`、气鼓鼓跺小靴子 `tiny_stomp`、**猫饼趴地彻底摆烂 `flat_lie`（6s）**
  - `happy`（摸头杀，**4 段**随机）：月牙笑眼蹭头 `purr_happy`、害羞捂脸偷看 `shy_blush`、被挠痒咯咯笑 `giggle_tickle`、傲娇叉腰小哼 `tsundere_hmph` + 爱心粒子 `♥`
  - `sleep`（长时间空闲，**2 段**随机）：闭眼打盹 `cozy_nap`、**猫饼趴地摆烂 `flat_lie`（6s）** + 飘浮 `Zzz`
  - `drag`（抓起拖拽）：反重力零重力开心浮空 `float_drag`
- **物理手感与互动**：
  - 单击 / 鼠标在头顶来回轻抚触发 **摸头杀**，连戳 4 次触发害羞吐槽；
  - 按住拖拽可往屏幕空中**甩抛**，带真实重力抛物线、屏幕边缘弹性反弹与落回 Dock 上方缓冲；
  - 采用 `.nonactivatingPanel` + `.accessory` 策略，不占 Dock 图标，摸头拖动绝不抢走正在打字的窗口焦点。
- **零依赖 macOS DIY 透明动画管线**：无需安装 `ffmpeg` 或 Python，直接调用 Apple Silicon `VideoToolbox` 原生硬件编码，将 Google Flow / 即梦 / 可灵生成的绿幕 `.mp4` 一键转为透明 `.mov` 并热重载生效。

---

## 🚀 快速安装（macOS）

前置条件：macOS 14+（带 Command Line Tools `swiftc`）、Node.js `>= 22`、Google Antigravity 2.0。

```bash
git clone https://github.com/mrxiuer/Gemini-Pet.git
cd Gemini-Pet
node scripts/install.mjs install
```

执行后会自动：
1. 编译极轻量原生 Swift 悬浮进程 `plugin/sidecars/pet_host/bin/GeminiPetOverlay`（约 `200 KB`）；
2. 将 `plugin/` 软链注册到 `~/.gemini/config/plugins/gemini-pet`；
3. Antigravity 几秒内自动发现插件并拉起桌宠（如未立即出现，在反重力「技能与自定义 → 插件」页确认已启用即可）。

### 常用管理命令

```bash
node scripts/install.mjs install    # 编译并安装注册原生插件
node scripts/install.mjs build      # 仅重新编译 macOS Swift 原生悬浮窗
node scripts/install.mjs status     # 查看插件安装、桥接端口与配置状态
node scripts/install.mjs uninstall  # 干净卸载插件（不留残留）
```

---

## 🎬 扩充自定义动作视频（同状态多视频热加载）

想给同一个状态加更多可爱动作（比如吃零食、喝奶茶、玩魔方等）？

1. 打开配套绿幕参考图目录 [green_frames/](green_frames/) 与专属提示词配方（[基础提示词](prompts/GoogleFlow提示词.md) / [拓展动作提示词](prompts/GoogleFlow拓展动作提示词.md) / [搞笑死鱼眼整活提示词](prompts/GoogleFlow搞笑动作提示词.md)）；
2. 用 **Google Flow / 即梦 / 可灵 / Veo** 生成绿幕 `.mp4`，丢进对应的 `raw_videos/<状态>/` 文件夹（如 `raw_videos/idle/`）；
3. 运行一键转码与热通知脚本（自动增量跳过已转换视频，加 `--force` 强制重转）：
   ```bash
   node scripts/build-videos.mjs
   ```
4. 转换完成后会**自动热通知运行中的桌宠立即载入新视频**，无需重启反重力！
5. 如需调整同状态各段视频的随机出场概率，直接编辑 `plugin/sidecars/pet_host/animations/playlist.json` 即可。

---

## 📁 项目结构

```text
Gemini-Pet/
├── native/macos/
│   ├── GeminiPetOverlay.swift      # macOS 原生透明 NSPanel + 60Hz 物理/漫游 + 托盘菜单 + 三重防僵尸守护
│   └── build.sh                    # Swift 编译脚本
├── plugin/                         # Antigravity 官方原生插件本体
│   ├── plugin.json                 # 插件清单
│   ├── hooks.json                  # 官方生命周期事件监听（SessionStart / PreInvocation / PostToolUse / Stop）
│   ├── assets/logo.svg             # 插件图标
│   ├── scripts/hook-emit.mjs       # 毫秒级非阻塞生命周期钩子上报
│   └── sidecars/pet_host/
│       ├── sidecar.json            # Sidecar 配置（restart_policy: always + AUX_PANE）
│       ├── main.mjs                # 本地状态中枢、SSE 广播、控制中心服务与 Swift 进程托管
│       ├── state-machine.mjs       # 完整状态机与配置持久化
│       ├── pet-web/                # 桌宠渲染层（双缓冲透明视频引擎 + WebGL 分区柔性骨骼回退）
│       ├── ui/                     # 反重力原生辅助面板 & 独立控制中心界面
│       ├── sprites/                # 7 套透明底全身 Q 版基准立绘（512×512 PNG）
│       └── animations/             # 38 槽位硬件解码透明 .mov 动画与 playlist.json 权重/倍速表
├── green_frames/                   # 13 张 16:9 纯绿幕 (#00FF00) 居中参考底图（专供图生视频）
├── raw_sprites/                    # 原始高清全身立绘
├── raw_videos/                     # Google Flow 生成的原始绿幕 .mp4 源视频
├── prompts/                        # Google Flow 首尾帧与多视频动作提示词配方
└── scripts/
    ├── install.mjs                 # 一键构建 / 安装 / 状态查询 / 卸载 CLI
    ├── cutout.swift                # Apple Vision + 轮廓防白边静态立绘抠图工具
    ├── make-green-frames.swift     # 16:9 绿幕参考底图生成工具
    ├── video2alpha.swift           # 零依赖 VideoToolbox 绿幕转 HEVC-Alpha .mov 工具
    └── build-videos.mjs            # 增量批量视频转码与热刷新脚本
```

## 📄 License

[MIT](LICENSE)
