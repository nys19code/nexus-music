// Juste ce qu'il faut des interfaces VST3 (Windows et Mac, 64 bits) pour charger un effet, lui passer du son et montrer sa fenêtre.
#pragma once
#include <cstdint>
#include <cstring>

#ifndef _WIN32
#define __stdcall
#endif
namespace vst {
using tresult = int32_t; using TUID = char[16]; using TBool = uint8_t; using ParamID = uint32_t; using ParamValue = double; using FIDString = const char*; using String128 = char16_t[128];
#ifdef _WIN32
enum : tresult { kResultOk = 0, kResultFalse = 1, kNoInterface = (tresult)0x80004002, kInvalidArgument = (tresult)0x80070057, kNotImplemented = (tresult)0x80004001 };
#else
enum : tresult { kNoInterface = -1, kResultOk = 0, kResultFalse = 1, kInvalidArgument = 2, kNotImplemented = 3 };
#endif

/** Identifiant : sous Windows, dans l'ordre d'octets de COM ; ailleurs, dans l'ordre où on le lit. */
struct Uid {
  char o[16];
  constexpr Uid(uint32_t a, uint32_t b, uint32_t c, uint32_t d) : o{
#ifdef _WIN32
    (char)a, (char)(a >> 8), (char)(a >> 16), (char)(a >> 24), (char)(b >> 16), (char)(b >> 24), (char)b, (char)(b >> 8),
#else
    (char)(a >> 24), (char)(a >> 16), (char)(a >> 8), (char)a, (char)(b >> 24), (char)(b >> 16), (char)(b >> 8), (char)b,
#endif
    (char)(c >> 24), (char)(c >> 16), (char)(c >> 8), (char)c, (char)(d >> 24), (char)(d >> 16), (char)(d >> 8), (char)d } {}
  bool vaut(const void* x) const { return !memcmp(o, x, 16); }
};

struct FUnknown { virtual tresult __stdcall queryInterface(const TUID iid, void** obj) = 0; virtual uint32_t __stdcall addRef() = 0; virtual uint32_t __stdcall release() = 0;
  static constexpr Uid iid{ 0x00000000, 0x00000000, 0xC0000000, 0x00000046 }; };

struct IBStream : FUnknown {
  virtual tresult __stdcall read(void* b, int32_t n, int32_t* lu) = 0; virtual tresult __stdcall write(void* b, int32_t n, int32_t* ecrit) = 0;
  virtual tresult __stdcall seek(int64_t pos, int32_t mode, int64_t* resultat) = 0; virtual tresult __stdcall tell(int64_t* pos) = 0;
  static constexpr Uid iid{ 0xC3BF6EA2, 0x30994752, 0x9B6BF990, 0x1EE33E9B };
};

struct PFactoryInfo { char vendor[64], url[256], email[128]; int32_t flags; };
struct PClassInfo { TUID cid; int32_t cardinality; char category[32], name[64]; };
struct PClassInfo2 { TUID cid; int32_t cardinality; char category[32], name[64]; uint32_t classFlags; char subCategories[128], vendor[64], version[64], sdkVersion[64]; };
struct IPluginFactory : FUnknown {
  virtual tresult __stdcall getFactoryInfo(PFactoryInfo*) = 0; virtual int32_t __stdcall countClasses() = 0; virtual tresult __stdcall getClassInfo(int32_t, PClassInfo*) = 0;
  virtual tresult __stdcall createInstance(FIDString cid, FIDString iid, void** obj) = 0;
  static constexpr Uid iid{ 0x7A4D811C, 0x52114A1F, 0xAED9D2EE, 0x0B43BF9F };
};
struct IPluginFactory2 : IPluginFactory { virtual tresult __stdcall getClassInfo2(int32_t, PClassInfo2*) = 0; static constexpr Uid iid{ 0x0007B650, 0xF24B4C0B, 0xA464EDB9, 0xF00B2ABB }; };
struct IPluginFactory3 : IPluginFactory2 { virtual tresult __stdcall getClassInfoUnicode(int32_t, void*) = 0; virtual tresult __stdcall setHostContext(FUnknown*) = 0; static constexpr Uid iid{ 0x4555A2AB, 0xC1234E57, 0x9B122910, 0x36878931 }; };

struct IPluginBase : FUnknown { virtual tresult __stdcall initialize(FUnknown*) = 0; virtual tresult __stdcall terminate() = 0; static constexpr Uid iid{ 0x22888DDB, 0x156E45AE, 0x8358B348, 0x08190625 }; };

struct BusInfo { int32_t mediaType, direction, channelCount; String128 name; int32_t busType; uint32_t flags; };
struct RoutingInfo { int32_t mediaType, busIndex, channel; };
struct IComponent : IPluginBase {
  virtual tresult __stdcall getControllerClassId(TUID) = 0; virtual tresult __stdcall setIoMode(int32_t) = 0; virtual int32_t __stdcall getBusCount(int32_t type, int32_t sens) = 0; virtual tresult __stdcall getBusInfo(int32_t type, int32_t sens, int32_t i, BusInfo&) = 0;
  virtual tresult __stdcall getRoutingInfo(RoutingInfo&, RoutingInfo&) = 0; virtual tresult __stdcall activateBus(int32_t type, int32_t sens, int32_t i, TBool) = 0; virtual tresult __stdcall setActive(TBool) = 0;
  virtual tresult __stdcall setState(IBStream*) = 0; virtual tresult __stdcall getState(IBStream*) = 0;
  static constexpr Uid iid{ 0xE831FF31, 0xF2D54301, 0x928EBBEE, 0x25697802 };
};

struct ProcessSetup { int32_t processMode, symbolicSampleSize, maxSamplesPerBlock; double sampleRate; };
struct AudioBusBuffers { int32_t numChannels = 0; uint64_t silenceFlags = 0; float** canaux = nullptr; };
struct ProcessContext {
  enum : uint32_t { kPlaying = 1 << 1, kProjectTimeMusicValid = 1 << 9, kTempoValid = 1 << 10, kBarPositionValid = 1 << 11, kTimeSigValid = 1 << 13, kContTimeValid = 1 << 17 };
  uint32_t state; double sampleRate; int64_t projectTimeSamples, systemTime, continousTimeSamples; double projectTimeMusic, barPositionMusic, cycleStartMusic, cycleEndMusic, tempo; int32_t timeSigNumerator, timeSigDenominator;
  struct { uint8_t keyNote, rootNote; int16_t chordMask; } chord; int32_t smpteOffsetSubframes; struct { uint32_t framesPerSecond, flags; } frameRate; int32_t samplesToNextClock;
};
struct IParamValueQueue : FUnknown {
  virtual ParamID __stdcall getParameterId() = 0; virtual int32_t __stdcall getPointCount() = 0; virtual tresult __stdcall getPoint(int32_t i, int32_t& decalage, ParamValue& v) = 0; virtual tresult __stdcall addPoint(int32_t decalage, ParamValue v, int32_t& i) = 0;
  static constexpr Uid iid{ 0x01263A18, 0xED074F6F, 0x98C9D356, 0x4686F9BA };
};
struct IParameterChanges : FUnknown {
  virtual int32_t __stdcall getParameterCount() = 0; virtual IParamValueQueue* __stdcall getParameterData(int32_t) = 0; virtual IParamValueQueue* __stdcall addParameterData(const ParamID&, int32_t& i) = 0;
  static constexpr Uid iid{ 0xA4779663, 0x0BB64A56, 0xB44384A8, 0x466FEB9D };
};
/** Une note jouée ou relâchée, avec l'échantillon du bloc où elle tombe. */
struct Event {
  enum : uint16_t { kNoteOnEvent = 0, kNoteOffEvent = 1 }; int32_t busIndex, sampleOffset; double ppqPosition; uint16_t flags, type;
  union { struct { int16_t channel, pitch; float tuning, velocity; int32_t length, noteId; } noteOn; struct { int16_t channel, pitch; float velocity; int32_t noteId; float tuning; } noteOff; uint64_t reste[3]; };
};
struct IEventList : FUnknown { virtual int32_t __stdcall getEventCount() = 0; virtual tresult __stdcall getEvent(int32_t i, Event&) = 0; virtual tresult __stdcall addEvent(Event&) = 0; static constexpr Uid iid{ 0x3A2C4214, 0x346349FE, 0xB2C4F397, 0xB9695A44 }; };
struct ProcessData {
  int32_t processMode = 0, symbolicSampleSize = 0, numSamples = 0, numInputs = 0, numOutputs = 0; AudioBusBuffers *inputs = nullptr, *outputs = nullptr;
  IParameterChanges *inputParameterChanges = nullptr, *outputParameterChanges = nullptr; IEventList *inputEvents = nullptr, *outputEvents = nullptr; ProcessContext* processContext = nullptr;
};
struct IAudioProcessor : FUnknown {
  virtual tresult __stdcall setBusArrangements(uint64_t* entrees, int32_t ne, uint64_t* sorties, int32_t ns) = 0; virtual tresult __stdcall getBusArrangement(int32_t sens, int32_t i, uint64_t&) = 0; virtual tresult __stdcall canProcessSampleSize(int32_t) = 0;
  virtual uint32_t __stdcall getLatencySamples() = 0; virtual tresult __stdcall setupProcessing(ProcessSetup&) = 0; virtual tresult __stdcall setProcessing(TBool) = 0; virtual tresult __stdcall process(ProcessData&) = 0; virtual uint32_t __stdcall getTailSamples() = 0;
  static constexpr Uid iid{ 0x42043F99, 0xB7DA453C, 0xA569E79D, 0x9AAEC33D };
};

struct ViewRect { int32_t left, top, right, bottom; };
struct IPlugView; 
struct IPlugFrame : FUnknown { virtual tresult __stdcall resizeView(IPlugView*, ViewRect*) = 0; static constexpr Uid iid{ 0x367FAF01, 0xAFA94693, 0x8D4DA2A0, 0xED0882A3 }; };
struct IPlugView : FUnknown {
  virtual tresult __stdcall isPlatformTypeSupported(FIDString) = 0; virtual tresult __stdcall attached(void* parent, FIDString) = 0; virtual tresult __stdcall removed() = 0; virtual tresult __stdcall onWheel(float) = 0;
  virtual tresult __stdcall onKeyDown(char16_t, int16_t, int16_t) = 0; virtual tresult __stdcall onKeyUp(char16_t, int16_t, int16_t) = 0; virtual tresult __stdcall getSize(ViewRect*) = 0; virtual tresult __stdcall onSize(ViewRect*) = 0;
  virtual tresult __stdcall onFocus(TBool) = 0; virtual tresult __stdcall setFrame(IPlugFrame*) = 0; virtual tresult __stdcall canResize() = 0; virtual tresult __stdcall checkSizeConstraint(ViewRect*) = 0;
  static constexpr Uid iid{ 0x5BC32507, 0xD06049EA, 0xA6151B52, 0x2B755B29 };
};
struct IPlugViewContentScaleSupport : FUnknown { virtual tresult __stdcall setContentScaleFactor(float) = 0; static constexpr Uid iid{ 0x65ED9690, 0x8AC44525, 0x8AADEF7A, 0x72EA703F }; };

struct IComponentHandler : FUnknown {
  virtual tresult __stdcall beginEdit(ParamID) = 0; virtual tresult __stdcall performEdit(ParamID, ParamValue) = 0; virtual tresult __stdcall endEdit(ParamID) = 0; virtual tresult __stdcall restartComponent(int32_t drapeaux) = 0;
  static constexpr Uid iid{ 0x93A0BEA3, 0x0BD045DB, 0x8E890B0C, 0xC1E46AC6 };
};
struct IComponentHandler2 : FUnknown {
  virtual tresult __stdcall setDirty(TBool) = 0; virtual tresult __stdcall requestOpenEditor(FIDString) = 0; virtual tresult __stdcall startGroupEdit() = 0; virtual tresult __stdcall finishGroupEdit() = 0;
  static constexpr Uid iid{ 0xF040B4B3, 0xA36045EC, 0xABCDC045, 0xB4D5A2CC };
};
/** Le menu du clic droit : le plugin y met ses lignes, l'hôte les siennes. */
struct IContextMenuItem { enum { kIsSeparator = 1, kIsDisabled = 2, kIsChecked = 4, kIsGroupStart = 8 | 2, kIsGroupEnd = 16 | 1 }; String128 name; int32_t tag, flags; };
struct IContextMenuTarget : FUnknown { virtual tresult __stdcall executeMenuItem(int32_t tag) = 0; static constexpr Uid iid{ 0x3CDF2E75, 0x85D34144, 0xBF86D36B, 0xD7C4894D }; };
struct IContextMenu : FUnknown {
  virtual int32_t __stdcall getItemCount() = 0; virtual tresult __stdcall getItem(int32_t i, IContextMenuItem&, IContextMenuTarget**) = 0; virtual tresult __stdcall addItem(const IContextMenuItem&, IContextMenuTarget*) = 0;
  virtual tresult __stdcall removeItem(const IContextMenuItem&, IContextMenuTarget*) = 0; virtual tresult __stdcall popup(int32_t x, int32_t y) = 0; static constexpr Uid iid{ 0x2E93C863, 0x0C9C4588, 0x97DBECF5, 0xAD17817D };
};
struct IComponentHandler3 : FUnknown { virtual IContextMenu* __stdcall createContextMenu(IPlugView*, const ParamID*) = 0; static constexpr Uid iid{ 0x69F11617, 0xD26B400D, 0xA4B6B964, 0x7B6EBBAB }; };
/** Certaines fenêtres savent dire quel réglage se trouve à un endroit. */
struct IParameterFinder : FUnknown { virtual tresult __stdcall findParameter(int32_t x, int32_t y, ParamID&) = 0; static constexpr Uid iid{ 0x0F618302, 0x215D4587, 0xA512073C, 0x77B9D383 }; };
struct ParameterInfo { enum { kCanAutomate = 1, kIsReadOnly = 2, kIsHidden = 16 }; ParamID id; String128 title, shortTitle, units; int32_t stepCount; ParamValue defaultNormalizedValue; int32_t unitId, flags; };
struct IEditController : IPluginBase {
  virtual tresult __stdcall setComponentState(IBStream*) = 0; virtual tresult __stdcall setState(IBStream*) = 0; virtual tresult __stdcall getState(IBStream*) = 0; virtual int32_t __stdcall getParameterCount() = 0; virtual tresult __stdcall getParameterInfo(int32_t, ParameterInfo&) = 0;
  virtual tresult __stdcall getParamStringByValue(ParamID, ParamValue, String128) = 0; virtual tresult __stdcall getParamValueByString(ParamID, char16_t*, ParamValue&) = 0; virtual ParamValue __stdcall normalizedParamToPlain(ParamID, ParamValue) = 0; virtual ParamValue __stdcall plainParamToNormalized(ParamID, ParamValue) = 0;
  virtual ParamValue __stdcall getParamNormalized(ParamID) = 0; virtual tresult __stdcall setParamNormalized(ParamID, ParamValue) = 0; virtual tresult __stdcall setComponentHandler(IComponentHandler*) = 0; virtual IPlugView* __stdcall createView(FIDString) = 0;
  static constexpr Uid iid{ 0xDCD7BBE3, 0x7742448D, 0xA874AACC, 0x979C759E };
};

struct IAttributeList : FUnknown {
  virtual tresult __stdcall setInt(const char*, int64_t) = 0; virtual tresult __stdcall getInt(const char*, int64_t&) = 0; virtual tresult __stdcall setFloat(const char*, double) = 0; virtual tresult __stdcall getFloat(const char*, double&) = 0;
  virtual tresult __stdcall setString(const char*, const char16_t*) = 0; virtual tresult __stdcall getString(const char*, char16_t*, uint32_t octets) = 0; virtual tresult __stdcall setBinary(const char*, const void*, uint32_t) = 0; virtual tresult __stdcall getBinary(const char*, const void*&, uint32_t&) = 0;
  static constexpr Uid iid{ 0x1E5F0AEB, 0xCC7F4533, 0xA2544011, 0x38AD5EE4 };
};
struct IMessage : FUnknown { virtual FIDString __stdcall getMessageID() = 0; virtual void __stdcall setMessageID(FIDString) = 0; virtual IAttributeList* __stdcall getAttributes() = 0; static constexpr Uid iid{ 0x936F033B, 0xC6C047DB, 0xBB0882F8, 0x13C1E613 }; };
struct IConnectionPoint : FUnknown { virtual tresult __stdcall connect(IConnectionPoint*) = 0; virtual tresult __stdcall disconnect(IConnectionPoint*) = 0; virtual tresult __stdcall notify(IMessage*) = 0; static constexpr Uid iid{ 0x70A4156F, 0x6E6E4026, 0x989148BF, 0xAA60D8D1 }; };
struct IHostApplication : FUnknown { virtual tresult __stdcall getName(String128) = 0; virtual tresult __stdcall createInstance(TUID cid, TUID iid, void** obj) = 0; static constexpr Uid iid{ 0x58E595CC, 0xDB2D4969, 0x8B6AAF8C, 0x36A664E5 }; };

static_assert(sizeof(Event) == 48 && sizeof(ProcessSetup) == 24 && sizeof(AudioBusBuffers) == 24 && sizeof(ProcessData) == 80 && sizeof(PClassInfo) == 116 && sizeof(PClassInfo2) == 440 && sizeof(BusInfo) == 276);
}
