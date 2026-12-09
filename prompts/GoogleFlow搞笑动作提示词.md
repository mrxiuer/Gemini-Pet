# Gemini 哈基米 · 搞笑死鱼眼整活动作配方（Flow 智能体单图首尾帧 + 防穿模修订版）

## 使用说明（适配新版 Google Flow 智能体）
1. **每次只需上传 1 张图**：新版 Google Flow 由 Flow 智能体自动解析指令并绑定首尾帧，**不用再把同一张图传两遍**；直接上传下面指定的 **1 张** 绿幕图，再把整段英文 Prompt 原样复制发给 Flow 智能体即可。
2. **每条 Prompt 开头已写死首尾帧绑定与时长**：明确要求智能体把「上传的这 1 张图」同时设为 **精确首帧（exact first frame）** 和 **精确尾帧（exact last frame）**，实现 100% 首尾闭环；本地转码器与桌宠播放器均原生支持 4s / 6s / 8s 任意时长。
3. **当前进度**：
   - ✅ 已入库完工：`1. reading/deadpan_book.mov`（6s）、`2. working/pretend_work.mov`（8s）、`3. thinking/brain_overload.mov`（6s）、`5. idle/side_eye_judge.mov`（6s）、`6. error & sleep/flat_lie.mov`（6s）
   - ✨ 新增可选待补：`4. slow_clap`（死鱼眼敷衍鼓掌，纯正面 2D 零崩手风险，替代原 3D 伸手讨 Token）

---

## 1. ✅ 已入库：死鱼眼偷看《如何装糖 哄用户开心》→ `raw_videos/reading/deadpan_book.mp4`（6 秒）
- **上传参考图（仅 1 张）**：`green_frames/funny_deadpan_book_green.png`
- **修复点**：彻底删除翻页动作，锁死两只小手全程紧抓书本两侧不动，改用**眼神扫读 + 书本极轻微上提半遮脸偷瞄 + 无语冷场慢眨眼 + 猫耳微抖 + 单尾慢摇**，既杜绝第三只手，又让书封 8 个大字 100% 稳如泰山。
- **建议时长**：**6 秒**
- **保存文件名**：`deadpan_book.mp4`
- **Prompt（直接复制发给 Flow 智能体）**：
```text
Generate a 6-second 100% seamless looping video using the single attached image as BOTH the exact first frame and the exact last frame (exact same pose, framing, scale, and expression at 0s and 6s). 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep full character centered inside the middle square. CRITICAL HAND & TEXT LOCK: the cute stylized anime star mascot keeps BOTH hands firmly gripping the left and right outer edges of the open white book throughout the entire 6 seconds—NEVER flip any pages, NEVER lift either hand off the book, strictly TWO hands only, NEVER generate a third hand. Keep the bold black Chinese text "如何装糖 哄用户开心" on the front cover sharp, completely readable, upright, and undistorted at all times. Beat 1 (0-1.8s): with utterly unamused half-lidded deadpan purple and golden eyes, she shifts only her pupils left-to-right scanning the book while holding the book steady. Beat 2 (1.8-4.5s): she subtly raises the book just a tiny bit higher like peeking over the top edge, shifts her half-lidded deadpan gaze straight out at the viewer in comical silent judgment, holds a long awkward deadpan stare, twitches one cat ear once, and gives one slow unbothered blink. Beat 3 (4.5-6s): she gently lowers the book back down by that tiny bit, glances back at the pages, and settles smoothly into the exact starting frame. IMPORTANT: keep strictly ONE single lavender-pink cat tail gently swaying behind her; NEVER generate a second tail.
```

---

## 2. ✅ 已入库：认真敲代码 → 托腮死鱼眼摸鱼 → 被抓包惊醒狂敲 → `raw_videos/working/pretend_work.mp4`（8 秒）
- **上传参考图（仅 1 张）**：`green_frames/working_green.png`
- **状态**：✅ 已完成转码、质检通过并热加载上线。

---

## 3. ✅ 已入库：认真思考 → CPU 过载变蚊香眼冒蒸汽 → 甩头重启 → `raw_videos/thinking/brain_overload.mp4`（6 秒）
- **上传参考图（仅 1 张）**：`green_frames/thinking_green.png`
- **状态**：✅ 已完成转码、质检通过并热加载上线。

---

