// Fait tourner un effet VST3 dans un programme à part : s'il plante, Nexus Music reste ouvert.
// Dialogue par l'entrée et la sortie standard : [taille u32][type u8][contenu].
//   reçoit  P souris inventée (essais) · A bloc de son, et les réglages automatisés pendant ce bloc · E montrer la fenêtre · H la cacher · S demander les réglages · R remettre des réglages · N demander la liste des boutons
//   Lancé avec « image », il ouvre l'effet hors de l'écran, envoie son image (I : largeur, hauteur, points) et s'arrête. Avec « genre », il dit seulement si c'est un instrument ou un effet (K).
//   envoie  O prêt (JSON) · A son traité · S réglages · L nouvelle latence · D un réglage a changé · T un bouton tourné à la main · M « créer une automation » choisi au clic droit · N liste des boutons · F fenêtre fermée · G un fichier est tiré hors de la fenêtre (JSON) · g où en est la souris qui le tient · X erreur
#define NOMINMAX
#include <windows.h>
#include <avrt.h>
#include <dwmapi.h>
#include <io.h>
#include <shellapi.h>
#include <uiautomation.h>
#include <xmmintrin.h>
#include <cstdint>
#include <string>
#include <vector>
#pragma comment(lib, "user32")
#pragma comment(lib, "gdi32")
#pragma comment(lib, "ole32")
#pragma comment(lib, "avrt")
#pragma comment(lib, "dwmapi")
#pragma comment(lib, "oleaut32")
#pragma comment(lib, "shell32")
static HANDLE entree, sortie; static HWND courrier, mere;
static bool lireBrut(void* b, uint32_t n, uint32_t& lu) { DWORD l = 0; bool ok = ReadFile(entree, b, n, &l, nullptr); lu = l; return ok; }
static bool ecrireBrut(const void* b, uint32_t n, uint32_t& ecrit) { DWORD e = 0; bool ok = WriteFile(sortie, b, n, &e, nullptr); ecrit = e; return ok; }
[[noreturn]] static void quitter(int code) { ExitProcess(code); }
static void dormir(int ms) { Sleep(ms); }
#include "commun.h"
static std::string utf8(const wchar_t* s) { int n = WideCharToMultiByte(CP_UTF8, 0, s, -1, nullptr, 0, nullptr, nullptr); std::string r(n ? n - 1 : 0, 0); WideCharToMultiByte(CP_UTF8, 0, s, -1, r.data(), n, nullptr, nullptr); return r; }
enum { MSG_ORDRE = WM_APP + 1, MSG_FIN = WM_APP + 50, MSG_TROUVE, MSG_VOILER }; // MSG_ORDRE + un des ordres communs
static void poster(int quoi, Octets* contenu) { if (!PostMessageW(courrier, MSG_ORDRE + quoi, 0, (LPARAM)contenu)) delete contenu; }
static HWND fenetre, contenu; static std::wstring titre, etiquette = L"{nom}", refus; static DWORD parent; static bool redimensionne = false;

