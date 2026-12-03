import Foundation
import AVFoundation
import CoreImage
import CoreGraphics
import VideoToolbox

// Native macOS green-screen / white-screen MP4 -> HEVC-with-Alpha .mov converter (zero ffmpeg/python dependencies)

func chromaKeyFrame(_ pixelBuffer: CVPixelBuffer, outWidth: Int, outHeight: Int, keyMode: String) -> CVPixelBuffer? {
    CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly) }

    let srcW = CVPixelBufferGetWidth(pixelBuffer)
    let srcH = CVPixelBufferGetHeight(pixelBuffer)
    let srcBpr = CVPixelBufferGetBytesPerRow(pixelBuffer)
    guard let srcBase = CVPixelBufferGetBaseAddress(pixelBuffer) else { return nil }
    let srcPtr = srcBase.assumingMemoryBound(to: UInt8.self)

    var outBuf: CVPixelBuffer?
    let attrs: [String: Any] = [
        kCVPixelBufferCGImageCompatibilityKey as String: true,
        kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
        kCVPixelBufferIOSurfacePropertiesKey as String: [:]
    ]
    let status = CVPixelBufferCreate(
        kCFAllocatorDefault,
        outWidth,
        outHeight,
        kCVPixelFormatType_32BGRA,
        attrs as CFDictionary,
        &outBuf
    )
    guard status == kCVReturnSuccess, let dst = outBuf else { return nil }

    CVPixelBufferLockBaseAddress(dst, [])
    defer { CVPixelBufferUnlockBaseAddress(dst, []) }

    let dstBpr = CVPixelBufferGetBytesPerRow(dst)
    guard let dstBase = CVPixelBufferGetBaseAddress(dst) else { return nil }
    let dstPtr = dstBase.assumingMemoryBound(to: UInt8.self)

    // Center-crop square from source (keeps full character centered for 16:9 or 1:1 AI videos)
    let cropSide = min(srcW, srcH)
    let cropX0 = (srcW - cropSide) / 2
    let cropY0 = (srcH - cropSide) / 2

    let isWhiteKey = (keyMode == "white")

    for dy in 0..<outHeight {
        let sy = min(srcH - 1, cropY0 + (dy * cropSide) / outHeight)
        let dstRow = dstPtr + dy * dstBpr
        let srcRow = srcPtr + sy * srcBpr

        for dx in 0..<outWidth {
            let sx = min(srcW - 1, cropX0 + (dx * cropSide) / outWidth)
            let sp = sx * 4
            let dp = dx * 4

            // BGRA layout
            var b = Float(srcRow[sp]) / 255.0
            var g = Float(srcRow[sp + 1]) / 255.0
            var r = Float(srcRow[sp + 2]) / 255.0
            var a: Float = 1.0

            if isWhiteKey {
                let minC = min(r, min(g, b))
                let maxC = max(r, max(g, b))
                let sat = maxC - minC
                if minC > 0.90 && sat < 0.08 {
                    a = max(0.0, min(1.0, (0.96 - minC) / 0.06))
                }
            } else {
                // Green screen HSV-inspired chroma key + green spill suppression
                let maxRB = max(r, b)
                let greenExcess = g - maxRB
                if greenExcess > 0.08 && g > 0.28 {
                    // Smooth ramp for clean anti-aliased edge
                    let keyAmt = max(0.0, min(1.0, (greenExcess - 0.08) / 0.22))
                    a = 1.0 - keyAmt
                    // Suppress residual green spill on semi-transparent hair edges
                    if g > maxRB {
                        g = maxRB + (g - maxRB) * 0.12
                    }
                }
            }

            // Premultiply alpha for HEVC with Alpha
            dstRow[dp]     = UInt8(max(0, min(255, Int((b * a * 255.0).rounded()))))
            dstRow[dp + 1] = UInt8(max(0, min(255, Int((g * a * 255.0).rounded()))))
            dstRow[dp + 2] = UInt8(max(0, min(255, Int((r * a * 255.0).rounded()))))
            dstRow[dp + 3] = UInt8(max(0, min(255, Int((a * 255.0).rounded()))))
        }
    }

    return dst
}

