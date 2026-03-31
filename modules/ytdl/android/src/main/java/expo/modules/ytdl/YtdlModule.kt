package expo.modules.ytdl

import core.RuntimeManager
import core.models.ExecuteException
import core.models.YTDLRequest
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.URL

class YtdlModule : Module() {
  // Each module class must implement the definition function. The definition consists of components
  // that describes the module's functionality and behavior.
  // See https://docs.expo.dev/modules/module-api for more details about available components.
  override fun definition() = ModuleDefinition {
    // Sets the name of the module that JavaScript code will use to refer to the module. Takes a string as an argument.
    // Can be inferred from module's class name, but it's recommended to set it explicitly for clarity.
    // The module will be accessible from `requireNativeModule('Ytdl')` in JavaScript.
    Name("Ytdl")

    // Defines event names that the module can send to JavaScript.
    Events("onChange")

    AsyncFunction("download_audio") { url: String ->
      // 1. Create a unique filename in the app's cache directory
      val context = appContext.reactContext ?: throw Exception("Context not available")
      val outputDir = context.cacheDir.absolutePath
      val fileName = "yt_audio_${System.currentTimeMillis()}.mp3"
      val outputPath = "$outputDir/$fileName"

      val request = YTDLRequest(url)
        .addOption("-f", "bestaudio")
        .addOption("--extract-audio")
        .addOption("--audio-format", "mp3")
        // 2. Tell the downloader exactly where to save the file
        // The -o flag sets the output template
        .addOption("-o", outputPath)
        .addOption("--postprocessor-args", "ffmpeg:-ac 1 -ar 16000")

      try {
        val result = RuntimeManager.execute(request)

        // 3. Check if the command actually succeeded
        if (result.exitCode == 0) {
          mapOf(
            "success" to true,
            "filePath" to "file://$outputPath", // Prefix with file:// for RN compatibility
            "out" to result.out
          )
        } else {
          mapOf("error" to true, "message" to result.err)
        }
      } catch (e: ExecuteException) {
        mapOf("error" to true, "message" to (e.message ?: "Execution failed"))
      }
    }
  }
}
