import Cocoa
import Darwin
import WebKit

// MARK: - Custom Non-Activating Transparent Floating Panel

final class PetPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }

    init(contentRect: NSRect) {
        super.init(
            contentRect: contentRect,
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        self.isOpaque = false
        self.backgroundColor = .clear
        self.hasShadow = false
        self.level = .floating
        self.hidesOnDeactivate = false
        self.isReleasedWhenClosed = false
        self.isMovable = false
        self.isMovableByWindowBackground = false
        self.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        self.ignoresMouseEvents = false
    }
}

final class TransparentWebView: WKWebView {
    override var isOpaque: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

// MARK: - App Configuration

struct LaunchConfig {
    let petURL: URL
    let bridgeBaseURL: URL
    let token: String
    let parentPid: pid_t
    let watchAntigravity: Bool
}

struct BridgeFileData {
    let token: String
    let port: Int?
}

func defaultBridgeFilePath() -> String {
    return FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".gemini/antigravity/gemini-pet/bridge.json")
        .path
}

func readTokenFromStdin() -> String? {
    guard isatty(STDIN_FILENO) == 0 else { return nil }
    var pfd = pollfd(fd: STDIN_FILENO, events: Int16(POLLIN), revents: 0)
    let ready = poll(&pfd, 1, 200)
    guard ready > 0, (pfd.revents & Int16(POLLIN)) != 0 else { return nil }

    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard !data.isEmpty,
          let obj = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any],
          let tok = obj["token"] as? String,
          !tok.isEmpty else {
        return nil
    }
    return tok
}

func readBridgeFile(at path: String) -> BridgeFileData? {
    let fd = open(path, O_RDONLY | O_NOFOLLOW)
    guard fd >= 0 else { return nil }
    defer { close(fd) }

    var st = stat()
    guard fstat(fd, &st) == 0 else { return nil }
    guard (st.st_mode & S_IFMT) == S_IFREG else {
        fputs("[GeminiPetOverlay] refusing non-regular bridge file: \(path)\n", stderr)
        return nil
    }
    guard st.st_uid == getuid() else {
        fputs("[GeminiPetOverlay] refusing bridge file not owned by current UID: \(path)\n", stderr)
        return nil
    }
    guard (st.st_mode & (S_IRWXG | S_IRWXO)) == 0 else {
        fputs("[GeminiPetOverlay] refusing bridge file with overly permissive mode: \(path)\n", stderr)
        return nil
    }

    let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: false)
    let data = handle.readDataToEndOfFile()
    guard !data.isEmpty,
          let obj = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any],
          let tok = obj["token"] as? String,
          !tok.isEmpty else {
        return nil
    }
    let port = obj["port"] as? Int
    return BridgeFileData(token: tok, port: port)
}

func buildAuthenticatedURL(base: URL, path: String, token: String) -> URL? {
    guard var components = URLComponents(url: base, resolvingAgainstBaseURL: true) else {
        return nil
    }
    components.path = path
    if !token.isEmpty {
        components.queryItems = [URLQueryItem(name: "token", value: token)]
    }
    return components.url
}

func parseArgs() -> LaunchConfig {
    let args = CommandLine.arguments
    var urlStr = ""
    var bridgeStr = ""
    var bridgeFilePath = defaultBridgeFilePath()
    var parentPid: pid_t = 0
    var watchAntigravity = false

    var i = 1
    while i < args.count {
        let a = args[i]
        switch a {
        case "--url":
            if i + 1 < args.count { urlStr = args[i + 1]; i += 1 }
        case "--bridge":
            if i + 1 < args.count { bridgeStr = args[i + 1]; i += 1 }
        case "--bridge-file":
            if i + 1 < args.count { bridgeFilePath = args[i + 1]; i += 1 }
        case "--parent-pid":
            if i + 1 < args.count { parentPid = pid_t(Int32(args[i + 1]) ?? 0); i += 1 }
        case "--watch-antigravity":
            watchAntigravity = true
        default:
            break
        }
        i += 1
    }

    var token = readTokenFromStdin() ?? ""
    var bridgeData: BridgeFileData? = nil
    if token.isEmpty || bridgeStr.isEmpty {
        bridgeData = readBridgeFile(at: bridgeFilePath)
        if token.isEmpty, let fileTok = bridgeData?.token {
            token = fileTok
        }
    }

    if bridgeStr.isEmpty, let port = bridgeData?.port {
        bridgeStr = "http://127.0.0.1:\(port)"
    }

    let petPath: String
    if !urlStr.isEmpty, let parsedPath = URLComponents(string: urlStr)?.path, !parsedPath.isEmpty {
        petPath = parsedPath
    } else {
        petPath = "/pet/"
    }

    guard let bridgeURL = URL(string: bridgeStr),
          let petURL = buildAuthenticatedURL(base: bridgeURL, path: petPath, token: token) else {
        fputs("Usage: GeminiPetOverlay --bridge <http://127.0.0.1:port> [--url <pet-url>] [--bridge-file <path>] [--parent-pid <pid>] [--watch-antigravity]\n", stderr)
        exit(1)
    }

    if token.isEmpty {
        fputs("[GeminiPetOverlay] warning: no bridge token loaded from stdin or \(bridgeFilePath)\n", stderr)
    }

    return LaunchConfig(
        petURL: petURL,
        bridgeBaseURL: bridgeURL,
        token: token,
        parentPid: parentPid,
        watchAntigravity: watchAntigravity
    )
}

