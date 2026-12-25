// Paquet.exe <dossier à livrer> <installateur vide> <installateur final>
// Paquet.exe --controler <dossier livré> <installateur final> : relit l'installateur sans le lancer et compare chaque fichier.
// Ajoute les fichiers compressés à la fin de l'installateur : [morceaux][table][position de la table][« NEXUSPAQ »]
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

static class Paquet
{
    const int Chunk = 48 << 20;

    static int Check(string root, string setup)
    {
        root = Path.GetFullPath(root).TrimEnd('\\') + "\\";
        using (var r = new BinaryReader(File.OpenRead(setup), Encoding.UTF8))
        {
            r.BaseStream.Position = r.BaseStream.Length - 24; long first = r.ReadInt64(), table = r.ReadInt64();
            r.BaseStream.Position = table; int n = r.ReadInt32(); var names = new string[n]; var sizes = new long[n];
            for (int i = 0; i < n; i++) { names[i] = r.ReadString(); sizes[i] = r.ReadInt64(); }
            int count = r.ReadInt32(); var raw = new int[count]; var packed = new byte[count][]; var sized = new int[count];
            for (int i = 0; i < count; i++) { raw[i] = r.ReadInt32(); sized[i] = r.ReadInt32(); }
            r.BaseStream.Position = first; for (int i = 0; i < count; i++) packed[i] = r.ReadBytes(sized[i]);
            var data = new byte[count][]; Parallel.For(0, count, new ParallelOptions { MaxDegreeOfParallelism = 5 }, i => { data[i] = Lzms.Unpack(packed[i], raw[i]); });
            int chunk = 0, at = 0; long bytes = 0;
            for (int i = 0; i < n; i++)
            {
                var real = File.ReadAllBytes(root + names[i]); if (real.Length != sizes[i]) throw new Exception("Taille différente : " + names[i]);
                for (int k = 0; k < real.Length; k++) { while (at == data[chunk].Length) { chunk++; at = 0; } if (real[k] != data[chunk][at++]) throw new Exception("Contenu différent : " + names[i]); }
                bytes += real.Length;
            }
            if (n != Directory.GetFiles(root, "*", SearchOption.AllDirectories).Length) throw new Exception("Il manque des fichiers.");
            Console.WriteLine("Contrôlé sans le lancer : " + n + " fichiers, " + bytes + " octets identiques.");
        }
        return 0;
    }

    static int Main(string[] a)
    {
        if (a[0] == "--controler") return Check(a[1], a[2]);
        string root = Path.GetFullPath(a[0]).TrimEnd('\\') + "\\";
        var files = Directory.GetFiles(root, "*", SearchOption.AllDirectories).OrderBy(f => f, StringComparer.OrdinalIgnoreCase).ToArray();
        // Les petits fichiers sont mis bout à bout ; les gros programmes sont coupés en morceaux.
        var table = new MemoryStream();
        var w = new BinaryWriter(table, Encoding.UTF8);
        w.Write(files.Length);
        foreach (var f in files) { w.Write(f.Substring(root.Length)); w.Write(new FileInfo(f).Length); }
        var chunks = new List<byte[]>();
        var cur = new MemoryStream();
        var buf = new byte[1 << 20];
        foreach (var f in files)
            using (var s = File.OpenRead(f))
            {
                int n;
                while ((n = s.Read(buf, 0, (int)Math.Min(buf.Length, Chunk - cur.Length))) > 0)
                {
                    cur.Write(buf, 0, n);
                    if (cur.Length == Chunk) { chunks.Add(cur.ToArray()); cur = new MemoryStream(); }
                }
            }
        if (cur.Length > 0) chunks.Add(cur.ToArray());
        var packed = new byte[chunks.Count][];
        Parallel.For(0, chunks.Count, new ParallelOptions { MaxDegreeOfParallelism = 5 }, i => { packed[i] = Lzms.Pack(chunks[i]); });
        w.Write(chunks.Count);
        for (int i = 0; i < chunks.Count; i++) { w.Write(chunks[i].Length); w.Write(packed[i].Length); }
        w.Flush();
        using (var o = File.Create(a[2]))
        {
            var stub = File.ReadAllBytes(a[1]);
            o.Write(stub, 0, stub.Length);
            foreach (var p in packed) o.Write(p, 0, p.Length);
            long at = o.Position;
            table.Position = 0; table.CopyTo(o);
            o.Write(BitConverter.GetBytes((long)stub.Length), 0, 8);
            o.Write(BitConverter.GetBytes(at), 0, 8);
            o.Write(Encoding.ASCII.GetBytes("NEXUSPAQ"), 0, 8);
            Console.WriteLine(files.Length + " fichiers, " + chunks.Sum(c => (long)c.Length) / 1048576 + " Mo -> " + o.Length / 1048576 + " Mo");
        }
        return 0;
    }
}
