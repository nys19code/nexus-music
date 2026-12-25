// Fait tourner un effet VST3 dans un programme à part : s'il plante, Nexus Music reste ouvert.
// Dialogue par l'entrée et la sortie standard : [taille u32][type u8][contenu].
//   reçoit  P souris inventée (essais) · A bloc de son, et les réglages automatisés pendant ce bloc · E montrer la fenêtre · H la cacher · S demander les réglages · R remettre des réglages · N demander la liste des boutons
//   Lancé avec « image », il ouvre l'effet hors de l'écran, envoie son image (I : largeur, hauteur, points) et s'arrête.
//   envoie  O prêt (JSON) · A son traité · S réglages · L nouvelle latence · D un réglage a changé · T un bouton tourné à la main · M « créer une automation » choisi au clic droit · N liste des boutons · F fenêtre fermée · G un fichier est tiré hors de la fenêtre (JSON) · g où en est la souris qui le tient · X erreur
#define NOMINMAX
#include <windows.h>
#include <avrt.h>
#include <dwmapi.h>
#include <io.h>
#include <shellapi.h>
#include <uiautomation.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <map>
#include <mutex>
#include <string>
#include <vector>
#include <xmmintrin.h>
#include "vst3.h"
#pragma comment(lib, "user32")
#pragma comment(lib, "gdi32")
#pragma comment(lib, "ole32")
#pragma comment(lib, "avrt")
#pragma comment(lib, "dwmapi")
#pragma comment(lib, "oleaut32")
#pragma comment(lib, "shell32")
using namespace vst;
using Octets = std::vector<uint8_t>;

/* ---------- dialogue ---------- */
static HANDLE entree, sortie; static std::mutex verrouSortie; static DWORD filPrincipal; static HWND courrier, mere;
static bool lire(void* b, uint32_t n) { auto p = (char*)b; while (n) { DWORD l = 0; if (!ReadFile(entree, p, n, &l, nullptr) || !l) return false; p += l; n -= l; } return true; }
static void envoyer(char type, const void* b = nullptr, uint32_t n = 0) {
  static Octets t; std::lock_guard g(verrouSortie); t.resize(5 + n); uint32_t taille = n + 1; memcpy(t.data(), &taille, 4); t[4] = (uint8_t)type; if (n) memcpy(t.data() + 5, b, n);
  for (DWORD fait = 0, e = 0; fait < t.size(); fait += e) if (!WriteFile(sortie, t.data() + fait, (DWORD)t.size() - fait, &e, nullptr) || !e) return;
}
static void envoyer(char type, const std::string& s) { envoyer(type, s.data(), (uint32_t)s.size()); }
static std::string utf8(const wchar_t* s) { int n = WideCharToMultiByte(CP_UTF8, 0, s, -1, nullptr, 0, nullptr, nullptr); std::string r(n ? n - 1 : 0, 0); WideCharToMultiByte(CP_UTF8, 0, s, -1, r.data(), n, nullptr, nullptr); return r; }
static std::string json(const std::string& s) { std::string r = "\""; for (unsigned char c : s) { if (c == '"' || c == '\\') { r += '\\'; r += (char)c; } else if (c >= 32) r += (char)c; } return r + "\""; }
[[noreturn]] static void echouer(const std::string& m) { envoyer('X', m); Sleep(50); ExitProcess(2); }

/* ---------- objets que l'effet attend de son hôte ---------- */
template <class... I> struct Objet : I... {
  std::atomic<uint32_t> n{ 1 };
  tresult __stdcall queryInterface(const TUID iid, void** o) override {
    *o = nullptr; ((I::iid.vaut(iid) ? (void)(*o = static_cast<I*>(this)) : (void)0), ...);
    if (!*o && FUnknown::iid.vaut(iid)) { void* premier = nullptr; ((premier ? (void)0 : (void)(premier = static_cast<I*>(this))), ...); *o = premier; }
    if (*o) { addRef(); return kResultOk; } return kNoInterface;
  }
  uint32_t __stdcall addRef() override { return ++n; }
  uint32_t __stdcall release() override { auto r = --n; if (!r) delete this; return r; }
  virtual ~Objet() = default;
};
struct Flux : Objet<IBStream> {
  Octets d; size_t p = 0; Flux() = default; Flux(const uint8_t* b, size_t n) : d(b, b + n) {}
  tresult __stdcall read(void* b, int32_t n, int32_t* lu) override { size_t k = std::min<size_t>(std::max(n, 0), d.size() - std::min(p, d.size())); if (k) memcpy(b, d.data() + p, k); p += k; if (lu) *lu = (int32_t)k; return kResultOk; }
  tresult __stdcall write(void* b, int32_t n, int32_t* e) override { if (n < 0) return kInvalidArgument; if (p + n > d.size()) d.resize(p + n); if (n) memcpy(d.data() + p, b, n); p += n; if (e) *e = n; return kResultOk; }
  tresult __stdcall seek(int64_t pos, int32_t mode, int64_t* r) override { int64_t v = pos + (mode == 1 ? (int64_t)p : mode == 2 ? (int64_t)d.size() : 0); if (v < 0) return kInvalidArgument; p = (size_t)v; if (r) *r = v; return kResultOk; }
  tresult __stdcall tell(int64_t* r) override { if (r) *r = (int64_t)p; return kResultOk; }
};
struct Attributs : Objet<IAttributeList> {
  std::map<std::string, int64_t> i; std::map<std::string, double> f; std::map<std::string, std::u16string> s; std::map<std::string, Octets> b;
  tresult __stdcall setInt(const char* k, int64_t v) override { i[k] = v; return kResultOk; } tresult __stdcall getInt(const char* k, int64_t& v) override { auto x = i.find(k); if (x == i.end()) return kResultFalse; v = x->second; return kResultOk; }
  tresult __stdcall setFloat(const char* k, double v) override { f[k] = v; return kResultOk; } tresult __stdcall getFloat(const char* k, double& v) override { auto x = f.find(k); if (x == f.end()) return kResultFalse; v = x->second; return kResultOk; }
  tresult __stdcall setString(const char* k, const char16_t* v) override { s[k] = v; return kResultOk; }
  tresult __stdcall getString(const char* k, char16_t* v, uint32_t o) override { auto x = s.find(k); if (x == s.end() || o < 2) return kResultFalse; size_t n = std::min<size_t>(x->second.size(), o / 2 - 1); memcpy(v, x->second.data(), n * 2); v[n] = 0; return kResultOk; }
  tresult __stdcall setBinary(const char* k, const void* d, uint32_t n) override { b[k] = Octets((const uint8_t*)d, (const uint8_t*)d + n); return kResultOk; } tresult __stdcall getBinary(const char* k, const void*& d, uint32_t& n) override { auto x = b.find(k); if (x == b.end()) return kResultFalse; d = x->second.data(); n = (uint32_t)x->second.size(); return kResultOk; }
};
struct Message : Objet<IMessage> { std::string id; Attributs* a = new Attributs; ~Message() { a->release(); } FIDString __stdcall getMessageID() override { return id.c_str(); } void __stdcall setMessageID(FIDString v) override { id = v ? v : ""; } IAttributeList* __stdcall getAttributes() override { return a; } };
struct Hote : Objet<IHostApplication> {
  tresult __stdcall getName(String128 n) override { memcpy(n, u"Nexus Music", 24); return kResultOk; }
  tresult __stdcall createInstance(TUID cid, TUID iid, void** o) override { FUnknown* x = IMessage::iid.vaut(cid) ? (FUnknown*)new Message : IAttributeList::iid.vaut(cid) ? (FUnknown*)new Attributs : nullptr; if (!x) { *o = nullptr; return kNoInterface; } auto r = x->queryInterface(iid, o); x->release(); return r; }
};

