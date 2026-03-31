package core

import android.content.Context
import android.os.Build
import androidx.annotation.RequiresApi
import core.models.*
import core.packages.*
import core.stream.StreamGobbler
import core.stream.StreamProcessExtractor
import org.apache.commons.io.FileUtils
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.net.URL

object RuntimeManager {

    // -------------------------
    // PROCESS MANAGEMENT
    // -------------------------
    val idProcessMap = Collections.synchronizedMap(HashMap<String, Process>())

    // -------------------------
    // PACKAGE LOCATIONS
    // -------------------------
    lateinit var pythonLocation: PackageBase.PackageLocation
    lateinit var ffmpegLocation: PackageBase.PackageLocation
    lateinit var aria2Location: PackageBase.PackageLocation
    lateinit var nodeLocation: PackageBase.PackageLocation
    lateinit var denoLocation: PackageBase.PackageLocation
    lateinit var quickJsLocation: PackageBase.PackageLocation

    var ytdlpPath: File? = null

    // -------------------------
    // INIT STATE
    // -------------------------
    var initialized = false
        private set

    private var initLatch = CountDownLatch(1)

    const val BASE_DIR = "ytdlnis"
    const val YTDLP_DIR = "yt-dlp"
    const val YTDLP_BIN = "yt-dlp"

    // -------------------------
    // ENV
    // -------------------------
    private var LD_LIBRARY_PATH = ""
    private var PATH = ""
    private var SSL_CERT_FILE = ""
    private var OPENSSL_CONF = ""
    private var PYTHONHOME = ""
    private var TMPDIR = ""

    // -------------------------
    // INIT
    // -------------------------
    @RequiresApi(Build.VERSION_CODES.LOLLIPOP)
    fun init(appContext: Context) {
        if (initialized) return

        val baseDir = File(appContext.noBackupFilesDir, BASE_DIR).apply {
            if (!exists()) mkdirs()
        }

        // Init packages
        val python = Python.getInstance().apply { init(appContext) }
        val ffmpeg = FFmpeg.getInstance().apply { init(appContext) }
        val aria2 = Aria2c.getInstance().apply { init(appContext) }
        val node = NodeJS.getInstance().apply { init(appContext) }
        val quickjs = QuickJS.getInstance().apply { init(appContext) }
        val deno = Deno.getInstance().apply { init(appContext) }

        pythonLocation = python.location
        ffmpegLocation = ffmpeg.location
        aria2Location = aria2.location
        nodeLocation = node.location
        denoLocation = deno.location
        quickJsLocation = quickjs.location

        // -------------------------
        // yt-dlp setup
        // -------------------------
        val ytdlpDir = File(baseDir, YTDLP_DIR).apply { mkdirs() }
        val ytdlpFile = File(ytdlpDir, YTDLP_BIN)
        ytdlpPath = ytdlpFile

        initYTDLP(appContext, ytdlpFile)

        // -------------------------
        // ENV BUILD
        // -------------------------
        val locations = listOf(
            pythonLocation,
            ffmpegLocation,
            aria2Location,
            nodeLocation,
            quickJsLocation,
            denoLocation
        )

        LD_LIBRARY_PATH = buildLdLibraryPath(locations, appContext)
        PATH = buildPath(locations)
        SSL_CERT_FILE = buildCertPath(pythonLocation)
        OPENSSL_CONF = buildOpenSSL(nodeLocation)
        PYTHONHOME = buildPythonHome(pythonLocation)
        TMPDIR = appContext.cacheDir.absolutePath

        initialized = true
        initLatch.countDown()
    }

    // -------------------------
    // ENV HELPERS
    // -------------------------
    @RequiresApi(Build.VERSION_CODES.GINGERBREAD)
    private fun buildLdLibraryPath(locations: List<PackageBase.PackageLocation>, context: Context): String {
        val paths = mutableListOf<String>()

        locations.forEach {
            val usrLib = File(it.ldDir, "usr/lib")
            if (usrLib.exists()) paths.add(usrLib.absolutePath)
            else if (it.ldDir.exists()) paths.add(it.ldDir.absolutePath)
        }

        paths.add(context.applicationInfo.nativeLibraryDir)

        return paths.distinct().joinToString(":")
    }

    private fun buildPath(locations: List<PackageBase.PackageLocation>): String {
        val paths = locations
            .filter { it.binDir.exists() }
            .map { it.binDir.absolutePath }
            .toMutableList()

        paths.add(System.getenv("PATH") ?: "/system/bin")

        return paths.distinct().joinToString(":")
    }

    private fun buildCertPath(pythonLocation: PackageBase.PackageLocation): String {
        return if (pythonLocation.isDownloaded) {
            File(pythonLocation.ldDir.parentFile, "usr/etc/tls/cert.pem").absolutePath
        } else {
            pythonLocation.ldDir.absolutePath + "/usr/etc/tls/cert.pem"
        }
    }

    private fun buildOpenSSL(nodeLocation: PackageBase.PackageLocation): String {
        return if (nodeLocation.ldDir.exists()) {
            if (nodeLocation.isDownloaded) {
                File(nodeLocation.ldDir.parentFile, "usr/etc/tls/openssl.cnf").absolutePath
            } else {
                nodeLocation.ldDir.absolutePath + "/usr/etc/tls/openssl.cnf"
            }
        } else ""
    }

