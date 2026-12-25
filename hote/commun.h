// Ce que l'hôte des effets fait de la même façon sous Windows (hote.cpp) et sur Mac (hote.mm).
// Avant d'inclure ce fichier, chacun donne : lireBrut et ecrireBrut (l'entrée et la sortie), quitter, dormir.
// Après, il donne : poster (un ordre pour le fil de la fenêtre), surEcran et afficherMenu.
#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <map>
#include <mutex>
#include <string>
#include <vector>
#include "vst3.h"
using namespace vst;
using Octets = std::vector<uint8_t>;

/* ---------- dialogue ---------- */
static std::mutex verrouSortie;
static bool lire(void* b, uint32_t n) { auto p = (char*)b; while (n) { uint32_t l = 0; if (!lireBrut(p, n, l) || !l) return false; p += l; n -= l; } return true; }
static void envoyer(char type, const void* b = nullptr, uint32_t n = 0) {
  static Octets t; std::lock_guard g(verrouSortie); t.resize(5 + n); uint32_t taille = n + 1; memcpy(t.data(), &taille, 4); t[4] = (uint8_t)type; if (n) memcpy(t.data() + 5, b, n);
  for (size_t fait = 0; fait < t.size();) { uint32_t e = 0; if (!ecrireBrut(t.data() + fait, (uint32_t)(t.size() - fait), e) || !e) return; fait += e; }
}
static void envoyer(char type, const std::string& s) { envoyer(type, s.data(), (uint32_t)s.size()); }
static std::string utf8(const char16_t* s) {
  std::string r; while (uint32_t c = *s++) { if (c >= 0xD800 && c < 0xDC00 && *s >= 0xDC00 && *s < 0xE000) c = 0x10000 + ((c - 0xD800) << 10) + (*s++ - 0xDC00); if (c < 0x80) r += (char)c; else if (c < 0x800) { r += (char)(0xC0 | c >> 6); r += (char)(0x80 | (c & 63)); } else if (c < 0x10000) { r += (char)(0xE0 | c >> 12); r += (char)(0x80 | (c >> 6 & 63)); r += (char)(0x80 | (c & 63)); } else { r += (char)(0xF0 | c >> 18); r += (char)(0x80 | (c >> 12 & 63)); r += (char)(0x80 | (c >> 6 & 63)); r += (char)(0x80 | (c & 63)); } } return r;
}
static std::string json(const std::string& s) { std::string r = "\""; for (unsigned char c : s) { if (c == '"' || c == '\\') { r += '\\'; r += (char)c; } else if (c >= 32) r += (char)c; } return r + "\""; }
[[noreturn]] static void echouer(const std::string& m) { envoyer('X', m); dormir(50); quitter(2); }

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

struct Notes : Objet<IEventList> {
  std::vector<Event> l; int32_t __stdcall getEventCount() override { return (int32_t)l.size(); } tresult __stdcall getEvent(int32_t i, Event& e) override { if (i < 0 || i >= (int32_t)l.size()) return kInvalidArgument; e = l[i]; return kResultOk; }
  tresult __stdcall addEvent(Event& e) override { if (l.size() > 8192) return kResultFalse; l.push_back(e); return kResultOk; }
};

/* ---------- l'effet ---------- */
enum { MSG_MONTRER = 1, MSG_CACHER, MSG_LIRE, MSG_REMETTRE, MSG_RELANCER, MSG_LISTE, MSG_ESSAI };
static void poster(int quoi, Octets* contenu = nullptr);
static IComponent* composant; static IAudioProcessor* processeur; static IEditController* controleur; static IPlugView* vue;
static std::mutex verrouSon, verrouReglages; static std::map<ParamID, ParamValue> versEffet, versVue, versPage; static std::atomic<bool> change{ false }; static bool cache = false, horsLigne = false, portrait = false, classement = false, instrument = false; // classement : dire seulement si c'est un instrument ou un effet ; hors ligne : le son est calculé pour un export, sans se presser ; portrait : l'effet ne s'ouvre que pour montrer son image
static double debit; static int32_t blocMax; static int entreesCanaux = 0, sortiesCanaux = 0; static uint32_t latence = 0;