struct File : Objet<IParamValueQueue> {
  ParamID id = 0; std::vector<std::pair<int32_t, ParamValue>> pts;
  ParamID __stdcall getParameterId() override { return id; } int32_t __stdcall getPointCount() override { return (int32_t)pts.size(); }
  tresult __stdcall getPoint(int32_t i, int32_t& d, ParamValue& v) override { if (i < 0 || i >= (int32_t)pts.size()) return kResultFalse; d = pts[i].first; v = pts[i].second; return kResultOk; }
  tresult __stdcall addPoint(int32_t d, ParamValue v, int32_t& i) override { i = (int32_t)pts.size(); pts.push_back({ d, v }); return kResultOk; }
};
struct Changements : Objet<IParameterChanges> {
  std::vector<File*> files; int32_t nb = 0; ~Changements() { for (auto f : files) f->release(); }
  void vider() { nb = 0; }
  int32_t __stdcall getParameterCount() override { return nb; } IParamValueQueue* __stdcall getParameterData(int32_t i) override { return i >= 0 && i < nb ? files[i] : nullptr; }
  IParamValueQueue* __stdcall addParameterData(const ParamID& id, int32_t& i) override {
    for (i = 0; i < nb; i++) if (files[i]->id == id) return files[i];
    if (nb == (int32_t)files.size()) files.push_back(new File); files[nb]->id = id; files[nb]->pts.clear(); i = nb; return files[nb++];
  }
};

/* ---------- l'effet ---------- */
enum { MSG_MONTRER = WM_APP + 1, MSG_CACHER, MSG_LIRE, MSG_REMETTRE, MSG_RELANCER, MSG_FIN, MSG_LISTE, MSG_TROUVE, MSG_ESSAI, MSG_VOILER };
static IComponent* composant; static IAudioProcessor* processeur; static IEditController* controleur; static IPlugView* vue; static HWND fenetre, contenu; static std::wstring titre; static DWORD parent;
static std::mutex verrouSon, verrouReglages; static std::map<ParamID, ParamValue> versEffet, versVue, versPage; static std::atomic<bool> change{ false }; static bool cache = false, redimensionne = false, horsLigne = false, portrait = false; // hors ligne : le son est calculé pour un export, sans se presser ; portrait : l'effet ne s'ouvre que pour montrer son image
static double debit; static int32_t blocMax; static int entreesCanaux = 0, sortiesCanaux = 0; static uint32_t latence = 0;

/* ---------- les boutons de l'effet ---------- */
static std::wstring etiquette = L"{nom}", refus; static std::atomic<bool> visible{ false }; static std::atomic<bool> sonde{ false }; static std::vector<ParamID> annonces; static std::map<ParamID, ParamValue> avantSonde, deplaces; // pendant la recherche : ce que l'effet annonce, et ce qu'il change en passant
static ParameterInfo infoDe(ParamID id) { ParameterInfo r{}; if (controleur) for (int32_t i = 0, n = controleur->getParameterCount(); i < n; i++) { ParameterInfo x{}; if (controleur->getParameterInfo(i, x) == kResultOk && x.id == id) return x; } r.id = id; return r; }
static bool automatisable(const ParameterInfo& x) { return (x.flags & ParameterInfo::kCanAutomate) && !(x.flags & (ParameterInfo::kIsReadOnly | ParameterInfo::kIsHidden)); }
static std::string jsonDe(const ParameterInfo& x, double v) { char n[40]; snprintf(n, sizeof n, "%.9g", v); return "{\"id\":" + std::to_string(x.id) + ",\"nom\":" + json(utf8((const wchar_t*)x.title)) + ",\"v\":" + n + "}"; }
static void listerBoutons() { std::string l = "["; if (controleur) for (int32_t i = 0, n = controleur->getParameterCount(), k = 0; i < n && k < 500; i++) { ParameterInfo x{}; if (controleur->getParameterInfo(i, x) != kResultOk || !automatisable(x)) continue; if (k++) l += ","; l += jsonDe(x, controleur->getParamNormalized(x.id)); } envoyer('N', l + "]"); }
static void demanderAutomation(ParamID id) { envoyer('M', jsonDe(infoDe(id), controleur->getParamNormalized(id))); }

/** Le menu du clic droit : « Créer une automation », puis les lignes que le plugin y ajoute lui-même. */
struct MenuBouton : Objet<IContextMenu> {
  struct Ligne { IContextMenuItem x; IContextMenuTarget* c; }; std::vector<Ligne> l; bool aBouton = false; ParamID id = 0;
  ~MenuBouton() { for (auto& y : l) if (y.c) y.c->release(); }
  int32_t __stdcall getItemCount() override { return (int32_t)l.size(); }
  tresult __stdcall getItem(int32_t i, IContextMenuItem& x, IContextMenuTarget** c) override { if (i < 0 || i >= (int32_t)l.size()) return kInvalidArgument; x = l[i].x; if (c) { *c = l[i].c; if (*c) (*c)->addRef(); } return kResultOk; }
  tresult __stdcall addItem(const IContextMenuItem& x, IContextMenuTarget* c) override { if (c) c->addRef(); l.push_back({ x, c }); return kResultOk; }
  tresult __stdcall removeItem(const IContextMenuItem& x, IContextMenuTarget* c) override { for (auto i = l.begin(); i != l.end(); ++i) if (i->x.tag == x.tag && i->c == c) { if (c) c->release(); l.erase(i); return kResultOk; } return kResultFalse; }
  tresult __stdcall popup(int32_t x, int32_t y) override { if (!contenu) return kResultFalse; POINT p{ x, y }; ClientToScreen(contenu, &p); ouvrir(p); return kResultOk; }
  void ouvrir(POINT p) {
    if (cache) { if (aBouton) demanderAutomation(id); return; } // essais : personne pour cliquer
    addRef(); auto h = CreatePopupMenu(); std::vector<HMENU> pile{ h }; std::vector<std::wstring> noms{ L"" };
    if (aBouton) { std::wstring s = etiquette, n = (const wchar_t*)infoDe(id).title; for (size_t i = 0; (i = n.find(L'&', i)) != std::wstring::npos; i += 2) n.insert(i, 1, L'&'); if (auto i = s.find(L"{nom}"); i != std::wstring::npos) s.replace(i, 5, n); AppendMenuW(h, MF_STRING, 1, s.c_str()); if (!l.empty()) AppendMenuW(h, MF_SEPARATOR, 0, nullptr); }
    for (size_t i = 0; i < l.size(); i++) {
      auto& y = l[i].x; auto nom = (const wchar_t*)y.name;
      if ((y.flags & IContextMenuItem::kIsGroupStart) == IContextMenuItem::kIsGroupStart) { pile.push_back(CreatePopupMenu()); noms.push_back(nom); }
      else if ((y.flags & IContextMenuItem::kIsGroupEnd) == IContextMenuItem::kIsGroupEnd) { if (pile.size() > 1) { auto s = pile.back(); pile.pop_back(); AppendMenuW(pile.back(), MF_POPUP, (UINT_PTR)s, noms.back().c_str()); noms.pop_back(); } }
      else if (y.flags & IContextMenuItem::kIsSeparator) AppendMenuW(pile.back(), MF_SEPARATOR, 0, nullptr); else AppendMenuW(pile.back(), MF_STRING | (y.flags & IContextMenuItem::kIsDisabled ? MF_GRAYED : 0) | (y.flags & IContextMenuItem::kIsChecked ? MF_CHECKED : 0), 10 + i, nom);
    }
    while (pile.size() > 1) { auto s = pile.back(); pile.pop_back(); AppendMenuW(pile.back(), MF_POPUP, (UINT_PTR)s, noms.back().c_str()); noms.pop_back(); }
    int r = TrackPopupMenuEx(h, TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON, p.x, p.y, fenetre, nullptr); DestroyMenu(h); if (r == 1) demanderAutomation(id); else if (r >= 10 && r - 10 < (int)l.size() && l[r - 10].c) l[r - 10].c->executeMenuItem(l[r - 10].x.tag); release();
  }
};

