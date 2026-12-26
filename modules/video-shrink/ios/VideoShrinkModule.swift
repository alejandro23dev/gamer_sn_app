// Recorta y comprime un video en el propio teléfono con AVFoundation. El selector ya lo ha dejado a 720p en H.264: aquí solo se llega si
// hay un trozo que quitar o si se quiere que pese menos.
import AVFoundation
import ExpoModulesCore

internal final class VideoShrinkException: GenericException<String> {
  override var reason: String {
    "Could not shrink the video: \(param)"
  }
}

public class VideoShrinkModule: Module {
  private var session: AVAssetExportSession?

  public func definition() -> ModuleDefinition {
    Name("VideoShrink")

    // Los mismos datos que en Android, con `start` y `end` en segundos. Aquí no se pueden pedir los bits por segundo: se pone un tope a lo que
    // pesa el archivo, y el sistema ajusta la calidad
    AsyncFunction("shrinkAsync") { (source: URL, shortSide: Int, bitrate: Int, start: Double, end: Double) async throws -> String in
      return try await self.shrink(source, shortSide: shortSide, bitrate: bitrate, start: start, end: end)
    }

    AsyncFunction("cancelAsync") {
      self.session?.cancelExport()
    }
  }

  private func shrink(_ source: URL, shortSide: Int, bitrate: Int, start: Double, end: Double) async throws -> String {
    // lo que quedara de otras veces ya se subió o se descartó
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("video-shrink", isDirectory: true)
    try? FileManager.default.removeItem(at: folder)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let output = folder.appendingPathComponent("\(UUID().uuidString).mp4")

    let asset = AVURLAsset(url: source)
    var length = end - start
    if length <= 0 {
      length = try await asset.load(.duration).seconds
    }
    let preset = shortSide >= 720 ? AVAssetExportPreset1280x720 : shortSide >= 540 ? AVAssetExportPreset960x540 : AVAssetExportPreset640x480
    guard let export = AVAssetExportSession(asset: asset, presetName: preset) else {
      throw VideoShrinkException("unsupported")
    }
    export.outputURL = output
    export.outputFileType = .mp4
    export.shouldOptimizeForNetworkUse = true
    export.fileLengthLimit = Int64(Double(bitrate + 128_000) / 8 * length)
    if end > start {
      export.timeRange = CMTimeRange(
        start: CMTime(seconds: start, preferredTimescale: 600),
        end: CMTime(seconds: end, preferredTimescale: 600)
      )
    }

    session = export
    await export.export()
    session = nil

    guard export.status == .completed else {
      throw VideoShrinkException(export.error?.localizedDescription ?? "cancelled")
    }
    // si para no pasarse del tope lo ha cortado antes de tiempo, no vale
    let made = try await AVURLAsset(url: output).load(.duration).seconds
    guard made > length - 1 else {
      try? FileManager.default.removeItem(at: output)
      throw VideoShrinkException("truncated")
    }
    return output.absoluteString
  }
}