/* ---------- les boutons de l'effet ---------- */
static std::atomic<bool> visible{ false }; static std::atomic<bool> sonde{ false }; static std::vector<ParamID> annonces; static std::map<ParamID, ParamValue> avantSonde, deplaces; // pendant la recherche : ce que l'effet annonce, et ce qu'il change en passant
static ParameterInfo infoDe(ParamID id) { ParameterInfo r{}; if (controleur) for (int32_t i = 0, n = controleur->getParameterCount(); i < n; i++) { ParameterInfo x{}; if (controleur->getParameterInfo(i, x) == kResultOk && x.id == id) return x; } r.id = id; return r; }
static bool automatisable(const ParameterInfo& x) { return (x.flags & ParameterInfo::kCanAutomate) && !(x.flags & (ParameterInfo::kIsReadOnly | ParameterInfo::kIsHidden)); }
static std::string jsonDe(const ParameterInfo& x, double v) { char n[40]; snprintf(n, sizeof n, "%.9g", v); return "{\"id\":" + std::to_string(x.id) + ",\"nom\":" + json(utf8(x.title)) + ",\"v\":" + n + "}"; }
static void listerBoutons() { std::string l = "["; if (controleur) for (int32_t i = 0, n = controleur->getParameterCount(), k = 0; i < n && k < 500; i++) { ParameterInfo x{}; if (controleur->getParameterInfo(i, x) != kResultOk || !automatisable(x)) continue; if (k++) l += ","; l += jsonDe(x, controleur->getParamNormalized(x.id)); } envoyer('N', l + "]"); }
static void demanderAutomation(ParamID id) { envoyer('M', jsonDe(infoDe(id), controleur->getParamNormalized(id))); }

struct Endroit { int x, y; }; struct MenuBouton;
static bool surEcran(int x, int y, Endroit& p); // d'un point de la fenêtre de l'effet à un point de l'écran
static int afficherMenu(const MenuBouton& m, Endroit p); // 0 : rien de choisi ; 1 : « Créer une automation » ; 10 + i : la ligne i du plugin
/** Le menu du clic droit : « Créer une automation », puis les lignes que le plugin y ajoute lui-même. */
struct MenuBouton : Objet<IContextMenu> {
  struct Ligne { IContextMenuItem x; IContextMenuTarget* c; }; std::vector<Ligne> l; bool aBouton = false; ParamID id = 0;
  ~MenuBouton() { for (auto& y : l) if (y.c) y.c->release(); }
  int32_t __stdcall getItemCount() override { return (int32_t)l.size(); }
  tresult __stdcall getItem(int32_t i, IContextMenuItem& x, IContextMenuTarget** c) override { if (i < 0 || i >= (int32_t)l.size()) return kInvalidArgument; x = l[i].x; if (c) { *c = l[i].c; if (*c) (*c)->addRef(); } return kResultOk; }
  tresult __stdcall addItem(const IContextMenuItem& x, IContextMenuTarget* c) override { if (c) c->addRef(); l.push_back({ x, c }); return kResultOk; }
  tresult __stdcall removeItem(const IContextMenuItem& x, IContextMenuTarget* c) override { for (auto i = l.begin(); i != l.end(); ++i) if (i->x.tag == x.tag && i->c == c) { if (c) c->release(); l.erase(i); return kResultOk; } return kResultFalse; }
  tresult __stdcall popup(int32_t x, int32_t y) override { Endroit p; if (!surEcran(x, y, p)) return kResultFalse; ouvrir(p); return kResultOk; }
  void ouvrir(Endroit p) {
    if (cache) { if (aBouton) demanderAutomation(id); return; } // essais : personne pour cliquer
    addRef(); int r = afficherMenu(*this, p); if (r == 1) demanderAutomation(id); else if (r >= 10 && r - 10 < (int)l.size() && l[r - 10].c) l[r - 10].c->executeMenuItem(l[r - 10].x.tag); release();
  }
};