static bool surEcran(int x, int y, Endroit& e) { if (!contenu) return false; POINT p{ x, y }; ClientToScreen(contenu, &p); e = { p.x, p.y }; return true; }
static int afficherMenu(const MenuBouton& m, Endroit p) {
  auto& l = m.l; auto h = CreatePopupMenu(); std::vector<HMENU> pile{ h }; std::vector<std::wstring> noms{ L"" };
  if (m.aBouton) { std::wstring s = etiquette, n = (const wchar_t*)infoDe(m.id).title; for (size_t i = 0; (i = n.find(L'&', i)) != std::wstring::npos; i += 2) n.insert(i, 1, L'&'); if (auto i = s.find(L"{nom}"); i != std::wstring::npos) s.replace(i, 5, n); AppendMenuW(h, MF_STRING, 1, s.c_str()); if (!l.empty()) AppendMenuW(h, MF_SEPARATOR, 0, nullptr); }
  for (size_t i = 0; i < l.size(); i++) {
    auto& y = l[i].x; auto nom = (const wchar_t*)y.name;
    if ((y.flags & IContextMenuItem::kIsGroupStart) == IContextMenuItem::kIsGroupStart) { pile.push_back(CreatePopupMenu()); noms.push_back(nom); }
    else if ((y.flags & IContextMenuItem::kIsGroupEnd) == IContextMenuItem::kIsGroupEnd) { if (pile.size() > 1) { auto s = pile.back(); pile.pop_back(); AppendMenuW(pile.back(), MF_POPUP, (UINT_PTR)s, noms.back().c_str()); noms.pop_back(); } }
    else if (y.flags & IContextMenuItem::kIsSeparator) AppendMenuW(pile.back(), MF_SEPARATOR, 0, nullptr); else AppendMenuW(pile.back(), MF_STRING | (y.flags & IContextMenuItem::kIsDisabled ? MF_GRAYED : 0) | (y.flags & IContextMenuItem::kIsChecked ? MF_CHECKED : 0), 10 + i, nom);
  }
  while (pile.size() > 1) { auto s = pile.back(); pile.pop_back(); AppendMenuW(pile.back(), MF_POPUP, (UINT_PTR)s, noms.back().c_str()); noms.pop_back(); }
  int r = TrackPopupMenuEx(h, TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON, p.x, p.y, fenetre, nullptr); DestroyMenu(h); return r;
}

/* ---------- un fichier tiré hors de la fenêtre de l'effet ---------- */
// Certains effets donnent leur résultat à glisser (« Drag to DAW »). Leur fenêtre couvre la playlist et ils tournent dans un autre programme que la page :
// on prend la main au moment où ils lancent le glisser de Windows, on efface leur fenêtre, et la page montre elle-même où le son tombera.
static decltype(&DoDragDrop) vraiGlisser = DoDragDrop; static std::atomic<bool> glisse{ false }; static bool voile = false;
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
static HRESULT WINAPI glisserVersPage(IDataObject* d, IDropSource* source, DWORD permis, DWORD* effet) {
  std::vector<std::string> l; for (auto& s : fichiersDe(d)) l.push_back(utf8(s.c_str())); if (l.empty() || !std::all_of(l.begin(), l.end(), estSon) || !(permis & DROPEFFECT_COPY) || (!mere && !cache) || glisse.exchange(true)) return vraiGlisser(d, source, permis, effet);
  envoyer('G', jsonFichiers(l));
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
  HMODULE m = LoadLibraryExW(chemin, nullptr, LOAD_WITH_ALTERED_SEARCH_PATH); if (!m) echouer("chargement " + std::to_string(GetLastError())); if (!horsLigne && !portrait && !classement) detourner(m);
  if (auto init = (bool(__stdcall*)())GetProcAddress(m, "InitDll")) init();
  auto fabrique = (IPluginFactory * (__stdcall*)()) GetProcAddress(m, "GetPluginFactory"); if (!fabrique) echouer("ce n'est pas un VST3"); preparer(fabrique());
}

