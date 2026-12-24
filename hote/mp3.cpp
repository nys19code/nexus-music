// Écrit un MP3 avec l'encodeur de Windows : nexus-mp3.exe fichier débit. Le son arrive par l'entrée standard, en 16 bits stéréo.
#define NOMINMAX
#include <windows.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <fcntl.h>
#include <io.h>
#include <cstdio>
#include <vector>
#pragma comment(lib, "mf")
#pragma comment(lib, "mfplat")
#pragma comment(lib, "mfreadwrite")
#pragma comment(lib, "mfuuid")
#pragma comment(lib, "ole32")
static void verifier(HRESULT r, int code) { if (SUCCEEDED(r)) return; fprintf(stderr, "etape %d : %08lX\n", code, (unsigned long)r); TerminateProcess(GetCurrentProcess(), code); }

int wmain(int nb, wchar_t** a) {
  if (nb < 3) return 1; UINT32 debit = _wtoi(a[2]); if (debit != 32000 && debit != 44100 && debit != 48000) return 1; _setmode(_fileno(stdin), _O_BINARY);
  verifier(CoInitializeEx(nullptr, COINIT_MULTITHREADED), 2); verifier(MFStartup(MF_VERSION), 2);
  // La meilleure qualité que Windows propose à ce débit : 320 kbit/s.
  IMFCollection* types = nullptr; verifier(MFTranscodeGetAudioOutputAvailableTypes(MFAudioFormat_MP3, MFT_ENUM_FLAG_ALL, nullptr, &types), 3); DWORD n = 0; types->GetElementCount(&n); IMFMediaType* voulu = nullptr; UINT32 mieux = 0;
  for (DWORD i = 0; i < n; i++) { IUnknown* u = nullptr; IMFMediaType* t = nullptr; if (FAILED(types->GetElement(i, &u)) || FAILED(u->QueryInterface(IID_PPV_ARGS(&t)))) continue; UINT32 d = 0, c = 0, o = 0; t->GetUINT32(MF_MT_AUDIO_SAMPLES_PER_SECOND, &d); t->GetUINT32(MF_MT_AUDIO_NUM_CHANNELS, &c); t->GetUINT32(MF_MT_AUDIO_AVG_BYTES_PER_SECOND, &o); if (d == debit && c == 2 && o > mieux) { mieux = o; voulu = t; } }
  if (!voulu) verifier(E_FAIL, 3);
  IMFAttributes* x = nullptr; verifier(MFCreateAttributes(&x, 1), 4); x->SetGUID(MF_TRANSCODE_CONTAINERTYPE, MFTranscodeContainerType_MP3);
  IMFSinkWriter* w = nullptr; verifier(MFCreateSinkWriterFromURL(a[1], nullptr, x, &w), 4); DWORD flux = 0; verifier(w->AddStream(voulu, &flux), 5);
  IMFMediaType* pcm = nullptr; MFCreateMediaType(&pcm); pcm->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Audio); pcm->SetGUID(MF_MT_SUBTYPE, MFAudioFormat_PCM); pcm->SetUINT32(MF_MT_AUDIO_BITS_PER_SAMPLE, 16); pcm->SetUINT32(MF_MT_AUDIO_NUM_CHANNELS, 2); pcm->SetUINT32(MF_MT_AUDIO_SAMPLES_PER_SECOND, debit); pcm->SetUINT32(MF_MT_AUDIO_BLOCK_ALIGNMENT, 4); pcm->SetUINT32(MF_MT_AUDIO_AVG_BYTES_PER_SECOND, debit * 4);
  verifier(w->SetInputMediaType(flux, pcm, nullptr), 6); verifier(w->BeginWriting(), 6);
  std::vector<BYTE> m(1152 * 8 * 4); LONGLONG fait = 0;
  for (size_t l; (l = fread(m.data(), 4, m.size() / 4, stdin)) > 0; fait += l) {
    IMFMediaBuffer* b = nullptr; IMFSample* s = nullptr; BYTE* p = nullptr; DWORD o = (DWORD)l * 4; verifier(MFCreateMemoryBuffer(o, &b), 7); b->Lock(&p, nullptr, nullptr); memcpy(p, m.data(), o); b->Unlock(); b->SetCurrentLength(o); verifier(MFCreateSample(&s), 7); s->AddBuffer(b);
    s->SetSampleTime(fait * 10000000 / debit); s->SetSampleDuration((LONGLONG)l * 10000000 / debit); verifier(w->WriteSample(flux, s), 7); s->Release(); b->Release();
  }
  verifier(w->Finalize(), 8); w->Release(); MFShutdown(); return 0;
}
