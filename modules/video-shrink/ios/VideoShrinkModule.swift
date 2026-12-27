// Recorta y comprime un video en el propio teléfono con AVFoundation. El selector lo entrega en H.264, a 1080p como mucho: aquí se deja al
// tamaño que se publica.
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

    // la app lo mira antes de ofrecer el encuadre: las compilaciones anteriores no saben hacerlo
    Constant("canCrop") { true }

    // Los mismos datos que en Android, con `start` y `end` en segundos. Aquí no se pueden pedir los bits por segundo: se pone un tope a lo que
    // pesa el archivo, y el sistema ajusta la calidad
    AsyncFunction("shrinkAsync") { (source: URL, shortSide: Int, bitrate: Int, start: Double, end: Double, crop: [Double]?) async throws -> String in
      return try await self.shrink(source, shortSide: shortSide, bitrate: bitrate, start: start, end: end, crop: crop)
    }

    AsyncFunction("cancelAsync") {
      self.session?.cancelExport()
    }
  }

  private func shrink(_ source: URL, shortSide: Int, bitrate: Int, start: Double, end: Double, crop: [Double]?) async throws -> String {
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
    let preset = shortSide >= 1080 ? AVAssetExportPreset1920x1080 : shortSide >= 720 ? AVAssetExportPreset1280x720
      : shortSide >= 540 ? AVAssetExportPreset960x540 : AVAssetExportPreset640x480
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

    if let crop, crop.count == 4 {
      export.videoComposition = try await cropped(asset, to: CGRect(x: crop[0], y: crop[1], width: crop[2], height: crop[3]), shortSide: shortSide)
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

  /// Deja solo esa parte de la imagen (de 0 a 1 sobre el video tal como se ve), reducida si su lado corto pasa de `shortSide`
  private func cropped(_ asset: AVAsset, to part: CGRect, shortSide: Int) async throws -> AVVideoComposition {
    guard let track = try await asset.loadTracks(withMediaType: .video).first else {
      throw VideoShrinkException("no video")
    }
    let (size, turn, rate) = try await track.load(.naturalSize, .preferredTransform, .nominalFrameRate)
    // los iPhone graban en vertical con la imagen tumbada: `turn` la endereza, y puede dejarla fuera del origen
    let shown = CGRect(origin: .zero, size: size).applying(turn)
    let window = CGRect(
      x: shown.minX + part.minX * shown.width, y: shown.minY + part.minY * shown.height,
      width: part.width * shown.width, height: part.height * shown.height
    )
    let scale = min(1, CGFloat(shortSide) / min(window.width, window.height))
    // los codificadores solo admiten medidas pares
    let even = { (side: CGFloat) in max(2, (side * scale / 2).rounded() * 2) }

    let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
    layer.setTransform(
      turn.concatenating(CGAffineTransform(translationX: -window.minX, y: -window.minY)).concatenating(CGAffineTransform(scaleX: scale, y: scale)),
      at: .zero
    )
    let instruction = AVMutableVideoCompositionInstruction()
    instruction.timeRange = CMTimeRange(start: .zero, duration: try await asset.load(.duration))
    instruction.layerInstructions = [layer]

    let composition = AVMutableVideoComposition()
    composition.renderSize = CGSize(width: even(window.width), height: even(window.height))
    composition.frameDuration = CMTime(value: 1, timescale: CMTimeScale(min(30, max(1, rate.rounded()))))
    composition.instructions = [instruction]
    return composition
  }
}
