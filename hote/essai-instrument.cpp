// Un instrument VST3 minuscule, seulement pour les essais : une onde pure par note, qui part à l'échantillon exact et s'arrête net au relâchement. 32 échantillons de latence.
#define _CRT_SECURE_NO_WARNINGS
#include <atomic>
#include <cmath>
#include "vst3.h"
using namespace vst;
static const Uid CID{ 0x4E657875, 0x73457373, 0x61690000, 0x00000002 };
struct Synthe : IComponent, IAudioProcessor, IEditController {
  struct Voix { int id = -1, k = 0; float v = 0; double ph = 0; }; std::atomic<uint32_t> n{ 1 }; float gain = .5f; double debit = 48000; Voix l[16]; float retard[32]{}; int p = 0;
  tresult __stdcall queryInterface(const TUID i, void** o) override { *o = FUnknown::iid.vaut(i) || IPluginBase::iid.vaut(i) || IComponent::iid.vaut(i) ? (void*)static_cast<IComponent*>(this) : IAudioProcessor::iid.vaut(i) ? (void*)static_cast<IAudioProcessor*>(this) : IEditController::iid.vaut(i) ? (void*)static_cast<IEditController*>(this) : nullptr; if (!*o) return kNoInterface; ++n; return kResultOk; }
  uint32_t __stdcall addRef() override { return ++n; } uint32_t __stdcall release() override { return --n; } tresult __stdcall initialize(FUnknown*) override { return kResultOk; } tresult __stdcall terminate() override { return kResultOk; }
  tresult __stdcall getControllerClassId(TUID) override { return kResultFalse; } tresult __stdcall setIoMode(int32_t) override { return kResultOk; } int32_t __stdcall getBusCount(int32_t t, int32_t sens) override { return t == 0 ? sens == 1 : sens == 0; } // des notes en entrée, du son en sortie
  tresult __stdcall getBusInfo(int32_t t, int32_t s, int32_t i, BusInfo& b) override { if (i || (t == 0) != (s == 1)) return kInvalidArgument; b = {}; b.mediaType = t; b.direction = s; b.channelCount = t ? 16 : 2; b.flags = 1; return kResultOk; }
  tresult __stdcall getRoutingInfo(RoutingInfo&, RoutingInfo&) override { return kNotImplemented; } tresult __stdcall activateBus(int32_t, int32_t, int32_t, TBool) override { return kResultOk; } tresult __stdcall setActive(TBool) override { for (auto& x : l) x = {}; for (auto& x : retard) x = 0; return kResultOk; }
  tresult __stdcall setState(IBStream* s) override { int32_t lu = 0; float v; if (s->read(&v, 4, &lu) == kResultOk && lu == 4) gain = v; return kResultOk; } tresult __stdcall getState(IBStream* s) override { return s->write(&gain, 4, nullptr); }
  tresult __stdcall setBusArrangements(uint64_t*, int32_t a, uint64_t* s, int32_t b) override { return !a && b == 1 && s[0] == 3 ? kResultOk : kResultFalse; } tresult __stdcall getBusArrangement(int32_t, int32_t, uint64_t& a) override { a = 3; return kResultOk; }
  tresult __stdcall canProcessSampleSize(int32_t t) override { return t ? kResultFalse : kResultOk; } uint32_t __stdcall getLatencySamples() override { return 32; } tresult __stdcall setupProcessing(ProcessSetup& r) override { debit = r.sampleRate; return kResultOk; } tresult __stdcall setProcessing(TBool) override { return kResultOk; } uint32_t __stdcall getTailSamples() override { return 0; }
  tresult __stdcall process(ProcessData& d) override {
    IParamValueQueue* q = d.inputParameterChanges && d.inputParameterChanges->getParameterCount() ? d.inputParameterChanges->getParameterData(0) : nullptr; int32_t k = 0, j = 0, nb = d.inputEvents ? d.inputEvents->getEventCount() : 0;
    for (int32_t i = 0; i < d.numSamples; i++) {
      int32_t t; ParamValue v; while (q && k < q->getPointCount() && q->getPoint(k, t, v) == kResultOk && t <= i) { gain = (float)v; k++; }
      for (Event e; j < nb && d.inputEvents->getEvent(j, e) == kResultOk && e.sampleOffset <= i; j++) { if (e.type == Event::kNoteOnEvent) { for (auto& x : l) if (x.id < 0) { x = { e.noteOn.noteId, e.noteOn.pitch, e.noteOn.velocity, 0 }; break; } } else for (auto& x : l) if (x.id == e.noteOff.noteId) x.id = -1; }
      float s = 0; for (auto& x : l) if (x.id >= 0) { x.ph += 6.283185307179586 * 440 * pow(2, (x.k - 69) / 12.) / debit; s += (float)cos(x.ph) * x.v; } float y = retard[p]; retard[p] = s * gain; p = (p + 1) % 32; for (int c = 0; c < 2; c++) d.outputs[0].canaux[c][i] = y;
    }
    return kResultOk;
  }
  tresult __stdcall setComponentState(IBStream*) override { return kResultOk; } int32_t __stdcall getParameterCount() override { return 1; } tresult __stdcall getParameterInfo(int32_t, ParameterInfo& i) override { i = {}; i.id = 5; i.flags = ParameterInfo::kCanAutomate; memcpy(i.title, u"Volume d’essai", 28); return kResultOk; }
  tresult __stdcall getParamStringByValue(ParamID, ParamValue, String128) override { return kNotImplemented; } tresult __stdcall getParamValueByString(ParamID, char16_t*, ParamValue&) override { return kNotImplemented; } ParamValue __stdcall normalizedParamToPlain(ParamID, ParamValue v) override { return v; } ParamValue __stdcall plainParamToNormalized(ParamID, ParamValue v) override { return v; }
  ParamValue __stdcall getParamNormalized(ParamID) override { return gain; } tresult __stdcall setParamNormalized(ParamID, ParamValue v) override { gain = (float)v; return kResultOk; } tresult __stdcall setComponentHandler(IComponentHandler*) override { return kResultOk; } IPlugView* __stdcall createView(FIDString) override { return nullptr; }
};
struct Usine : IPluginFactory2 {
  tresult __stdcall queryInterface(const TUID i, void** o) override { *o = FUnknown::iid.vaut(i) || IPluginFactory::iid.vaut(i) || IPluginFactory2::iid.vaut(i) ? this : nullptr; return *o ? kResultOk : kNoInterface; } uint32_t __stdcall addRef() override { return 1; } uint32_t __stdcall release() override { return 1; }
  tresult __stdcall getFactoryInfo(PFactoryInfo*) override { return kResultOk; } int32_t __stdcall countClasses() override { return 1; } tresult __stdcall getClassInfo(int32_t, PClassInfo* c) override { *c = {}; memcpy(c->cid, CID.o, 16); strcpy(c->category, "Audio Module Class"); strcpy(c->name, "Essai Synthe"); return kResultOk; }
  tresult __stdcall getClassInfo2(int32_t, PClassInfo2* c) override { *c = {}; memcpy(c->cid, CID.o, 16); strcpy(c->category, "Audio Module Class"); strcpy(c->name, "Essai Synthe"); strcpy(c->subCategories, "Instrument|Synth"); strcpy(c->vendor, "Nexus Music"); return kResultOk; }
  tresult __stdcall createInstance(FIDString, FIDString i, void** o) override { auto e = new Synthe; return e->queryInterface(i, o); }
};
#ifdef _WIN32
extern "C" __declspec(dllexport) IPluginFactory* __stdcall GetPluginFactory() { static Usine u; return &u; }
#else
extern "C" __attribute__((visibility("default"))) IPluginFactory* GetPluginFactory() { static Usine u; return &u; }
#endif
