using System;
using System.IO;

// Prints the PE machine of an executable so architecture claims can be checked
// against bytes rather than names.
internal static class FiveOSPe
{
    private static int Main(string[] args)
    {
        if (args.Length != 1)
        {
            Console.Error.WriteLine("usage: FiveOSPe.exe <path>");
            return 2;
        }
        try
        {
            using (var stream = File.OpenRead(args[0]))
            using (var reader = new BinaryReader(stream))
            {
                stream.Seek(0x3C, SeekOrigin.Begin);
                int peOffset = reader.ReadInt32();
                stream.Seek(peOffset + 4, SeekOrigin.Begin);
                ushort machine = reader.ReadUInt16();
                switch (machine)
                {
                    case 0xAA64: Console.WriteLine("ARM64"); return 0;
                    case 0x8664: Console.WriteLine("AMD64"); return 0;
                    case 0x014C: Console.WriteLine("I386"); return 0;
                    case 0x01C4: Console.WriteLine("ARM"); return 0;
                    default: Console.WriteLine("UNKNOWN:0x" + machine.ToString("X4")); return 1;
                }
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine("[fiveos] " + error.Message);
            return 2;
        }
    }
}
