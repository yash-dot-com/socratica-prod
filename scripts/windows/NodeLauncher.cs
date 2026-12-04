using System;
using System.Diagnostics;
using System.IO;
using System.Text;

internal static class NodeLauncher
{
    // The Tauri host may supply Win32 device paths. Node's JavaScript entry-point
    // resolver expects ordinary drive or UNC paths even when CreateProcess accepts both.
    private static string NodePath(string value)
    {
        if (value == null) return null;
        if (value.StartsWith(@"\\?\UNC\", StringComparison.OrdinalIgnoreCase))
            return @"\\" + value.Substring(8);
        if (value.StartsWith(@"\\?\", StringComparison.Ordinal) && value.Length >= 7
            && char.IsLetter(value[4]) && value[5] == ':' && value[6] == '\\')
            return value.Substring(4);
        return value;
    }

    private static string Quote(string arg)
    {
        // ProcessStartInfo.Arguments uses the Windows argv quoting rules.
        var result = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in arg)
        {
            if (c == '\\') { slashes++; continue; }
            if (c == '"') result.Append('\\', slashes * 2 + 1);
            else result.Append('\\', slashes);
            result.Append(c);
            slashes = 0;
        }
        return result.Append('\\', slashes * 2).Append('"').ToString();
    }

    private static int Main(string[] args)
    {
        try
        {
            string appDir = NodePath(AppDomain.CurrentDomain.BaseDirectory);
            var start = new ProcessStartInfo
            {
                FileName = Path.Combine(appDir, @"desktop-runtime\node.exe"),
                WorkingDirectory = appDir,
                Arguments = string.Join(" ", Array.ConvertAll(args, arg => Quote(NodePath(arg)))),
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            string data = Environment.GetEnvironmentVariable("SOCRATICA_APP_DATA");
            if (data != null) start.EnvironmentVariables["SOCRATICA_APP_DATA"] = NodePath(data);

            using (Process child = Process.Start(start))
            {
                // Closing the host's input pipe tells the runtime to stop its worker.
                // Copy raw bytes in both directions so the ready handshake is unchanged.
                var stdin = PumpInput(child);
                var stdout = child.StandardOutput.BaseStream.CopyToAsync(Console.OpenStandardOutput());
                var stderr = child.StandardError.BaseStream.CopyToAsync(Console.OpenStandardError());
                child.WaitForExit();
                System.Threading.Tasks.Task.WaitAll(stdout, stderr);
                GC.KeepAlive(stdin);
                return child.ExitCode;
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine("Socratica could not start its bundled Node runtime: " + error.Message);
            return 1;
        }
    }

    private static async System.Threading.Tasks.Task PumpInput(Process child)
    {
        try { await Console.OpenStandardInput().CopyToAsync(child.StandardInput.BaseStream).ConfigureAwait(false); }
        catch (IOException) { /* The child may have exited before the host closed its pipe. */ }
        finally
        {
            try { child.StandardInput.Close(); }
            catch (InvalidOperationException) { }
            catch (IOException) { }
        }
    }
}