struct Ecouteur : Objet<IComponentHandler, IComponentHandler2, IComponentHandler3> {
  IContextMenu* __stdcall createContextMenu(IPlugView*, const ParamID* id) override { auto m = new MenuBouton; if (id && automatisable(infoDe(*id))) { m->aBouton = true; m->id = *id; } return m; }
  tresult __stdcall beginEdit(ParamID id) override { if (sonde) annonces.push_back(id); return kResultOk; } tresult __stdcall endEdit(ParamID) override { return kResultOk; }
  tresult __stdcall performEdit(ParamID id, ParamValue v) override { { std::lock_guard g(verrouReglages); versEffet[id] = v; if (!sonde) versPage[id] = v; } if (sonde) { annonces.push_back(id); deplaces[id] = v; } else change = true; return kResultOk; }
  tresult __stdcall restartComponent(int32_t d) override { if (d & (1 << 0 | 1 << 1 | 1 << 3)) PostMessageW(courrier, MSG_RELANCER, 0, 0); change = true; return kResultOk; }
  tresult __stdcall setDirty(TBool d) override { if (d) change = true; return kResultOk; } tresult __stdcall requestOpenEditor(FIDString) override { PostMessageW(courrier, MSG_MONTRER, 0, 0); return kResultOk; }
  tresult __stdcall startGroupEdit() override { return kResultOk; } tresult __stdcall finishGroupEdit() override { return kResultOk; }
};
static void activer(bool oui) { if (oui) { composant->setActive(1); processeur->setProcessing(1); latence = processeur->getLatencySamples(); } else { processeur->setProcessing(0); composant->setActive(0); } }

/* ---------- un fichier tiré hors de la fenêtre de l'effet ---------- */
// Certains effets donnent leur résultat à glisser (« Drag to DAW »). Leur fenêtre couvre la playlist et ils tournent dans un autre programme que la page :
// on prend la main au moment où ils lancent le glisser de Windows, on efface leur fenêtre, et la page montre elle-même où le son tombera.
static decltype(&DoDragDrop) vraiGlisser = DoDragDrop; static std::atomic<bool> glisse{ false }; static bool voile = false;
struct Souris { int32_t x, y, l, h; uint32_t etat; }; // place dans la page, taille de la page ; etat : 1 au-dessus de Nexus Music · 4 bouton tenu · 8 Échap · 16 au-dessus d'un autre programme ; vers la page aussi 32 lâché · 64 abandonné
static std::mutex verrouSouris; static Souris inventee{};
/** La fenêtre où la page est dessinée, dans celle de Nexus Music. */
static HWND page() { static HWND p = nullptr; if (p && IsWindow(p)) return p; p = nullptr; EnumChildWindows(mere, [](HWND h, LPARAM l) -> BOOL { wchar_t n[64]; if (GetClassNameW(h, n, 64) && !wcscmp(n, L"Chrome_RenderWidgetHostHWND") && IsWindowVisible(h)) { *(HWND*)l = h; return FALSE; } return TRUE; }, (LPARAM)&p); return p ? p : mere; }
static Souris lireSouris() {
  if (cache) { std::lock_guard g(verrouSouris); return inventee; }
  POINT p{}; GetCursorPos(&p); auto tenu = [](int t) { return (GetAsyncKeyState(t) & 0x8000) != 0; }; HWND sous = GetAncestor(WindowFromPoint(p), GA_ROOT); DWORD pid = 0; if (sous) GetWindowThreadProcessId(sous, &pid);
  RECT c{}; GetClientRect(page(), &c); Souris s{ 0, 0, c.right, c.bottom, (sous == mere ? 1u : pid && pid != GetCurrentProcessId() ? 16u : 0u) | (tenu(GetSystemMetrics(SM_SWAPBUTTON) ? VK_RBUTTON : VK_LBUTTON) ? 4u : 0u) | (tenu(VK_ESCAPE) ? 8u : 0u) }; ScreenToClient(page(), &p); s.x = p.x; s.y = p.y; return s;
}
static std::vector<std::wstring> fichiersDe(IDataObject* d) {
  std::vector<std::wstring> l; FORMATETC f{ CF_HDROP, nullptr, DVASPECT_CONTENT, -1, TYMED_HGLOBAL }; STGMEDIUM m{}; if (!d || FAILED(d->GetData(&f, &m))) return l;
  auto h = (HDROP)m.hGlobal; UINT n = DragQueryFileW(h, 0xFFFFFFFF, nullptr, 0); for (UINT i = 0; i < n && i < 16; i++) { std::wstring s(DragQueryFileW(h, i, nullptr, 0) + 1, 0); s.resize(DragQueryFileW(h, i, s.data(), (UINT)s.size())); l.push_back(s); } ReleaseStgMedium(&m); return l;
}
static bool estSon(const std::wstring& s) { auto i = s.rfind(L'.'); if (i == std::wstring::npos) return false; std::wstring e = s.substr(i + 1); for (auto& c : e) c = towlower(c); for (auto x : { L"wav", L"mp3", L"flac", L"ogg", L"aif", L"aiff" }) if (e == x) return true; return false; }
static HRESULT WINAPI glisserVersPage(IDataObject* d, IDropSource* source, DWORD permis, DWORD* effet) {
  auto l = fichiersDe(d); if (l.empty() || !std::all_of(l.begin(), l.end(), estSon) || !(permis & DROPEFFECT_COPY) || (!mere && !cache) || glisse.exchange(true)) return vraiGlisser(d, source, permis, effet);
  std::string j = "{\"fichiers\":["; for (auto& s : l) { if (j.back() != '[') j += ","; j += json(utf8(s.c_str())); } envoyer('G', j + "]}");
  PostMessageW(courrier, MSG_VOILER, 1, 0); auto dire = [](Souris s) { envoyer('g', &s, sizeof s); }; Souris debut = lireSouris(), avant{ -1, -1 }; bool parti = false, lache = false, ailleurs = false; int dehors = 0;
  for (;;) {
    MSG m; while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) { if (m.message == WM_QUIT) { PostQuitMessage((int)m.wParam); goto fini; } if (m.message >= WM_MOUSEFIRST && m.message <= WM_MOUSELAST) continue; TranslateMessage(&m); DispatchMessageW(&m); }
    Souris s = lireSouris(); if (!parti && std::max(abs(s.x - debut.x), abs(s.y - debut.y)) >= 20) parti = true; // un clic un peu tremblant ne pose rien
    if (s.etat & 8) break; if (!(s.etat & 4)) { lache = parti; if (lache) { s.etat |= 32; dire(s); } break; }
    dehors = s.etat & 16 ? dehors + 1 : 0; if (dehors > 20) { ailleurs = true; break; } // resté sur un autre programme (l'Explorateur, un autre logiciel) : Windows reprend la main
    if (parti && memcmp(&s, &avant, sizeof s)) { avant = s; dire(s); } MsgWaitForMultipleObjectsEx(0, nullptr, 12, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
  }
fini:
  if (!lache) dire({ 0, 0, 0, 0, 64 }); HRESULT r = lache ? DRAGDROP_S_DROP : DRAGDROP_S_CANCEL; if (effet) *effet = lache ? DROPEFFECT_COPY : DROPEFFECT_NONE; if (ailleurs) r = vraiGlisser(d, source, permis, effet);
  PostMessageW(courrier, MSG_VOILER, 0, lache); glisse = false; return r;
}
/** L'effet appelle notre fonction au lieu de celle de Windows. Le fichier du plugin n'est pas touché : seulement sa copie en mémoire. */
static HWND WINAPI sousLaSouris(POINT) { return contenu ? GetWindow(contenu, GW_CHILD) : nullptr; } // essais : la fenêtre est hors de l'écran, Windows ne la trouve pas sous la souris
static void detourner(HMODULE m) {
  auto b = (uint8_t*)m; auto nt = (IMAGE_NT_HEADERS*)(b + ((IMAGE_DOS_HEADER*)b)->e_lfanew); auto dossier = [&](int i) { return nt->OptionalHeader.DataDirectory[i].VirtualAddress; };
  auto table = [&](DWORD nom, DWORD noms, DWORD adresses) { const bool ole = !_stricmp((char*)b + nom, "ole32.dll"); if (!noms || (!ole && (!cache || _stricmp((char*)b + nom, "user32.dll")))) return; const char* cherche = ole ? "DoDragDrop" : "WindowFromPoint"; void* notre = ole ? (void*)glisserVersPage : (void*)sousLaSouris; auto n = (IMAGE_THUNK_DATA*)(b + noms); auto a = (void**)(b + adresses); for (; n->u1.AddressOfData; n++, a++) if (!IMAGE_SNAP_BY_ORDINAL(n->u1.Ordinal) && !strcmp(((IMAGE_IMPORT_BY_NAME*)(b + n->u1.AddressOfData))->Name, cherche)) { DWORD p; if (VirtualProtect(a, sizeof *a, PAGE_READWRITE, &p)) { *a = notre; VirtualProtect(a, sizeof *a, p, &p); } } };
  if (auto o = dossier(IMAGE_DIRECTORY_ENTRY_IMPORT)) for (auto d = (IMAGE_IMPORT_DESCRIPTOR*)(b + o); d->Name; d++) table(d->Name, d->OriginalFirstThunk, d->FirstThunk);
  if (auto o = dossier(IMAGE_DIRECTORY_ENTRY_DELAY_IMPORT)) for (auto d = (IMAGE_DELAYLOAD_DESCRIPTOR*)(b + o); d->DllNameRVA; d++) if (d->Attributes.RvaBased) table(d->DllNameRVA, d->ImportNameTableRVA, d->ImportAddressTableRVA);
}