    private fun buildPythonHome(pythonLocation: PackageBase.PackageLocation): String {
        return pythonLocation.ldDir.absolutePath + "/usr"
    }

    // -------------------------
    // YTDLP INIT
    // -------------------------
    @Throws(ExecuteException::class)
    fun initYTDLP(appContext: Context, ytdlpDir: File) {
        if (!ytdlpDir.exists()) ytdlpDir.mkdirs()

        val binary = File(ytdlpDir, YTDLP_BIN)

        // already exists → nothing to do
        if (binary.exists() && binary.length() > 0) return

        try {
            downloadYtdlp(binary)
            binary.setExecutable(true)

        } catch (e: Exception) {
            FileUtils.deleteQuietly(ytdlpDir)
            throw ExecuteException("failed to download yt-dlp", e)
        }
    }
    private fun downloadYtdlp(target: File) {
        val url =
            "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"

        val connection = java.net.URL(url).openConnection()
        connection.connectTimeout = 15000
        connection.readTimeout = 30000

        connection.getInputStream().use { input ->
            FileOutputStream(target).use { output ->
                input.copyTo(output)
            }
        }
    }
    private fun makeExecutable(file: File) {
        file.setExecutable(true, false)
    }

    // -------------------------
    // EXECUTION
    // -------------------------
    fun execute(
        request: YTDLRequest,
        processId: String? = null,
        redirectErrorStream: Boolean = false,
        usingCacheDir: Boolean = false,
        callback: ((Float, Long, String) -> Unit)? = null
    ): ExecuteResponse {

        assertInit()

        val ytdlp = ytdlpPath ?: throw ExecuteException("yt-dlp not initialized")

        if (processId != null && idProcessMap.containsKey(processId)) {
            throw ExecuteException("Process ID already exists")
        }

        ffmpegLocation.takeIf { it.isAvailable }?.let {
            request.addOption("--ffmpeg-location", it.executable.absolutePath)
        }

        nodeLocation.takeIf { it.isAvailable }?.let {
            request.addOption("--js-runtimes", "node:${it.executable.absolutePath}")
        }

        denoLocation.takeIf { it.isAvailable }?.let {
            request.addOption("--js-runtimes", "deno:${it.executable.absolutePath}")
        }

        quickJsLocation.takeIf { it.isAvailable }?.let {
            request.addOption("--js-runtimes", "quickjs:${it.executable.absolutePath}")
        }

        if (!usingCacheDir) {
            request.addOption("--no-cache-dir")
        }

        val command = mutableListOf(
            pythonLocation.executable.absolutePath,
            ytdlp.absolutePath
        ) + request.buildCommand()

        val processBuilder = ProcessBuilder(command).apply {
            redirectErrorStream(redirectErrorStream)
            environment().apply {
                put("LD_LIBRARY_PATH", LD_LIBRARY_PATH)
                put("PATH", PATH)
                put("SSL_CERT_FILE", SSL_CERT_FILE)
                if (OPENSSL_CONF.isNotEmpty()) put("OPENSSL_CONF", OPENSSL_CONF)
                put("PYTHONHOME", PYTHONHOME)
                put("HOME", PYTHONHOME)
                put("TMPDIR", TMPDIR)
            }
        }

        val out = StringBuffer()
        val err = StringBuffer()

        val process = try {
            processBuilder.start().also {
                if (processId != null) idProcessMap[processId] = it
            }
        } catch (e: IOException) {
            throw ExecuteException(e)
        }

        return try {
            val stdout = StreamProcessExtractor(out, process.inputStream, callback)
            val stderr = StreamGobbler(err, process.errorStream)

            stdout.join()
            stderr.join()

            val exitCode = process.waitFor()

            if (exitCode != 0) {
                if (processId != null && !idProcessMap.containsKey(processId)) {
                    throw CanceledException()
                }
                throw ExecuteException(err.toString())
            }

            ExecuteResponse(
                command,
                exitCode,
                System.currentTimeMillis(),
                out.toString(),
                err.toString()
            )

        } finally {
            if (processId != null) idProcessMap.remove(processId)
        }
    }

    // -------------------------
    // PROCESS CONTROL
    // -------------------------
    fun destroyProcessById(id: String): Boolean {
        val process = idProcessMap[id] ?: return false

        val alive = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            process.isAlive
        } else true

        if (!alive) return false

        destroyChildProcesses(id)
        process.destroy()
        idProcessMap.remove(id)

        return true
    }

    private fun destroyChildProcesses(id: String): Boolean {
        return try {
            val cmd = "pstree -p $id | grep -oP '\\(\\K[^\\)]+' | xargs kill"
            val process = ProcessBuilder("/system/bin/sh", "-c", cmd).start()
            process.waitFor() == 0
        } catch (e: Exception) {
            false
        }
    }

    // -------------------------
    // INIT UTIL
    // -------------------------
    fun assertInit() {
        val ok = initLatch.await(5, TimeUnit.SECONDS)
        if (!ok) throw IllegalStateException("RuntimeManager not initialized")
    }

    class CanceledException : Exception()

    @JvmStatic
    fun getInstance() = this
}
