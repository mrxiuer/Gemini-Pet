# Gemini 哈基米 · 拓展动作提示词库（参考 `dsh-pet` 精选 28 款）

借鉴了 [`PC2005-cloud/dsh-pet`](https://github.com/PC2005-cloud/dsh-pet) 最受欢迎的两大核心配方，并专门针对 **Google Flow（4 秒 / 96 帧）** 和 **Gemini 哈基米（星辰紫发异瞳猫娘）** 做了节奏压缩与安全过审适配：

1. **「无 → 有 → 无」魔法道具闭环**：所有带道具（奶茶、小火锅、Token 饼干、魔方、小提琴等）的动作，首尾帧一律传 **干净的 `idle_green.png`（传两张）**——道具在开头 `0.5s` 伴随星光凭空凝聚出现，结尾 `0.5s` 化作星光消散，这样任意几十段待机视频随机互相拼接都 **100% 零跳帧**！
2. **10% 居中安全区 + 零横移**：所有动作与道具都约束在中心正方形安全区内（双脚锚定中心），自动避开 16:9 角落水印且绝不裁切呆毛/猫尾/道具。
3. **全员安全过审措辞**：统一使用 `cute stylized anime star mascot`，无哭泣/受伤/挣扎词汇。

> 💡 **快速导入方法**：下载 `.mp4` 后按下方「建议文件名」保存（或直接留在 `~/Downloads` 告诉我），放到 `raw_videos/<对应状态>/`，跑一句 `node scripts/build-videos.mjs` 即可自动增量转码并热加载到运行中的桌宠！

---

## ⭐ 第一批推荐：零道具高成功率（`raw_videos/idle/`，首尾帧均传 `idle_green.png`）

无道具、AI 出片一次过率最高，建议先刷这几个！

### 1. 原地 360° 转圈展示裙摆 — `spin_showcase.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep full character strictly centered inside the middle square with 15% green margin on all sides. Standing on the exact center spot without shifting left or right, the cute stylized anime star mascot cheerfully performs one graceful smooth 360-degree twirl in place like showing off her starry outfit, her frilly indigo skirt, wavy lavender hair, and fluffy cat tail flaring out playfully as she spins, then lands facing forward with a sweet proud smile and cute wink, returning smoothly to the exact starting frame.
```

### 2. 悠闲哼歌打拍子 — `hum_music.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no floating text or symbols, keep full character centered with generous green margin. Anchored on the center spot, the cute stylized anime star mascot happily hums a gentle tune with her eyes softly closed in relaxed smiles, swaying her head and shoulders rhythmically left and right, lightly tapping one toe and wagging her fluffy lavender cat tail in tempo, then opening her heterochromia eyes warmly back to the exact starting pose.
```

### 3. 优雅提裙屈膝礼 — `curtsy_bow.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep full character centered with generous margin. Standing on the exact center spot, the cute stylized anime star mascot lightly pinches both sides of her frilly starry indigo skirt, bends her knees in a polite adorable chibi curtsy bow with a charming tilted head and cheerful wink, holds briefly, then smoothly stands back up and lowers her hands to the exact starting standing pose.
```

### 4. 好奇扑玩自己的猫尾（哈基米专属） — `tail_play.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep full character centered with generous margin. Staying anchored on the center spot without translating away, the cute stylized anime star mascot turns her head playfully to notice her own fluffy lavender cat tail swaying beside her, playfully pats and briefly hugs the fluffy tail tip with both little hands and bright amused eyes, giggles happily, then lets her tail swing back and turns neatly back to the exact starting pose.
```

### 5. 站着打瞌睡突然惊醒 — `doze_wake.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no text, keep full character centered with generous margin. On the center spot, the cute stylized anime star mascot grows drowsy with half-closed eyelids and slowly nods her head downward in a tiny sleepy doze, then abruptly perks up in comical mild surprise with cat ears popping straight up and wide sparkling eyes, gives a tiny embarrassed giggle while lightly patting her cheeks, and smoothly returns to the exact starting standing pose.
```

### 6. 俏皮轻敲屏幕互动 — `tap_screen.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep full character centered with generous margin. Keeping her feet on the center spot, the cute stylized anime star mascot leans slightly toward the viewer with curious sparkling purple and golden eyes, raises one tiny hand to playfully knock twice against an invisible glass screen in front of her, tilts her head with a sweet grin waiting for a reply, then leans smoothly back to the exact starting standing pose.
```

### 7. 轻快摇摆小舞蹈 — `sway_dance.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep full character centered with generous margin. Staying firmly on the center spot, the cute stylized anime star mascot does an adorable energetic chibi idol sway dance in place, alternating cute raised kitty-paw arm waves left and right while lightly bouncing her knees to a lively beat, her wavy lavender hair, starry skirt, and fluffy tail swaying joyfully, then cleanly finishes back in the exact starting pose.
```

### 8. 召唤闪耀 Gemini 四角星（招牌必杀！） — `star_magic.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep character and all magic effects strictly inside the center square with 15% green margin. First and last frames have NO props or sparkles. On the center spot, the cute stylized anime star mascot playfully raises both hands like casting cute magic; a tiny glowing iridescent pastel four-pointed star materializes right above her palms, spins brightly with soft golden-lavender sparkles as she beams proudly, then dissolves cleanly back into tiny fading glints while she lowers her hands to the exact starting pose.
```

---

## 🍜 第二批推荐：吃货与趣味道具闭环（`raw_videos/idle/`，首尾帧均传 `idle_green.png`）

全部严格内置 **「星光凝聚出现 → 趣味互动 → 星光消散」** 闭环！

### 9. 大口吃发光 Token 小星星（AI 桌宠灵魂梗！） — `eat_token.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no text, keep everything centered inside the middle square. First and last frames have NO props. Standing in place, a cute shiny golden-violet four-pointed star cookie gently fades in between the cute stylized anime star mascot's hands; she takes a big delighted bite munching happily with puffed rosy cheeks and sparkling crescent eyes until the star cookie finishes dissolving into happy sparkles, then wipes her smile and returns cleanly to the exact starting standing pose.
```

### 10. 快乐吸珍珠奶茶 — `milk_tea.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep everything centered inside the middle square. First and last frames have NO props. Standing on the center spot, a cute miniature pastel lavender boba milk tea cup with a straw sparkles into her hands; the cute stylized anime star mascot holds it with both paws, takes a happy sip through the straw with blissfully closed smiling eyes and soft rosy blush, then the cup softly sparkles away out of sight as she lowers her hands to the exact starting pose.
```

### 11. 偷吃小鱼干被抓包 — `snack_caught.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep everything centered inside the middle square. First and last frames have NO props. On the center spot, a tiny cute fish-shaped biscuit fades into the anime star mascot's hand; she nibbles it sneakily with happy squinting eyes, suddenly notices the viewer watching and widens her eyes in cute comical surprise, swiftly hides the snack behind her back as it fades away in tiny sparkles, smiles sheepishly pretending nothing happened, and returns smoothly to the exact starting pose.
```

### 12. 迷你小火锅（`dsh-pet` 经典爆款！） — `hotpot.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep character and miniature prop strictly centered inside the middle square with 15% green margin. First and last frames have NO props. Standing directly behind center, a tiny chibi hovering steaming hotpot bowl materializes in front of the anime star mascot's waist; she cheerfully lifts one tiny cute dumpling with chopsticks, blows on it gently and eats it with blissful sparkling eyes, then the miniature hotpot and chopsticks fade smoothly away into soft glints as she returns to the exact starting pose.
```

### 13. 开心舔冰淇淋 — `ice_cream.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep everything centered. First and last frames have NO props. A cute miniature pastel purple-and-pink swirl ice cream cone softly materializes in the anime star mascot's hand; she happily licks it once with joyful smiling crescent eyes and swaying cat tail, then the ice cream cone fades cleanly away in gentle sparkles as she returns to the exact starting standing pose.
```

### 14. 专心玩发光小魔方 — `rubiks_cube.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep everything centered. First and last frames have NO props. A cute miniature pastel puzzle cube sparkles into existence in front of the anime star mascot; she focuses intently while twisting the cube quickly twice with both little hands, holds it up briefly with a proud happy grin when solved, and the cube fades cleanly away into tiny sparkles as she settles back to the exact starting pose.
```

### 15. 照小镜子整理呆毛与星发卡 — `mirror_check.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep everything centered. First and last frames have NO props. A cute miniature starry hand mirror fades into the anime star mascot's left hand; she peeks happily into the mirror while gently patting her iridescent four-pointed star hairpin and curved ahoge hair strand with her right hand, smiles proudly with a cute wink, then the mirror sparkles away smoothly back to the exact starting pose.
```

### 16. 吹彩虹星星泡泡 — `blow_bubbles.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep all bubbles strictly inside the middle square. First and last frames have NO props or bubbles. A tiny star-shaped bubble wand sparkles into the anime star mascot's hand; she gently blows through it sending three delicate translucent pastel bubbles drifting upward within the frame as she watches them delightedly, then the bubbles pop softly and the wand fades away back to the exact starting pose.
```

### 17. 拉迷你星空小提琴 — `violin.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep everything centered. First and last frames have NO props. A cute miniature dark-indigo starry violin and tiny bow materialize softly in the anime star mascot's hands; she closes her eyes gracefully and plays a short expressive melody swaying gently with the music, then lowers the violin as it dissolves smoothly into soft sparkles returning to the exact starting pose.
```

### 18. 悠闲摇小团扇纳凉 — `paper_fan.mp4`
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep everything centered. First and last frames have NO props. A cute pastel starry round hand fan sparkles into the anime star mascot's right hand; she leisurely fans herself three times with a relaxed pleased smile as the gentle breeze softly flutters her lavender hair bangs and ribbons, then the fan fades away into tiny glints returning to the exact starting pose.
```

---

## ♥ 第三批：点击 / 摸头互动变体（`raw_videos/happy/`）

> 💡 这几段**首尾帧传 `happy_green.png` 或 `idle_green.png` 都可以**（下面已标注各自最合适的参考图）。

### 19. 害羞捂脸从指缝偷看 — `shy_blush.mp4`（首尾帧：`idle_green.png`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep centered with generous margin. On the center spot, the cute stylized anime star mascot suddenly blushes bright rosy pink, raises both little hands shyly to cover her cheeks while gently wiggling side to side in bashful delight, playfully peeks through with one sparkling eye smiling, then lowers her hands cleanly back to the exact starting pose.
```

### 20. 被挠痒咯咯笑 — `giggle_tickle.mp4`（首尾帧：`happy_green.png`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep centered. On the center spot, the cute stylized anime star mascot scrunches her shoulders cutely with blissful closed crescent eyes, giggles joyfully while wiggling her kitty-paw hands near her chin and wagging her fluffy lavender cat tail super fast behind her, then relaxes smoothly back to the exact starting smiling pose.
```

### 21. 傲娇叉腰小哼一声 — `tsundere_hmph.mp4`（首尾帧：`idle_green.png`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep centered. On the center spot without shifting sideways, the cute stylized anime star mascot puts both hands on her hips in a playful comical tsundere pose, puffs her cheeks slightly and turns her head haughtily to one side with closed eyes going "hmph!", then sneaks a cheerful amused glance back with a tiny smile and smoothly returns to the exact starting pose.
```

---

## 💻 第四批：干活 / 提醒 / 报错 / 走路 / 睡觉升级

### 22. 干活：写代码喝咖啡续命 — `raw_videos/working/sip_coffee.mp4`（首尾帧：`working_green.png`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep cushion rock solid on the ground. First and last frames have NO coffee cup. Sitting on her starry cushion with her laptop, the cute stylized anime star mascot pauses typing briefly as a tiny starry coffee mug fades into her left hand; she takes one energized cozy sip with happy sparkling eyes, the mug softly fades away, and she energetically resumes tapping the laptop keyboard returning to the exact starting frame.
```

### 23. 干活：拿星辰笔轻快记笔记 — `raw_videos/working/take_notes.mp4`（首尾帧：`working_green.png`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, cushion stays stationary. First and last frames have NO extra pen. Sitting on her starry cushion in front of her laptop, the cute stylized anime star mascot gazes thoughtfully at the laptop screen, conjures a tiny glowing feather stylus in her right hand to jot quick cheerful notes in mid-air with little light glints, nods happily as the stylus fades away, and returns to the exact starting frame.
```

### 24. 提醒：元气敬礼报告完成 — `raw_videos/alert/salute_done.mp4`（首尾帧：`idle_green.png`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no text. On the center spot, the cute stylized anime star mascot stands up tall proudly, snaps a super cute cheerful playful salute with her right hand beside her forehead and a bright confident wink, her cat ears and ahoge perking crisply with her tail lifted high, then smoothly relaxes back to the exact starting pose.
```

### 25. 报错：气鼓鼓原地跺小靴子（纯萌版） — `raw_videos/error/tiny_stomp.mp4`（首尾帧：`thinking_green.png`）
```text
Use the attached image as BOTH the exact first frame and the exact last frame to create a 100% seamless 4-second loop. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no text. On the center spot, the cute stylized anime star mascot playfully puffs out her cheeks like she found a cheeky coding bug, puts her hands in tiny determined fists by her sides, does two tiny comical cute stomps with her Mary Jane boots in place while her cat ears bounce, lets out a determined sigh, and returns smoothly to the exact starting pose.
```

### 26. 走路：欢快蹦跳小碎步 — `raw_videos/walk/skip_walk.mp4`（**只传 1 张首帧**：`idle_green.png`）
```text
Start from the character in the attached image and create a seamless looping walk cycle. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep full character strictly centered in the middle square. The cute stylized anime star mascot turns three-quarter view facing right and skips cheerfully in place on a treadmill with light joyful little bouncy chibi steps, arms swinging happily, starry skirt, wavy lavender hair, and fluffy cat tail bouncing rhythmically. Seamless loop.
```

### 27. 走路：搞笑螃蟹横着走（`dsh-pet` 名场面！） — `raw_videos/walk/crab_walk.mp4`（**只传 1 张首帧**：`idle_green.png`）
```text
Start from the character in the attached image and create a seamless looping playful cycle. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, keep centered in frame. Facing forward toward the viewer, the cute stylized anime star mascot holds both little hands up playfully snapping like tiny cute crab pincers while doing a comical rhythmic side-stepping crab-walk shuffle in place on a treadmill, grinning mischievously with swaying hair and tail. Seamless funny loop.
```

### 28. 睡觉升级：真正蜷坐抱星辰抱枕呼呼睡（彻底区分 `happy`！） — `raw_videos/sleep/pillow_nap.mp4`（**只传 1 张首帧**：`happy_green.png`）
```text
Start from the character in the attached image. 2D Japanese cel-shaded anime game sprite animation, locked static tripod camera, zero camera movement, pure solid flat chroma key bright green background (#00FF00), no floor shadow, no Zzz text, keep full character centered near the bottom of the middle square. The cute stylized anime star mascot sits down cozily on the ground tucking her legs neatly to the side, hugging a big soft pastel-lavender plush four-pointed star pillow against her chest, resting her cheek peacefully on the pillow with serenely closed sleeping eyes, breathing very slowly and softly with her fluffy cat tail curled warmly around her.
```

---

## ⚖️ 推荐权重参考（`plugin/sidecars/pet_host/animations/playlist.json`）

等你把喜欢的视频都生成导入后，按「**主力自然待机权重高、大道具彩蛋权重低**」来配最耐看（不会一直疯狂吃火锅😄）：

```json
{
  "idle": {
    "breathe": 12,
    "look_around": 4,
    "hum_music": 3,
    "stretch": 2.5,
    "yawn": 2,
    "spin_showcase": 2,
    "curtsy_bow": 1.5,
    "tail_play": 2,
    "doze_wake": 1.5,
    "tap_screen": 1.5,
    "sway_dance": 1.5,
    "star_magic": 1.5,
    "eat_token": 1.5,
    "milk_tea": 1.2,
    "snack_caught": 1.2,
    "rubiks_cube": 1,
    "mirror_check": 1,
    "hotpot": 0.8,
    "ice_cream": 0.8,
    "blow_bubbles": 0.8,
    "violin": 0.8,
    "paper_fan": 0.8
  },
  "happy": {
    "purr_happy": 3,
    "shy_blush": 2,
    "giggle_tickle": 2,
    "tsundere_hmph": 1.5
  },
  "walk": {
    "stroll": 4,
    "float_walk": 2.5,
    "skip_walk": 2,
    "crab_walk": 1
  },
  "working": {
    "typing": 4,
    "coding_think": 2.5,
    "sip_coffee": 1.5,
    "take_notes": 1.5
  },
  "alert": {
    "cheer": 2,
    "beckon": 2,
    "salute_done": 2
  },
  "error": {
    "oops_shrug": 2,
    "tiny_stomp": 2
  }
}
```