static void ouvrirEffet(const wchar_t* chemin) {
  HMODULE m = LoadLibraryExW(chemin, nullptr, LOAD_WITH_ALTERED_SEARCH_PATH); if (!m) echouer("chargement " + std::to_string(GetLastError())); if (!horsLigne && !portrait) detourner(m);
  if (auto init = (bool(__stdcall*)())GetProcAddress(m, "InitDll")) init();
  auto fabrique = (IPluginFactory * (__stdcall*)()) GetProcAddress(m, "GetPluginFactory"); if (!fabrique) echouer("ce n'est pas un VST3"); IPluginFactory* f = fabrique(); if (!f) echouer("usine absente");
  auto hote = new Hote; IPluginFactory3* f3 = nullptr; if (f->queryInterface(IPluginFactory3::iid.o, (void**)&f3) == kResultOk && f3) f3->setHostContext(hote);
  IPluginFactory2* f2 = nullptr; f->queryInterface(IPluginFactory2::iid.o, (void**)&f2); PClassInfo c{}; bool trouve = false; std::string genre, editeur;
  for (int32_t i = 0; i < f->countClasses() && !trouve; i++) if (f->getClassInfo(i, &c) == kResultOk && !strcmp(c.category, "Audio Module Class")) { trouve = true; PClassInfo2 c2{}; if (f2 && f2->getClassInfo2(i, &c2) == kResultOk) { genre = c2.subCategories; editeur = c2.vendor; } }
  if (!trouve) echouer("aucun effet dans ce fichier"); if (genre.find("Instrument") != std::string::npos && genre.find("Fx") == std::string::npos) echouer("instrument");
  if (f->createInstance(c.cid, IComponent::iid.o, (void**)&composant) != kResultOk || !composant) echouer("création refusée");
  if (composant->initialize(hote) != kResultOk) echouer("démarrage refusé"); if (composant->queryInterface(IAudioProcessor::iid.o, (void**)&processeur) != kResultOk) echouer("pas de son");
  if (composant->queryInterface(IEditController::iid.o, (void**)&controleur) != kResultOk || !controleur) {
    controleur = nullptr; TUID cid; if (composant->getControllerClassId(cid) == kResultOk && f->createInstance(cid, IEditController::iid.o, (void**)&controleur) == kResultOk && controleur) {
      controleur->initialize(hote); IConnectionPoint *a = nullptr, *b = nullptr; composant->queryInterface(IConnectionPoint::iid.o, (void**)&a); controleur->queryInterface(IConnectionPoint::iid.o, (void**)&b); if (a && b) { a->connect(b); b->connect(a); }
      auto s = new Flux; if (composant->getState(s) == kResultOk) { s->p = 0; controleur->setComponentState(s); } s->release();
    }
  }
  if (controleur) controleur->setComponentHandler(new Ecouteur);
  // Une entrée et une sortie stéréo ; les entrées annexes (sidechain) restent coupées.
  int32_t ne = composant->getBusCount(0, 0), ns = composant->getBusCount(0, 1); if (!ns) echouer("pas de sortie"); if (!ne) echouer("instrument");
  std::vector<uint64_t> ae(ne), as(ns); for (int i = 0; i < ne; i++) if (processeur->getBusArrangement(0, i, ae[i]) != kResultOk) ae[i] = 3; for (int i = 0; i < ns; i++) if (processeur->getBusArrangement(1, i, as[i]) != kResultOk) as[i] = 3;
  auto de = ae, ds = as; ae[0] = as[0] = 3; if (processeur->setBusArrangements(ae.data(), ne, as.data(), ns) != kResultOk) processeur->setBusArrangements(de.data(), ne, ds.data(), ns);
  BusInfo b{}; composant->getBusInfo(0, 0, 0, b); entreesCanaux = b.channelCount; composant->getBusInfo(0, 1, 0, b); sortiesCanaux = b.channelCount; for (int i = 0; i < ne; i++) composant->activateBus(0, 0, i, i == 0); for (int i = 0; i < ns; i++) composant->activateBus(0, 1, i, i == 0);
  ProcessSetup r{ horsLigne ? 2 : 0, 0, blocMax, debit }; if (processeur->setupProcessing(r) != kResultOk) echouer("débit refusé"); activer(true);
  char cid[33]; for (int i = 0; i < 16; i++) snprintf(cid + i * 2, 3, "%02X", (uint8_t)c.cid[i]);
  envoyer('O', "{\"nom\":" + json(c.name) + ",\"editeur\":" + json(editeur) + ",\"cid\":\"" + cid + "\",\"latence\":" + std::to_string(latence) + ",\"canaux\":[" + std::to_string(entreesCanaux) + "," + std::to_string(sortiesCanaux) + "],\"reglages\":" + std::to_string(controleur ? controleur->getParameterCount() : 0) + "}");
}