struct Ecouteur : Objet<IComponentHandler, IComponentHandler2, IComponentHandler3> {
  IContextMenu* __stdcall createContextMenu(IPlugView*, const ParamID* id) override { auto m = new MenuBouton; if (id && automatisable(infoDe(*id))) { m->aBouton = true; m->id = *id; } return m; }
  tresult __stdcall beginEdit(ParamID id) override { if (sonde) annonces.push_back(id); return kResultOk; } tresult __stdcall endEdit(ParamID) override { return kResultOk; }
  tresult __stdcall performEdit(ParamID id, ParamValue v) override { { std::lock_guard g(verrouReglages); versEffet[id] = v; if (!sonde) versPage[id] = v; } if (sonde) { annonces.push_back(id); deplaces[id] = v; } else change = true; return kResultOk; }
  tresult __stdcall restartComponent(int32_t d) override { if (d & (1 << 0 | 1 << 1 | 1 << 3)) poster(MSG_RELANCER); change = true; return kResultOk; }
  tresult __stdcall setDirty(TBool d) override { if (d) change = true; return kResultOk; } tresult __stdcall requestOpenEditor(FIDString) override { poster(MSG_MONTRER); return kResultOk; }
  tresult __stdcall startGroupEdit() override { return kResultOk; } tresult __stdcall finishGroupEdit() override { return kResultOk; }
};
static void activer(bool oui) { if (oui) { composant->setActive(1); processeur->setProcessing(1); latence = processeur->getLatencySamples(); } else { processeur->setProcessing(0); composant->setActive(0); } }

/* ---------- un fichier tiré hors de la fenêtre de l'effet ---------- */
struct Souris { int32_t x, y, l, h; uint32_t etat; }; // place dans la page, taille de la page ; etat : 1 au-dessus de Nexus Music · 4 bouton tenu · 8 Échap · 16 au-dessus d'un autre programme ; vers la page aussi 32 lâché · 64 abandonné
static std::mutex verrouSouris; static Souris inventee{};
static bool estSon(const std::string& s) { auto i = s.rfind('.'); if (i == std::string::npos) return false; std::string e = s.substr(i + 1); for (auto& c : e) c = (char)tolower((unsigned char)c); for (auto x : { "wav", "mp3", "flac", "ogg", "aif", "aiff" }) if (e == x) return true; return false; }
static std::string jsonFichiers(const std::vector<std::string>& l) { std::string j = "{\"fichiers\":["; for (auto& s : l) { if (j.back() != '[') j += ","; j += json(s); } return j + "]}"; }

