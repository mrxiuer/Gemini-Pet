import Foundation
import CoreGraphics
import CoreImage
import ImageIO
import UniformTypeIdentifiers
import Vision

struct RGBA {
    var r: UInt8
    var g: UInt8
    var b: UInt8
    var a: UInt8
}

func loadCGImage(from url: URL) -> CGImage? {
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(src, 0, nil)
}

func savePNG(_ image: CGImage, to url: URL) -> Bool {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        return false
    }
    CGImageDestinationAddImage(dest, image, nil)
    return CGImageDestinationFinalize(dest)
}

func generateVisionMask(for cgImage: CGImage, width: Int, height: Int) -> [Float]? {
    if #available(macOS 14.0, *) {
        let request = VNGenerateForegroundInstanceMaskRequest()
        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        do {
            try handler.perform([request])
            guard let result = request.results?.first else { return nil }
            let pixelBuffer = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
            CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
            defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly) }

            let maskW = CVPixelBufferGetWidth(pixelBuffer)
            let maskH = CVPixelBufferGetHeight(pixelBuffer)
            let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
            let fmt = CVPixelBufferGetPixelFormatType(pixelBuffer)
            guard let baseAddr = CVPixelBufferGetBaseAddress(pixelBuffer) else { return nil }

            var out = [Float](repeating: 1.0, count: width * height)
            if fmt == kCVPixelFormatType_OneComponent32Float {
                let floatStride = bytesPerRow / MemoryLayout<Float>.size
                let ptr = baseAddr.assumingMemoryBound(to: Float.self)
                for y in 0..<height {
                    let my = min(maskH - 1, (y * maskH) / height)
                    for x in 0..<width {
                        let mx = min(maskW - 1, (x * maskW) / width)
                        out[y * width + x] = ptr[my * floatStride + mx]
                    }
                }
                return out
            } else if fmt == kCVPixelFormatType_OneComponent8 {
                let ptr = baseAddr.assumingMemoryBound(to: UInt8.self)
                for y in 0..<height {
                    let my = min(maskH - 1, (y * maskH) / height)
                    for x in 0..<width {
                        let mx = min(maskW - 1, (x * maskW) / width)
                        out[y * width + x] = Float(ptr[my * bytesPerRow + mx]) / 255.0
                    }
                }
                return out
            }
        } catch {
            fputs("[cutout] Vision mask warning: \(error.localizedDescription)\n", stderr)
        }
    }
    return nil
}

func distToColor(_ r: UInt8, _ g: UInt8, _ b: UInt8, _ br: Int, _ bg: Int, _ bb: Int) -> Int {
    let dr = abs(Int(r) - br)
    let dg = abs(Int(g) - bg)
    let db = abs(Int(b) - bb)
    return max(dr, max(dg, db))
}

