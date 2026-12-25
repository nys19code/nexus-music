// Installateur de Nexus Music. Avec des fichiers à la fin du .exe : il installe (ou met à jour). Sans : il désinstalle.
// Tout va dans le dossier de l'utilisateur : pas besoin d'être administrateur. Ses projets et ses sons ne sont jamais touchés.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Installateur de Nexus Music")]
[assembly: AssemblyProduct("Nexus Music")]
[assembly: AssemblyCompany("Nexus")]
[assembly: AssemblyVersion(Setup.Version + ".0")]

static class Setup
{
    public const string Version = "@VERSION@", Name = "Nexus Music", Exe = "Nexus Music.exe", Remover = "Désinstaller Nexus Music.exe", List = "fichiers installés.txt";
    const string Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\NexusMusic";
    public static string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Name);
    /// Réglages, session et sons des projets en cours : ce que l'application garde pour elle.
    static string Data { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), Name); } }
    public static string Language = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
    /// Français et anglais sont écrits sur place, les autres langues dans Langues.cs.
    public static string T(string fr, string en) { return Language == "fr" ? fr : Langues.Find(Language, en) ?? en; }
    public static bool Update; // lancé par Nexus Music lui-même, qui se ferme : pas de question, puis on le rouvre
    public static bool Links = true; // raccourcis, dossier personnel et liste des applications de Windows
    static readonly string Me = Assembly.GetExecutingAssembly().Location;

    [STAThread]
    static int Main(string[] args)
    {
        bool silent = false, wipe = false, chosen = false;
        foreach (var a in args)
        {
            if (a == "/silencieux") silent = true;
            if (a == "/sans-raccourcis") Links = false;
            if (a == "/effacer-donnees") wipe = true;
            if (a == "/mise-a-jour") Update = true;
            if (a.StartsWith("/langue=", StringComparison.Ordinal)) Language = a.Substring(8);
            if (a.StartsWith("/dossier=", StringComparison.Ordinal)) { chosen = true; Folder = Path.GetFullPath(a.Substring(9).Trim('"')); }
        }
        bool install = HasFiles();
        if (Update && install) { Links = Registered(); if (!Installed()) return 1; } // une copie que Windows ne connaît pas reste sans raccourci
        if (!install && !args.Contains("/deplace"))
        {
            // Un programme ne peut pas effacer son propre fichier : on continue depuis une copie temporaire.
            if (!chosen) Folder = Path.GetDirectoryName(Me);
            string copy = Path.Combine(Path.GetTempPath(), "Nexus-Music-desinstallation.exe");
            File.Copy(Me, copy, true);
            Process.Start(new ProcessStartInfo(copy, string.Join(" ", args.Where(a => !a.StartsWith("/dossier=", StringComparison.Ordinal))) + " /deplace \"/dossier=" + Folder + "\"") { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() });
            return 0;
        }
        if (silent)
        {
            try { if (install) Install(false, delegate { }); else Remove(wipe); return 0; }
            catch (Exception e) { File.WriteAllText(Path.Combine(Path.GetTempPath(), "nexus-music-installation.txt"), e.ToString()); return 1; }
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Window(install));
        return 0;
    }

    static BinaryReader Open(out long table, out long first)
    {
        var r = new BinaryReader(File.OpenRead(Me), Encoding.UTF8);
        table = first = 0;
        if (r.BaseStream.Length < 24) return r;
        r.BaseStream.Position = r.BaseStream.Length - 24;
        first = r.ReadInt64(); table = r.ReadInt64();
        if (Encoding.ASCII.GetString(r.ReadBytes(8)) != "NEXUSPAQ") table = 0;
        return r;
    }
    static bool HasFiles() { long t, f; using (Open(out t, out f)) return t > 0; }

    public static bool Installed() { return File.Exists(Path.Combine(Folder, Exe)) && File.Exists(Path.Combine(Folder, "resources", "app.asar")); }

    /// Prépare la nouvelle version à côté, puis l'échange d'un coup. Au moindre problème, l'ancienne est remise en place.
    public static void Install(bool desktop, Action<double> progress)
    {
        string fresh = Folder + ".nouveau", old = Folder + ".ancien";
        if (Directory.Exists(Folder) && !Installed() && Directory.EnumerateFileSystemEntries(Folder).Any()) throw new Exception(T("Ce dossier contient déjà autre chose :\n", "This folder already contains something else:\n") + Folder);
        if (!Directory.Exists(Folder) && Directory.Exists(old)) Directory.Move(old, Folder); // un échange coupé en route
        if (Update) WaitForExit(); else CloseApp();
        if (Directory.Exists(fresh)) Directory.Delete(fresh, true);
        long table, first;
        using (var r = Open(out table, out first))
        {
            r.BaseStream.Position = table;
            int n = r.ReadInt32();
            var names = new string[n]; var sizes = new long[n];
            for (int i = 0; i < n; i++) { names[i] = r.ReadString(); sizes[i] = r.ReadInt64(); }
            int count = r.ReadInt32();
            var raw = new int[count]; var packed = new int[count];
            for (int i = 0; i < count; i++) { raw[i] = r.ReadInt32(); packed[i] = r.ReadInt32(); }
            long total = sizes.Sum(), done = 0;
            if (new DriveInfo(Path.GetPathRoot(Folder)).AvailableFreeSpace < total + (200L << 20)) throw new Exception(T("Il n'y a pas assez de place sur le disque : il faut environ {0} Mo.", "There is not enough disk space: about {0} MB are needed.").Replace("{0}", ((total >> 20) + 200).ToString()));
            string root = Path.GetFullPath(fresh) + "\\";
            Directory.CreateDirectory(root);
            int file = 0; long left = 0; FileStream o = null;
            r.BaseStream.Position = first;
            try
            {
                for (int c = 0; c < count; c++)
                {
                    var data = Lzms.Unpack(r.ReadBytes(packed[c]), raw[c]);
                    int at = 0;
                    while (at < data.Length || (file < n && o == null && sizes[file] == 0))
                    {
                        if (o == null)
                        {
                            string to = Path.GetFullPath(root + names[file]);
                            if (!to.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new Exception("Fichier inattendu.");
                            Directory.CreateDirectory(Path.GetDirectoryName(to));
                            o = File.Create(to); left = sizes[file];
                        }
                        int take = (int)Math.Min(left, data.Length - at);
                        o.Write(data, at, take); at += take; left -= take; done += take;
                        if (left == 0) { o.Dispose(); o = null; file++; }
                        progress(0.97 * done / total);
                    }
                }
            }
            finally { if (o != null) o.Dispose(); }
            if (file != n) throw new Exception(T("Le fichier d'installation est incomplet. Télécharge-le à nouveau.", "The installer is incomplete. Download it again."));
            File.WriteAllLines(Path.Combine(fresh, List), names.Concat(new[] { Remover, List }), Encoding.UTF8);
        }
        // Le désinstallateur est ce même programme, sans les fichiers.
        using (var s = File.OpenRead(Me)) using (var d = File.Create(Path.Combine(fresh, Remover)))
        {
            var head = new byte[first]; int got = 0;
            while (got < head.Length) got += s.Read(head, got, head.Length - got);
            d.Write(head, 0, head.Length);
        }
        if (Directory.Exists(Folder))
        {
            if (Directory.Exists(old)) Directory.Delete(old, true);
            Try(() => Directory.Move(Folder, old), T("Nexus Music est encore ouvert. Ferme-le, puis réessaie.", "Nexus Music is still open. Close it, then try again."));
        }
        try { Try(() => Directory.Move(fresh, Folder), null); }
        catch (Exception) { if (Directory.Exists(old) && !Directory.Exists(Folder)) Directory.Move(old, Folder); throw; }
        try { if (Directory.Exists(old)) Directory.Delete(old, true); } catch (Exception) { /* restes sans importance, effacés la prochaine fois */ }
        if (Links)
        {
            // Le dossier personnel, prêt à recevoir ses plugins, ses drum kits et ses instruments.
            string mine = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyMusic), Name);
            try { foreach (var d in new[] { "Plugins", "Drum Kits", "Instruments" }) Directory.CreateDirectory(Path.Combine(mine, d)); } catch (Exception) { /* l'application le recrée à l'ouverture */ }
            if (desktop) Link(Environment.SpecialFolder.DesktopDirectory);
            if (!Update) Link(Environment.SpecialFolder.Programs); // à une mise à jour, les raccourcis restent comme il les a laissés
            using (var k = Registry.CurrentUser.CreateSubKey(Key))
            {
                string exe = Path.Combine(Folder, Exe), un = Path.Combine(Folder, Remover);
                k.SetValue("DisplayName", Name); k.SetValue("DisplayVersion", Version); k.SetValue("Publisher", "Nexus");
                k.SetValue("DisplayIcon", exe); k.SetValue("InstallLocation", Folder); k.SetValue("UninstallString", "\"" + un + "\"");
                k.SetValue("NoModify", 1); k.SetValue("NoRepair", 1);
                k.SetValue("EstimatedSize", (int)(Directory.GetFiles(Folder, "*", SearchOption.AllDirectories).Sum(f => new FileInfo(f).Length) >> 10));
            }
        }
        progress(1);
    }

    /// L'antivirus garde parfois un fichier neuf quelques secondes : on insiste un peu.
    static void Try(Action a, string says)
    {
        for (int i = 0; ; i++) try { a(); return; } catch (IOException e) { if (i > 24) throw says == null ? (Exception)e : new Exception(says); Thread.Sleep(250); } catch (UnauthorizedAccessException e) { if (i > 24) throw says == null ? (Exception)e : new Exception(says); Thread.Sleep(250); }
    }

    static string LinkFile(Environment.SpecialFolder where, string name) { return Path.Combine(Environment.GetFolderPath(where), name + ".lnk"); }
    static readonly string Second = Name + " (installé)";
    /// Raccourci « Nexus Music ». S'il en existe déjà un vers une autre copie, on le laisse et on en crée un second.
    static void Link(Environment.SpecialFolder where)
    {
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        string exe = Path.Combine(Folder, Exe), file = LinkFile(where, Name);
        if (File.Exists(file)) { string old = shell.CreateShortcut(file).TargetPath; if (!Same(old, exe) && File.Exists(old)) file = LinkFile(where, Second); }
        dynamic s = shell.CreateShortcut(file);
        s.TargetPath = exe; s.WorkingDirectory = Folder; s.IconLocation = exe + ",0"; s.Description = Name; s.Save();
    }
    static bool Same(string a, string b) { return string.Equals(a, b, StringComparison.OrdinalIgnoreCase); }

    public static void Remove(bool wipe)
    {
        // Sécurité : seulement les fichiers que l'installateur a posés, notés dans sa liste.
        string list = Path.Combine(Folder, List), root = Path.GetFullPath(Folder) + "\\";
        if (!Installed() || !File.Exists(list)) throw new Exception(T("Nexus Music n'est pas installé dans ce dossier.", "Nexus Music is not installed in this folder."));
        CloseApp();
        Thread.Sleep(600);
        var names = File.ReadAllLines(list, Encoding.UTF8);
        foreach (var f in names.Where(f => f != List).Concat(new[] { List }))
        {
            string at = Path.GetFullPath(root + f);
            if (at.StartsWith(root, StringComparison.OrdinalIgnoreCase)) Try(() => File.Delete(at), T("Nexus Music est encore ouvert. Ferme-le, puis réessaie.", "Nexus Music is still open. Close it, then try again."));
        }
        foreach (var d in Directory.GetDirectories(Folder, "*", SearchOption.AllDirectories).OrderByDescending(d => d.Length).Concat(new[] { Folder })) if (!Directory.EnumerateFileSystemEntries(d).Any()) Directory.Delete(d);
        if (wipe && Directory.Exists(Data)) Directory.Delete(Data, true);
        if (!Links) return;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        foreach (var w in new[] { Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.Programs })
            foreach (var n in new[] { Name, Second })
            {
                string file = LinkFile(w, n);
                if (File.Exists(file) && Same((string)shell.CreateShortcut(file).TargetPath, Path.Combine(Folder, Exe))) File.Delete(file);
            }
        Registry.CurrentUser.DeleteSubKeyTree(Key, false);
    }

    static bool Registered() { using (var k = Registry.CurrentUser.OpenSubKey(Key)) return k != null && Same(k.GetValue("InstallLocation") as string, Folder); }
    /// Attend la fin de Nexus Music et de ses effets, qui sont en train de se fermer.
    static void WaitForExit()
    {
        string root = Path.GetFullPath(Folder) + "\\"; var end = DateTime.Now.AddSeconds(60);
        while (new[] { "Nexus Music", "nexus-vst", "nexus-mp3" }.SelectMany(n => Process.GetProcessesByName(n)).Any(p => { try { return p.MainModule.FileName.StartsWith(root, StringComparison.OrdinalIgnoreCase); } catch (Exception) { return false; } }))
        {
            if (DateTime.Now > end) throw new Exception(T("Nexus Music est encore ouvert. Ferme-le, puis réessaie.", "Nexus Music is still open. Close it, then try again."));
            Thread.Sleep(150);
        }
    }

    public static void Open() { Process.Start(new ProcessStartInfo(Path.Combine(Folder, Exe)) { UseShellExecute = true, WorkingDirectory = Folder }); }

    /// Demande à Nexus Music de se fermer s'il est ouvert depuis ce dossier, et seulement celui-là. Il propose d'enregistrer le projet : on attend la réponse.
    static void CloseApp()
    {
        string exe = Path.Combine(Folder, Exe);
        foreach (var p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Exe)))
        {
            string path;
            try { path = p.MainModule.FileName; } catch (Exception) { continue; }
            if (!Same(path, exe) || p.MainWindowHandle == IntPtr.Zero) continue;
            p.CloseMainWindow();
            if (!p.WaitForExit(120000)) throw new Exception(T("Nexus Music est ouvert. Ferme-le, puis réessaie.", "Nexus Music is open. Close it, then try again."));
        }
    }
}