/** L'effet est chargé : on le prépare, puis on dit à Nexus Music qu'il est prêt. */
static void preparer(IPluginFactory* f) {
  if (!f) echouer("usine absente");
  auto hote = new Hote; IPluginFactory3* f3 = nullptr; if (f->queryInterface(IPluginFactory3::iid.o, (void**)&f3) == kResultOk && f3) f3->setHostContext(hote);
  IPluginFactory2* f2 = nullptr; f->queryInterface(IPluginFactory2::iid.o, (void**)&f2); PClassInfo c{}; bool trouve = false; std::string genre, editeur;
  for (int32_t i = 0; i < f->countClasses() && !trouve; i++) if (f->getClassInfo(i, &c) == kResultOk && !strcmp(c.category, "Audio Module Class")) { trouve = true; PClassInfo2 c2{}; if (f2 && f2->getClassInfo2(i, &c2) == kResultOk) { genre = c2.subCategories; editeur = c2.vendor; } }
  if (!trouve) echouer("aucun effet dans ce fichier"); auto dit = [&](const char* m) { return genre.find(m) != std::string::npos; }; instrument = dit("Instrument") && !dit("Fx");
  // Sa fiche suffit presque toujours ; sinon, on regarde s'il attend du son ou seulement des notes.
  auto classer = [&] { envoyer('K', "{\"instrument\":" + std::string(instrument ? "true" : "false") + ",\"nom\":" + json(c.name) + ",\"editeur\":" + json(editeur) + ",\"genre\":" + json(genre) + "}"); dormir(50); quitter(0); }; if (classement && (instrument || (dit("Fx") && !dit("Instrument") && !dit("Generator")))) classer();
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
  int32_t ne = composant->getBusCount(0, 0), ns = composant->getBusCount(0, 1); if (!ne) instrument = true; if (classement) classer(); if (!ns) echouer("pas de sortie");
  std::vector<uint64_t> ae(ne), as(ns); for (int i = 0; i < ne; i++) if (processeur->getBusArrangement(0, i, ae[i]) != kResultOk) ae[i] = 3; for (int i = 0; i < ns; i++) if (processeur->getBusArrangement(1, i, as[i]) != kResultOk) as[i] = 3;
  auto de = ae, ds = as; if (ne) ae[0] = 3; as[0] = 3; if (processeur->setBusArrangements(ae.data(), ne, as.data(), ns) != kResultOk) processeur->setBusArrangements(de.data(), ne, ds.data(), ns);
  BusInfo b{}; if (ne) composant->getBusInfo(0, 0, 0, b); entreesCanaux = b.channelCount; b = {}; composant->getBusInfo(0, 1, 0, b); sortiesCanaux = b.channelCount; for (int i = 0; i < ne; i++) composant->activateBus(0, 0, i, i == 0); for (int i = 0; i < ns; i++) composant->activateBus(0, 1, i, i == 0); if (instrument) for (int i = 0, n = composant->getBusCount(1, 0); i < n; i++) composant->activateBus(1, 0, i, i == 0);
  ProcessSetup r{ horsLigne ? 2 : 0, 0, blocMax, debit }; if (processeur->setupProcessing(r) != kResultOk) echouer("débit refusé"); activer(true);
  envoyer('O', "{\"nom\":" + json(c.name) + ",\"editeur\":" + json(editeur) + ",\"latence\":" + std::to_string(latence) + ",\"canaux\":[" + std::to_string(entreesCanaux) + "," + std::to_string(sortiesCanaux) + "],\"instrument\":" + (instrument ? "true" : "false") + ",\"reglages\":" + std::to_string(controleur ? controleur->getParameterCount() : 0) + "}");
}