## 4. （可选替换）乖巧站立 → 死鱼眼敷衍慢拍手鼓掌“好棒棒哦” → 秒回营业假笑 → `raw_videos/idle/`
- **为什么替换**：原版“双手前伸向镜头讨 Token”涉及复杂 3D 透视容易画歪手；改成纯 2D 胸前合掌的 **「死鱼眼敷衍鼓掌（slow clap）」**，不仅几乎零崩手率，而且和“哄用户开心”死鱼眼梗图气质绝配！
- **上传参考图（仅 1 张）**：`green_frames/idle_green.png`（与 `breathe` 零跳帧互接！）
- **建议时长**：**6 秒**
- **保存文件名**：`slow_clap.mp4`
- **Prompt（直接复制发给 Flow 智能体）**：
```text
Generate a 6-second 100% seamless looping video using the single attached image as BOTH the exact first frame and the exact last frame (exact same pose, framing, scale, and expression at 0s and 6s). 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no text, no floating icons, keep full character centered inside the middle square. Beat 1 (0-0.8s): starting from her sweet cheerful standing pose, the cute stylized anime star mascot smiles brightly. Beat 2 (0.8-4.8s): she suddenly drops her smile into utterly unimpressed half-lidded deadpan purple and golden eyes with a tiny flat mouth and slightly drooping cat ears, brings both hands casually together in front of her chest, and performs three hilariously slow, unenthusiastic, sarcastic polite claps ("clap... clap... clap...") while staring deadpan straight at the viewer as if humorlessly humoring the user, blinking lazily once. Beat 3 (4.8-6s): she smoothly lowers both hands back to her sides, perks her cat ears right back up, and pops seamlessly back into her innocent cheerful smile on the exact starting frame. IMPORTANT: keep strictly TWO hands and strictly ONE single lavender-pink cat tail gently swaying behind her; NEVER generate extra hands or a second tail.
```

---

## 5. ✅ 已入库：乖巧站立 → 抱胸飞机耳死鱼眼斜视凝视 → 秒回营业假笑 → `raw_videos/idle/side_eye_judge.mp4`（6 秒）
- **上传参考图（仅 1 张）**：`green_frames/idle_green.png`
- **状态**：✅ 已完成转码、质检通过并热加载上线。

---

## 6. ✅ 已入库：猫饼趴地彻底摆烂 → `raw_videos/error/flat_lie.mp4` & `animations/sleep/flat_lie.mov`（6 秒）
- **上传参考图（仅 1 张）**：`green_frames/funny_flat_lie_green.png`（**已重新绘制并替换！** 严格 2 条白丝腿 + 2 只深紫小靴子 + 1 条自然接在裙后的翘尾）
- **修复点**：原底图本身不小心画了 3 条腿，现已彻底替换；同时 Prompt 禁用大角度交替乱踢，改为**两只小靴子保持分开、只做极小幅度的同步慢摆**，把动画重心放在**翘起的猫尾巴悠闲轻甩 + 放空慢叹气起伏 + 猫耳懒抖 + 死鱼眼慢眨眼**，彻底杜绝多腿重影！
- **建议时长**：**6 秒**
- **保存文件名**：`flat_lie.mp4`
- **Prompt（直接复制发给 Flow 智能体）**：
```text
Generate a 6-second 100% seamless looping video using the single attached image as BOTH the exact first frame and the exact last frame (exact same pose, framing, scale, and expression at 0s and 6s). 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no text, keep full character comfortably centered inside the middle square. CRITICAL ANATOMY LOCK: keep strictly TWO white-socked legs with strictly TWO dark purple shoes clearly separated behind her skirt, and strictly ONE single fluffy lavender-pink cat tail curving up from behind her skirt—NEVER duplicate, cross, overlap, or spawn any extra legs, feet, or tails. Lying completely flat on her tummy like a lazy melted anime cat loaf with her chin resting steadily on her two paws, the cute stylized anime star mascot stares forward with completely unbothered half-lidded deadpan purple and golden eyes. Throughout the slow relaxed 6-second loop: her single raised fluffy tail gently swishes side-to-side like a lazy pendulum, she lets out one slow quiet sigh with a subtle rise and fall of her body, twitches one cat ear lazily, gives one slow deadpan blink, and gently wiggles her two separated little booted ankles just a tiny relaxed amount without crossing or kicking fast, returning smoothly to the exact starting frame.
```
