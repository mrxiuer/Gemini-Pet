import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

// Composites transparent 512x512 sprites onto pure #00FF00 16:9 (1280x720) green-screen frames
// ready for direct upload into Google Flow (Start Frame + End Frame seamless loops!).
// Usage:
//   swift make-green-frames.swift                          # default 7 core sprites
//   swift make-green-frames.swift <src.png> <dst.png>      # single custom sprite

func makeGreenFrame(srcPath: String, dstPath: String, width: Int = 1280, height: Int = 720, bottomRatio: Double = 0.05, sizeRatio: Double = 0.90) -> Bool {
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: srcPath) as CFURL, nil),
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        fputs("[green_frames] Failed to load \(srcPath)\n", stderr)
        return false
    }
    let cs = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: width * 4,
        space: cs,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
    ) else { return false }

    // Pure flat #00FF00 chroma green background
    ctx.setFillColor(red: 0.0, green: 1.0, blue: 0.0, alpha: 1.0)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

    // Draw sprite centered inside the 720x720 center square with safe top/bottom headroom
    ctx.interpolationQuality = .high
    let side = Double(height) * sizeRatio
    let drawX = (Double(width) - side) / 2.0
    let drawY = Double(height) * bottomRatio
    ctx.draw(img, in: CGRect(x: drawX, y: drawY, width: side, height: side))

    guard let outImg = ctx.makeImage(),
          let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: dstPath) as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        return false
    }
    CGImageDestinationAddImage(dest, outImg, nil)
    return CGImageDestinationFinalize(dest)
}

let args = CommandLine.arguments
if args.count >= 3 {
    let src = args[1]
    let dst = args[2]
    if makeGreenFrame(srcPath: src, dstPath: dst) {
        print("[green_frames] generated \(dst)")
    } else {
        exit(1)
    }
} else {
    let spritesDir = "/Users/chenchuanfeng/Project/Gemini-Pet/plugin/sidecars/pet_host/sprites"
    let outDir = "/Users/chenchuanfeng/Project/Gemini-Pet/green_frames"
    try? FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

    for name in ["idle", "thinking", "working", "reading", "alert", "error", "happy"] {
        let src = "\(spritesDir)/\(name).png"
        let dst = "\(outDir)/\(name)_green.png"
        if makeGreenFrame(srcPath: src, dstPath: dst) {
            print("[green_frames] generated \(dst)")
        }
    }
}
