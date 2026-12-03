# Google Flow（Gemini Omni / Veo）专属首尾帧 & 多视频拓展配方

## 一、在 Google Flow 里怎么写「首尾帧」？

新版 Google Flow 是统一对话框，没有单独的首尾帧槽位——**直接在提示词开头用一句话明确声明把附带的参考图同时作为首帧和尾帧**即可：

> `Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop.`

操作只需 3 步：
1. 在 Flow 里点击 **「添加到提示」** 上传下面对应的 `green_frames/*_green.png`（全部是 16:9 纯 `#00FF00` 绿幕居中标准图，转换时会自动裁切中心正方形并完美避开右下角水印）；
2. 复制下方对应动作的英文 Prompt 发送生成；
3. 下载 `.mp4` 放进 **`raw_videos/<状态>/`**（**同一个状态文件夹里想放几段就放几段！**），然后运行一句：
   ```bash
   node scripts/build-videos.mjs
   ```
   脚本会自动把全部视频转为 60fps 透明 `.mov`，并**热通知运行中的桌宠立即加载（无需重启反重力）**！

---

## 二、同状态多视频随机池（已原生支持！）

只要把多段 `.mp4` 放进同一个状态目录（例如 `raw_videos/idle/breathe.mp4`、`raw_videos/idle/stretch.mp4`、`raw_videos/idle/look_around.mp4`），桌宠就会自动启用 **不重复加权随机轮播**：
- 每段播完自动双缓冲无缝切下一段（0 黑闪），且不会连续两次播同一个特殊动作；
- 在控制中心底部的 **「透明视频动作库」** 里可以看到每个状态已加载了几段，点任意一段还能单独点播试看；
- **可选自定义权重**：如果希望待机时 60% 时间在自然呼吸、20% 伸懒腰、20% 东张西望，可在 `plugin/sidecars/pet_host/animations/playlist.json` 里写：
  ```json
  {
    "idle": {
      "breathe": 6,
      "stretch": 2,
      "look_around": 2
    }
  }
  ```
  不写该文件则默认全部等权重随机。

---

## 三、精选动作 Prompt 配方（直接复制粘贴）

### 1. 待机池 `raw_videos/idle/`（参考图：`green_frames/idle_green.png`）

#### ① 待机自然呼吸 + 眨眼（建议作为主力待机，文件名如 `breathe.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no lighting change on background. The cute chibi lavender-haired catgirl stands gently in place, blinks her purple and golden eyes naturally twice, twitches her cat ears playfully, subtly sways her wavy long hair and fluffy cat tail in a gentle breeze, smiles warmly, and returns smoothly to the exact starting frame. Crisp dark anime lineart, strict character consistency.
```

#### ② 待机随机动作：超大伸懒腰（文件名如 `stretch.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow. The cute chibi lavender-haired catgirl raises both arms high overhead for a big adorable cozy stretch, closes her eyes happily while puffing out her chest slightly, her ahoge hair curl and fluffy cat tail bounce cheerfully, then she lowers her arms smoothly back into the exact starting standing pose.
```

#### ③ 待机随机动作：东张西望打招呼（文件名如 `look_around.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow. The cute chibi lavender-haired catgirl looks curiously to the left, then looks to the right with her cat ears perking attentively, then faces forward again, gives a cute cheerful wave with one little hand and a sweet smile, and settles smoothly back to the exact starting pose.
```

#### ④ 待机随机动作：打哈欠揉眼睛（文件名如 `yawn.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow. The cute chibi lavender-haired catgirl covers her tiny mouth with one hand for a cute sleepy yawn, blinks drowsily, shakes her head lightly to wake up with a shy smile, and returns smoothly to the exact starting standing pose.
```

---

### 2. 桌底漫游走路池 `raw_videos/walk/`（参考图：`green_frames/idle_green.png`）

> 💡 桌宠向左走时会自动水平镜像翻转，所以只需要生成**朝右侧走**即可！

#### ① 轻快 Q 版小碎步走（文件名如 `stroll.mp4`）
```text
Start from the character in the attached image and create a seamless looping walk cycle. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no props. The cute chibi lavender-haired catgirl turns slightly right in three-quarter profile and walks cheerfully in place as if on a treadmill, lifting her little Mary Jane boots alternately in a lively cute chibi stride, swinging her arms naturally, her starry frilly skirt, wavy lavender hair, and fluffy cat tail bouncing happily with each step. Full body stays centered in frame.
```

#### ② 俏皮原地悬浮小步（文件名如 `float_walk.mp4`）
```text
Start from the character in the attached image and create a seamless looping magical glide cycle. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow. The cute chibi lavender-haired catgirl turns slightly right, hovers a few inches off the ground gracefully like a playful magical fairy catgirl, gently kicking her little booted feet while leaning slightly forward with arms lightly out for balance, her wavy hair and cat tail streaming gently behind her. Full body stays centered in frame.
```

---

### 3. 干活工作池 `raw_videos/working/`（参考图：`green_frames/working_green.png`）

#### ① 专注敲笔记本写代码（文件名如 `typing.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow. The chibi lavender-haired catgirl sits steadily on her dark-indigo starry cushion while typing rapidly and enthusiastically on her mini silver-purple star laptop, fingers tapping the keyboard, head bobbing slightly with focus, blinking naturally, cat ears perked forward, fluffy cat tail swaying side to side. Cushion stays rock solid on the ground.
```

#### ② 敲代码时思考一下继续敲（文件名如 `coding_think.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow. Sitting steadily on her starry cushion with her laptop, the chibi lavender-haired catgirl pauses typing briefly to tilt her head at the screen with sparkling focused eyes, taps her chin quickly as an idea strikes, then eagerly resumes fast typing with a proud grin, returning smoothly to the exact starting frame.
```

---

### 4. 完成提醒欢呼池 `raw_videos/alert/`（参考图：`green_frames/idle_green.png`）

#### ① 开心跳跃欢呼（文件名如 `cheer.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no floating text or icons. The chibi lavender-haired catgirl bursts with joy, throws both arms up in a victory celebration, performs two cute energetic hops in place with sparkling purple and gold eyes and a big bright smile, hair and cat tail bouncing joyfully, then lands smoothly back to the exact starting pose.
```

#### ② 挥手招手喊主人来看（文件名如 `beckon.mp4`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no text. The chibi lavender-haired catgirl leans forward excitedly with sparkling eyes, enthusiastically waves both hands beckoning toward the viewer to get attention with a big proud smile, her cat ears bouncing happily, then settles smoothly back to the exact starting pose.
```