// MARK: - App Delegate

final class PetAppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, NSWindowDelegate {
    let config: LaunchConfig
    var panel: PetPanel!
    var webView: TransparentWebView!
    var controlWindow: NSWindow?
    var controlWebView: WKWebView?
    var statusItem: NSStatusItem!

    // Menu items
    var statusLineItem: NSMenuItem!
    var toggleVisibleItem: NSMenuItem!
    var alwaysOnTopItem: NSMenuItem!
    var onlyActiveItem: NSMenuItem!

    // Runtime settings
    var userVisible: Bool = true
    var alwaysOnTop: Bool = true
    var onlyWhenAntigravityActive: Bool = false
    var enablePhysics: Bool = true
    var enableAutoPatrol: Bool = true
    var currentScale: CGFloat = 1.0
    var savedPosition: NSPoint? = nil
    var currentStatusText: String = "等待任务中"

    // Drag & velocity sampling
    var isDragging: Bool = false
    var dragStartMouse: NSPoint = .zero
    var dragStartOrigin: NSPoint = .zero
    var dragSamples: [(t: TimeInterval, pt: NSPoint)] = []
    var dragMonitor: Any?
    var upMonitor: Any?

    // Physics simulation (60Hz throw, gravity, screen-edge bounce)
    var physTimer: Timer?
    var physVel: CGPoint = .zero
    var physLastTick: TimeInterval = 0

    // Autonomous bottom-edge walking patrol (60Hz smooth glide)
    var walkTimer: Timer?
    var walkDir: CGFloat = -1
    var walkSpeed: CGFloat = 54
    var walkRemaining: CGFloat = 0
    var walkLastTick: TimeInterval = 0

    // Subtle global cursor tracking (20Hz) for Live2D-style head look
    var cursorTimer: Timer?

    // Lifecycle watchers
    var parentWatchSource: DispatchSourceProcess?
    var sigTermSource: DispatchSourceSignal?
    var sigIntSource: DispatchSourceSignal?
    var antigravityLivenessTimer: Timer?

    // Base panel frame at scale = 1.0
    let baseWidth: CGFloat = 236
    let baseHeight: CGFloat = 256

    init(config: LaunchConfig) {
        self.config = config
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)