/* ---------- le son, sur son propre fil ---------- */
struct EnTete { double temps, tempo; uint32_t lecture, n; };
static DWORD WINAPI filSon(void*) {
  DWORD tache = 0; if (!horsLigne) AvSetMmThreadCharacteristicsW(L"Pro Audio", &tache); _MM_SET_FLUSH_ZERO_MODE(_MM_FLUSH_ZERO_ON); _mm_setcsr(_mm_getcsr() | 0x40);
  Octets m; std::vector<std::vector<float>> e(std::max(entreesCanaux, 2)), s(std::max(sortiesCanaux, 2)); std::vector<float*> pe, ps; for (auto& x : e) { x.resize(blocMax); pe.push_back(x.data()); } for (auto& x : s) { x.resize(blocMax); ps.push_back(x.data()); }
  auto entrants = new Changements, sortants = new Changements; int64_t ecoule = 0; std::vector<float> rendu(blocMax * 2);
  for (;;) {
    uint32_t taille; if (!lire(&taille, 4) || !taille || taille > 256u << 20) break; m.resize(taille); if (!lire(m.data(), taille)) break; char type = (char)m[0]; const uint8_t* c = m.data() + 1;
    if (type == 'A') {
      if (taille < 1 + sizeof(EnTete) || taille < 1 + sizeof(EnTete) + (size_t)((const EnTete*)c)->n * 8) continue; // bloc incomplet
      EnTete h; memcpy(&h, c, sizeof h); int n = std::min<int>((int)h.n, blocMax); auto son = (const float*)(c + sizeof h);
      for (auto& x : e) std::fill(x.begin(), x.end(), 0.f); if (entreesCanaux == 1) for (int i = 0; i < n; i++) e[0][i] = (son[i] + son[h.n + i]) * .5f; else { memcpy(e[0].data(), son, n * 4); memcpy(e[1].data(), son + h.n, n * 4); }
      entrants->vider(); sortants->vider(); { std::lock_guard g(verrouReglages); for (auto [id, v] : versEffet) { int32_t i, j; entrants->addParameterData(id, i)->addPoint(0, v, j); } versEffet.clear();
        struct Point { uint32_t id, ou; double v; }; auto suite = c + sizeof h + (size_t)h.n * 8; for (size_t k = (taille - 1 - sizeof h - (size_t)h.n * 8) / sizeof(Point); k--; suite += sizeof(Point)) { Point y; memcpy(&y, suite, sizeof y); int32_t i, j; entrants->addParameterData(y.id, i)->addPoint(std::min<int32_t>((int32_t)y.ou, n - 1), y.v, j); versVue[y.id] = y.v; } }
      ProcessContext x{}; x.state = ProcessContext::kProjectTimeMusicValid | ProcessContext::kTempoValid | ProcessContext::kTimeSigValid | ProcessContext::kBarPositionValid | ProcessContext::kContTimeValid | (h.lecture ? ProcessContext::kPlaying : 0);
      x.sampleRate = debit; x.projectTimeMusic = h.temps; x.projectTimeSamples = (int64_t)(h.temps * 60 / h.tempo * debit); x.continousTimeSamples = ecoule; x.tempo = h.tempo; x.timeSigNumerator = x.timeSigDenominator = 4; x.barPositionMusic = floor(h.temps / 4) * 4; ecoule += n;
      std::vector<AudioBusBuffers> be(composant->getBusCount(0, 0)), bs(composant->getBusCount(0, 1)); be[0].numChannels = entreesCanaux; be[0].canaux = pe.data(); bs[0].numChannels = sortiesCanaux; bs[0].canaux = ps.data();
      ProcessData d; d.processMode = horsLigne ? 2 : 0; d.numSamples = n; d.numInputs = (int32_t)be.size(); d.numOutputs = (int32_t)bs.size(); d.inputs = be.data(); d.outputs = bs.data(); d.inputParameterChanges = entrants; d.outputParameterChanges = sortants; d.processContext = &x;
      tresult r; { std::lock_guard g(verrouSon); r = processeur->process(d); }
      if (r != kResultOk) { memcpy(rendu.data(), son, n * 4); memcpy(rendu.data() + n, son + h.n, n * 4); } else { memcpy(rendu.data(), s[0].data(), n * 4); memcpy(rendu.data() + n, s[sortiesCanaux > 1 ? 1 : 0].data(), n * 4); }
      envoyer('A', rendu.data(), n * 8);
      if (sortants->nb) { std::lock_guard g(verrouReglages); for (int i = 0; i < sortants->nb; i++) if (!sortants->files[i]->pts.empty()) versVue[sortants->files[i]->id] = sortants->files[i]->pts.back().second; }
    } else if (type == 'P') { if (cache && taille == 1 + sizeof(Souris)) { std::lock_guard g(verrouSouris); memcpy(&inventee, c, sizeof(Souris)); }
    } else { auto copie = new Octets(c, c + taille - 1); if (!PostMessageW(courrier, type == 'E' ? MSG_MONTRER : type == 'H' ? MSG_CACHER : type == 'S' ? MSG_LIRE : type == 'R' ? MSG_REMETTRE : type == 'N' ? MSG_LISTE : type == 'C' && cache ? MSG_ESSAI : WM_NULL, 0, (LPARAM)copie)) delete copie; }
  }
  // Nexus Music est fermé, ou n'a plus besoin de l'effet. Certains effets ne savent pas s'arrêter seuls : on n'attend pas plus d'une seconde et demie.
  PostMessageW(courrier, MSG_FIN, 0, 0); Sleep(1500); TerminateProcess(GetCurrentProcess(), 0); return 0;
}

