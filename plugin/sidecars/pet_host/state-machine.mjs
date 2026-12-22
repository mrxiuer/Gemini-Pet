/**
 * 哈基米桌宠状态机 + 持久化设置管理
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DATA_DIR = path.join(os.homedir(), ".gemini", "antigravity", "gemini-pet");
export const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

export const DEFAULT_SETTINGS = {
  visible: true,
  alwaysOnTop: true,
  onlyWhenAntigravityActive: false,
  scale: 1.0,
  showBubbles: true,
  showStatusBadge: true,
  idleSleepSeconds: 180,
  enablePhysics: true,
  enableAutoPatrol: true,
  dndMode: false,
  position: null, // { x, y } in screen coordinates (bottom-left origin)
};

export const PET_STATES = [
  "idle",
  "thinking",
  "working",
  "reading",
  "alert",
  "error",
  "sleep",
  "happy",
  "drag",
];

const WORKING_TOOLS = new Set([
  "run_command",
  "write_file",
  "edit_file",
  "replace_file_content",
  "multi_replace_file_content",
  "write_to_file",
  "run_workflow",
  "invoke_subagent",
  "image_generator",
  "generate_image",
]);

const READING_TOOLS = new Set([
  "read_file",
  "view_file",
  "view_file_outline",
  "view_code_item",
  "grep_search",
  "find_by_name",
  "list_dir",
  "search_web",
  "read_url_content",
  "browser",
  "browser_subagent",
  "list_resources",
  "read_resource",
]);

const TOOL_LABELS = {
  run_command: "正在敲终端命令~",
  edit_file: "认真改代码中...",
  write_file: "正在写新文件啦！",
  read_file: "仔细翻阅代码~",
  search_web: "上网冲浪查资料中~",
  grep_search: "在项目里翻找线索...",
  find_by_name: "正在找文件位置~",
  invoke_subagent: "召唤小伙伴一起干活！",
  ask_question: "主人，我有问题想问你！",
  browser: "正在帮你逛网页~",
};

const STATE_BUBBLES = {
  idle: [
    "随时待命喵~ ✨",
    "今天也要一起写厉害的代码！",
    "有需要随时叫我呀~",
  ],
  thinking: [
    "嗯哼…让我想想怎么处理最稳妥！",
    "大脑高速运转中… ★",
    "正在梳理思路喵~",
  ],
  working: [
    "哒哒哒，努力干活中！",
    "正在全速推进任务喵~",
    "交给我吧，马上搞定！",
  ],
  reading: [
    "认真研读资料中… 📖",
    "让我仔细看看这段内容~",
    "翻翻文档找找灵感！",
  ],
  alert: [
    "搞定啦！主人快来看看~ ✨",
    "叮咚！任务已完成喵！",
    "报告主人，有新消息等你查收！",
  ],
  error: [
    "呜哇…刚刚卡了一下，别慌！",
    "好像遇到一点小状况喵…",
    "报错啦，主人快来看看吧！",
  ],
  sleep: [
    "呼噜呼噜… Zzz",
    "好安静呀，小眯一会儿…",
    "梦里也在写 bug-free 的代码…",
  ],
  happy: [
    "嘿嘿，最喜欢被主人摸头了~ ♥",
    "呼噜呼噜~ 能量瞬间满格！",
    "喵呜~ 再摸一下嘛！",
  ],
  drag: [
    "喵？！飞起来啦——",
    "哇哇哇，轻点拎人家嘛！",
    "要搬去新工位了吗？",
  ],
};

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export class PetStateMachine {
  constructor(onChange, { dataDir = DATA_DIR } = {}) {
    this.onChange = onChange;
    this.dataDir = dataDir;
    this.settingsFile = path.join(this.dataDir, "settings.json");
    this.settings = this.loadSettings();
    this.state = {
      mood: "idle",
      badge: "", // "", "!", "?", "zzz", "heart", "spark", "err"
      bubble: "哈基米上线啦！随时陪你干活喵~ ✨",
      bubbleUntil: Date.now() + 4500,
      unreadAlert: false,
      lastEvent: "boot",
      lastTool: "",
      lastConversationId: "",
      lastActivityAt: Date.now(),
      updatedAt: Date.now(),
      petCount: 0,
      manualPreview: false,
      statusDetail: "等待任务中",
    };

    this._idleTimer = setInterval(() => this.tick(), 5000);
    if (typeof this._idleTimer.unref === "function") this._idleTimer.unref();
  }

  destroy() {
    clearInterval(this._idleTimer);
  }

  ensureDataDir() {
    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(this.dataDir, 0o700);
    } catch {
      // ignore chmod failure on non-POSIX or restricted filesystems
    }
  }

  loadSettings() {
    try {
      this.ensureDataDir();
      if (fs.existsSync(this.settingsFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.settingsFile, "utf8"));
        return isPlainObject(parsed) ? { ...DEFAULT_SETTINGS, ...parsed } : { ...DEFAULT_SETTINGS };
      }
    } catch {
      // ignore corrupted file
    }
    return { ...DEFAULT_SETTINGS };
  }

  saveSettings() {
    try {
      this.ensureDataDir();
      const tmp = `${this.settingsFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.settings, null, 2), { encoding: "utf8", mode: 0o600 });
      fs.renameSync(tmp, this.settingsFile);
    } catch {
      // ignore write failure
    }
  }

  updateSettings(patch) {
    const safePatch = isPlainObject(patch) ? patch : {};
    const next = { ...this.settings };
    if (typeof safePatch.visible === "boolean") next.visible = safePatch.visible;
    if (typeof safePatch.alwaysOnTop === "boolean") next.alwaysOnTop = safePatch.alwaysOnTop;
    if (typeof safePatch.onlyWhenAntigravityActive === "boolean") {
      next.onlyWhenAntigravityActive = safePatch.onlyWhenAntigravityActive;
    }
    if (typeof safePatch.scale === "number" && Number.isFinite(safePatch.scale)) {
      next.scale = Math.max(0.6, Math.min(1.8, Math.round(safePatch.scale * 20) / 20));
    }
    if (typeof safePatch.showBubbles === "boolean") next.showBubbles = safePatch.showBubbles;
    if (typeof safePatch.showStatusBadge === "boolean") next.showStatusBadge = safePatch.showStatusBadge;
    if (typeof safePatch.enablePhysics === "boolean") next.enablePhysics = safePatch.enablePhysics;
    if (typeof safePatch.enableAutoPatrol === "boolean") next.enableAutoPatrol = safePatch.enableAutoPatrol;
    if (typeof safePatch.dndMode === "boolean") next.dndMode = safePatch.dndMode;
    if (typeof safePatch.idleSleepSeconds === "number" && Number.isFinite(safePatch.idleSleepSeconds)) {
      next.idleSleepSeconds = Math.max(30, Math.min(3600, Math.round(safePatch.idleSleepSeconds)));
    }
    if (safePatch.position === null) {
      next.position = null;
    } else if (
      safePatch.position &&
      typeof safePatch.position.x === "number" &&
      typeof safePatch.position.y === "number"
    ) {
      next.position = {
        x: Math.round(safePatch.position.x),
        y: Math.round(safePatch.position.y),
      };
    }

    this.settings = next;
    this.saveSettings();
    this.emit("settings");
    return this.settings;
  }

  getSnapshot() {
    return {
      settings: this.settings,
      state: this.state,
    };
  }

  emit(reason = "state") {
    this.state.updatedAt = Date.now();
    if (typeof this.onChange === "function") {
      this.onChange(reason, this.getSnapshot());
    }
  }

  setMood(mood, { badge = "", bubble = "", bubbleMs = 4500, unreadAlert, statusDetail, manualPreview = false } = {}) {
    if (!PET_STATES.includes(mood)) return;
    this.state.mood = mood;
    this.state.badge = badge;
    if (bubble) {
      this.state.bubble = bubble;
      this.state.bubbleUntil = Date.now() + bubbleMs;
    } else {
      this.state.bubble = "";
      this.state.bubbleUntil = 0;
    }
    if (typeof unreadAlert === "boolean") {
      this.state.unreadAlert = unreadAlert;
    }
    if (typeof statusDetail === "string") {
      this.state.statusDetail = statusDetail;
    }
    this.state.manualPreview = manualPreview;
    this.state.lastActivityAt = Date.now();
    this.emit("state");
  }

  handleHookEvent(payload = {}) {
    const safePayload = isPlainObject(payload) ? payload : {};
    const ev = String(safePayload.event || "");
    const now = Date.now();
    this.state.lastEvent = ev;
    this.state.lastActivityAt = now;
    this.state.manualPreview = false;
    if (safePayload.conversationId) {
      this.state.lastConversationId = safePayload.conversationId;
    }

    if (ev === "SessionStart") {
      this.setMood("idle", {
        badge: "spark",
        bubble: "新对话开启啦！一起加油喵~ ✨",
        bubbleMs: 4200,
        unreadAlert: false,
        statusDetail: "新会话已启动",
      });
      return;
    }

    if (ev === "PreInvocation") {
      // 如果刚执行完工具进入下一轮调用，不要把刚进入的 working 立刻硬闪成 thinking，
      // 首次调用或非活跃状态切 thinking
      const inv = Number(safePayload.invocationNum || 1);
      if (inv <= 1 || this.state.mood === "idle" || this.state.mood === "sleep" || this.state.mood === "alert") {
        this.setMood("thinking", {
          badge: "?",
          bubble: this.settings.dndMode ? "" : pick(STATE_BUBBLES.thinking),
          bubbleMs: 4500,
          unreadAlert: false,
          statusDetail: "模型思考中",
        });
      } else {
        this.setMood("working", {
          badge: "spark",
          bubble: "",
          unreadAlert: false,
          statusDetail: `正在执行第 ${inv} 轮推理`,
        });
      }
      return;
    }

    if (ev === "PostToolUse") {
      const toolName = String(safePayload.toolName || "").toLowerCase();
      const toolErr = String(safePayload.toolError || "").trim();
      this.state.lastTool = toolName;

      if (toolErr) {
        this.setMood("error", {
          badge: "err",
          bubble: this.settings.dndMode ? "" : `工具 ${toolName || "执行"} 出了一点小问题，正在处理…`,
          bubbleMs: 5500,
          unreadAlert: false,
          statusDetail: `工具报错：${toolName}`,
        });
        return;
      }

      if (toolName === "ask_question") {
        this.setMood("alert", {
          badge: "!",
          bubble: this.settings.dndMode ? "" : "主人！我有问题需要你选一下~",
          bubbleMs: 9000,
          unreadAlert: true,
          statusDetail: "等待你的回复",
        });
        return;
      }

      const customLabel = TOOL_LABELS[toolName];
      if (READING_TOOLS.has(toolName) || toolName.startsWith("browser")) {
        this.setMood("reading", {
          badge: "spark",
          bubble: this.settings.dndMode ? "" : customLabel || pick(STATE_BUBBLES.reading),
          bubbleMs: 4000,
          unreadAlert: false,
          statusDetail: `查阅中：${toolName}`,
        });
      } else if (WORKING_TOOLS.has(toolName)) {
        this.setMood("working", {
          badge: "spark",
          bubble: this.settings.dndMode ? "" : customLabel || pick(STATE_BUBBLES.working),
          bubbleMs: 4000,
          unreadAlert: false,
          statusDetail: `干活中：${toolName}`,
        });
      } else {
        this.setMood("working", {
          badge: "spark",
          bubble: this.settings.dndMode ? "" : customLabel || `正在调用 ${toolName || "工具"}~`,
          bubbleMs: 3800,
          unreadAlert: false,
          statusDetail: `执行中：${toolName || "工具"}`,
        });
      }
      return;
    }

    if (ev === "PostInvocation") {
      // 工具循环中间态：保持当前活跃状态，刷新活跃时间戳
      this.state.lastActivityAt = now;
      this.emit("state");
      return;
    }

    if (ev === "Stop") {
      const reason = String(safePayload.terminationReason || "NO_TOOL_CALL");
      const fullyIdle = safePayload.fullyIdle !== false;

      if (reason === "ERROR") {
        this.setMood("error", {
          badge: "!",
          bubble: "任务出错停下来啦，主人快来看看！",
          bubbleMs: 12000,
          unreadAlert: true,
          statusDetail: "任务异常终止",
        });
      } else if (reason === "USER_CANCELED") {
        this.setMood("idle", {
          badge: "",
          bubble: "好的，已经停下来休息啦~",
          bubbleMs: 3500,
          unreadAlert: false,
          statusDetail: "已取消任务",
        });
      } else if (!fullyIdle) {
        this.setMood("working", {
          badge: "spark",
          bubble: "后台任务还在运行中，我帮你盯着！",
          bubbleMs: 5000,
          unreadAlert: false,
          statusDetail: "后台任务运行中",
        });
      } else {
        this.setMood("alert", {
          badge: "!",
          bubble: this.settings.dndMode ? "" : pick(STATE_BUBBLES.alert),
          bubbleMs: 15000,
          unreadAlert: true,
          statusDetail: "任务已完成，等待查收！",
        });
      }
    }
  }

  handleInteraction(action, extra = {}) {
    this.state.manualPreview = false;

    if (action === "pet") {
      this.state.petCount += 1;
      const wasAlert = this.state.unreadAlert;
      this.setMood("happy", {
        badge: "heart",
        bubble: pick(STATE_BUBBLES.happy),
        bubbleMs: 4150,
        unreadAlert: false,
        statusDetail: wasAlert ? "已查收提醒 · 被摸头中" : `开心被摸头（累计 ${this.state.petCount} 次）`,
      });
      this._scheduleReturnToIdle(4150);
      return;
    }

    if (action === "poke") {
      const lines = [
        "戳我干嘛呀~ 我很认真的！",
        "嘿呀，痒痒的喵！",
        "再戳就要向你申请摸头补偿了哦~",
      ];
      this.setMood("thinking", {
        badge: "?",
        bubble: pick(lines),
        bubbleMs: 3000,
        unreadAlert: false,
        statusDetail: "被主人戳了一下",
      });
      this._scheduleReturnToIdle(3000);
      return;
    }

    if (action === "drag-start") {
      // 仅保留需要恢复的持久状态（未读提醒 / 正在干活）；happy、sleep、drag、error 等瞬态一律回到 idle
      const keepMoods = new Set(["alert", "working", "reading", "thinking"]);
      const isPokeThinking = this.state.mood === "thinking" && this.state.statusDetail === "被主人戳了一下";
      this._prevMoodBeforeDrag =
        !this.state.manualPreview && keepMoods.has(this.state.mood) && !isPokeThinking
          ? this.state.mood
          : "idle";
      this._prevBadgeBeforeDrag = this.state.badge;
      clearTimeout(this._returnTimer);
      this.setMood("drag", {
        badge: "",
        bubble: pick(STATE_BUBBLES.drag),
        bubbleMs: 3000,
        statusDetail: "被拎起来搬家啦",
      });
      return;
    }

    if (action === "drag-end") {
      const restoreMood = this._prevMoodBeforeDrag || "idle";
      const restoreBadge =
        restoreMood === "alert"
          ? "!"
          : restoreMood === "thinking"
            ? "?"
            : restoreMood === "working" || restoreMood === "reading"
              ? "spark"
              : "";
      this._prevMoodBeforeDrag = null;
      this.setMood(restoreMood, {
        badge: restoreBadge,
        bubble: "安全着陆喵~ ✨",
        bubbleMs: 2200,
        statusDetail: restoreMood === "alert" ? "任务已完成，等待查收！" : restoreMood === "idle" ? "等待任务中" : this.state.statusDetail,
      });
      return;
    }

    if (action === "dismiss-alert") {
      this.setMood("idle", {
        badge: "",
        bubble: "好耶，带你回反重力啦！",
        bubbleMs: 2200,
        unreadAlert: false,
        statusDetail: "等待任务中",
      });
      return;
    }

    if (action === "preview") {
      const safeExtra = isPlainObject(extra) ? extra : {};
      const mood = String(safeExtra.mood || "idle");
      const badgeMap = {
        idle: "",
        thinking: "?",
        working: "spark",
        reading: "spark",
        alert: "!",
        error: "err",
        sleep: "zzz",
        happy: "heart",
        drag: "",
      };
      this.setMood(mood, {
        badge: badgeMap[mood] || "",
        bubble: pick(STATE_BUBBLES[mood] || STATE_BUBBLES.idle),
        bubbleMs: 5000,
        unreadAlert: mood === "alert",
        statusDetail: `预览状态：${mood}`,
        manualPreview: true,
      });
    }
  }

  _scheduleReturnToIdle(delayMs) {
    clearTimeout(this._returnTimer);
    this._returnTimer = setTimeout(() => {
      if (this.state.mood === "happy" || (this.state.mood === "thinking" && this.state.statusDetail === "被主人戳了一下")) {
        this.setMood("idle", {
          badge: "",
          bubble: "",
          unreadAlert: false,
          statusDetail: "等待任务中",
        });
      }
    }, delayMs);
    if (typeof this._returnTimer.unref === "function") this._returnTimer.unref();
  }

  tick() {
    const now = Date.now();
    // 自动清理过期气泡
    if (this.state.bubble && this.state.bubbleUntil && now > this.state.bubbleUntil) {
      this.state.bubble = "";
      this.state.bubbleUntil = 0;
      this.emit("bubble-clear");
    }

    // 防止瞬态 happy / drag 因任何异常滞留超过 12 秒
    const elapsedSec = (now - this.state.lastActivityAt) / 1000;
    if (
      !this.state.manualPreview &&
      (this.state.mood === "happy" || this.state.mood === "drag") &&
      elapsedSec > 12
    ) {
      this.setMood("idle", {
        badge: "",
        bubble: "",
        unreadAlert: false,
        statusDetail: "等待任务中",
      });
      return;
    }

    // 防止异常卡在 working/thinking 超过 6 分钟未收到 Stop
    if (
      !this.state.manualPreview &&
      (this.state.mood === "thinking" || this.state.mood === "working" || this.state.mood === "reading") &&
      elapsedSec > 360
    ) {
      this.setMood("idle", {
        badge: "",
        bubble: "",
        unreadAlert: false,
        statusDetail: "等待任务中",
      });
      return;
    }

    // 长时间空闲进入打盹状态（不覆盖未读提醒 alert）
    if (
      !this.state.manualPreview &&
      !this.state.unreadAlert &&
      this.state.mood === "idle" &&
      elapsedSec >= this.settings.idleSleepSeconds
    ) {
      this.setMood("sleep", {
        badge: "zzz",
        bubble: this.settings.dndMode ? "" : pick(STATE_BUBBLES.sleep),
        bubbleMs: 4500,
        unreadAlert: false,
        statusDetail: "空闲小憩中",
      });
    }
  }
}