static class Look
{
    public static readonly Color Back = Color.FromArgb(20, 20, 22), Raise = Color.FromArgb(46, 46, 51), Text = Color.FromArgb(245, 245, 247), Dim = Color.FromArgb(168, 168, 176), Tint = Color.FromArgb(121, 154, 232);
    public static GraphicsPath Round(RectangleF r, float d)
    {
        var p = new GraphicsPath();
        d = Math.Min(d, Math.Min(r.Width, r.Height));
        p.AddArc(r.X, r.Y, d, d, 180, 90); p.AddArc(r.Right - d, r.Y, d, d, 270, 90); p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90); p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }
}

class Pill : Button
{
    public bool Main; bool over;
    public Pill() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true); Cursor = Cursors.Hand; }
    protected override void OnMouseEnter(EventArgs e) { over = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { over = false; Invalidate(); base.OnMouseLeave(e); }
    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics; g.Clear(Look.Back); g.SmoothingMode = SmoothingMode.AntiAlias;
        var r = new RectangleF(2, 2, Width - 4, Height - 4);
        using (var p = Look.Round(r, Height * .5f)) using (var b = new SolidBrush(Main ? (over ? Color.White : Look.Text) : (over ? ControlPaint.Light(Look.Raise, .2f) : Look.Raise))) g.FillPath(b, p);
        if (Focused && ShowFocusCues) using (var p = Look.Round(new RectangleF(.5f, .5f, Width - 1.5f, Height - 1.5f), Height * .56f)) using (var pen = new Pen(Look.Tint, 1.5f)) g.DrawPath(pen, p);
        TextRenderer.DrawText(g, Text, Font, ClientRectangle, Main ? Color.FromArgb(12, 12, 14) : Look.Text, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
    }
}