/* ---------- la fenêtre ---------- */
static float echelle(HWND h) { return GetDpiForWindow(h) / 96.f; }
struct Cadre : Objet<IPlugFrame> {
  tresult __stdcall resizeView(IPlugView* v, ViewRect* r) override {
    if (!fenetre || !r) return kResultFalse; RECT c{ 0, 0, r->right - r->left, r->bottom - r->top }; AdjustWindowRectExForDpi(&c, (DWORD)GetWindowLongW(fenetre, GWL_STYLE), FALSE, (DWORD)GetWindowLongW(fenetre, GWL_EXSTYLE), GetDpiForWindow(fenetre));
    redimensionne = true; SetWindowPos(fenetre, nullptr, 0, 0, c.right - c.left, c.bottom - c.top, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE); GetClientRect(fenetre, &c); SetWindowPos(contenu, nullptr, 0, 0, c.right, c.bottom, SWP_NOZORDER | SWP_NOACTIVATE); redimensionne = false; return v->onSize(r);
  }
};
static void fermerVue() { if (vue) { vue->setFrame(nullptr); vue->removed(); vue->release(); vue = nullptr; } if (fenetre) { auto f = fenetre; fenetre = contenu = nullptr; DestroyWindow(f); envoyer('F'); change = true; } }
static void montrer() {
  if (fenetre) { voile = false; ShowWindow(fenetre, SW_SHOWNORMAL); SetForegroundWindow(fenetre); return; }
  if (!controleur || !(vue = controleur->createView("editor"))) { envoyer('F', "sans fenetre"); return; } if (vue->isPlatformTypeSupported("HWND") != kResultOk) { vue->release(); vue = nullptr; envoyer('F', "sans fenetre"); return; }
  bool souple = vue->canResize() == kResultOk; DWORD style = WS_POPUP | WS_CAPTION | WS_SYSMENU | WS_CLIPCHILDREN | (souple ? WS_THICKFRAME : 0), ex = WS_EX_TOOLWINDOW;
  fenetre = CreateWindowExW(ex, L"NexusVst", titre.c_str(), style, cache ? -30000 : CW_USEDEFAULT, cache ? -30000 : CW_USEDEFAULT, 600, 400, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr); BOOL sombre = TRUE; DwmSetWindowAttribute(fenetre, 20, &sombre, sizeof sombre);
  contenu = CreateWindowExW(0, L"NexusVue", L"", WS_CHILD | WS_VISIBLE | WS_CLIPCHILDREN, 0, 0, 600, 400, fenetre, nullptr, GetModuleHandleW(nullptr), nullptr);
  IPlugViewContentScaleSupport* es = nullptr; if (vue->queryInterface(IPlugViewContentScaleSupport::iid.o, (void**)&es) == kResultOk && es) { es->setContentScaleFactor(echelle(fenetre)); es->release(); }
  static Cadre* cadre = new Cadre; vue->setFrame(cadre); ViewRect r{}; vue->getSize(&r); if (r.right - r.left < 40) r = { 0, 0, 600, 400 }; RECT c{ 0, 0, r.right - r.left, r.bottom - r.top }; AdjustWindowRectExForDpi(&c, style, FALSE, ex, GetDpiForWindow(fenetre)); int l = c.right - c.left, h = c.bottom - c.top;
  // au milieu de Nexus Music, sans dépasser de l'écran
  POINT souris{}; GetCursorPos(&souris); MONITORINFO mi{ sizeof mi }; GetMonitorInfoW(MonitorFromPoint(souris, MONITOR_DEFAULTTONEAREST), &mi); int X = std::max(mi.rcWork.left, (mi.rcWork.left + mi.rcWork.right - l) / 2), Y = std::max(mi.rcWork.top, (mi.rcWork.top + mi.rcWork.bottom - h) / 2); if (cache) X = Y = -30000;
  redimensionne = true; SetWindowPos(fenetre, HWND_TOPMOST, X, Y, l, h, SWP_NOACTIVATE); GetClientRect(fenetre, &c); SetWindowPos(contenu, nullptr, 0, 0, c.right, c.bottom, SWP_NOZORDER | SWP_NOACTIVATE); redimensionne = false;
  if (vue->attached(contenu, "HWND") != kResultOk) { vue->setFrame(nullptr); vue->release(); vue = nullptr; DestroyWindow(fenetre); fenetre = contenu = nullptr; envoyer('F', "sans fenetre"); return; }
  if (vue && vue->getSize(&r) == kResultOk && (r.right - r.left != c.right || r.bottom - r.top != c.bottom) && r.right - r.left > 40) cadre->resizeView(vue, &r);
  ShowWindow(fenetre, cache ? SW_SHOWNOACTIVATE : SW_SHOWNORMAL); if (!cache) SetForegroundWindow(fenetre); envoyer('V', std::to_string((uintptr_t)fenetre));
}
/* ---------- le clic droit sur un bouton de l'effet ---------- */
struct Clic { HWND h; POINT p; }; static Clic clic{}; static bool cherche = false;
/** Beaucoup de plugins ne disent pas quel bouton est sous la souris. On passe par l'accessibilité de Windows : lui redonner sa propre valeur (ou basculer un interrupteur, puis le remettre) ne change rien, mais l'effet annonce alors son numéro. */
static DWORD WINAPI chercherBouton(void*) {
  CoInitializeEx(nullptr, COINIT_MULTITHREADED); IUIAutomation* ui = nullptr; IUIAutomationElement *racine = nullptr, *mieux = nullptr; IUIAutomationCondition *cond = nullptr, *c1 = nullptr, *c2 = nullptr; IUIAutomationElementArray* l = nullptr;
  if (SUCCEEDED(CoCreateInstance(__uuidof(CUIAutomation), nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&ui))) && SUCCEEDED(ui->ElementFromHandle(clic.h, &racine)) && racine) {
    VARIANT oui; oui.vt = VT_BOOL; oui.boolVal = VARIANT_TRUE; ui->CreatePropertyCondition(UIA_IsRangeValuePatternAvailablePropertyId, oui, &c1); ui->CreatePropertyCondition(UIA_IsTogglePatternAvailablePropertyId, oui, &c2); if (c1 && c2) ui->CreateOrCondition(c1, c2, &cond); if (cond) racine->FindAll(TreeScope_Subtree, cond, &l); int n = 0; if (l) l->get_Length(&n); double aire = 1e18;
    for (int i = 0; i < n; i++) { IUIAutomationElement* e = nullptr; if (FAILED(l->GetElement(i, &e)) || !e) continue; CONTROLTYPEID genre = 0; e->get_CurrentControlType(&genre); RECT r{}; if (genre != UIA_RadioButtonControlTypeId) e->get_CurrentBoundingRectangle(&r); double a = double(r.right - r.left) * (r.bottom - r.top); if (PtInRect(&r, clic.p) && a < aire) { aire = a; if (mieux) mieux->Release(); mieux = e; } else e->Release(); }
    visible = mieux != nullptr; IUIAutomationRangeValuePattern* v = nullptr; if (mieux && SUCCEEDED(mieux->GetCurrentPatternAs(UIA_RangeValuePatternId, IID_PPV_ARGS(&v))) && v) { double x = 0; if (SUCCEEDED(v->get_CurrentValue(&x))) { sonde = true; v->SetValue(x); Sleep(15); sonde = false; } v->Release(); }
    else if (IUIAutomationTogglePattern* b = nullptr; mieux && SUCCEEDED(mieux->GetCurrentPatternAs(UIA_TogglePatternId, IID_PPV_ARGS(&b))) && b) { sonde = true; b->Toggle(); b->Toggle(); Sleep(15); sonde = false; b->Release(); }
  }
  if (mieux) mieux->Release(); if (l) l->Release(); for (auto c : { cond, c1, c2 }) if (c) c->Release(); if (racine) racine->Release(); if (ui) ui->Release(); CoUninitialize(); PostMessageW(courrier, MSG_TROUVE, 0, 0); return 0;
}
static void menuDe(ParamID id) { auto m = new MenuBouton; m->aBouton = true; m->id = id; m->ouvrir(clic.p); m->release(); }
/** Vrai si le clic droit est pour nous ; sinon le plugin le reçoit comme d'habitude. */
static bool clicDroit(const MSG& m) {
  if (!vue || !contenu || !controleur || !(m.hwnd == contenu || IsChild(contenu, m.hwnd))) return false; if (m.message != WM_RBUTTONDOWN) return cherche; if (cherche) return true; if (GetKeyState(VK_SHIFT) < 0 || GetKeyState(VK_CONTROL) < 0) return false; // avec Maj ou Ctrl, le menu du plugin lui-même
  clic = { m.hwnd, { (short)LOWORD(m.lParam), (short)HIWORD(m.lParam) } }; ClientToScreen(m.hwnd, &clic.p); IParameterFinder* f = nullptr;
  if (vue->queryInterface(IParameterFinder::iid.o, (void**)&f) == kResultOk && f) { POINT q = clic.p; ScreenToClient(contenu, &q); ParamID id; auto r = f->findParameter(q.x, q.y, id); f->release(); if (r == kResultOk && automatisable(infoDe(id))) { cherche = true; PostMessageW(courrier, MSG_TROUVE, 1, (LPARAM)id); return true; } }
  visible = false; annonces.clear(); deplaces.clear(); avantSonde.clear(); for (int32_t i = 0, n = controleur->getParameterCount(); i < n; i++) { ParameterInfo x{}; if (controleur->getParameterInfo(i, x) == kResultOk && (x.flags & ParameterInfo::kCanAutomate)) avantSonde[x.id] = controleur->getParamNormalized(x.id); }
  cherche = true; if (auto t = CreateThread(nullptr, 0, chercherBouton, nullptr, 0, nullptr)) CloseHandle(t); else cherche = false; return cherche;
}
static void boutonTrouve(bool sur, ParamID id) {
  if (!sur) {
    auto bouge = [](ParamID x) { auto d = deplaces.find(x), a = avantSonde.find(x); return d != deplaces.end() && a != avantSonde.end() && fabs(d->second - a->second) > 1e-6; };
    for (int tour = 0; tour < 2 && !sur; tour++) for (auto x : annonces) if ((tour || !bouge(x)) && automatisable(infoDe(x))) { id = x; sur = true; break; } // toucher un bouton peut en changer un autre : on préfère celui qui n'a pas bougé
    for (auto [x, v] : deplaces) if (bouge(x)) { controleur->setParamNormalized(x, avantSonde[x]); std::lock_guard g(verrouReglages); versEffet[x] = avantSonde[x]; }
  }
  cherche = false; if (!vue || !IsWindow(clic.h)) return; if (sur) return menuDe(id);
  if (visible && !refus.empty() && !cache) { auto h = CreatePopupMenu(); AppendMenuW(h, MF_STRING | MF_GRAYED, 1, refus.c_str()); TrackPopupMenuEx(h, TPM_RIGHTBUTTON, clic.p.x, clic.p.y, fenetre, nullptr); DestroyMenu(h); return; } // un bouton que le plugin garde pour lui
  POINT q = clic.p; ScreenToClient(clic.h, &q); auto l = MAKELPARAM(q.x, q.y); SendMessageW(clic.h, WM_RBUTTONDOWN, MK_RBUTTON, l); SendMessageW(clic.h, WM_RBUTTONUP, 0, l); // rien d'automatisable ici : c'est au plugin de répondre
}
/** Ce que la main a tourné dans la fenêtre, pour que Nexus Music le sache. */
static void direTouches() { std::map<ParamID, ParamValue> v; { std::lock_guard g(verrouReglages); v.swap(versPage); } if (v.empty()) return; std::string l = "["; for (auto [id, x] : v) { auto y = infoDe(id); if (!automatisable(y)) continue; if (l.size() > 1) l += ","; l += jsonDe(y, x); } if (l.size() > 1) envoyer('T', l + "]"); }

