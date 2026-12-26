// Pregunta a Google Play si tiene una versión más nueva de la app. En iOS no hace falta: la App Store se consulta por internet (lib/store.ts)
package expo.modules.storeupdate

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class StoreUpdateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StoreUpdate")

    // El versionCode que se puede instalar en este teléfono; 0 si ya tiene el último. Falla sin conexión o si la app no se instaló desde Google Play
    AsyncFunction("availableAsync") { promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      AppUpdateManagerFactory.create(context).appUpdateInfo
        .addOnSuccessListener { info ->
          val newer = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
          promise.resolve(if (newer) info.availableVersionCode() else 0)
        }
        .addOnFailureListener { promise.reject(CodedException("ERR_STORE_UPDATE", it.message, it)) }
    }
  }
}
