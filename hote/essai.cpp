// Un effet VST3 minuscule, seulement pour les essais : il baisse le son de moitié, retourne le côté droit et a 64 échantillons de latence.
#define _CRT_SECURE_NO_WARNINGS
#include <algorithm>
#include <atomic>
#include <cmath>
#include <vector>
#ifdef _WIN32
#define NOMINMAX
#include <windows.h>
#include <ole2.h>
#pragma comment(lib, "ole32")
#else
#import <Cocoa/Cocoa.h>
#endif
#include "vst3.h"
using namespace vst;
static const Uid CID{ 0x4E657875, 0x73457373, 0x61690000, 0x00000001 };
struct Effet : IComponent, IAudioProcessor, IEditController {
  std::atomic<uint32_t> n{ 1 }; float gain = .5f; IComponentHandler* ecouteur = nullptr; std::vector<float> retard[2]; size_t p = 0;
  tresult __stdcall queryInterface(const TUID i, void** o) override { *o = FUnknown::iid.vaut(i) || IPluginBase::iid.vaut(i) || IComponent::iid.vaut(i) ? (void*)static_cast<IComponent*>(this) : IAudioProcessor::iid.vaut(i) ? (void*)static_cast<IAudioProcessor*>(this) : IEditController::iid.vaut(i) ? (void*)static_cast<IEditController*>(this) : nullptr; if (!*o) return kNoInterface; ++n; return kResultOk; }
  uint32_t __stdcall addRef() override { return ++n; } uint32_t __stdcall release() override { return --n; } tresult __stdcall initialize(FUnknown*) override { return kResultOk; } tresult __stdcall terminate() override { return kResultOk; }
  tresult __stdcall getControllerClassId(TUID) override { return kResultFalse; } tresult __stdcall setIoMode(int32_t) override { return kResultOk; } int32_t __stdcall getBusCount(int32_t t, int32_t) override { return t == 0; }
  tresult __stdcall getBusInfo(int32_t t, int32_t s, int32_t i, BusInfo& b) override { if (t || i) return kInvalidArgument; b = {}; b.direction = s; b.channelCount = 2; b.flags = 1; return kResultOk; }
  tresult __stdcall getRoutingInfo(RoutingInfo&, RoutingInfo&) override { return kNotImplemented; } tresult __stdcall activateBus(int32_t, int32_t, int32_t, TBool) override { return kResultOk; } tresult __stdcall setActive(TBool) override { for (auto& r : retard) r.assign(64, 0.f); p = 0; return kResultOk; }
  tresult __stdcall setState(IBStream* s) override { int32_t l = 0; float v; if (s->read(&v, 4, &l) == kResultOk && l == 4) gain = v; return kResultOk; } tresult __stdcall getState(IBStream* s) override { return s->write(&gain, 4, nullptr); }
  tresult __stdcall setBusArrangements(uint64_t* e, int32_t a, uint64_t* s, int32_t b) override { return a == 1 && b == 1 && e[0] == 3 && s[0] == 3 ? kResultOk : kResultFalse; } tresult __stdcall getBusArrangement(int32_t, int32_t, uint64_t& a) override { a = 3; return kResultOk; }
  tresult __stdcall canProcessSampleSize(int32_t t) override { return t ? kResultFalse : kResultOk; } uint32_t __stdcall getLatencySamples() override { return 64; } tresult __stdcall setupProcessing(ProcessSetup& r) override { return r.sampleRate >= 8000 && r.maxSamplesPerBlock > 0 ? kResultOk : kResultFalse; } tresult __stdcall setProcessing(TBool) override { return kResultOk; } uint32_t __stdcall getTailSamples() override { return 0; }
  tresult __stdcall process(ProcessData& d) override {
    IParamValueQueue* q = nullptr; int32_t k = 0; if (d.inputParameterChanges) for (int32_t i = 0; i < d.inputParameterChanges->getParameterCount(); i++) if (auto x = d.inputParameterChanges->getParameterData(i); x->getParameterId() == 7) q = x;
    for (int32_t i = 0; i < d.numSamples; i++) { int32_t t; ParamValue v; while (q && k < q->getPointCount() && q->getPoint(k, t, v) == kResultOk && t <= i) { gain = (float)v; k++; } for (int c = 0; c < 2; c++) { float x = retard[c][p]; retard[c][p] = d.inputs[0].canaux[c][i]; if (fabs(x) > 90) *(volatile int*)nullptr = 0; /* un son absurde le fait planter, pour essayer */ d.outputs[0].canaux[c][i] = x * gain * (c ? -1 : 1); } p = (p + 1) % 64; } return kResultOk;
  }
  tresult __stdcall setComponentState(IBStream*) override { return kResultOk; } int32_t __stdcall getParameterCount() override { return 1; } tresult __stdcall getParameterInfo(int32_t, ParameterInfo& i) override { i = {}; i.id = 7; i.flags = ParameterInfo::kCanAutomate; memcpy(i.title, u"Gain d’essai", 26); return kResultOk; }
  tresult __stdcall getParamStringByValue(ParamID, ParamValue, String128) override { return kNotImplemented; } tresult __stdcall getParamValueByString(ParamID, char16_t*, ParamValue&) override { return kNotImplemented; } ParamValue __stdcall normalizedParamToPlain(ParamID, ParamValue v) override { return v; } ParamValue __stdcall plainParamToNormalized(ParamID, ParamValue v) override { return v; }
  ParamValue __stdcall getParamNormalized(ParamID) override { return gain; } tresult __stdcall setParamNormalized(ParamID, ParamValue v) override { gain = (float)v; return kResultOk; } tresult __stdcall setComponentHandler(IComponentHandler* h) override { ecouteur = h; return kResultOk; } IPlugView* __stdcall createView(FIDString) override;
};
/** Appuyer dans sa moitié droite tire le fichier nommé par NEXUS_MUSIC_TIRE, comme le bouton « Drag to DAW » de certains plugins : depuis un autre fil. */
#ifdef _WIN32
struct Depot { DWORD debut; POINT p; BOOL nc, large; }; // DROPFILES, sans l'en-tête du shell dont les noms se confondent avec ceux de VST
template <class I> struct Com : I { ULONG n = 1; HRESULT __stdcall QueryInterface(REFIID i, void** o) override { if (i == IID_IUnknown || i == __uuidof(I)) { *o = this; ++n; return S_OK; } *o = nullptr; return E_NOINTERFACE; } ULONG __stdcall AddRef() override { return ++n; } ULONG __stdcall Release() override { return --n; } };
struct Donnee : Com<IDataObject> {
  wchar_t f[1024]{}; HRESULT __stdcall GetData(FORMATETC* q, STGMEDIUM* m) override { if (q->cfFormat != CF_HDROP) return DV_E_FORMATETC; size_t l = (wcslen(f) + 2) * 2; auto h = GlobalAlloc(GMEM_MOVEABLE | GMEM_ZEROINIT, sizeof(Depot) + l); auto d = (Depot*)GlobalLock(h); d->debut = sizeof *d; d->large = TRUE; memcpy(d + 1, f, l - 2); GlobalUnlock(h); *m = { TYMED_HGLOBAL }; m->hGlobal = h; return S_OK; }
  HRESULT __stdcall GetDataHere(FORMATETC*, STGMEDIUM*) override { return E_NOTIMPL; } HRESULT __stdcall QueryGetData(FORMATETC* q) override { return q->cfFormat == CF_HDROP ? S_OK : DV_E_FORMATETC; } HRESULT __stdcall GetCanonicalFormatEtc(FORMATETC*, FORMATETC*) override { return E_NOTIMPL; } HRESULT __stdcall SetData(FORMATETC*, STGMEDIUM*, BOOL) override { return E_NOTIMPL; }
  HRESULT __stdcall EnumFormatEtc(DWORD, IEnumFORMATETC**) override { return E_NOTIMPL; } HRESULT __stdcall DAdvise(FORMATETC*, DWORD, IAdviseSink*, DWORD*) override { return E_NOTIMPL; } HRESULT __stdcall DUnadvise(DWORD) override { return E_NOTIMPL; } HRESULT __stdcall EnumDAdvise(IEnumSTATDATA**) override { return E_NOTIMPL; }
};
struct Source : Com<IDropSource> { HRESULT __stdcall QueryContinueDrag(BOOL e, DWORD t) override { return e ? DRAGDROP_S_CANCEL : t & MK_LBUTTON ? S_OK : DRAGDROP_S_DROP; } HRESULT __stdcall GiveFeedback(DWORD) override { return DRAGDROP_S_USEDEFAULTCURSORS; } };
static DWORD WINAPI tirer(void*) { OleInitialize(nullptr); static Donnee d; static Source s; DWORD e = 0; if (GetEnvironmentVariableW(L"NEXUS_MUSIC_TIRE", d.f, 1020)) DoDragDrop(&d, &s, DROPEFFECT_COPY, &e); OleUninitialize(); return 0; }
static WNDPROC ancienne; static LRESULT CALLBACK surFenetre(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_LBUTTONDOWN && LOWORD(l) > 160) CloseHandle(CreateThread(nullptr, 0, tirer, nullptr, 0, nullptr)); return CallWindowProcW(ancienne, h, m, w, l); }
static HWND poser(void* p) { HWND h = CreateWindowW(L"STATIC", L"Essai", WS_CHILD | WS_VISIBLE | SS_NOTIFY, 0, 0, 320, 180, (HWND)p, nullptr, nullptr, nullptr); ancienne = (WNDPROC)SetWindowLongPtrW(h, GWLP_WNDPROC, (LONG_PTR)surFenetre); return h; }
static void oter(HWND h) { DestroyWindow(h); }
static const char* const FENETRE = "HWND"; using Fenetre = HWND;
#define EXPORTE __declspec(dllexport)
#else
@interface NexusEssaiVue : NSView <NSDraggingSource> @end
@implementation NexusEssaiVue
- (BOOL)isFlipped { return YES; }
- (BOOL)acceptsFirstMouse:(NSEvent*)e { return YES; }
- (void)drawRect:(NSRect)r { [NSColor.systemTealColor set]; NSRectFill(self.bounds); [NSColor.systemOrangeColor set]; NSRectFill(NSMakeRect(160, 0, 160, 180)); }
- (void)mouseDown:(NSEvent*)e {
  const char* f = getenv("NEXUS_MUSIC_TIRE"); NSPoint p = [self convertPoint:e.locationInWindow fromView:nil]; if (p.x <= 160 || !f) return;
  NSDraggingItem* o = [[NSDraggingItem alloc] initWithPasteboardWriter:[NSURL fileURLWithPath:@(f)]]; o.draggingFrame = NSMakeRect(p.x - 16, p.y - 16, 32, 32); [self beginDraggingSessionWithItems:@[ o ] event:e source:self];
}
- (NSDragOperation)draggingSession:(NSDraggingSession*)s sourceOperationMaskForDraggingContext:(NSDraggingContext)c { return NSDragOperationCopy; }
@end
static NSView* poser(void* p) { NSView* h = [[NexusEssaiVue alloc] initWithFrame:NSMakeRect(0, 0, 320, 180)]; [(__bridge NSView*)p addSubview:h]; return h; }
static void oter(NSView* h) { [h removeFromSuperview]; }
static const char* const FENETRE = "NSView"; using Fenetre = NSView*;
#define EXPORTE __attribute__((visibility("default")))
#endif
/** Ouvrir sa fenêtre suffit à changer son réglage : le son passe à un quart. */
struct Vue final : IPlugView, IParameterFinder {
  Effet* e; Fenetre h = nullptr; std::atomic<uint32_t> n{ 1 }; Vue(Effet* x) : e(x) {}
  tresult __stdcall queryInterface(const TUID i, void** o) override { *o = FUnknown::iid.vaut(i) || IPlugView::iid.vaut(i) ? (void*)static_cast<IPlugView*>(this) : IParameterFinder::iid.vaut(i) ? (void*)static_cast<IParameterFinder*>(this) : nullptr; if (!*o) return kNoInterface; ++n; return kResultOk; } uint32_t __stdcall addRef() override { return ++n; } uint32_t __stdcall release() override { auto r = --n; if (!r) delete this; return r; }
  tresult __stdcall findParameter(int32_t x, int32_t, ParamID& id) override { if (x > 160) return kResultFalse; id = 7; return kResultOk; } // son bouton occupe la moitié gauche
  tresult __stdcall isPlatformTypeSupported(FIDString t) override { return strcmp(t, FENETRE) ? kResultFalse : kResultOk; } tresult __stdcall attached(void* p, FIDString) override { h = poser(p); if (e->ecouteur) { e->ecouteur->beginEdit(7); e->ecouteur->performEdit(7, .25); e->ecouteur->endEdit(7); } return kResultOk; }
  tresult __stdcall removed() override { oter(h); return kResultOk; } tresult __stdcall onWheel(float) override { return kResultFalse; } tresult __stdcall onKeyDown(char16_t, int16_t, int16_t) override { return kResultFalse; } tresult __stdcall onKeyUp(char16_t, int16_t, int16_t) override { return kResultFalse; }
  tresult __stdcall getSize(ViewRect* r) override { *r = { 0, 0, 320, 180 }; return kResultOk; } tresult __stdcall onSize(ViewRect*) override { return kResultOk; } tresult __stdcall onFocus(TBool) override { return kResultOk; } tresult __stdcall setFrame(IPlugFrame*) override { return kResultOk; } tresult __stdcall canResize() override { return kResultFalse; } tresult __stdcall checkSizeConstraint(ViewRect*) override { return kResultFalse; }
};
IPlugView* __stdcall Effet::createView(FIDString) { return new Vue(this); }
struct Usine : IPluginFactory {
  tresult __stdcall queryInterface(const TUID i, void** o) override { *o = FUnknown::iid.vaut(i) || IPluginFactory::iid.vaut(i) ? this : nullptr; return *o ? kResultOk : kNoInterface; } uint32_t __stdcall addRef() override { return 1; } uint32_t __stdcall release() override { return 1; }
  tresult __stdcall getFactoryInfo(PFactoryInfo*) override { return kResultOk; } int32_t __stdcall countClasses() override { return 1; } tresult __stdcall getClassInfo(int32_t, PClassInfo* c) override { *c = {}; memcpy(c->cid, CID.o, 16); strcpy(c->category, "Audio Module Class"); strcpy(c->name, "Essai"); return kResultOk; }
  tresult __stdcall createInstance(FIDString, FIDString i, void** o) override { auto e = new Effet; return e->queryInterface(i, o); }
};
extern "C" EXPORTE IPluginFactory* __stdcall GetPluginFactory() { static Usine u; return &u; }
