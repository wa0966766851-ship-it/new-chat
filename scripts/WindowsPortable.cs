using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

#if PACK
class Pack {
    static void Main(string[] args) {
        ZipFile.CreateFromDirectory(args[0], args[1], CompressionLevel.Optimal, false, Encoding.UTF8);
    }
}
#else
[assembly: AssemblyVersion("__VERSION__.0")]
[assembly: AssemblyProduct("Seer Battle Simulator")]
class WindowsPortable {
    [STAThread]
    static int Main(string[] args) {
        bool verify = args.Length == 1 && args[0] == "--verify-package";
        string root = Path.Combine(Path.GetTempPath(), "Seer-" + Guid.NewGuid().ToString("N"));
        try {
            var assembly = Assembly.GetExecutingAssembly();
            using (var stream = assembly.GetManifestResourceStream("payload"))
            using (var sha = SHA256.Create()) {
                string digest = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
                if (digest != "__DIGEST__") throw new InvalidDataException("Package integrity check failed");
                stream.Position = 0;
                using (var zip = new ZipArchive(stream, ZipArchiveMode.Read, false, Encoding.UTF8))
                    zip.ExtractToDirectory(root);
            }
            foreach (string file in new [] {"__ENTRY__", "resources/app.asar", "resources/dist/index.html", "resources/dist/server.cjs"}) {
                if (!File.Exists(Path.Combine(root,file))) throw new FileNotFoundException(file);
            }
            if (verify) return 0;
            var info = new ProcessStartInfo(Path.Combine(root,"__ENTRY__"));
            info.UseShellExecute = false;
            info.WorkingDirectory = root;
            info.EnvironmentVariables["PORTABLE_EXECUTABLE_FILE"] = assembly.Location;
            info.EnvironmentVariables["PORTABLE_EXECUTABLE_DIR"] = Path.GetDirectoryName(assembly.Location);
            using (var app = Process.Start(info)) { app.WaitForExit(); return app.ExitCode; }
        } catch (Exception ex) {
            if (verify) Console.Error.WriteLine(ex);
            else System.Windows.Forms.MessageBox.Show(ex.Message, "Seer");
            return 1;
        } finally {
            for (int attempt=0; attempt<12 && Directory.Exists(root); attempt++) {
                try { Directory.Delete(root,true); break; }
                catch (IOException) { Thread.Sleep(300); }
                catch (UnauthorizedAccessException) { Thread.Sleep(300); }
            }
        }
    }
}
#endif