        setupLifecycleGuards()
        setupStatusBar()
        setupPanelAndWebView()
        setupWorkspaceObservers()
        startCursorTracker()
    }

    // MARK: Lifecycle Guards (Triple Anti-Zombie Insurance)

    func setupLifecycleGuards() {
        signal(SIGTERM, SIG_IGN)
        signal(SIGINT, SIG_IGN)

        let termSrc = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
        termSrc.setEventHandler { [weak self] in self?.shutdownCleanly() }
        termSrc.resume()
        self.sigTermSource = termSrc

        let intSrc = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
        intSrc.setEventHandler { [weak self] in self?.shutdownCleanly() }
        intSrc.resume()
        self.sigIntSource = intSrc

        if config.parentPid > 1 {
            if kill(config.parentPid, 0) != 0 {
                shutdownCleanly()
                return
            }
            let procSrc = DispatchSource.makeProcessSource(
                identifier: config.parentPid,
                eventMask: .exit,
                queue: .main
            )
            procSrc.setEventHandler { [weak self] in self?.shutdownCleanly() }
            procSrc.resume()
            self.parentWatchSource = procSrc
        }

        if config.watchAntigravity {
            antigravityLivenessTimer = Timer.scheduledTimer(withTimeInterval: 3.0, repeats: true) { [weak self] _ in
                guard let self = self else { return }
                if !self.isAntigravityRunning() {
                    self.shutdownCleanly()
                }
            }
        }
    }

    func isAntigravityApp(_ app: NSRunningApplication) -> Bool {
        let bid = (app.bundleIdentifier ?? "").lowercased()
        let name = (app.localizedName ?? "").lowercased()
        let exe = (app.executableURL?.lastPathComponent ?? "").lowercased()
        return bid.contains("antigravity") || name == "antigravity" || name.hasPrefix("antigravity ") || exe == "antigravity"
    }

    func isAntigravityRunning() -> Bool {
        NSWorkspace.shared.runningApplications.contains { isAntigravityApp($0) && !$0.isTerminated }
    }

    func isAntigravityFrontmost() -> Bool {
        guard let front = NSWorkspace.shared.frontmostApplication else { return false }
        if front.processIdentifier == ProcessInfo.processInfo.processIdentifier { return true }
        return isAntigravityApp(front)
    }

    func shutdownCleanly() {
        antigravityLivenessTimer?.invalidate()
        cursorTimer?.invalidate()
        stopPhysics()
        stopWalk(notifyJS: false)
        if let m = dragMonitor { NSEvent.removeMonitor(m); dragMonitor = nil }
        if let m = upMonitor { NSEvent.removeMonitor(m); upMonitor = nil }
        NSApp.terminate(nil)
    }

    // MARK: Workspace Observers

    func setupWorkspaceObservers() {
        let nc = NSWorkspace.shared.notificationCenter
        nc.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.applyVisibilityAndLevel()
        }

        if config.watchAntigravity {
            nc.addObserver(
                forName: NSWorkspace.didTerminateApplicationNotification,
                object: nil,
                queue: .main
            ) { [weak self] note in
                guard let self = self else { return }
                if let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication,
                   self.isAntigravityApp(app),
                   !self.isAntigravityRunning() {
                    self.shutdownCleanly()
                }
            }
        }
    }

    // MARK: Native Compact Control Center Window

    func openControlCenterWindow() {
        if let win = controlWindow {
            win.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
            return
        }

        guard let url = buildAuthenticatedURL(base: config.bridgeBaseURL, path: "/panel/", token: config.token) else { return }

        let rect = NSRect(x: 0, y: 0, width: 392, height: 640)
        let win = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Gemini 哈基米 · 控制中心"
        win.center()
        win.isReleasedWhenClosed = false
        win.minSize = NSSize(width: 340, height: 480)
        win.delegate = self

        let wk = WKWebView(frame: rect)
        wk.autoresizingMask = [.width, .height]
        wk.load(URLRequest(url: url))
        win.contentView = wk

        controlWindow = win
        controlWebView = wk

        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    // MARK: Menu Bar Status Item

    func createMenuBarIcon() -> NSImage {
        let size = NSSize(width: 18, height: 18)
        let img = NSImage(size: size, flipped: false) { rect in
            NSColor.labelColor.setFill()
            let path = NSBezierPath()
            let cx = rect.midX
            let cy = rect.midY
            let rOut: CGFloat = 7.6
            let rIn: CGFloat = 2.1
            path.move(to: NSPoint(x: cx, y: cy + rOut))
            path.curve(to: NSPoint(x: cx + rOut, y: cy), controlPoint1: NSPoint(x: cx + rIn * 0.4, y: cy + rIn), controlPoint2: NSPoint(x: cx + rIn, y: cy + rIn * 0.4))
            path.curve(to: NSPoint(x: cx, y: cy - rOut), controlPoint1: NSPoint(x: cx + rIn, y: cy - rIn * 0.4), controlPoint2: NSPoint(x: cx + rIn * 0.4, y: cy - rIn))
            path.curve(to: NSPoint(x: cx - rOut, y: cy), controlPoint1: NSPoint(x: cx - rIn * 0.4, y: cy - rIn), controlPoint2: NSPoint(x: cx - rIn, y: cy - rIn * 0.4))
            path.curve(to: NSPoint(x: cx, y: cy + rOut), controlPoint1: NSPoint(x: cx - rIn, y: cy + rIn * 0.4), controlPoint2: NSPoint(x: cx - rIn * 0.4, y: cy + rIn))
            path.close()
            path.fill()
            let dot = NSBezierPath(ovalIn: NSRect(x: cx + 4.4, y: cy + 4.2, width: 2.6, height: 2.6))
            dot.fill()
            return true
        }
        img.isTemplate = true
        return img
    }

    func setupStatusBar() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let btn = statusItem.button {
            btn.image = createMenuBarIcon()
            btn.toolTip = "Gemini 哈基米桌宠"
        }

        let menu = NSMenu()
        statusLineItem = NSMenuItem(title: "哈基米 · 等待任务中", action: nil, keyEquivalent: "")
        statusLineItem.isEnabled = false
        menu.addItem(statusLineItem)
        menu.addItem(.separator())

        let openCtrlItem = NSMenuItem(title: "打开控制中心…", action: #selector(onMenuOpenControl), keyEquivalent: ",")
        openCtrlItem.target = self
        menu.addItem(openCtrlItem)

        toggleVisibleItem = NSMenuItem(title: "隐藏桌宠", action: #selector(onMenuToggleVisible), keyEquivalent: "")
        toggleVisibleItem.target = self
        menu.addItem(toggleVisibleItem)

        menu.addItem(.separator())

        alwaysOnTopItem = NSMenuItem(title: "全桌面置顶", action: #selector(onMenuAlwaysOnTop), keyEquivalent: "")
        alwaysOnTopItem.target = self
        alwaysOnTopItem.state = .on
        menu.addItem(alwaysOnTopItem)

        onlyActiveItem = NSMenuItem(title: "仅反重力在前台时显示", action: #selector(onMenuOnlyActive), keyEquivalent: "")
        onlyActiveItem.target = self
        onlyActiveItem.state = .off
        menu.addItem(onlyActiveItem)

        menu.addItem(.separator())

        let resetPosItem = NSMenuItem(title: "回到右下角默认位置", action: #selector(onMenuResetPos), keyEquivalent: "")
        resetPosItem.target = self
        menu.addItem(resetPosItem)

        let focusItem = NSMenuItem(title: "切换到 Antigravity", action: #selector(onMenuFocusAntigravity), keyEquivalent: "")
        focusItem.target = self
        menu.addItem(focusItem)

        statusItem.menu = menu
    }

    func refreshMenuState() {
        statusLineItem.title = "哈基米 · \(currentStatusText)"
        toggleVisibleItem.title = userVisible ? "隐藏桌宠" : "显示桌宠"
        alwaysOnTopItem.state = (!onlyWhenAntigravityActive && alwaysOnTop) ? .on : .off
        onlyActiveItem.state = onlyWhenAntigravityActive ? .on : .off
    }

    @objc func onMenuOpenControl() { openControlCenterWindow() }

    @objc func onMenuToggleVisible() {
        userVisible.toggle()
        applyVisibilityAndLevel()
        refreshMenuState()
        postSettingsToBridge(["visible": userVisible])
    }

    @objc func onMenuAlwaysOnTop() {
        onlyWhenAntigravityActive = false
        alwaysOnTop = true
        applyVisibilityAndLevel()
        refreshMenuState()
        postSettingsToBridge(["onlyWhenAntigravityActive": false, "alwaysOnTop": true])
    }

    @objc func onMenuOnlyActive() {
        onlyWhenAntigravityActive = true
        alwaysOnTop = true
        applyVisibilityAndLevel()
        refreshMenuState()
        postSettingsToBridge(["onlyWhenAntigravityActive": true, "alwaysOnTop": true])
    }

    @objc func onMenuResetPos() {
        stopPhysics()
        stopWalk(notifyJS: true)
        savedPosition = nil
        moveToDefaultPosition()
        postSettingsToBridge(["position": NSNull()])
    }

    @objc func onMenuFocusAntigravity() { focusAntigravityWindow() }

    // MARK: Screen Geometry Helpers

    func currentScreen(for origin: NSPoint, size: NSSize) -> NSScreen? {
        let center = NSPoint(x: origin.x + size.width / 2, y: origin.y + size.height / 2)
        return NSScreen.screens.first(where: { $0.frame.contains(center) }) ?? NSScreen.main ?? NSScreen.screens.first
    }

    func panelSize(for scale: CGFloat) -> NSSize {
        let clamped = max(0.6, min(1.8, scale))
        return NSSize(width: round(baseWidth * clamped), height: round(baseHeight * clamped))
    }

    func defaultOrigin(for size: NSSize) -> NSPoint {
        let screen = NSScreen.main ?? NSScreen.screens.first
        let vf = screen?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        return NSPoint(x: round(vf.maxX - size.width - 16), y: round(vf.minY + 4))
    }

    func floorBounds(for size: NSSize) -> (minX: CGFloat, maxX: CGFloat, minY: CGFloat, maxY: CGFloat) {
        let vf = currentScreen(for: panel?.frame.origin ?? .zero, size: size)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        return (
            minX: vf.minX - size.width * 0.14,
            maxX: vf.maxX - size.width * 0.86,
            minY: vf.minY + 2,
            maxY: vf.maxY - size.height * 0.72
        )
    }

    func clampOrigin(_ origin: NSPoint, size: NSSize) -> NSPoint {
        let b = floorBounds(for: size)
        return NSPoint(
            x: round(max(b.minX, min(b.maxX, origin.x))),
            y: round(max(b.minY, min(b.maxY, origin.y)))
        )
    }

    func moveToDefaultPosition() {
        let size = panelSize(for: currentScale)
        let origin = defaultOrigin(for: size)
        panel.setFrame(NSRect(origin: origin, size: size), display: true, animate: true)
    }

    // MARK: Panel & WKWebView Setup

    func setupPanelAndWebView() {
        let initSize = panelSize(for: currentScale)
        let initOrigin = defaultOrigin(for: initSize)
        panel = PetPanel(contentRect: NSRect(origin: initOrigin, size: initSize))

        let wkConfig = WKWebViewConfiguration()
        wkConfig.userContentController.add(self, name: "petHost")
        wkConfig.mediaTypesRequiringUserActionForPlayback = []
        wkConfig.preferences.setValue(true, forKey: "developerExtrasEnabled")

        webView = TransparentWebView(frame: NSRect(origin: .zero, size: initSize), configuration: wkConfig)
        webView.autoresizingMask = [.width, .height]
        webView.setValue(false, forKey: "drawsBackground")
        webView.wantsLayer = true
        webView.layer?.backgroundColor = NSColor.clear.cgColor
        webView.navigationDelegate = self

        panel.contentView = webView
        webView.load(URLRequest(url: config.petURL))

        applyVisibilityAndLevel()
    }

    func applyVisibilityAndLevel() {
        guard panel != nil else { return }
        if !userVisible {
            stopWalk(notifyJS: false)
            panel.orderOut(nil)
            return
        }
        if onlyWhenAntigravityActive {
            if isAntigravityFrontmost() {
                panel.level = .floating
                panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
                panel.orderFrontRegardless()
            } else {
                panel.orderOut(nil)
            }
        } else {
            panel.level = alwaysOnTop ? .floating : .normal
            panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
            panel.orderFrontRegardless()
        }
    }

    func applySettings(_ dict: [String: Any]) {
        if let v = dict["visible"] as? Bool { userVisible = v }
        if let a = dict["alwaysOnTop"] as? Bool { alwaysOnTop = a }
        if let o = dict["onlyWhenAntigravityActive"] as? Bool { onlyWhenAntigravityActive = o }
        if let p = dict["enablePhysics"] as? Bool { enablePhysics = p }
        if let w = dict["enableAutoPatrol"] as? Bool {
            enableAutoPatrol = w
            if !w { stopWalk(notifyJS: true) }
        }
        if let s = dict["scale"] as? Double {
            let newScale = CGFloat(max(0.6, min(1.8, s)))
            if abs(newScale - currentScale) > 0.005 {
                let oldFrame = panel.frame
                currentScale = newScale
                let newSize = panelSize(for: currentScale)
                let newOrigin = clampOrigin(
                    NSPoint(x: oldFrame.midX - newSize.width / 2, y: oldFrame.minY),
                    size: newSize
                )
                panel.setFrame(NSRect(origin: newOrigin, size: newSize), display: true, animate: false)
            }
        }
        if dict["position"] is NSNull {
            savedPosition = nil
            moveToDefaultPosition()
        } else if let pos = dict["position"] as? [String: Any],
                  let px = pos["x"] as? Double,
                  let py = pos["y"] as? Double {
            let newPt = NSPoint(x: px, y: py)
            if !isDragging && physTimer == nil && walkTimer == nil {
                let clamped = clampOrigin(newPt, size: panel.frame.size)
                if savedPosition == nil || hypot(panel.frame.origin.x - clamped.x, panel.frame.origin.y - clamped.y) > 2 {
                    savedPosition = clamped
                    panel.setFrameOrigin(clamped)
                }
            }
        }

        applyVisibilityAndLevel()
        refreshMenuState()
    }

    // MARK: Subtle Global Cursor Tracker (20Hz)

    func startCursorTracker() {
        cursorTimer = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in
            guard let self = self, self.userVisible, self.panel != nil, self.panel.isVisible else { return }
            let mouse = NSEvent.mouseLocation
            let f = self.panel.frame
            // Head center is approximately (midX, minY + height * 0.44)
            let headX = f.midX
            let headY = f.minY + f.height * 0.44
            let dx = max(-1.0, min(1.0, (mouse.x - headX) / 420.0))
            let dy = max(-1.0, min(1.0, (mouse.y - headY) / 360.0))
            self.webView.evaluateJavaScript(
                String(format: "window.__petCursorOffset && window.__petCursorOffset(%.3f, %.3f);", dx, dy),
                completionHandler: nil
            )
        }
    }

    // MARK: Native Smooth Dragging + Throw Velocity Sampling

    func beginNativeDrag() {
        if isDragging { return }
        stopPhysics()
        stopWalk(notifyJS: true)
        isDragging = true
        dragStartMouse = NSEvent.mouseLocation
        dragStartOrigin = panel.frame.origin
        dragSamples = [(CACurrentMediaTime(), dragStartMouse)]

        dragMonitor = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDragged]) { [weak self] event in
            self?.updateNativeDrag()
            return event
        }
        upMonitor = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseUp]) { [weak self] event in
            self?.endNativeDrag()
            return event
        }
    }

    func updateNativeDrag() {
        guard isDragging else { return }
        let now = CACurrentMediaTime()
        let cur = NSEvent.mouseLocation
        dragSamples.append((now, cur))
        dragSamples.removeAll { now - $0.t > 0.09 }

        let dx = cur.x - dragStartMouse.x
        let dy = cur.y - dragStartMouse.y
        let next = clampOrigin(
            NSPoint(x: dragStartOrigin.x + dx, y: dragStartOrigin.y + dy),
            size: panel.frame.size
        )
        panel.setFrameOrigin(next)

        // Feed instantaneous horizontal drag velocity to JS for real pendulum lag
        let vel = computeReleaseVelocity()
        webView.evaluateJavaScript(
            String(format: "window.__petDragVelocity && window.__petDragVelocity(%.1f, %.1f);", vel.x, vel.y),
            completionHandler: nil
        )
    }

    func computeReleaseVelocity() -> CGPoint {
        guard dragSamples.count >= 2, let first = dragSamples.first, let last = dragSamples.last else {
            return .zero
        }
        let dt = max(0.012, last.t - first.t)
        let vx = max(-2200, min(2200, (last.pt.x - first.pt.x) / dt))
        let vy = max(-2200, min(2200, (last.pt.y - first.pt.y) / dt))
        return CGPoint(x: vx, y: vy)
    }

    func endNativeDrag() {
        guard isDragging else { return }
        isDragging = false
        if let m = dragMonitor { NSEvent.removeMonitor(m); dragMonitor = nil }
        if let m = upMonitor { NSEvent.removeMonitor(m); upMonitor = nil }

        let vel = computeReleaseVelocity()
        dragSamples.removeAll()

        let b = floorBounds(for: panel.frame.size)
        let speed = hypot(vel.x, vel.y)
        let aboveFloor = panel.frame.origin.y > b.minY + 18

        if enablePhysics && (speed > 210 || aboveFloor) {
            startPhysics(initialVel: vel)
            webView.evaluateJavaScript("window.__petNativeDragEnded && window.__petNativeDragEnded(true);", completionHandler: nil)
        } else {
            let finalOrigin = clampOrigin(panel.frame.origin, size: panel.frame.size)
            panel.setFrameOrigin(finalOrigin)
            savedPosition = finalOrigin
            postSettingsToBridge(["position": ["x": Int(finalOrigin.x), "y": Int(finalOrigin.y)]])
            webView.evaluateJavaScript("window.__petNativeDragEnded && window.__petNativeDragEnded(false);", completionHandler: nil)
        }
    }

    // MARK: 60Hz Throw / Gravity / Edge Bounce Physics

    func startPhysics(initialVel: CGPoint) {
        stopPhysics()
        physVel = initialVel
        physLastTick = CACurrentMediaTime()

        physTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] _ in
            self?.stepPhysics()
        }
    }

    func stopPhysics() {
        physTimer?.invalidate()
        physTimer = nil
        physVel = .zero
    }

    func stepPhysics() {
        let now = CACurrentMediaTime()
        let dt = CGFloat(min(0.035, max(0.004, now - physLastTick)))
        physLastTick = now

        let gravity: CGFloat = -2100.0
        let bounceRestitution: CGFloat = 0.46
        let wallRestitution: CGFloat = 0.62

        physVel.y += gravity * dt
        physVel.x *= pow(0.992, dt * 60.0)

        var origin = panel.frame.origin
        origin.x += physVel.x * dt
        origin.y += physVel.y * dt

        let b = floorBounds(for: panel.frame.size)
        var bouncedWall = false
        var hitFloorSpeed: CGFloat = 0

        if origin.x < b.minX {
            origin.x = b.minX
            physVel.x = abs(physVel.x) * wallRestitution
            bouncedWall = true
        } else if origin.x > b.maxX {
            origin.x = b.maxX
            physVel.x = -abs(physVel.x) * wallRestitution
            bouncedWall = true
        }

        if origin.y > b.maxY {
            origin.y = b.maxY
            physVel.y = -abs(physVel.y) * bounceRestitution
            bouncedWall = true
        }

        if origin.y <= b.minY {
            origin.y = b.minY
            if physVel.y < -140 {
                hitFloorSpeed = abs(physVel.y)
                physVel.y = abs(physVel.y) * bounceRestitution
                physVel.x *= 0.82
            } else {
                physVel.y = 0
                physVel.x *= pow(0.84, dt * 60.0)
            }
        }

        panel.setFrameOrigin(NSPoint(x: round(origin.x), y: round(origin.y)))

        if bouncedWall {
            webView.evaluateJavaScript("window.__petPhysicsEvent && window.__petPhysicsEvent('wall');", completionHandler: nil)
        } else if hitFloorSpeed > 260 {
            webView.evaluateJavaScript(
                String(format: "window.__petPhysicsEvent && window.__petPhysicsEvent('bounce', %.0f);", hitFloorSpeed),
                completionHandler: nil
            )
        }

        // Feed air tilt velocity while airborne
        if origin.y > b.minY + 2 {
            webView.evaluateJavaScript(
                String(format: "window.__petDragVelocity && window.__petDragVelocity(%.1f, %.1f);", physVel.x * 0.7, physVel.y),
                completionHandler: nil
            )
        }

        // Settle check
        if origin.y <= b.minY + 0.5 && abs(physVel.y) < 12 && abs(physVel.x) < 14 {
            stopPhysics()
            let finalOrigin = NSPoint(x: round(origin.x), y: round(b.minY))
            panel.setFrameOrigin(finalOrigin)
            savedPosition = finalOrigin
            postSettingsToBridge(["position": ["x": Int(finalOrigin.x), "y": Int(finalOrigin.y)]])
            webView.evaluateJavaScript("window.__petPhysicsEvent && window.__petPhysicsEvent('land');", completionHandler: nil)
        }
    }

    // MARK: 60Hz Smooth Autonomous Desktop Roaming

    func startWalk(dir: CGFloat, distance: CGFloat, speed: CGFloat) {
        guard enableAutoPatrol, userVisible, !isDragging, physTimer == nil else { return }
        let b = floorBounds(for: panel.frame.size)
        // Only patrol when resting near the bottom floor
        if panel.frame.origin.y > b.minY + 36 {
            webView.evaluateJavaScript("window.__petWalkDone && window.__petWalkDone();", completionHandler: nil)
            return
        }
        stopWalk(notifyJS: false)

        // Pick a valid direction with room to walk
        var chosenDir: CGFloat = dir >= 0 ? 1 : -1
        if chosenDir < 0 && panel.frame.origin.x <= b.minX + 60 { chosenDir = 1 }
        if chosenDir > 0 && panel.frame.origin.x >= b.maxX - 60 { chosenDir = -1 }

        walkDir = chosenDir
        walkSpeed = max(32, min(110, speed))
        walkRemaining = max(60, min(420, distance))
        walkLastTick = CACurrentMediaTime()

        webView.evaluateJavaScript(
            String(format: "window.__petWalkDir && window.__petWalkDir(%d);", chosenDir > 0 ? 1 : -1),
            completionHandler: nil
        )

        walkTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] _ in
            self?.stepWalk()
        }
    }

    func stepWalk() {
        guard userVisible, !isDragging, physTimer == nil else {
            stopWalk(notifyJS: true)
            return
        }
        let now = CACurrentMediaTime()
        let dt = CGFloat(min(0.04, max(0.004, now - walkLastTick)))
        walkLastTick = now

        let step = min(walkRemaining, walkSpeed * dt)
        let b = floorBounds(for: panel.frame.size)
        var origin = panel.frame.origin
        origin.x += walkDir * step
        walkRemaining -= step

        if origin.x <= b.minX + 12 {
            origin.x = b.minX + 12
            walkDir = 1
            webView.evaluateJavaScript("window.__petWalkDir && window.__petWalkDir(1);", completionHandler: nil)
        } else if origin.x >= b.maxX - 12 {
            origin.x = b.maxX - 12
            walkDir = -1
            webView.evaluateJavaScript("window.__petWalkDir && window.__petWalkDir(-1);", completionHandler: nil)
        }

        panel.setFrameOrigin(NSPoint(x: round(origin.x), y: round(origin.y)))

        if walkRemaining <= 0.5 {
            let finalPt = panel.frame.origin
            stopWalk(notifyJS: true)
            savedPosition = finalPt
            postSettingsToBridge(["position": ["x": Int(finalPt.x), "y": Int(finalPt.y)]])
        }
    }

    func stopWalk(notifyJS: Bool) {
        let wasWalking = walkTimer != nil
        walkTimer?.invalidate()
        walkTimer = nil
        walkRemaining = 0
        if wasWalking && notifyJS {
            webView.evaluateJavaScript("window.__petWalkDone && window.__petWalkDone();", completionHandler: nil)
        }
    }

    // MARK: Focus Antigravity

    func focusAntigravityWindow() {
        if let app = NSWorkspace.shared.runningApplications.first(where: { isAntigravityApp($0) && !$0.isTerminated }) {
            app.unhide()
            if #available(macOS 14.0, *) {
                app.activate(options: [.activateAllWindows])
            } else {
                app.activate(options: [.activateIgnoringOtherApps, .activateAllWindows])
            }
        }
    }

    // MARK: Bridge HTTP Helper

    func postSettingsToBridge(_ body: [String: Any]) {
        guard let url = URL(string: "/api/settings", relativeTo: config.bridgeBaseURL) else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !config.token.isEmpty {
            req.setValue(config.token, forHTTPHeaderField: "X-Pet-Token")
        }
        req.httpBody = try? JSONSerialization.data(withJSONObject: body, options: [])
        URLSession.shared.dataTask(with: req).resume()
    }

    // MARK: WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "petHost",
              let payload = message.body as? [String: Any],
              let type = payload["type"] as? String else { return }

        switch type {
        case "syncSnapshot":
            if let settings = payload["settings"] as? [String: Any] {
                applySettings(settings)
            }
            if let st = payload["state"] as? [String: Any],
               let detail = st["statusDetail"] as? String {
                currentStatusText = detail
                refreshMenuState()
            }
        case "dragStart":
            beginNativeDrag()
        case "dragMove":
            updateNativeDrag()
        case "dragEnd":
            endNativeDrag()
        case "walkStart":
            let dir = CGFloat((payload["dir"] as? Double) ?? -1)
            let dist = CGFloat((payload["distance"] as? Double) ?? 180)
            let spd = CGFloat((payload["speed"] as? Double) ?? 54)
            startWalk(dir: dir, distance: dist, speed: spd)
        case "walkStop":
            stopWalk(notifyJS: false)
        case "openControlCenter":
            openControlCenterWindow()
        case "focusAntigravity":
            focusAntigravityWindow()
        case "resetPosition":
            onMenuResetPos()
        case "hidePet":
            userVisible = false
            applyVisibilityAndLevel()
            refreshMenuState()
            postSettingsToBridge(["visible": false])
        default:
            break
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fputs("[GeminiPetOverlay] navigation error: \(error.localizedDescription)\n", stderr)
    }
}

// MARK: - Main Entry

let launchConfig = parseArgs()
let app = NSApplication.shared
let delegate = PetAppDelegate(config: launchConfig)
app.delegate = delegate
app.run()
