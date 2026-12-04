using System;

// Administrative broker host. It runs as a SYSTEM scheduled task at startup
// (not as a Windows service), so it needs no ServiceProcess reference and no
// SCM installation step. BrokerCore enforces the pipe ACL and deadlines.
internal static class FiveOSAdminService
{
    private static void Main()
    {
        FiveOSBrokerCore.RunServer("fiveos-admin");
    }
}
