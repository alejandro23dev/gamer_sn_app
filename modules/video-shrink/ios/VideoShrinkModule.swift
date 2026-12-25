// Recorta un video en el propio teléfono con AVFoundation. El selector ya lo ha dejado a 720p en H.264: aquí solo se llega si hay
// un trozo que quitar.
import AVFoundation
import ExpoModulesCore

internal final class VideoShrinkException: GenericException<String> {
  override var reason: String {
    "Could not trim the video: \(param)"
  }
}

public class VideoShrinkModule: Module {
  private var session: AVAssetExportSession?

  public func definition() -> ModuleDefinition {
    Name("VideoShrink")

    // Los mismos datos que en Android, con `start` y `end` en segundos. El tamaño y los bits por segundo los pone aquí el sistema (720p)
    AsyncFunction("shrinkAsync") { (source: URL, _: Int, _: Int, start: Double, end: Double) async throws -> String in
      return try await self.trim(source, start: start, end: end)
    }

    AsyncFunction("cancelAsync") {
      self.session?.cancelExport()
    }
  }

  private func trim(_ source: URL, start: Double, end: Double) async throws -> String {
    // lo que quedara de otras veces ya se subió o se descartó
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("video-shrink", isDirectory: true)
    try? FileManager.default.removeItem(at: folder)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let output = folder.appendingPathComponent("\(UUID().uuidString).mp4")

    let asset = AVURLAsset(url: source)
    guard let export = AVAssetExportSession(asset: asset, presetName: AVAssetExportPreset1280x720) else {
      throw VideoShrinkException("unsupported")
    }
    export.outputURL = output
    export.outputFileType = .mp4
    export.shouldOptimizeForNetworkUse = true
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
    return output.absoluteString
  }
}