func processSprite(inputURL: URL, outputURL: URL, canvasSize: Int = 512, bottomPad: Int = 26, contentMaxRatio: Double = 0.88) -> Bool {
    guard let srcImg = loadCGImage(from: inputURL) else {
        fputs("[cutout] Failed to load \(inputURL.path)\n", stderr)
        return false
    }

    let w = srcImg.width
    let h = srcImg.height
    let total = w * h

    var pixels = [UInt8](repeating: 0, count: total * 4)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: &pixels,
        width: w,
        height: h,
        bitsPerComponent: 8,
        bytesPerRow: w * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
    ) else {
        return false
    }
    ctx.draw(srcImg, in: CGRect(x: 0, y: 0, width: w, height: h))

    // Un-premultiply if needed and sample corner background color
    var bgR = 0, bgG = 0, bgB = 0, samples = 0
    let corners = [(2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3), (w / 2, 2), (2, h / 2), (w - 3, h / 2)]
    for (cx, cy) in corners {
        let idx = (cy * w + cx) * 4
        bgR += Int(pixels[idx])
        bgG += Int(pixels[idx + 1])
        bgB += Int(pixels[idx + 2])
        samples += 1
    }
    bgR /= max(1, samples)
    bgG /= max(1, samples)
    bgB /= max(1, samples)

    // 1. Border flood-fill across near-background pixels (stops cleanly at anime lineart)
    var isBg = [Bool](repeating: false, count: total)
    var queue = [Int]()
    queue.reserveCapacity(total / 2)

    let bgThreshold = 28

    @inline(__always)
    func isNearBg(_ idx: Int) -> Bool {
        let p = idx * 4
        let r = pixels[p], g = pixels[p + 1], b = pixels[p + 2], a = pixels[p + 3]
        if a < 16 { return true }
        let d = distToColor(r, g, b, bgR, bgG, bgB)
        // Also require low saturation when background is white/gray so pastel hair isn't eaten
        let maxC = max(Int(r), max(Int(g), Int(b)))
        let minC = min(Int(r), min(Int(g), Int(b)))
        let sat = maxC - minC
        return d <= bgThreshold && sat <= 24
    }

    for x in 0..<w {
        let top = x
        if !isBg[top] && isNearBg(top) { isBg[top] = true; queue.append(top) }
        let bot = (h - 1) * w + x
        if !isBg[bot] && isNearBg(bot) { isBg[bot] = true; queue.append(bot) }
    }
    for y in 0..<h {
        let left = y * w
        if !isBg[left] && isNearBg(left) { isBg[left] = true; queue.append(left) }
        let right = y * w + (w - 1)
        if !isBg[right] && isNearBg(right) { isBg[right] = true; queue.append(right) }
    }

    var head = 0
    while head < queue.count {
        let cur = queue[head]
        head += 1
        let cx = cur % w
        let cy = cur / w

        if cx > 0 {
            let n = cur - 1
            if !isBg[n] && isNearBg(n) { isBg[n] = true; queue.append(n) }
        }
        if cx + 1 < w {
            let n = cur + 1
            if !isBg[n] && isNearBg(n) { isBg[n] = true; queue.append(n) }
        }
        if cy > 0 {
            let n = cur - w
            if !isBg[n] && isNearBg(n) { isBg[n] = true; queue.append(n) }
        }
        if cy + 1 < h {
            let n = cur + w
            if !isBg[n] && isNearBg(n) { isBg[n] = true; queue.append(n) }
        }
    }

    // 2. Use Apple Vision foreground mask ONLY to punch out enclosed pure-white holes (e.g., between legs/arms)
    if let vMask = generateVisionMask(for: srcImg, width: w, height: h) {
        for idx in 0..<total {
            if !isBg[idx] && vMask[idx] < 0.08 {
                let p = idx * 4
                let r = pixels[p], g = pixels[p + 1], b = pixels[p + 2]
                let d = distToColor(r, g, b, bgR, bgG, bgB)
                let sat = max(Int(r), max(Int(g), Int(b))) - min(Int(r), min(Int(g), Int(b)))
                if d <= 20 && sat <= 16 {
                    isBg[idx] = true
                }
            }
        }
    }

    // 3. Remove small disconnected noise islands (e.g. stray floating dots) - keep only largest components > 0.3% area
    var compId = [Int](repeating: -1, count: total)
    var compSizes = [Int]()
    var fgQueue = [Int]()
    fgQueue.reserveCapacity(total / 2)

    for idx in 0..<total {
        if isBg[idx] || compId[idx] != -1 { continue }
        let cid = compSizes.count
        compId[idx] = cid
        fgQueue.removeAll(keepingCapacity: true)
        fgQueue.append(idx)
        var qh = 0
        while qh < fgQueue.count {
            let cur = fgQueue[qh]
            qh += 1
            let cx = cur % w
            let cy = cur / w
            let neighbors = [
                cx > 0 ? cur - 1 : -1,
                cx + 1 < w ? cur + 1 : -1,
                cy > 0 ? cur - w : -1,
                cy + 1 < h ? cur + w : -1
            ]
            for n in neighbors where n >= 0 {
                if !isBg[n] && compId[n] == -1 {
                    compId[n] = cid
                    fgQueue.append(n)
                }
            }
        }
        compSizes.append(fgQueue.count)
    }

    if let maxSize = compSizes.max() {
        let minKeep = max(120, maxSize / 80) // keep main character + any nearby props (e.g., laptop/book/bubble) if big enough
        for idx in 0..<total {
            let cid = compId[idx]
            if cid >= 0 && compSizes[cid] < minKeep {
                isBg[idx] = true
            }
        }
    }

    // 4. Compute alpha with 2-pass anti-aliased edge decontamination (removes white halo around dark anime lineart)
    var alpha = [Float](repeating: 1.0, count: total)
    for idx in 0..<total {
        if isBg[idx] { alpha[idx] = 0.0 }
    }

    // Find 1px & 2px frontier touching background
    var edgeDist = [Int](repeating: 99, count: total)
    for y in 0..<h {
        for x in 0..<w {
            let idx = y * w + x
            if isBg[idx] { edgeDist[idx] = 0; continue }
            var touchesBg = false
            for dy in -1...1 {
                for dx in -1...1 {
                    let nx = x + dx, ny = y + dy
                    if nx >= 0 && nx < w && ny >= 0 && ny < h && isBg[ny * w + nx] {
                        touchesBg = true
                    }
                }
            }
            if touchesBg { edgeDist[idx] = 1 }
        }
    }
    for y in 0..<h {
        for x in 0..<w {
            let idx = y * w + x
            if edgeDist[idx] <= 1 { continue }
            for dy in -1...1 {
                for dx in -1...1 {
                    let nx = x + dx, ny = y + dy
                    if nx >= 0 && nx < w && ny >= 0 && ny < h && edgeDist[ny * w + nx] == 1 {
                        edgeDist[idx] = 2
                    }
                }
            }
        }
    }

    // Decontaminate white fringe on edge pixels
    var outPixels = [UInt8](repeating: 0, count: total * 4)
    for idx in 0..<total {
        let p = idx * 4
        if isBg[idx] {
            outPixels[p] = 0; outPixels[p + 1] = 0; outPixels[p + 2] = 0; outPixels[p + 3] = 0
            continue
        }
        var r = Float(pixels[p])
        var g = Float(pixels[p + 1])
        var b = Float(pixels[p + 2])
        var a: Float = 1.0

        if edgeDist[idx] == 1 || edgeDist[idx] == 2 {
            let d = Float(distToColor(pixels[p], pixels[p + 1], pixels[p + 2], bgR, bgG, bgB))
            let sat = Float(max(Int(pixels[p]), max(Int(pixels[p + 1]), Int(pixels[p + 2]))) - min(Int(pixels[p]), min(Int(pixels[p + 1]), Int(pixels[p + 2]))))
            // Soft ramp for light anti-aliased fringe blended with white background
            if edgeDist[idx] == 1 && d < 95 && sat < 38 {
                a = max(0.0, min(1.0, (d - 16.0) / 79.0))
                if a > 0.05 && a < 0.99 {
                    // Unblend white background: C_obs = a * C_fg + (1 - a) * C_bg
                    r = max(0, min(255, (r - (1.0 - a) * Float(bgR)) / a))
                    g = max(0, min(255, (g - (1.0 - a) * Float(bgG)) / a))
                    b = max(0, min(255, (b - (1.0 - a) * Float(bgB)) / a))
                }
            } else if edgeDist[idx] == 2 && d < 45 && sat < 24 {
                a = max(0.35, min(1.0, d / 45.0))
            }
        }

        // Store premultiplied RGBA
        outPixels[p] = UInt8(max(0, min(255, Int((r * a).rounded()))))
        outPixels[p + 1] = UInt8(max(0, min(255, Int((g * a).rounded()))))
        outPixels[p + 2] = UInt8(max(0, min(255, Int((b * a).rounded()))))
        outPixels[p + 3] = UInt8(max(0, min(255, Int((a * 255.0).rounded()))))
    }

    // 5. Find tight bounding box
    var minX = w, minY = h, maxX = -1, maxY = -1
    for y in 0..<h {
        for x in 0..<w {
            let a = outPixels[(y * w + x) * 4 + 3]
            if a > 20 {
                if x < minX { minX = x }
                if x > maxX { maxX = x }
                if y < minY { minY = y }
                if y > maxY { maxY = y }
            }
        }
    }
    guard maxX >= minX && maxY >= minY else {
        fputs("[cutout] Empty foreground after cutout for \(inputURL.path)\n", stderr)
        return false
    }

    guard let cleanCtx = CGContext(
        data: &outPixels,
        width: w,
        height: h,
        bitsPerComponent: 8,
        bytesPerRow: w * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
    ), let fullClean = cleanCtx.makeImage() else {
        return false
    }

    let cropRect = CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1)
    guard let cropped = fullClean.cropping(to: cropRect) else { return false }

    // 6. Place centered horizontally, bottom-aligned on unified canvasSize x canvasSize transparent canvas
    guard let outCtx = CGContext(
        data: nil,
        width: canvasSize,
        height: canvasSize,
        bitsPerComponent: 8,
        bytesPerRow: canvasSize * 4,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
    ) else { return false }

    outCtx.interpolationQuality = .high
    let maxW = Double(canvasSize) * contentMaxRatio
    let maxH = Double(canvasSize - bottomPad) * contentMaxRatio
    let scale = min(maxW / Double(cropped.width), maxH / Double(cropped.height))
    let drawW = Double(cropped.width) * scale
    let drawH = Double(cropped.height) * scale
    let drawX = (Double(canvasSize) - drawW) / 2.0
    // In CoreGraphics, y=0 is bottom! So bottomPad puts feet consistently at y = bottomPad from bottom.
    let drawY = Double(bottomPad)

    outCtx.draw(cropped, in: CGRect(x: drawX, y: drawY, width: drawW, height: drawH))
    guard let finalImg = outCtx.makeImage() else { return false }

    let ok = savePNG(finalImg, to: outputURL)
    if ok {
        print("[cutout] \(inputURL.lastPathComponent) -> \(outputURL.lastPathComponent) (crop \(cropped.width)x\(cropped.height) -> \(Int(drawW))x\(Int(drawH)) on \(canvasSize)x\(canvasSize))")
    }
    return ok
}

let args = CommandLine.arguments
if args.count < 3 {
    fputs("Usage: cutout <input.png> <output.png> [canvasSize=512]\n", stderr)
    exit(1)
}
let inputURL = URL(fileURLWithPath: args[1])
let outputURL = URL(fileURLWithPath: args[2])
let canvasSize = args.count >= 4 ? (Int(args[3]) ?? 512) : 512
if !processSprite(inputURL: inputURL, outputURL: outputURL, canvasSize: canvasSize) {
    exit(2)
}