func convertVideo(inputURL: URL, outputURL: URL, size: Int, keyMode: String) throws {
    let asset = AVURLAsset(url: inputURL)
    let semaphore = DispatchSemaphore(value: 0)
    var videoTrack: AVAssetTrack?
    Task {
        videoTrack = try? await asset.loadTracks(withMediaType: .video).first
        semaphore.signal()
    }
    semaphore.wait()

    guard let track = videoTrack else {
        throw NSError(domain: "video2alpha", code: 1, userInfo: [NSLocalizedDescriptionKey: "No video track found"])
    }

    let reader = try AVAssetReader(asset: asset)
    let readerSettings: [String: Any] = [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
    ]
    let readerOut = AVAssetReaderTrackOutput(track: track, outputSettings: readerSettings)
    readerOut.alwaysCopiesSampleData = false
    reader.add(readerOut)

    if FileManager.default.fileExists(atPath: outputURL.path) {
        try FileManager.default.removeItem(at: outputURL)
    }

    let writer = try AVAssetWriter(outputURL: outputURL, fileType: .mov)
    let writerSettings: [String: Any] = [
        AVVideoCodecKey: AVVideoCodecType.hevcWithAlpha,
        AVVideoWidthKey: size,
        AVVideoHeightKey: size,
        AVVideoCompressionPropertiesKey: [
            kVTCompressionPropertyKey_TargetQualityForAlpha as String: 0.90,
            AVVideoQualityKey: 0.85,
        ]
    ]
    let writerIn = AVAssetWriterInput(mediaType: .video, outputSettings: writerSettings)
    writerIn.expectsMediaDataInRealTime = false

    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
        assetWriterInput: writerIn,
        sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: size,
            kCVPixelBufferHeightKey as String: size
        ]
    )
    writer.add(writerIn)

    guard reader.startReading(), writer.startWriting() else {
        throw NSError(domain: "video2alpha", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed starting reader/writer"])
    }
    writer.startSession(atSourceTime: .zero)

    var frameCount = 0
    while let sample = readerOut.copyNextSampleBuffer() {
        let pts = CMSampleBufferGetPresentationTimeStamp(sample)
        guard let srcBuf = CMSampleBufferGetImageBuffer(sample),
              let dstBuf = chromaKeyFrame(srcBuf, outWidth: size, outHeight: size, keyMode: keyMode) else {
            continue
        }
        while !writerIn.isReadyForMoreMediaData {
            Thread.sleep(forTimeInterval: 0.005)
        }
        adaptor.append(dstBuf, withPresentationTime: pts)
        frameCount += 1
    }

    writerIn.markAsFinished()
    let finSem = DispatchSemaphore(value: 0)
    writer.finishWriting { finSem.signal() }
    finSem.wait()

    if writer.status != .completed {
        throw writer.error ?? NSError(domain: "video2alpha", code: 3, userInfo: [NSLocalizedDescriptionKey: "Writer failed"])
    }
    print("[video2alpha] \(inputURL.lastPathComponent) -> \(outputURL.lastPathComponent) (\(frameCount) frames, \(size)x\(size) HEVC-Alpha)")
}

let args = CommandLine.arguments
if args.count < 3 {
    fputs("Usage: video2alpha <input.mp4> <output.mov> [size=512] [green|white]\n", stderr)
    exit(1)
}
let inURL = URL(fileURLWithPath: args[1])
let outURL = URL(fileURLWithPath: args[2])
let size = args.count >= 4 ? (Int(args[3]) ?? 512) : 512
let keyMode = args.count >= 5 ? args[4] : "green"

do {
    try convertVideo(inputURL: inURL, outputURL: outURL, size: size, keyMode: keyMode)
} catch {
    fputs("[video2alpha] Error: \(error.localizedDescription)\n", stderr)
    exit(2)
}