---

### 5. 拖拽浮空 / 零重力漂浮 `raw_videos/drag/`（参考图改用：`green_frames/idle_green.png`）

> 💡 避坑说明：用带泪花的 `error_green.png` 配「拎衣领 / 挣扎」词汇会误触 Flow 的安全审核；改用开心的 **`idle_green.png`** 做 **「魔法零重力开心浮空晃脚」**，既 100% 过审，拖着她在桌面飞起来也超契合反重力主题！

```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow. The cute stylized anime star mascot floats playfully in zero gravity in the center of the frame, gently bobbing weightlessly in mid-air, swinging her little boots lightly and happily like floating in outer space, arms outstretched gently for balance with a cheerful playful expression, wavy lavender hair and fluffy cat tail drifting softly in zero gravity. Smooth seamless loop, stays centered in frame.
```

---

### 6. 其余 5 个状态完整首尾帧配方（补齐后全状态 100% 真视频动画！）

#### ① 思考中 `raw_videos/thinking/`
- **参考图（首帧 + 尾帧）**：`green_frames/thinking_green.png`（传两张）
- **建议输出文件名**：`ponder.mp4`
- **Prompt**：
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no floating question marks or symbols. The cute stylized anime star mascot tilts her head thoughtfully with one finger resting on her chin, glances slightly upward while blinking slowly, her cat ears twitch curiously one after another, wavy lavender hair and fluffy cat tail sway gently, then smoothly returns to the exact starting frame.
```

#### ② 翻书查资料 `raw_videos/reading/`
- **参考图（首帧 + 尾帧）**：`green_frames/reading_green.png`（传两张）
- **建议输出文件名**：`flip_book.mp4`
- **Prompt**：
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow. Holding her open dark-indigo starry book with both hands, the cute stylized anime star mascot reads attentively with eyes scanning across the pages, gracefully turns one page with her right hand, gives a tiny curious nod of realization, blinks naturally, and returns smoothly to the exact starting reading pose.
```

#### ③ 摸头开心 `raw_videos/happy/`
- **参考图（首帧 + 尾帧）**：`green_frames/happy_green.png`（传两张）
- **建议输出文件名**：`purr_happy.mp4`
- **Prompt**：
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no floating hearts. The cute stylized anime star mascot keeps her eyes closed in blissful crescent smiles, curls both hands like cute kitty paws near her cheeks, tilts and nuzzles her head happily from side to side with rosy blush, her cat ears wiggle happily and her fluffy lavender cat tail wags joyfully high behind her, returning smoothly to the exact starting pose.
```

#### ④ 空闲打盹 `raw_videos/sleep/`
- **参考图（首帧 + 尾帧）**：`green_frames/happy_green.png`（传两张）
- **建议输出文件名**：`cozy_nap.mp4`
- **Prompt**：
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no Zzz text. The cute stylized anime star mascot stands drowsily swaying gently from side to side with peacefully closed eyes, takes slow deep sleepy breaths, her head nods down gently in a cute sleepy doze before bobbing softly back up, her wavy hair and cat tail relaxing softly, returning smoothly to the exact starting frame.
```
> 💡 若还想要「蜷坐抱星辰抱枕睡觉」变体，可只传 **1 张** `happy_green.png` 作首帧（去掉首尾帧那句），另存为 `pillow_nap.mp4` 丢进 `raw_videos/sleep/` 一起随机轮播！

#### ⑤ 报错小慌张 / 挠头委屈 `raw_videos/error/`
- **参考图（首帧 + 尾帧）**：`green_frames/thinking_green.png`（传两张——避开带泪花的 `error_green.png` 以免误触安全审核！）
- **建议输出文件名**：`oops_shrug.mp4`
- **Prompt**：
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, zero zoom, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no floating symbols. The cute stylized anime star mascot looks playfully puzzled and apologetic like she made a silly coding typo, lightly scratches the back of her head with one hand while her cat ears droop slightly with a comical sheepish expression, shrugs lightly, then perks her ears back up and returns smoothly to the exact starting pose.
```
