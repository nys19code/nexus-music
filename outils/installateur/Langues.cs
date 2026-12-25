// Japonais et néerlandais de l'installateur : { anglais, japonais, néerlandais }.
static class Langues
{
    static readonly string[,] Textes =
    {
        { "This folder already contains something else:\n", "このフォルダーにはすでに別のものが入っています：\n", "Deze map bevat al iets anders:\n" },
        { "There is not enough disk space: about {0} MB are needed.", "ディスクの空き容量が足りません。約 {0} MB 必要です。", "Er is niet genoeg schijfruimte: er is ongeveer {0} MB nodig." },
        { "The installer is incomplete. Download it again.", "インストーラーが不完全です。もう一度ダウンロードしてください。", "Het installatiebestand is onvolledig. Download het opnieuw." },
        { "Nexus Music is still open. Close it, then try again.", "Nexus Musicがまだ開いています。閉じてから、もう一度お試しください。", "Nexus Music is nog open. Sluit het en probeer het opnieuw." },
        { "Nexus Music is not installed in this folder.", "このフォルダーにNexus Musicはインストールされていません。", "Nexus Music is niet in deze map geïnstalleerd." },
        { "Nexus Music is open. Close it, then try again.", "Nexus Musicが開いています。閉じてから、もう一度お試しください。", "Nexus Music is open. Sluit het en probeer het opnieuw." },
        { "Install Nexus Music", "Nexus Musicをインストール", "Nexus Music installeren" },
        { "Uninstall Nexus Music", "Nexus Musicをアンインストール", "Nexus Music verwijderen" },
        { "Update Nexus Music", "Nexus Musicをアップデート", "Nexus Music bijwerken" },
        { "Version {0} replaces the old one. Your projects, sounds and settings are kept.\n\nIf Nexus Music is open, it will close.", "バージョン {0} に置き換わります。プロジェクト、サウンド、設定はそのまま残ります。\n\nNexus Musicが開いている場合は閉じます。", "Versie {0} vervangt de oude. Je projecten, geluiden en instellingen blijven bewaard.\n\nAls Nexus Music open is, wordt het gesloten." },
        { "A complete music studio: sounds, instruments, and the Diapason, VOX FX and MASTER effects.\n\nYour “Nexus Music” folder will be created in Music, for your projects, plugins, drum kits and instruments.", "サウンド、楽器、エフェクト（Diapason、VOX FX、MASTER）がそろった音楽スタジオです。\n\n「ミュージック」に「Nexus Music」フォルダーが作られ、プロジェクト、プラグイン、ドラムキット、楽器が保存されます。", "Een complete muziekstudio: geluiden, instrumenten en de effecten Diapason, VOX FX en MASTER.\n\nJe map “Nexus Music” wordt gemaakt in Muziek, voor je projecten, plugins, drumkits en instrumenten." },
        { "Add a desktop shortcut", "デスクトップにショートカットを作る", "Snelkoppeling op het bureaublad zetten" },
        { "Update", "アップデート", "Bijwerken" },
        { "Install", "インストール", "Installeren" },
        { "Nexus Music will be removed from this computer. Your “Nexus Music” folder, in Music, stays in place with your projects.", "Nexus Musicをこのパソコンから削除します。「ミュージック」の「Nexus Music」フォルダーは、プロジェクトと一緒に残ります。", "Nexus Music wordt van deze computer verwijderd. Je map “Nexus Music”, in Muziek, blijft staan met je projecten." },
        { "Also erase my settings and the unsaved project", "設定と未保存のプロジェクトも消去する", "Ook mijn instellingen en het niet-opgeslagen project wissen" },
        { "Uninstall", "アンインストール", "Verwijderen" },
        { "Cancel", "キャンセル", "Annuleren" },
        { "Updating…", "アップデート中…", "Bezig met bijwerken…" },
        { "Installing…", "インストール中…", "Bezig met installeren…" },
        { "Uninstalling…", "アンインストール中…", "Bezig met verwijderen…" },
        { "This takes less than a minute.", "1分もかかりません。", "Dit duurt minder dan een minuut." },
        { "Close", "閉じる", "Sluiten" },
        { "It did not work", "うまくいきませんでした", "Het is niet gelukt" },
        { "Try again", "再試行", "Opnieuw proberen" },
        { "Nexus Music is uninstalled", "Nexus Musicをアンインストールしました", "Nexus Music is verwijderd" },
        { "Your projects are still in Music, folder “Nexus Music”.", "プロジェクトは「ミュージック」の「Nexus Music」フォルダーに残っています。", "Je projecten staan nog in Muziek, in de map “Nexus Music”." },
        { "Nexus Music is ready", "Nexus Musicの準備ができました", "Nexus Music is klaar" },
        { "You will find it in the Start menu and on your desktop.", "スタートメニューとデスクトップから開けます。", "Je vindt het in het menu Start en op je bureaublad." },
        { "You will find it in the Start menu.", "スタートメニューから開けます。", "Je vindt het in het menu Start." },
        { "Open Nexus Music", "Nexus Musicを開く", "Nexus Music openen" },
    };
    public static string Find(string language, string en)
    {
        int c = language == "ja" ? 1 : language == "nl" ? 2 : 0; if (c == 0) return null;
        for (int i = 0; i < Textes.GetLength(0); i++) if (Textes[i, 0] == en) return Textes[i, c];
        return null;
    }
}