/** La fenêtre reste au-dessus de Nexus Music, mais pas au-dessus des autres programmes. */
static void suivreFenetre() {
  if (!fenetre || cache || voile) return; if (mere) { bool reduite = IsIconic(mere), vue = IsWindowVisible(fenetre); if (reduite == vue) ShowWindow(fenetre, reduite ? SW_HIDE : SW_SHOWNA); if (reduite) return; } HWND a = GetForegroundWindow(); DWORD pid = 0; if (a) GetWindowThreadProcessId(a, &pid); bool haut = pid == parent || pid == GetCurrentProcessId(), est = GetWindowLongW(fenetre, GWL_EXSTYLE) & WS_EX_TOPMOST;
  if (haut != est) { SetWindowPos(fenetre, haut ? HWND_TOPMOST : HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); if (!haut && a) SetWindowPos(fenetre, a, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); }
}
/** Donne tout de suite à l'effet les réglages tournés dans sa fenêtre, même si aucun son ne passe. */
static void transmettre() {
  std::map<ParamID, ParamValue> v; { std::lock_guard g(verrouReglages); v.swap(versEffet); } if (v.empty()) return;
  auto c = new Changements; for (auto [id, x] : v) { int32_t i, j; c->addParameterData(id, i)->addPoint(0, x, j); } ProcessData d; d.processMode = horsLigne ? 2 : 0; d.inputParameterChanges = c; { std::lock_guard g(verrouSon); processeur->process(d); } c->release();
}
static void lireReglages() {
  transmettre();
  auto a = new Flux, b = new Flux; composant->getState(a); if (controleur) controleur->getState(b); Octets t(4 + a->d.size() + b->d.size()); uint32_t n = (uint32_t)a->d.size(); memcpy(t.data(), &n, 4); if (n) memcpy(t.data() + 4, a->d.data(), n); if (b->d.size()) memcpy(t.data() + 4 + n, b->d.data(), b->d.size());
  envoyer('S', t.data(), (uint32_t)t.size()); a->release(); b->release();
}
static void remettreReglages(const Octets& t) {
  if (t.size() < 4) return; uint32_t n; memcpy(&n, t.data(), 4); if (n > t.size() - 4) return; auto a = new Flux(t.data() + 4, n), b = new Flux(t.data() + 4 + n, t.size() - 4 - n);
  if (n) { composant->setState(a); if (controleur) { a->p = 0; controleur->setComponentState(a); } } if (controleur && !b->d.empty()) controleur->setState(b); a->release(); b->release();
}
/** L'image de l'effet : on attend qu'elle ne change plus, ou quatre secondes, puis on l'envoie et le programme s'arrête. */
static void photographier() {
  static Octets avant; static int tour = 0; RECT c{}; if (!fenetre || !GetClientRect(fenetre, &c) || c.right < 40 || c.bottom < 40 || c.right > 6000 || c.bottom > 6000) TerminateProcess(GetCurrentProcess(), 2);
  HDC e = GetDC(nullptr), d = CreateCompatibleDC(e); BITMAPINFO bi{}; bi.bmiHeader = { sizeof(BITMAPINFOHEADER), c.right, -c.bottom, 1, 32, BI_RGB }; void* px = nullptr; HBITMAP b = CreateDIBSection(e, &bi, DIB_RGB_COLORS, &px, nullptr, 0); if (!b) TerminateProcess(GetCurrentProcess(), 2); auto o = SelectObject(d, b); PrintWindow(fenetre, d, PW_CLIENTONLY | 2); GdiFlush();
  Octets m(8 + (size_t)c.right * c.bottom * 4); uint32_t t[2]{ (uint32_t)c.right, (uint32_t)c.bottom }; memcpy(m.data(), t, 8); memcpy(m.data() + 8, px, m.size() - 8); SelectObject(d, o); DeleteObject(b); DeleteDC(d); ReleaseDC(nullptr, e);
  bool unie = true; for (size_t i = 12; i + 3 < m.size() && unie; i += 4) unie = m[i] == m[8] && m[i + 1] == m[9] && m[i + 2] == m[10]; bool stable = m == avant; avant = m; if (++tour < 12 && (unie || !stable)) return; // pas encore dessiné, ou encore en mouvement
  if (!unie) envoyer('I', m.data(), (uint32_t)m.size()); TerminateProcess(GetCurrentProcess(), unie ? 3 : 0);
}
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
  auto o = (Octets*)l;
  switch (m) {
    case MSG_MONTRER: montrer(); delete o; return 0;
    case MSG_CACHER: fermerVue(); delete o; return 0;
    case MSG_LIRE: lireReglages(); delete o; return 0;
    case MSG_REMETTRE: if (o) remettreReglages(*o); delete o; return 0;
    case MSG_LISTE: listerBoutons(); delete o; return 0;
    case MSG_TROUVE: boutonTrouve(w == 1, (ParamID)l); return 0;
    // le temps de tirer un son, la fenêtre s'efface ; après l'avoir posé, on le laisse voir un instant
    case MSG_VOILER: if (w) { KillTimer(courrier, 2); voile = true; if (fenetre && !cache) { ShowWindow(fenetre, SW_HIDE); if (mere) SetForegroundWindow(mere); } } else if (l) SetTimer(courrier, 2, 1500, nullptr); else { voile = false; if (fenetre && !cache) ShowWindow(fenetre, SW_SHOWNA); } return 0;
    case MSG_ESSAI: { int32_t q[2]; if (o && o->size() == 16 && contenu) { int32_t k[4]; memcpy(k, o->data(), 16); POINT p{ k[0], k[1] }; HWND c = GetWindow(contenu, GW_CHILD); if (c) { ClientToScreen(contenu, &p); ScreenToClient(c, &p); PostMessageW(c, (UINT)k[2], (WPARAM)k[3], MAKELPARAM(p.x, p.y)); } } if (o && o->size() == 8 && contenu) { memcpy(q, o->data(), 8); POINT p{ q[0], q[1] }; HWND c = GetWindow(contenu, GW_CHILD); if (c) { ClientToScreen(contenu, &p); ScreenToClient(c, &p); PostMessageW(c, WM_RBUTTONDOWN, MK_RBUTTON, MAKELPARAM(p.x, p.y)); PostMessageW(c, WM_RBUTTONUP, 0, MAKELPARAM(p.x, p.y)); } } delete o; return 0; } // essais : un clic droit dans la fenêtre cachée
    case MSG_RELANCER: { std::lock_guard g(verrouSon); uint32_t avant = latence; activer(false); activer(true); if (latence != avant) { uint32_t v = latence; envoyer('L', &v, 4); } } return 0;
    case MSG_FIN: { fermerVue(); { std::lock_guard g(verrouSon); activer(false); } TerminateProcess(GetCurrentProcess(), 0); }
    case WM_TIMER: {
      if (w == 3) { photographier(); return 0; }
      if (w == 2) { KillTimer(courrier, 2); if (!glisse) { voile = false; if (fenetre && !cache) ShowWindow(fenetre, SW_SHOWNA); } return 0; }
      suivreFenetre(); direTouches(); static int tour = 0; if (++tour % 8 == 0 && change.exchange(false)) envoyer('D'); std::map<ParamID, ParamValue> v; { std::lock_guard g(verrouReglages); v.swap(versVue); } if (controleur) for (auto [id, x] : v) controleur->setParamNormalized(id, x); return 0; }
    case WM_CLOSE: if (h == fenetre) { fermerVue(); return 0; } break;
    case WM_SIZING: if (h == fenetre && vue) { auto r = (RECT*)l; RECT c{}, f{}; GetClientRect(h, &c); GetWindowRect(h, &f); int bl = f.right - f.left - c.right, bh = f.bottom - f.top - c.bottom; ViewRect v{ 0, 0, r->right - r->left - bl, r->bottom - r->top - bh }; if (vue->checkSizeConstraint(&v) == kResultOk) { if (w == WMSZ_LEFT || w == WMSZ_TOPLEFT || w == WMSZ_BOTTOMLEFT) r->left = r->right - (v.right - v.left) - bl; else r->right = r->left + v.right - v.left + bl; if (w == WMSZ_TOP || w == WMSZ_TOPLEFT || w == WMSZ_TOPRIGHT) r->top = r->bottom - (v.bottom - v.top) - bh; else r->bottom = r->top + v.bottom - v.top + bh; } return TRUE; } break;
    case WM_SIZE: if (h == fenetre && contenu && vue && !redimensionne) { RECT c; GetClientRect(h, &c); SetWindowPos(contenu, nullptr, 0, 0, c.right, c.bottom, SWP_NOZORDER | SWP_NOACTIVATE); ViewRect v{ 0, 0, c.right, c.bottom }; vue->onSize(&v); return 0; } break;
    case WM_ERASEBKGND: return 1;
  }
  return DefWindowProcW(h, m, w, l);
}

