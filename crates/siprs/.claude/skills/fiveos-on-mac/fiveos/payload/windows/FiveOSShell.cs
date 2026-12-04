using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

// Architecture dispatcher for Win32-OpenSSH.
// sshd launches this as the machine DefaultShell. The SSH username selects the
// PowerShell process architecture. The original command is passed unchanged to
// pwsh via -EncodedCommand, so quoting and Unicode survive.
internal static class FiveOSShell
{
    [DllImport("kernel32.dll")] private static extern bool SetConsoleOutputCP(uint codePage);
    [DllImport("kernel32.dll")] private static extern bool SetConsoleCP(uint codePage);

    private static string ArchitectureFor(string userName)
    {
        string name = (userName ?? string.Empty).ToLowerInvariant();
        if (name.EndsWith("-amd64", StringComparison.Ordinal)) return "amd64";
        return "arm64";
    }

    private static void LoadEnvironment(string path)
    {
        if (!File.Exists(path)) return;
        foreach (string line in File.ReadAllLines(path))
        {
            int separator = line.IndexOf('=');
            if (separator <= 0) continue;
            string key = line.Substring(0, separator);
            string value = line.Substring(separator + 1);
            Environment.SetEnvironmentVariable(key, value);
        }
    }

    private static int Main(string[] args)
    {
        SetConsoleOutputCP(65001);
        SetConsoleCP(65001);

        string architecture = ArchitectureFor(Environment.UserName);
        string pwsh = @"C:\fiveos\tools\pwsh-" + architecture + @"\pwsh.exe";
        if (!File.Exists(pwsh))
        {
            Console.Error.WriteLine("[fiveos] PowerShell is missing: " + pwsh);
            return 127;
        }

        LoadEnvironment(@"C:\fiveos\state\env-" + architecture + ".env");
        Environment.SetEnvironmentVariable("FIVEOS_TARGET",
            architecture == "amd64" ? "windows-amd64" : "windows-arm64");
        Environment.SetEnvironmentVariable("CARGO_BUILD_TARGET",
            architecture == "amd64" ? "x86_64-pc-windows-msvc" : "aarch64-pc-windows-msvc");
        Environment.SetEnvironmentVariable("CARGO_HOME", @"C:\fiveos\tools\rust\cargo");
        Environment.SetEnvironmentVariable("RUSTUP_HOME", @"C:\fiveos\tools\rust\rustup");
        Environment.SetEnvironmentVariable("CARGO_TARGET_DIR",
            @"C:\fiveos\build\" + architecture + @"\cargo-target");

        string nodeDir = architecture == "amd64" ? "node-x64" : "node-arm64";
        string pathPrefix = string.Join(";", new string[]
        {
            @"C:\fiveos\bin",
            @"C:\fiveos\tools\" + nodeDir,
            @"C:\fiveos\tools\git-" + architecture + @"\cmd",
            @"C:\fiveos\tools\cmake-" + architecture + @"\bin",
            @"C:\fiveos\tools\ninja-" + architecture,
            @"C:\fiveos\tools\rust\cargo\bin"
        });
        Environment.SetEnvironmentVariable("PATH",
            pathPrefix + ";" + (Environment.GetEnvironmentVariable("PATH") ?? string.Empty));

        string arguments;
        if (args.Length >= 2 && args[0] == "-c")
        {
            string encoded = Convert.ToBase64String(Encoding.Unicode.GetBytes(args[1]));
            arguments = "-NoLogo -NoProfile -EncodedCommand " + encoded;
        }
        else
        {
            arguments = "-NoLogo";
        }

        var start = new ProcessStartInfo(pwsh, arguments)
        {
            UseShellExecute = false,
            RedirectStandardInput = false,
            RedirectStandardOutput = false,
            RedirectStandardError = false,
            CreateNoWindow = false
        };

        using (Process process = Process.Start(start))
        {
            if (process == null)
            {
                Console.Error.WriteLine("[fiveos] Could not start PowerShell.");
                return 127;
            }
            process.WaitForExit();
            return process.ExitCode;
        }
    }
}