/* ---------- le son, sur son propre fil ---------- */
struct EnTete { double temps, tempo; uint32_t lecture, n; }; // lecture : 1 le morceau joue · 2 des notes à la place du son (instrument)
struct NoteRecue { uint32_t ou, joue; int32_t k; float v; uint32_t id, reste; };
/** Lit les blocs et les ordres de Nexus Music jusqu'à ce qu'il ferme. */
static void boucleSon() {
  Octets m; std::vector<std::vector<float>> e(std::max(entreesCanaux, 2)), s(std::max(sortiesCanaux, 2)); std::vector<float*> pe, ps; for (auto& x : e) { x.resize(blocMax); pe.push_back(x.data()); } for (auto& x : s) { x.resize(blocMax); ps.push_back(x.data()); }
  auto entrants = new Changements, sortants = new Changements; auto notes = new Notes, sorties = new Notes; int64_t ecoule = 0; std::vector<float> rendu(blocMax * 2);
  for (;;) {
    uint32_t taille; if (!lire(&taille, 4) || !taille || taille > 256u << 20) break; m.resize(taille); if (!lire(m.data(), taille)) break; char type = (char)m[0]; const uint8_t* c = m.data() + 1;
    if (type == 'A') {
      if (taille < 1 + sizeof(EnTete)) continue; EnTete h; memcpy(&h, c, sizeof h); const bool joue = h.lecture & 2; uint32_t nb = 0; if (joue && taille >= 1 + sizeof h + 8) memcpy(&nb, c + sizeof h, 4);
      const size_t avant = sizeof h + (joue ? 8 + (size_t)nb * sizeof(NoteRecue) : (size_t)h.n * 8); if (taille < 1 + avant) continue; // bloc incomplet
      int n = std::min<int>((int)h.n, blocMax); static std::vector<float> muet; if (joue && muet.size() < (size_t)h.n * 2) muet.resize((size_t)h.n * 2); auto son = joue ? muet.data() : (const float*)(c + sizeof h); notes->l.clear(); sorties->l.clear();
      if (joue) for (uint32_t i = 0; i < nb; i++) { NoteRecue y; memcpy(&y, c + sizeof h + 8 + i * sizeof y, sizeof y); Event e{}; e.sampleOffset = std::min<int32_t>((int32_t)y.ou, n - 1); e.ppqPosition = h.temps + e.sampleOffset / debit * h.tempo / 60; e.flags = 1; if (y.joue) { e.type = Event::kNoteOnEvent; e.noteOn = { 0, (int16_t)y.k, 0.f, y.v, 0, (int32_t)y.id }; } else { e.type = Event::kNoteOffEvent; e.noteOff = { 0, (int16_t)y.k, 0.f, (int32_t)y.id, 0.f }; } notes->l.push_back(e); }
      for (auto& x : e) std::fill(x.begin(), x.end(), 0.f); if (joue || !entreesCanaux) {} else if (entreesCanaux == 1) for (int i = 0; i < n; i++) e[0][i] = (son[i] + son[h.n + i]) * .5f; else { memcpy(e[0].data(), son, n * 4); memcpy(e[1].data(), son + h.n, n * 4); }
      entrants->vider(); sortants->vider(); { std::lock_guard g(verrouReglages); for (auto [id, v] : versEffet) { int32_t i, j; entrants->addParameterData(id, i)->addPoint(0, v, j); } versEffet.clear();
        struct Point { uint32_t id, ou; double v; }; auto suite = c + avant; for (size_t k = (taille - 1 - avant) / sizeof(Point); k--; suite += sizeof(Point)) { Point y; memcpy(&y, suite, sizeof y); int32_t i, j; entrants->addParameterData(y.id, i)->addPoint(std::min<int32_t>((int32_t)y.ou, n - 1), y.v, j); versVue[y.id] = y.v; } }
      ProcessContext x{}; x.state = ProcessContext::kProjectTimeMusicValid | ProcessContext::kTempoValid | ProcessContext::kTimeSigValid | ProcessContext::kBarPositionValid | ProcessContext::kContTimeValid | (h.lecture & 1 ? ProcessContext::kPlaying : 0);
      x.sampleRate = debit; x.projectTimeMusic = h.temps; x.projectTimeSamples = (int64_t)(h.temps * 60 / h.tempo * debit); x.continousTimeSamples = ecoule; x.tempo = h.tempo; x.timeSigNumerator = x.timeSigDenominator = 4; x.barPositionMusic = floor(h.temps / 4) * 4; ecoule += n;
      std::vector<AudioBusBuffers> be(composant->getBusCount(0, 0)), bs(composant->getBusCount(0, 1)); if (!be.empty()) { be[0].numChannels = entreesCanaux; be[0].canaux = pe.data(); } bs[0].numChannels = sortiesCanaux; bs[0].canaux = ps.data();
      ProcessData d; d.processMode = horsLigne ? 2 : 0; d.numSamples = n; d.numInputs = (int32_t)be.size(); d.numOutputs = (int32_t)bs.size(); d.inputs = be.data(); d.outputs = bs.data(); d.inputParameterChanges = entrants; d.outputParameterChanges = sortants; d.processContext = &x; if (instrument) { d.inputEvents = notes; d.outputEvents = sorties; }
      tresult r; { std::lock_guard g(verrouSon); r = processeur->process(d); }
      if (r != kResultOk) { memcpy(rendu.data(), son, n * 4); memcpy(rendu.data() + n, son + h.n, n * 4); } else { memcpy(rendu.data(), s[0].data(), n * 4); memcpy(rendu.data() + n, s[sortiesCanaux > 1 ? 1 : 0].data(), n * 4); }
      envoyer('A', rendu.data(), n * 8);
      if (sortants->nb) { std::lock_guard g(verrouReglages); for (int i = 0; i < sortants->nb; i++) if (!sortants->files[i]->pts.empty()) versVue[sortants->files[i]->id] = sortants->files[i]->pts.back().second; }
    } else if (type == 'P') { if (cache && taille == 1 + sizeof(Souris)) { std::lock_guard g(verrouSouris); memcpy(&inventee, c, sizeof(Souris)); }
    } else if (int quoi = type == 'E' ? MSG_MONTRER : type == 'H' ? MSG_CACHER : type == 'S' ? MSG_LIRE : type == 'R' ? MSG_REMETTRE : type == 'N' ? MSG_LISTE : type == 'C' && cache ? MSG_ESSAI : 0) poster(quoi, new Octets(c, c + taille - 1));
  }
}