int wmain(int nb, wchar_t** a) {
  if (nb < 6) return 1;
  // L'effet peut écrire sur la sortie standard : on garde la nôtre de côté.
  DuplicateHandle(GetCurrentProcess(), GetStdHandle(STD_INPUT_HANDLE), GetCurrentProcess(), &entree, 0, FALSE, DUPLICATE_SAME_ACCESS); DuplicateHandle(GetCurrentProcess(), GetStdHandle(STD_OUTPUT_HANDLE), GetCurrentProcess(), &sortie, 0, FALSE, DUPLICATE_SAME_ACCESS);
  FILE* x; freopen_s(&x, "NUL", "r", stdin); freopen_s(&x, "NUL", "w", stdout); HANDLE nul = CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, 0, nullptr); SetStdHandle(STD_OUTPUT_HANDLE, nul);
  SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX); SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); if (FAILED(OleInitialize(nullptr))) return 1;
  debit = _wtof(a[2]); blocMax = _wtoi(a[3]); parent = (DWORD)_wtoi(a[4]); titre = a[5]; if (nb > 6) mere = (HWND)(uintptr_t)_wcstoui64(a[6], nullptr, 10); horsLigne = nb > 7 && !wcscmp(a[7], L"export"); portrait = nb > 7 && !wcscmp(a[7], L"image"); if (nb > 8) { etiquette = a[8]; if (auto i = etiquette.find(L'|'); i != std::wstring::npos) { refus = etiquette.substr(i + 1); etiquette.resize(i); } } cache = GetEnvironmentVariableW(L"NEXUS_MUSIC_ESSAI", nullptr, 0) > 0 || portrait; if (debit < 8000 || debit > 768000 || blocMax < 16 || blocMax > 8192) return 1; filPrincipal = GetCurrentThreadId();
  WNDCLASSW c{}; c.lpfnWndProc = proc; c.hInstance = GetModuleHandleW(nullptr); c.hCursor = LoadCursorW(nullptr, IDC_ARROW); c.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH); for (auto n : { L"NexusVst", L"NexusVue", L"NexusCourrier" }) { c.lpszClassName = n; RegisterClassW(&c); }
  courrier = CreateWindowExW(0, L"NexusCourrier", L"", WS_POPUP, 0, 0, 0, 0, HWND_MESSAGE, nullptr, c.hInstance, nullptr);
  ouvrirEffet(a[1]); if (portrait) { montrer(); if (!fenetre) TerminateProcess(GetCurrentProcess(), 2); SetTimer(courrier, 3, 350, nullptr); } else { SetTimer(courrier, 1, 40, nullptr); CloseHandle(CreateThread(nullptr, 0, filSon, nullptr, 0, nullptr)); }
  // menus sombres, comme la barre de titre (Windows 10 1903 et après)
  if (auto ux = LoadLibraryW(L"uxtheme.dll")) { if (auto f = (int(WINAPI*)(int))GetProcAddress(ux, MAKEINTRESOURCEA(135))) f(2); if (auto f = (void(WINAPI*)())GetProcAddress(ux, MAKEINTRESOURCEA(136))) f(); }
  MSG m; while (GetMessageW(&m, nullptr, 0, 0) > 0) { if ((m.message == WM_RBUTTONDOWN || m.message == WM_RBUTTONUP || m.message == WM_RBUTTONDBLCLK) && clicDroit(m)) continue; TranslateMessage(&m); DispatchMessageW(&m); } return 0;
}