class Tick : CheckBox
{
    public Tick() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true); Cursor = Cursors.Hand; AutoSize = false; }
    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics; g.Clear(Look.Back); g.SmoothingMode = SmoothingMode.AntiAlias;
        float s = Font.Height, y = (Height - s) / 2f;
        using (var p = Look.Round(new RectangleF(1, y, s, s), s * .5f))
        {
            using (var b = new SolidBrush(Checked ? Look.Text : Look.Raise)) g.FillPath(b, p);
            if (Focused && ShowFocusCues) using (var pen = new Pen(Look.Tint, 2)) g.DrawPath(pen, p);
        }
        if (Checked) using (var pen = new Pen(Color.FromArgb(12, 12, 14), s * .13f) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
            g.DrawLines(pen, new[] { new PointF(1 + s * .26f, y + s * .52f), new PointF(1 + s * .44f, y + s * .69f), new PointF(1 + s * .76f, y + s * .33f) });
        TextRenderer.DrawText(g, Text, Font, new Rectangle((int)(s * 1.5f), 0, Width - (int)(s * 1.5f), Height), Look.Text, TextFormatFlags.VerticalCenter | TextFormatFlags.Left | TextFormatFlags.WordBreak);
    }
}

class Bar : Control
{
    double value;
    public Bar() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true); }
    public double Value { get { return value; } set { this.value = value; Invalidate(); } }
    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics; g.Clear(Look.Back); g.SmoothingMode = SmoothingMode.AntiAlias;
        using (var p = Look.Round(new RectangleF(0, 0, Width - 1, Height - 1), Height)) using (var b = new SolidBrush(Look.Raise)) g.FillPath(b, p);
        if (value > 0) using (var p = Look.Round(new RectangleF(0, 0, Math.Max(Height, (float)((Width - 1) * value)), Height - 1), Height)) using (var b = new SolidBrush(Look.Text)) g.FillPath(b, p);
    }
}

