using System;

// Runs in the interactive user session at logon. Session 0 SSH processes have
// no audio endpoint; this agent executes audio-capable work in session 1 and
// returns stdout, stderr, and the exit status over a local named pipe.
internal static class FiveOSAudioAgent
{
    private static void Main()
    {
        FiveOSBrokerCore.RunServer("fiveos-audio");
    }
}