/* ---------- le son, sur son propre fil ---------- */
static DWORD WINAPI filSon(void*) {
  DWORD tache = 0; if (!horsLigne) AvSetMmThreadCharacteristicsW(L"Pro Audio", &tache); _MM_SET_FLUSH_ZERO_MODE(_MM_FLUSH_ZERO_ON); _mm_setcsr(_mm_getcsr() | 0x40);
  boucleSon();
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
static void menuDe(ParamID id) { auto m = new MenuBouton; m->aBouton = true; m->id = id; m->ouvrir({ clic.p.x, clic.p.y }); m->release(); }
/** Vrai si le clic droit est pour nous ; sinon le plugin le reçoit comme d'habitude. */
static bool clicDroit(const MSG& m) {
  if (!vue || !contenu || !controleur || !(m.hwnd == contenu || IsChild(contenu, m.hwnd))) return false; if (m.message != WM_RBUTTONDOWN) return cherche; if (cherche) return true; if (GetKeyState(VK_SHIFT) < 0 || GetKeyState(VK_CONTROL) < 0) return false; // avec Maj ou Ctrl, le menu du plugin lui-même
  clic = { m.hwnd, { (short)LOWORD(m.lParam), (short)HIWORD(m.lParam) } }; ClientToScreen(m.hwnd, &clic.p); IParameterFinder* f = nullptr;
  if (vue->queryInterface(IParameterFinder::iid.o, (void**)&f) == kResultOk && f) { POINT q = clic.p; ScreenToClient(contenu, &q); ParamID id; auto r = f->findParameter(q.x, q.y, id); f->release(); if (r == kResultOk && automatisable(infoDe(id))) { cherche = true; PostMessageW(courrier, MSG_TROUVE, 1, (LPARAM)id); return true; } }
  retenirBoutons();
  cherche = true; if (auto t = CreateThread(nullptr, 0, chercherBouton, nullptr, 0, nullptr)) CloseHandle(t); else cherche = false; return cherche;
}
static void boutonTrouve(bool sur, ParamID id) {
  if (!sur) sur = boutonAnnonce(id, 1e-6);
  cherche = false; if (!vue || !IsWindow(clic.h)) return; if (sur) return menuDe(id);
  if (visible && !refus.empty() && !cache) { auto h = CreatePopupMenu(); AppendMenuW(h, MF_STRING | MF_GRAYED, 1, refus.c_str()); TrackPopupMenuEx(h, TPM_RIGHTBUTTON, clic.p.x, clic.p.y, fenetre, nullptr); DestroyMenu(h); return; } // un bouton que le plugin garde pour lui
  POINT q = clic.p; ScreenToClient(clic.h, &q); auto l = MAKELPARAM(q.x, q.y); SendMessageW(clic.h, WM_RBUTTONDOWN, MK_RBUTTON, l); SendMessageW(clic.h, WM_RBUTTONUP, 0, l); // rien d'automatisable ici : c'est au plugin de répondre
}
/** La fenêtre reste au-dessus de Nexus Music, mais pas au-dessus des autres programmes. */
static void suivreFenetre() {
  if (!fenetre || cache || voile) return; if (mere) { bool reduite = IsIconic(mere), vue = IsWindowVisible(fenetre); if (reduite == vue) ShowWindow(fenetre, reduite ? SW_HIDE : SW_SHOWNA); if (reduite) return; } HWND a = GetForegroundWindow(); DWORD pid = 0; if (a) GetWindowThreadProcessId(a, &pid); bool haut = pid == parent || pid == GetCurrentProcessId(), est = GetWindowLongW(fenetre, GWL_EXSTYLE) & WS_EX_TOPMOST;
  if (haut != est) { SetWindowPos(fenetre, haut ? HWND_TOPMOST : HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); if (!haut && a) SetWindowPos(fenetre, a, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); }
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
    case MSG_ORDRE + MSG_MONTRER: montrer(); delete o; return 0;
    case MSG_ORDRE + MSG_CACHER: fermerVue(); delete o; return 0;
    case MSG_ORDRE + MSG_LIRE: lireReglages(); delete o; return 0;
    case MSG_ORDRE + MSG_REMETTRE: if (o) remettreReglages(*o); delete o; return 0;
    case MSG_ORDRE + MSG_LISTE: listerBoutons(); delete o; return 0;
    case MSG_TROUVE: boutonTrouve(w == 1, (ParamID)l); return 0;
    // le temps de tirer un son, la fenêtre s'efface ; après l'avoir posé, on le laisse voir un instant
    case MSG_VOILER: if (w) { KillTimer(courrier, 2); voile = true; if (fenetre && !cache) { ShowWindow(fenetre, SW_HIDE); if (mere) SetForegroundWindow(mere); } } else if (l) SetTimer(courrier, 2, 1500, nullptr); else { voile = false; if (fenetre && !cache) ShowWindow(fenetre, SW_SHOWNA); } return 0;
    case MSG_ORDRE + MSG_ESSAI: { int32_t q[2]; if (o && o->size() == 16 && contenu) { int32_t k[4]; memcpy(k, o->data(), 16); POINT p{ k[0], k[1] }; HWND c = GetWindow(contenu, GW_CHILD); if (c) { ClientToScreen(contenu, &p); ScreenToClient(c, &p); PostMessageW(c, (UINT)k[2], (WPARAM)k[3], MAKELPARAM(p.x, p.y)); } } if (o && o->size() == 8 && contenu) { memcpy(q, o->data(), 8); POINT p{ q[0], q[1] }; HWND c = GetWindow(contenu, GW_CHILD); if (c) { ClientToScreen(contenu, &p); ScreenToClient(c, &p); PostMessageW(c, WM_RBUTTONDOWN, MK_RBUTTON, MAKELPARAM(p.x, p.y)); PostMessageW(c, WM_RBUTTONUP, 0, MAKELPARAM(p.x, p.y)); } } delete o; return 0; } // essais : un clic droit dans la fenêtre cachée
    case MSG_ORDRE + MSG_RELANCER: relancer(); return 0;
    case MSG_FIN: { fermerVue(); { std::lock_guard g(verrouSon); activer(false); } TerminateProcess(GetCurrentProcess(), 0); }
    case WM_TIMER: {
      if (w == 3) { photographier(); return 0; }
      if (w == 2) { KillTimer(courrier, 2); if (!glisse) { voile = false; if (fenetre && !cache) ShowWindow(fenetre, SW_SHOWNA); } return 0; }
      suivreFenetre(); instant(); return 0; }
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
  debit = _wtof(a[2]); blocMax = _wtoi(a[3]); parent = (DWORD)_wtoi(a[4]); titre = a[5]; if (nb > 6) mere = (HWND)(uintptr_t)_wcstoui64(a[6], nullptr, 10); horsLigne = nb > 7 && !wcscmp(a[7], L"export"); portrait = nb > 7 && !wcscmp(a[7], L"image"); classement = nb > 7 && !wcscmp(a[7], L"genre"); if (nb > 8) { etiquette = a[8]; if (auto i = etiquette.find(L'|'); i != std::wstring::npos) { refus = etiquette.substr(i + 1); etiquette.resize(i); } } cache = GetEnvironmentVariableW(L"NEXUS_MUSIC_ESSAI", nullptr, 0) > 0 || portrait || classement; if (debit < 8000 || debit > 768000 || blocMax < 16 || blocMax > 8192) return 1;
  WNDCLASSW c{}; c.lpfnWndProc = proc; c.hInstance = GetModuleHandleW(nullptr); c.hCursor = LoadCursorW(nullptr, IDC_ARROW); c.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH); for (auto n : { L"NexusVst", L"NexusVue", L"NexusCourrier" }) { c.lpszClassName = n; RegisterClassW(&c); }
  courrier = CreateWindowExW(0, L"NexusCourrier", L"", WS_POPUP, 0, 0, 0, 0, HWND_MESSAGE, nullptr, c.hInstance, nullptr);
  ouvrirEffet(a[1]); if (portrait) { montrer(); if (!fenetre) TerminateProcess(GetCurrentProcess(), 2); SetTimer(courrier, 3, 350, nullptr); } else { SetTimer(courrier, 1, 40, nullptr); CloseHandle(CreateThread(nullptr, 0, filSon, nullptr, 0, nullptr)); }
  // menus sombres, comme la barre de titre (Windows 10 1903 et après)
  if (auto ux = LoadLibraryW(L"uxtheme.dll")) { if (auto f = (int(WINAPI*)(int))GetProcAddress(ux, MAKEINTRESOURCEA(135))) f(2); if (auto f = (void(WINAPI*)())GetProcAddress(ux, MAKEINTRESOURCEA(136))) f(); }
  MSG m; while (GetMessageW(&m, nullptr, 0, 0) > 0) { if ((m.message == WM_RBUTTONDOWN || m.message == WM_RBUTTONUP || m.message == WM_RBUTTONDBLCLK) && clicDroit(m)) continue; TranslateMessage(&m); DispatchMessageW(&m); } return 0;
}