class Window : Form
{
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int size);
    readonly Label title = new Label(), text = new Label();
    readonly Pill go = new Pill { Main = true }, quit = new Pill();
    readonly Tick option = new Tick();
    readonly Bar bar = new Bar { Visible = false };
    readonly bool install;
    bool busy;
    static string T(string fr, string en) { return Setup.T(fr, en); }

    public Window(bool install)
    {
        this.install = install;
        Text = install ? T("Installer Nexus Music", "Install Nexus Music") : T("Désinstaller Nexus Music", "Uninstall Nexus Music");
        AutoScaleDimensions = new SizeF(96, 96); AutoScaleMode = AutoScaleMode.Dpi;
        Font = new Font("Segoe UI", 10.5f); BackColor = Look.Back; ForeColor = Look.Text;
        FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(520, 400);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        var logo = new PictureBox { SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(36, 36, 64, 64) };
        logo.Image = Image.FromStream(Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.png"));
        title.Font = new Font("Segoe UI", 20f, FontStyle.Bold); title.Bounds = new Rectangle(32, 118, 456, 42);
        text.ForeColor = Look.Dim; text.Bounds = new Rectangle(36, 166, 448, 100);
        option.Bounds = new Rectangle(36, 272, 448, 32);
        bar.Bounds = new Rectangle(36, 282, 448, 8);
        go.Bounds = new Rectangle(36, 326, 190, 44); quit.Bounds = new Rectangle(236, 326, 130, 44);
        go.Font = new Font("Segoe UI", 10.5f, FontStyle.Bold);
        Controls.AddRange(new Control[] { logo, title, text, option, bar, go, quit });
        AcceptButton = go; CancelButton = quit;
        quit.Click += delegate { Close(); };
        bool update = install && Setup.Installed();
        if (install)
        {
            title.Text = update ? T("Mettre Nexus Music à jour", "Update Nexus Music") : T("Installer Nexus Music", "Install Nexus Music");
            text.Text = update ? T("La version {0} remplace l'ancienne. Tes projets, tes sons et tes réglages sont gardés.\n\nSi Nexus Music est ouvert, il va se fermer.", "Version {0} replaces the old one. Your projects, sounds and settings are kept.\n\nIf Nexus Music is open, it will close.").Replace("{0}", Setup.Version)
                : T("Un studio de musique complet : sons, instruments, et les effets Diapason, VOX FX et MASTER.\n\nTon dossier « Nexus Music » sera créé dans Musique, pour tes projets, plugins, drum kits et instruments.", "A complete music studio: sounds, instruments, and the Diapason, VOX FX and MASTER effects.\n\nYour “Nexus Music” folder will be created in Music, for your projects, plugins, drum kits and instruments.");
            option.Text = T("Mettre un raccourci sur le Bureau", "Add a desktop shortcut"); option.Checked = !update; option.Visible = !update;
            go.Text = update ? T("Mettre à jour", "Update") : T("Installer", "Install");
            if (Setup.Update) Shown += Run;
        }
        else
        {
            title.Text = T("Désinstaller Nexus Music", "Uninstall Nexus Music");
            text.Text = T("Nexus Music va être retiré de cet ordinateur. Ton dossier « Nexus Music », dans Musique, reste en place avec tes projets.", "Nexus Music will be removed from this computer. Your “Nexus Music” folder, in Music, stays in place with your projects.");
            option.Text = T("Effacer aussi mes réglages et le projet non enregistré", "Also erase my settings and the unsaved project");
            go.Text = T("Désinstaller", "Uninstall");
        }
        quit.Text = T("Annuler", "Cancel");
        go.Click += Run;
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int dark = 1, caption = 0x00161414;
        DwmSetWindowAttribute(Handle, 20, ref dark, 4);
        DwmSetWindowAttribute(Handle, 35, ref caption, 4);
    }
    protected override void OnFormClosing(FormClosingEventArgs e) { if (busy && e.CloseReason == CloseReason.UserClosing) e.Cancel = true; base.OnFormClosing(e); }

    async void Run(object sender, EventArgs e)
    {
        bool offered = option.Visible, ticked = offered && option.Checked; string error = null; int shown = -1;
        busy = true; go.Visible = quit.Visible = option.Visible = false; bar.Visible = install; bar.Value = 0;
        title.Text = Setup.Update ? T("Mise à jour…", "Updating…") : install ? T("Installation…", "Installing…") : T("Désinstallation…", "Uninstalling…"); text.Text = install ? T("Ça prend moins d'une minute.", "This takes less than a minute.") : "";
        try
        {
            await Task.Run(() =>
            {
                if (!install) { Setup.Remove(ticked); return; }
                Setup.Install(ticked, v => { int k = (int)(v * 300); if (k != shown) { shown = k; BeginInvoke((Action)delegate { bar.Value = v; }); } });
            });
        }
        catch (Exception x) { error = x.Message; }
        busy = false; bar.Visible = false; quit.Visible = true; quit.Text = T("Fermer", "Close");
        if (error != null) { title.Text = T("Ça n'a pas marché", "It did not work"); text.Text = error; go.Text = T("Réessayer", "Try again"); go.Visible = true; option.Visible = offered; return; }
        if (Setup.Update) { Setup.Open(); Close(); return; }
        go.Click -= Run;
        if (!install) { title.Text = T("Nexus Music est désinstallé", "Nexus Music is uninstalled"); text.Text = T("Tes projets sont toujours dans Musique, dossier « Nexus Music ».", "Your projects are still in Music, folder “Nexus Music”."); return; }
        title.Text = T("Nexus Music est prêt", "Nexus Music is ready"); go.Visible = true;
        text.Text = ticked ? T("Tu le retrouves dans le menu Démarrer et sur ton Bureau.", "You will find it in the Start menu and on your desktop.") : T("Tu le retrouves dans le menu Démarrer.", "You will find it in the Start menu.");
        go.Text = T("Ouvrir Nexus Music", "Open Nexus Music");
        go.Click += delegate { Setup.Open(); Close(); };
        go.Focus();
    }
}