/* ---------- les réglages ---------- */
/** Avant de chercher quel bouton est sous la souris : la valeur de chacun, pour tout remettre après. */
static void retenirBoutons() { visible = false; annonces.clear(); deplaces.clear(); avantSonde.clear(); for (int32_t i = 0, n = controleur->getParameterCount(); i < n; i++) { ParameterInfo x{}; if (controleur->getParameterInfo(i, x) == kResultOk && (x.flags & ParameterInfo::kCanAutomate)) avantSonde[x.id] = controleur->getParamNormalized(x.id); } }
/** Le bouton que l'effet a annoncé pendant la recherche. Ce qui a bougé au passage est remis en place. `jeu` : ce dont la recherche elle-même a pu le déplacer. */
static bool boutonAnnonce(ParamID& id, double jeu) {
  auto ecart = [](ParamID x) { auto d = deplaces.find(x), a = avantSonde.find(x); return d != deplaces.end() && a != avantSonde.end() ? fabs(d->second - a->second) : 0.; }; bool sur = false;
  for (int tour = 0; tour < 2 && !sur; tour++) for (auto x : annonces) if ((tour || ecart(x) <= jeu) && automatisable(infoDe(x))) { id = x; sur = true; break; } // toucher un bouton peut en changer un autre : on préfère celui qui n'a pas bougé
  for (auto [x, v] : deplaces) if (ecart(x) > 1e-6) { controleur->setParamNormalized(x, avantSonde[x]); std::lock_guard g(verrouReglages); versEffet[x] = avantSonde[x]; } return sur;
}
/** Ce que la main a tourné dans la fenêtre, pour que Nexus Music le sache. */
static void direTouches() { std::map<ParamID, ParamValue> v; { std::lock_guard g(verrouReglages); v.swap(versPage); } if (v.empty()) return; std::string l = "["; for (auto [id, x] : v) { auto y = infoDe(id); if (!automatisable(y)) continue; if (l.size() > 1) l += ","; l += jsonDe(y, x); } if (l.size() > 1) envoyer('T', l + "]"); }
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
/** Vingt-cinq fois par seconde, sur le fil de la fenêtre : ce que la main a tourné part vers Nexus Music, ce que l'automation a changé se voit dans la fenêtre. */
static void instant() { direTouches(); static int tour = 0; if (++tour % 8 == 0 && change.exchange(false)) envoyer('D'); std::map<ParamID, ParamValue> v; { std::lock_guard g(verrouReglages); v.swap(versVue); } if (controleur) for (auto [id, x] : v) controleur->setParamNormalized(id, x); }
static void relancer() { std::lock_guard g(verrouSon); uint32_t avant = latence; activer(false); activer(true); if (latence != avant) { uint32_t v = latence; envoyer('L', &v, 4); } }
