// Comprime (y recorta, en tiempo y en imagen) un video en el propio teléfono (Media3 Transformer, de Google): H.264 y AAC, que se ven en cualquier móvil.
package expo.modules.videoshrink

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Crop
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID
import kotlin.math.roundToInt

private class ShrinkException(message: String, cause: Throwable? = null) :
  CodedException("ERR_VIDEO_SHRINK", message, cause)

@OptIn(UnstableApi::class)
class VideoShrinkModule : Module() {
  private class Job(val transformer: Transformer, val output: File, val promise: Promise)

  // solo se toca desde el hilo principal, que es el que pide Transformer
  private var job: Job? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("VideoShrink")

    // la app lo mira antes de ofrecer el encuadre: las compilaciones anteriores no saben hacerlo
    Constant("canCrop") { true }

    // Devuelve la dirección del video comprimido, en la caché. `shortSide`: lado corto máximo, en píxeles (nunca se agranda)
    // `start` y `end`: el trozo que se queda, en segundos. Los dos a 0: entero
    // `crop`: la parte de la imagen que se queda, [x, y, ancho, alto], de 0 a 1 sobre el video tal como se ve. Sin él: toda
    AsyncFunction("shrinkAsync") { source: Uri, shortSide: Int, bitrate: Int, start: Double, end: Double, crop: List<Double>?, promise: Promise ->
      shrink(source, shortSide, bitrate, start, end, crop, promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancelAsync") { cancel() }.runOnQueue(Queues.MAIN)

    OnDestroy {
      Handler(Looper.getMainLooper()).post { cancel() }
    }
  }

  private fun cancel() {
    val current = job ?: return
    job = null
    current.transformer.cancel()
    current.output.delete()
    current.promise.reject(ShrinkException("Cancelado"))
  }

  private fun shrink(source: Uri, shortSide: Int, bitrate: Int, start: Double, end: Double, crop: List<Double>?, promise: Promise) {
    cancel()
    // lo que quedara de otras veces ya se subió o se descartó
    val folder = File(context.cacheDir, "video-shrink").apply {
      deleteRecursively()
      mkdirs()
    }
    val output = File(folder, "${UUID.randomUUID()}.mp4")

    val effects = mutableListOf<Effect>(FrameDropEffect.createDefaultFrameDropEffect(30f))
    val (width, height) = sizeOf(source)
    if (crop != null && crop.size == 4) {
      val (x, y, w, h) = crop
      // Crop mide de -1 a 1, con el cero en el centro y hacia arriba
      effects.add(
        Crop(
          (2 * x - 1).toFloat().coerceAtLeast(-1f), (2 * (x + w) - 1).toFloat().coerceAtMost(1f),
          (1 - 2 * (y + h)).toFloat().coerceAtLeast(-1f), (1 - 2 * y).toFloat().coerceAtMost(1f)
        )
      )
      if (width > 0 && height > 0) {
        val scale = minOf(1.0, shortSide / minOf(width * w, height * h))
        effects.add(
          Presentation.createForWidthAndHeight(even(width * w * scale), even(height * h * scale), Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP)
        )
      }
    } else if (minOf(width, height) > shortSide) {
      effects.add(Presentation.createForShortSide(shortSide))
    }
    val media = MediaItem.Builder().setUri(source)
    if (end > start) {
      media.setClippingConfiguration(
        MediaItem.ClippingConfiguration.Builder()
          .setStartPositionMs((start * 1000).toLong())
          .setEndPositionMs((end * 1000).toLong())
          .build()
      )
    }
    val item = EditedMediaItem.Builder(media.build())
      .setEffects(Effects(emptyList(), effects))
      .build()
    // un video en HDR se pasa a colores normales: H.264 no lo admite
    val composition = Composition.Builder(EditedMediaItemSequence.Builder(item).build())
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()

    val transformer = Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(
        DefaultEncoderFactory.Builder(context)
          .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(bitrate).build())
          .build()
      )
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          finish(output)?.resolve(Uri.fromFile(output).toString())
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          val waiting = finish(output)
          output.delete()
          waiting?.reject(ShrinkException(exportException.errorCodeName, exportException))
        }
      })
      .build()

    job = Job(transformer, output, promise)
    try {
      transformer.start(composition, output.path)
    } catch (e: Exception) {
      finish(output)?.reject(ShrinkException("No se pudo empezar", e))
    }
  }

  /** La promesa de este trabajo, una sola vez. null si ya se canceló */
  private fun finish(output: File): Promise? {
    val current = job?.takeIf { it.output == output } ?: return null
    job = null
    return current.promise
  }

  /** Los codificadores solo admiten medidas pares */
  private fun even(side: Double) = maxOf(2, (side / 2).roundToInt() * 2)

  /** Ancho y alto del video tal como se ve: los móviles graban en vertical con la imagen tumbada y la giran al enseñarla. 0: no se sabe */
  private fun sizeOf(source: Uri): Pair<Int, Int> {
    val reader = MediaMetadataRetriever()
    return try {
      reader.setDataSource(context, source)
      val width = reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
      val height = reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
      val turned = reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() in listOf(90, 270)
      if (turned) Pair(height, width) else Pair(width, height)
    } catch (e: Exception) {
      Pair(0, 0)
    } finally {
      reader.release()
    }
  }
}
