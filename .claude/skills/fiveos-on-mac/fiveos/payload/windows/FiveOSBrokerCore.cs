using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading;

// Named-pipe broker and client used by the administrative and audio paths.
//
// Protocol (little-endian binary):
//   client -> server: exe, cwd, arg count + args, timeout ms, stdin length + bytes
//   server -> client: type(1 stdout, 2 stderr, 3 exit) + length + bytes
//
// The server enforces a deadline and kills the whole process tree. The pipe
// ACL grants only SYSTEM and the two managed users.
internal static class FiveOSBrokerCore
{
    private static readonly object SendLock = new object();

    private static SecurityIdentifier LookupSid(string account)
    {
        try
        {
            return (SecurityIdentifier)new NTAccount(account).Translate(typeof(SecurityIdentifier));
        }
        catch
        {
            return null;
        }
    }

    private static PipeSecurity BuildSecurity()
    {
        var security = new PipeSecurity();
        security.AddAccessRule(new PipeAccessRule(
            new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null),
            PipeAccessRights.FullControl, AccessControlType.Allow));
        string[] users = { "fiveos-arm64", "fiveos-amd64" };
        foreach (string user in users)
        {
            SecurityIdentifier sid = LookupSid(user);
            if (sid != null)
            {
                security.AddAccessRule(new PipeAccessRule(
                    sid, PipeAccessRights.FullControl, AccessControlType.Allow));
            }
        }
        return security;
    }

    public static void RunServer(string pipeName)
    {
        PipeSecurity security = BuildSecurity();
        while (true)
        {
            var pipe = new NamedPipeServerStream(
                pipeName, PipeDirection.InOut, 10, PipeTransmissionMode.Byte,
                PipeOptions.None, 65536, 65536, security);
            pipe.WaitForConnection();
            NamedPipeServerStream captured = pipe;
            var worker = new Thread(delegate() { Handle(captured); });
            worker.IsBackground = true;
            worker.Start();
        }
    }

    private static void Send(BinaryWriter writer, byte type, byte[] data)
    {
        lock (SendLock)
        {
            writer.Write(type);
            writer.Write(data.Length);
            writer.Write(data);
            writer.Flush();
        }
    }

    private static void Handle(NamedPipeServerStream pipe)
    {
        try
        {
            using (pipe)
            using (var reader = new BinaryReader(pipe, Encoding.UTF8))
            using (var writer = new BinaryWriter(pipe, Encoding.UTF8))
            {
                string exe = reader.ReadString();
                string cwd = reader.ReadString();
                int count = reader.ReadInt32();
                string[] args = new string[count];
                for (int i = 0; i < count; i++) args[i] = reader.ReadString();
                int timeout = reader.ReadInt32();
                int stdinLength = reader.ReadInt32();
                byte[] stdin = stdinLength > 0 ? reader.ReadBytes(stdinLength) : new byte[0];

                var info = new ProcessStartInfo(exe);
                info.Arguments = JoinArguments(args);
                info.WorkingDirectory = string.IsNullOrEmpty(cwd) ? Environment.CurrentDirectory : cwd;
                info.UseShellExecute = false;
                info.CreateNoWindow = true;
                info.RedirectStandardInput = true;
                info.RedirectStandardOutput = true;
                info.RedirectStandardError = true;
                info.StandardOutputEncoding = Encoding.UTF8;
                info.StandardErrorEncoding = Encoding.UTF8;

                var process = new Process();
                process.StartInfo = info;
                process.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
                {
                    if (e.Data != null) Send(writer, 1, Encoding.UTF8.GetBytes(e.Data + "\n"));
                };
                process.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e)
                {
                    if (e.Data != null) Send(writer, 2, Encoding.UTF8.GetBytes(e.Data + "\n"));
                };

                process.Start();
                if (stdin.Length > 0) process.StandardInput.BaseStream.Write(stdin, 0, stdin.Length);
                process.StandardInput.Close();
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();

                bool exited = timeout <= 0
                    ? WaitForever(process)
                    : process.WaitForExit(timeout);
                if (!exited)
                {
                    KillTree(process.Id);
                    process.WaitForExit(5000);
                    Send(writer, 3, BitConverter.GetBytes(-2));
                    return;
                }
                process.WaitForExit();
                Send(writer, 3, BitConverter.GetBytes(process.ExitCode));
            }
        }
        catch (Exception error)
        {
            // The client may have disconnected. The caller sees a broken pipe.
            Trace.WriteLine("[fiveos] broker: " + error.Message);
        }
    }

    private static bool WaitForever(Process process)
    {
        process.WaitForExit();
        return true;
    }

    private static void KillTree(int pid)
    {
        try
        {
            var killer = Process.Start(new ProcessStartInfo("taskkill",
                "/PID " + pid + " /T /F")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            });
            if (killer != null) killer.WaitForExit(5000);
        }
        catch
        {
        }
    }

    private static string JoinArguments(string[] args)
    {
        var builder = new StringBuilder();
        for (int i = 0; i < args.Length; i++)
        {
            if (i > 0) builder.Append(' ');
            builder.Append(Quote(args[i]));
        }
        return builder.ToString();
    }

    private static string Quote(string value)
    {
        if (value.Length > 0 && value.IndexOfAny(new char[] { ' ', '\t', '"' }) < 0)
        {
            return value;
        }
        var builder = new StringBuilder();
        builder.Append('"');
        int backslashes = 0;
        foreach (char character in value)
        {
            if (character == '\\')
            {
                backslashes++;
                continue;
            }
            if (character == '"')
            {
                builder.Append('\\', backslashes * 2 + 1);
                builder.Append('"');
                backslashes = 0;
                continue;
            }
            builder.Append('\\', backslashes);
            backslashes = 0;
            builder.Append(character);
        }
        builder.Append('\\', backslashes * 2);
        builder.Append('"');
        return builder.ToString();
    }

    public static int RunClient(string pipeName, string[] command)
    {
        if (command.Length == 0)
        {
            Console.Error.WriteLine("usage: --pipe <name> -- <exe> [args...]");
            return 2;
        }
        try
        {
            using (var pipe = new NamedPipeClientStream(".", pipeName, PipeDirection.InOut))
            {
                pipe.Connect(5000);
                using (var writer = new BinaryWriter(pipe, Encoding.UTF8))
                using (var reader = new BinaryReader(pipe, Encoding.UTF8))
                {
                    writer.Write(command[0]);
                    writer.Write(Environment.CurrentDirectory);
                    writer.Write(command.Length - 1);
                    for (int i = 1; i < command.Length; i++) writer.Write(command[i]);
                    writer.Write(0);
                    byte[] stdin = ReadStandardInput();
                    writer.Write(stdin.Length);
                    if (stdin.Length > 0) writer.Write(stdin);
                    writer.Flush();

                    Stream stdout = Console.OpenStandardOutput();
                    Stream stderr = Console.OpenStandardError();
                    while (true)
                    {
                        byte type;
                        try { type = reader.ReadByte(); }
                        catch (EndOfStreamException) { return 10; }
                        int length = reader.ReadInt32();
                        byte[] data = reader.ReadBytes(length);
                        if (type == 1) { stdout.Write(data, 0, data.Length); stdout.Flush(); }
                        else if (type == 2) { stderr.Write(data, 0, data.Length); stderr.Flush(); }
                        else if (type == 3)
                        {
                            return data.Length >= 4 ? BitConverter.ToInt32(data, 0) : 10;
                        }
                    }
                }
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine("[fiveos] broker client: " + error.Message);
            return 10;
        }
    }

    private static byte[] ReadStandardInput()
    {
        // Broker commands are argv-driven. Reading an SSH stdin pipe here can
        // block forever when the client did not close it, so stdin is empty by
        // contract. Scripts are passed as files, not piped into the client.
        return new byte[0];
    }
}
