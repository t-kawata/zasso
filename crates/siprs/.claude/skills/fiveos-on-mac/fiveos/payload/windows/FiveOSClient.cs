using System;
using System.Collections.Generic;

// Client for the administrative and audio brokers.
//
//   FiveOSClient.exe --pipe fiveos-admin -- whoami /user
//   FiveOSClient.exe --pipe fiveos-audio -- C:\fiveos\bin\probe.exe capture
internal static class FiveOSClient
{
    private static int Main(string[] args)
    {
        string pipe = null;
        var command = new List<string>();
        bool afterSeparator = false;

        for (int i = 0; i < args.Length; i++)
        {
            if (!afterSeparator && args[i] == "--pipe" && i + 1 < args.Length)
            {
                pipe = args[i + 1];
                i++;
                continue;
            }
            if (!afterSeparator && args[i] == "--")
            {
                afterSeparator = true;
                continue;
            }
            command.Add(args[i]);
        }

        if (string.IsNullOrEmpty(pipe) || command.Count == 0)
        {
            Console.Error.WriteLine("usage: FiveOSClient.exe --pipe <name> -- <exe> [args...]");
            return 2;
        }
        return FiveOSBrokerCore.RunClient(pipe, command.ToArray());
    }
}
