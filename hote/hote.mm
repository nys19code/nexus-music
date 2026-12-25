// Fait tourner un effet VST3 dans un programme à part, sur Mac. Même dialogue et mêmes arguments que hote.cpp, qui les décrit ; ici, « fenetre » est le numéro de la fenêtre de Nexus Music.
#import <Cocoa/Cocoa.h>
#include <fcntl.h>
#include <mach/mach.h>
#include <mach/mach_time.h>
#include <objc/runtime.h>
#include <pthread.h>
#include <signal.h>
#include <unistd.h>
#if defined(__x86_64__)
#include <xmmintrin.h>
#endif
static int entree = -1, sortie = -1;
static bool lireBrut(void* b, uint32_t n, uint32_t& lu) { ssize_t l; do l = read(entree, b, n); while (l < 0 && errno == EINTR); lu = l > 0 ? (uint32_t)l : 0; return l > 0; }
static bool ecrireBrut(const void* b, uint32_t n, uint32_t& ecrit) { ssize_t l; do l = write(sortie, b, n); while (l < 0 && errno == EINTR); ecrit = l > 0 ? (uint32_t)l : 0; return l > 0; }
[[noreturn]] static void quitter(int code) { _exit(code); } // certains effets plantent en s'arrêtant : on n'attend pas leur ménage
static void dormir(int ms) { usleep(ms * 1000); }
#include "commun.h"

@interface NexusFenetre : NSWindow @end
@interface NexusVue : NSView @end
@interface NexusDelegue : NSObject <NSWindowDelegate> @end
static NexusFenetre* fenetre; static NexusVue* contenu; static NexusDelegue* delegue; static NSString *titre, *etiquette = @"{nom}", *refus = @""; static pid_t parent; static CGWindowID mere; static bool redimensionne = false, voile = false;

/* ---------- d'un point à l'autre : VST3 et Nexus Music comptent depuis le haut, le Mac depuis le bas de l'écran principal ---------- */
static double hautEcran() { return NSScreen.screens.count ? NSMaxY(NSScreen.screens[0].frame) : 0; }
static bool surEcran(int x, int y, Endroit& e) { if (!contenu) return false; NSPoint p = [fenetre convertPointToScreen:[contenu convertPoint:NSMakePoint(x, y) toView:nil]]; e = { (int)p.x, (int)(hautEcran() - p.y) }; return true; }

/* ---------- le menu du clic droit ---------- */
@interface NexusChoix : NSObject { @public int choisi; } - (void)choisir:(NSMenuItem*)x; @end
@implementation NexusChoix - (void)choisir:(NSMenuItem*)x { choisi = (int)x.tag; } @end
static NSString* nomDe(const char16_t* s) { return @(utf8(s).c_str()) ?: @""; }
static void derouler(NSMenu* menu, Endroit p) { menu.autoenablesItems = NO; menu.appearance = [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua]; [menu popUpMenuPositioningItem:nil atLocation:NSMakePoint(p.x, hautEcran() - p.y) inView:nil]; }
static int afficherMenu(const MenuBouton& m, Endroit p) {
  NexusChoix* choix = [NexusChoix new]; NSMutableArray<NSMenu*>* pile = [NSMutableArray arrayWithObject:[NSMenu new]];
  auto ligne = [&](NSString* nom, int tag) { NSMenuItem* x = [[NSMenuItem alloc] initWithTitle:nom action:@selector(choisir:) keyEquivalent:@""]; x.target = choix; x.tag = tag; [pile.lastObject addItem:x]; return x; };
  if (m.aBouton) { ligne([etiquette stringByReplacingOccurrencesOfString:@"{nom}" withString:nomDe(infoDe(m.id).title)], 1); if (!m.l.empty()) [pile.lastObject addItem:NSMenuItem.separatorItem]; }
  for (size_t i = 0; i < m.l.size(); i++) {
    auto& y = m.l[i].x; NSString* nom = nomDe(y.name);
    if ((y.flags & IContextMenuItem::kIsGroupStart) == IContextMenuItem::kIsGroupStart) { NSMenuItem* x = ligne(nom, 0); NSMenu* s = [NSMenu new]; s.autoenablesItems = NO; x.submenu = s; [pile addObject:s]; }
    else if ((y.flags & IContextMenuItem::kIsGroupEnd) == IContextMenuItem::kIsGroupEnd) { if (pile.count > 1) [pile removeLastObject]; }
    else if (y.flags & IContextMenuItem::kIsSeparator) [pile.lastObject addItem:NSMenuItem.separatorItem]; else { NSMenuItem* x = ligne(nom, 10 + (int)i); x.enabled = !(y.flags & IContextMenuItem::kIsDisabled); x.state = y.flags & IContextMenuItem::kIsChecked ? NSControlStateValueOn : NSControlStateValueOff; }
  }
  derouler(pile[0], p); return choix->choisi;
}

/* ---------- un fichier tiré hors de la fenêtre de l'effet ---------- */
// Comme sous Windows : la fenêtre de l'effet couvre la playlist. On prend la main quand il lance le glisser du Mac, on efface sa fenêtre, et la page montre elle-même où le son tombera.
using Glisser = NSDraggingSession* (*)(NSView*, SEL, NSArray<NSDraggingItem*>*, NSEvent*, id<NSDraggingSource>); static Glisser vraiGlisser; static bool glisse = false, echap = false;
static NSDictionary* decrire(CGWindowID w) { const void* v = (const void*)(uintptr_t)w; CFArrayRef un = CFArrayCreate(nullptr, &v, 1, nullptr); NSArray* l = CFBridgingRelease(CGWindowListCreateDescriptionFromArray(un)); CFRelease(un); return l.firstObject; }
static Souris lireSouris() {
  if (cache) { std::lock_guard g(verrouSouris); return inventee; }
  NSPoint p = NSEvent.mouseLocation; NSInteger sous = [NSWindow windowNumberAtPoint:p belowWindowWithWindowNumber:0]; CGRect c{}; CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)decrire(mere)[(id)kCGWindowBounds] ?: (__bridge CFDictionaryRef) @{}, &c);
  const bool autre = sous > 0 && sous != mere && [decrire((CGWindowID)sous)[(id)kCGWindowOwnerPID] intValue] != getpid();
  return { (int32_t)(p.x - c.origin.x), (int32_t)(hautEcran() - p.y - c.origin.y), (int32_t)c.size.width, (int32_t)c.size.height, (sous == mere ? 1u : autre ? 16u : 0u) | (NSEvent.pressedMouseButtons & 1 ? 4u : 0u) | (echap || CGEventSourceKeyState(kCGEventSourceStateCombinedSessionState, 53) ? 8u : 0u) };
}
static void rendreLaMain() { if (cache) return; NSRunningApplication* n = [NSRunningApplication runningApplicationWithProcessIdentifier:parent]; if (@available(macOS 14, *)) [NSApp yieldActivationToApplication:n]; [n activateWithOptions:NSApplicationActivateIgnoringOtherApps]; }
static int voiles = 0;
/** Le temps de tirer un son, la fenêtre s'efface ; après l'avoir posé, on le laisse voir un instant. */
static void voiler(bool oui, bool pose = false) {
  const int moi = ++voiles; auto mettre = [](bool v) { voile = v; if (!fenetre || cache) return; fenetre.alphaValue = v ? 0 : 1; fenetre.ignoresMouseEvents = v; }; if (oui || !pose) return mettre(oui);
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 1500 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{ if (moi == voiles && !glisse) { voile = false; if (fenetre && !cache) { fenetre.alphaValue = 1; fenetre.ignoresMouseEvents = NO; } } });
}
static std::vector<std::string> fichiersDe(NSArray<NSDraggingItem*>* l) {
  std::vector<std::string> r; for (NSDraggingItem* o in l) { id x = o.item; NSURL* u = nil; if ([x isKindOfClass:NSURL.class]) u = x; else if ([x isKindOfClass:NSPasteboardItem.class]) { NSString* s = [x stringForType:NSPasteboardTypeFileURL]; if (s) u = [NSURL URLWithString:s]; } if (!u.isFileURL || r.size() == 16) return {}; r.push_back(u.path.UTF8String); } return r;
}
static NSDraggingSession* glisserVersPage(NSView* moi, SEL ordre, NSArray<NSDraggingItem*>* objets, NSEvent* evenement, id<NSDraggingSource> source) {
  if (glisse) return nil; auto l = fichiersDe(objets); if (l.empty() || !std::all_of(l.begin(), l.end(), estSon) || (!mere && !cache) || !([source draggingSession:(NSDraggingSession* _Nonnull)nil sourceOperationMaskForDraggingContext:NSDraggingContextOutsideApplication] & NSDragOperationCopy)) return vraiGlisser(moi, ordre, objets, evenement, source);
  glisse = true; echap = false; envoyer('G', jsonFichiers(l)); voiler(true); const Souris debut = lireSouris(); __block Souris avant{ -1, -1 }; __block bool parti = false; __block int dehors = 0;
  [NSTimer scheduledTimerWithTimeInterval:.012 repeats:YES block:^(NSTimer* t) {
    auto dire = [](Souris s) { envoyer('g', &s, sizeof s); }; Souris s = lireSouris(); if (!parti && std::max(abs(s.x - debut.x), abs(s.y - debut.y)) >= 20) parti = true; // un clic un peu tremblant ne pose rien
    bool lache = false, ailleurs = false, fini = false; if (s.etat & 8) fini = true; else if (!(s.etat & 4)) { fini = true; lache = parti; if (lache) { s.etat |= 32; dire(s); } }
    else { dehors = s.etat & 16 ? dehors + 1 : 0; if (dehors > 20) fini = ailleurs = true; else if (parti && memcmp(&s, &avant, sizeof s)) { avant = s; dire(s); } } // resté sur un autre programme (le Finder, un autre logiciel) : le Mac reprend la main
    if (!fini) return; [t invalidate]; if (!lache) dire({ 0, 0, 0, 0, 64 }); glisse = false; voiler(false, lache);
    if (ailleurs) { NSPoint p = [moi.window convertPointFromScreen:NSEvent.mouseLocation]; vraiGlisser(moi, ordre, objets, [NSEvent mouseEventWithType:NSEventTypeLeftMouseDragged location:p modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime windowNumber:moi.window.windowNumber context:nil eventNumber:0 clickCount:1 pressure:1], source); return; }
    if ([source respondsToSelector:@selector(draggingSession:endedAtPoint:operation:)]) [source draggingSession:(NSDraggingSession* _Nonnull)nil endedAtPoint:NSEvent.mouseLocation operation:lache ? NSDragOperationCopy : NSDragOperationNone]; if (lache) rendreLaMain();
  }]; return nil;
}
static NSInteger sousLaSouris(id, SEL, NSPoint, NSInteger) { return fenetre ? fenetre.windowNumber : 0; } // essais : la fenêtre est hors de l'écran, le Mac ne la trouve pas sous la souris
static void detourner() {
  Method m = class_getInstanceMethod(NSView.class, @selector(beginDraggingSessionWithItems:event:source:)); vraiGlisser = (Glisser)method_setImplementation(m, (IMP)glisserVersPage);
  if (cache) method_setImplementation(class_getClassMethod(NSWindow.class, @selector(windowNumberAtPoint:belowWindowWithWindowNumber:)), (IMP)sousLaSouris);
}

/* ---------- charger l'effet ---------- */
static void ouvrirEffet(NSString* chemin) {
  NSRange dans = [chemin rangeOfString:@"/Contents/MacOS/" options:NSBackwardsSearch]; if (dans.length) chemin = [chemin substringToIndex:dans.location]; // le programme, ou le plugin entier
  CFBundleRef b = CFBundleCreate(nullptr, (__bridge CFURLRef)[NSURL fileURLWithPath:chemin isDirectory:YES]); CFErrorRef faute = nullptr; if (!b) echouer("ce n'est pas un VST3");
  if (!CFBundleLoadExecutableAndReturnError(b, &faute)) { NSError* e = CFBridgingRelease(faute); echouer(std::string("chargement ") + [NSString stringWithFormat:@"%@", e.userInfo[@"NSDebugDescription"] ?: e.localizedDescription].UTF8String); }
  if (!horsLigne && !portrait && !classement) detourner(); auto init = (bool (*)(CFBundleRef))CFBundleGetFunctionPointerForName(b, CFSTR("bundleEntry")); if (init && !init(b)) echouer("démarrage refusé");
  auto fabrique = (IPluginFactory * (*)()) CFBundleGetFunctionPointerForName(b, CFSTR("GetPluginFactory")); if (!fabrique) echouer("ce n'est pas un VST3"); preparer(fabrique());
}

/* ---------- la fenêtre ---------- */
static void fermerVue() { if (vue) { vue->setFrame(nullptr); vue->removed(); vue->release(); vue = nullptr; } if (fenetre) { NSWindow* f = fenetre; const bool devant = NSApp.active; fenetre = nil; contenu = nil; f.delegate = nil; [f orderOut:nil]; envoyer('F'); change = true; if (devant) rendreLaMain(); } }
@implementation NexusFenetre
- (NSRect)constrainFrameRect:(NSRect)r toScreen:(NSScreen*)e { return cache ? r : [super constrainFrameRect:r toScreen:e]; } // essais : elle reste hors de l'écran
- (BOOL)canBecomeKeyWindow { return YES; }
- (BOOL)performKeyEquivalent:(NSEvent*)e { // sans barre de menus, ⌘W et le copier-coller des champs de texte sont à faire ici
  if ([super performKeyEquivalent:e]) return YES; if ((e.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagControl | NSEventModifierFlagOption)) != NSEventModifierFlagCommand) return NO;
  NSString* c = e.charactersIgnoringModifiers.lowercaseString; if ([c isEqualToString:@"w"]) { [self performClose:nil]; return YES; }
  SEL s = [c isEqualToString:@"c"] ? @selector(copy:) : [c isEqualToString:@"x"] ? @selector(cut:) : [c isEqualToString:@"v"] ? @selector(paste:) : [c isEqualToString:@"a"] ? @selector(selectAll:) : nil; return s && [NSApp sendAction:s to:nil from:self];
}
@end
@implementation NexusVue
- (BOOL)isFlipped { return YES; }
@end
static NSSize tailleContenu() { return [fenetre contentRectForFrameRect:fenetre.frame].size; }
@implementation NexusDelegue
- (BOOL)windowShouldClose:(NSWindow*)w { fermerVue(); return NO; }
- (NSSize)windowWillResize:(NSWindow*)w toSize:(NSSize)t {
  if (!vue) return t; NSSize c = [w contentRectForFrameRect:NSMakeRect(0, 0, t.width, t.height)].size; ViewRect v{ 0, 0, (int32_t)lround(c.width), (int32_t)lround(c.height) }; if (vue->checkSizeConstraint(&v) != kResultOk) return t;
  return [w frameRectForContentRect:NSMakeRect(0, 0, v.right - v.left, v.bottom - v.top)].size;
}
- (void)windowDidResize:(NSNotification*)n { if (!vue || redimensionne || !fenetre) return; NSSize c = tailleContenu(); ViewRect v{ 0, 0, (int32_t)lround(c.width), (int32_t)lround(c.height) }; vue->onSize(&v); }
@end
/** Change la taille du contenu sans bouger le haut de la fenêtre. */
static void tailler(int l, int h) { NSRect c = [fenetre contentRectForFrameRect:fenetre.frame]; const double haut = NSMaxY(c); c.size = NSMakeSize(l, h); c.origin.y = haut - h; redimensionne = true; [fenetre setFrame:[fenetre frameRectForContentRect:c] display:YES]; redimensionne = false; }
struct Cadre : Objet<IPlugFrame> { tresult resizeView(IPlugView* v, ViewRect* r) override { if (!fenetre || !r) return kResultFalse; tailler(r->right - r->left, r->bottom - r->top); return v->onSize(r); } };
static void devant() { [NSApp activateIgnoringOtherApps:YES]; [fenetre makeKeyAndOrderFront:nil]; }
static void montrer() {
  if (fenetre) { voiler(false); if (!cache) devant(); return; }
  if (!controleur || !(vue = controleur->createView("editor"))) { envoyer('F', "sans fenetre"); return; } if (vue->isPlatformTypeSupported("NSView") != kResultOk) { vue->release(); vue = nullptr; envoyer('F', "sans fenetre"); return; }
  static Cadre* cadre = new Cadre; vue->setFrame(cadre); ViewRect r{}; vue->getSize(&r); if (r.right - r.left < 40) r = { 0, 0, 600, 400 }; NSRect c = NSMakeRect(0, 0, r.right - r.left, r.bottom - r.top);
  fenetre = [[NexusFenetre alloc] initWithContentRect:c styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | (vue->canResize() == kResultOk ? NSWindowStyleMaskResizable : 0) backing:NSBackingStoreBuffered defer:NO];
  fenetre.releasedWhenClosed = NO; fenetre.title = titre; fenetre.appearance = [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua]; fenetre.backgroundColor = NSColor.blackColor; fenetre.delegate = delegue; fenetre.acceptsMouseMovedEvents = YES; fenetre.animationBehavior = NSWindowAnimationBehaviorNone;
  fenetre.level = NSFloatingWindowLevel; fenetre.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary; contenu = [[NexusVue alloc] initWithFrame:c]; fenetre.contentView = contenu;
  // au milieu de l'écran où est la souris, sans en dépasser
  NSRect e = NSScreen.mainScreen.visibleFrame, f = fenetre.frame; for (NSScreen* x in NSScreen.screens) if (NSPointInRect(NSEvent.mouseLocation, x.frame)) e = x.visibleFrame; [fenetre setFrameOrigin:cache ? NSMakePoint(-20000, -20000) : NSMakePoint(std::max(NSMinX(e), NSMidX(e) - f.size.width / 2), std::min(NSMaxY(e) - f.size.height, NSMidY(e) - f.size.height / 2))];
  if (vue->attached((__bridge void*)contenu, "NSView") != kResultOk) { vue->setFrame(nullptr); vue->release(); vue = nullptr; fenetre = nil; contenu = nil; envoyer('F', "sans fenetre"); return; }
  if (vue && vue->getSize(&r) == kResultOk && r.right - r.left > 40 && !NSEqualSizes(tailleContenu(), NSMakeSize(r.right - r.left, r.bottom - r.top))) cadre->resizeView(vue, &r);
  if (cache) [fenetre orderFrontRegardless]; else devant(); envoyer('V', std::to_string(fenetre.windowNumber));
}

/* ---------- le clic droit sur un bouton de l'effet ---------- */
/** Beaucoup de plugins ne disent pas quel bouton est sous la souris. On passe par l'accessibilité du Mac : le pousser d'un cran et le ramener (ou basculer un interrupteur, puis le remettre) ne change rien, mais l'effet annonce alors son numéro. */
static void fouiller(id e, NSPoint p, int niveau, int& reste, double& aire, id __strong& mieux) {
  if (niveau > 40 || ![e respondsToSelector:@selector(accessibilityChildren)]) return;
  for (id x in [e accessibilityChildren]) {
    if (--reste < 0) return; if ([x respondsToSelector:@selector(accessibilityRole)] && [x respondsToSelector:@selector(accessibilityFrame)]) { NSString* genre = [x accessibilityRole]; NSRect r = [x accessibilityFrame]; const double a = r.size.width * r.size.height; if (([genre isEqualToString:NSAccessibilitySliderRole] || [genre isEqualToString:NSAccessibilityCheckBoxRole]) && NSPointInRect(p, r) && a < aire) { aire = a; mieux = x; } }
    fouiller(x, p, niveau + 1, reste, aire, mieux);
  }
}
static bool toucher(NSPoint p) {
  id mieux = nil; double aire = 1e18; int reste = 6000; for (NSView* v in contenu.subviews) fouiller(v, p, 0, reste, aire, mieux); if (!mieux) return false;
  auto faire = [&](SEL s) { return [mieux respondsToSelector:s] && (![mieux respondsToSelector:@selector(isAccessibilitySelectorAllowed:)] || [mieux isAccessibilitySelectorAllowed:s]); }; sonde = true;
  if ([[mieux accessibilityRole] isEqualToString:NSAccessibilitySliderRole]) { if (faire(@selector(accessibilityPerformIncrement)) && faire(@selector(accessibilityPerformDecrement))) { [mieux accessibilityPerformIncrement]; [mieux accessibilityPerformDecrement]; } }
  else if (faire(@selector(accessibilityPerformPress))) { [mieux accessibilityPerformPress]; [mieux accessibilityPerformPress]; } sonde = false; return true;
}
static void menuDe(ParamID id, Endroit p) { auto m = new MenuBouton; m->aBouton = true; m->id = id; m->ouvrir(p); m->release(); }
/** Vrai si le clic droit est pour nous ; sinon le plugin le reçoit comme d'habitude. */
static bool clicDroit(NSEvent* e) {
  if (!vue || !contenu || !controleur || e.window != fenetre || (e.modifierFlags & (NSEventModifierFlagShift | NSEventModifierFlagCommand))) return false; // avec Maj ou ⌘, le menu du plugin lui-même
  NSPoint q = [contenu convertPoint:e.locationInWindow fromView:nil]; Endroit p; if (!NSPointInRect(q, contenu.bounds) || !surEcran((int)q.x, (int)q.y, p)) return false; IParameterFinder* f = nullptr; ParamID id = 0; bool sur = false;
  if (vue->queryInterface(IParameterFinder::iid.o, (void**)&f) == kResultOk && f) { sur = f->findParameter((int32_t)q.x, (int32_t)q.y, id) == kResultOk && automatisable(infoDe(id)); f->release(); }
  if (!sur) { retenirBoutons(); visible = toucher([fenetre convertPointToScreen:e.locationInWindow]); sur = boutonAnnonce(id, .02); }
  if (sur) { dispatch_async(dispatch_get_main_queue(), ^{ if (vue) menuDe(id, p); }); return true; } if (!visible || !refus.length || cache) return false;
  dispatch_async(dispatch_get_main_queue(), ^{ NSMenu* m = [NSMenu new]; [m addItemWithTitle:refus action:nil keyEquivalent:@""].enabled = NO; derouler(m, p); }); return true; // un bouton que le plugin garde pour lui
}
static NSEvent* surveiller(NSEvent* e) {
  static bool avale = false; const auto t = e.type; if (t == NSEventTypeKeyDown) { if (glisse && e.keyCode == 53) { echap = true; return nil; } return e; } if (glisse) return nil;
  if (t == NSEventTypeRightMouseDown || (t == NSEventTypeLeftMouseDown && (e.modifierFlags & NSEventModifierFlagControl))) { avale = clicDroit(e); return avale ? nil : e; } // Ctrl + clic est aussi un clic droit
  if (t == NSEventTypeLeftMouseDown) avale = false; if (!avale) return e; if (t != NSEventTypeLeftMouseDragged) avale = false; return nil;
}

/** La fenêtre reste au-dessus de Nexus Music, et s'efface quand on passe à un autre programme, comme les palettes du Mac. */
static void suivreFenetre() {
  if (!fenetre || cache || voile || !mere) return; static int tour = 0; if (++tour % 4) return; NSRunningApplication* a = NSWorkspace.sharedWorkspace.frontmostApplication; if (!a) return; static NSURL* moi = NSRunningApplication.currentApplication.executableURL;
  const bool chezNous = a.processIdentifier == parent || a.processIdentifier == getpid() || (moi && [a.executableURL isEqual:moi]), la = chezNous && [decrire(mere)[(id)kCGWindowIsOnscreen] boolValue]; // la fenêtre d'un autre effet compte aussi
  if (la != (bool)fenetre.visible) { if (la) [fenetre orderFrontRegardless]; else if (a.processIdentifier != getpid()) [fenetre orderOut:nil]; }
}
/** L'image de l'effet : on attend qu'elle ne change plus, ou quatre secondes, puis on l'envoie et le programme s'arrête. */
static void photographier() {
  static Octets avant; static int tour = 0; if (!contenu) quitter(2); NSRect r = contenu.bounds; const size_t l = (size_t)r.size.width, h = (size_t)r.size.height; if (l < 40 || h < 40 || l > 6000 || h > 6000) quitter(2);
  NSBitmapImageRep* image = [contenu bitmapImageRepForCachingDisplayInRect:r]; [contenu cacheDisplayInRect:r toBitmapImageRep:image]; Octets m(8 + l * h * 4); uint32_t t[2]{ (uint32_t)l, (uint32_t)h }; memcpy(m.data(), t, 8);
  CGColorSpaceRef rvb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB); CGContextRef c = CGBitmapContextCreate(m.data() + 8, l, h, 8, l * 4, rvb, (CGBitmapInfo)kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Little); CGColorSpaceRelease(rvb); if (!c || !image.CGImage) quitter(2); CGContextDrawImage(c, CGRectMake(0, 0, l, h), image.CGImage); CGContextRelease(c);
  bool unie = true; for (size_t i = 12; i + 3 < m.size() && unie; i += 4) unie = m[i] == m[8] && m[i + 1] == m[9] && m[i + 2] == m[10]; const bool stable = m == avant; avant = m; if (++tour < 12 && (unie || !stable)) return; // pas encore dessiné, ou encore en mouvement
  if (!unie) envoyer('I', m.data(), (uint32_t)m.size()); quitter(unie ? 3 : 0);
}

/* ---------- les ordres, sur le fil de la fenêtre ---------- */
/** Essais : un clic droit [x, y], ou un geste de la souris [x, y, message de Windows, boutons], dans la fenêtre cachée. */
static void inventerClic(const Octets& o) {
  if (!contenu || (o.size() != 8 && o.size() != 16)) return; int32_t k[4]{ 0, 0, 0x204, 2 }; memcpy(k, o.data(), o.size()); NSPoint p = [contenu convertPoint:NSMakePoint(k[0], k[1]) toView:nil];
  auto geste = [&](NSEventType t) { [NSApp postEvent:[NSEvent mouseEventWithType:t location:p modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime windowNumber:fenetre.windowNumber context:nil eventNumber:0 clickCount:t == NSEventTypeMouseMoved ? 0 : 1 pressure:1] atStart:NO]; };
  if (k[2] == 0x204) { geste(NSEventTypeRightMouseDown); geste(NSEventTypeRightMouseUp); } else geste(k[2] == 0x201 ? NSEventTypeLeftMouseDown : k[2] == 0x202 ? NSEventTypeLeftMouseUp : k[3] & 1 ? NSEventTypeLeftMouseDragged : NSEventTypeMouseMoved);
}
static void poster(int quoi, Octets* o) {
  dispatch_async(dispatch_get_main_queue(), ^{ @autoreleasepool {
    switch (quoi) { case MSG_MONTRER: montrer(); break; case MSG_CACHER: fermerVue(); break; case MSG_LIRE: lireReglages(); break; case MSG_REMETTRE: if (o) remettreReglages(*o); break; case MSG_LISTE: listerBoutons(); break; case MSG_RELANCER: relancer(); break; case MSG_ESSAI: if (o) inventerClic(*o); break; } delete o; } });
}
/** Le même rang que les logiciels de son du Mac : servi à l'heure, même quand l'ordinateur est chargé. */
static void passerDevant() {
  mach_timebase_info_data_t b; mach_timebase_info(&b); const double parMs = 1e6 * b.denom / b.numer, bloc = blocMax * 1000. / debit; thread_time_constraint_policy_data_t p{ (uint32_t)(bloc * parMs), (uint32_t)(std::min(bloc * .5, 45.) * parMs), (uint32_t)(bloc * .9 * parMs), 1 };
  pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0); thread_policy_set(pthread_mach_thread_np(pthread_self()), THREAD_TIME_CONSTRAINT_POLICY, (thread_policy_t)&p, THREAD_TIME_CONSTRAINT_POLICY_COUNT);
}
static void* filSon(void*) {
  pthread_setname_np("son"); if (!horsLigne) passerDevant(); // les nombres minuscules, très lents à calculer, comptent pour zéro
#if defined(__x86_64__)
  _mm_setcsr(_mm_getcsr() | 0x8040);
#else
  uint64_t f; asm volatile("mrs %0, fpcr" : "=r"(f)); asm volatile("msr fpcr, %0" : : "r"(f | 1ull << 24));
#endif
  boucleSon();
  // Nexus Music est fermé, ou n'a plus besoin de l'effet. Certains effets ne savent pas s'arrêter seuls : on n'attend pas plus d'une seconde et demie.
  dispatch_async(dispatch_get_main_queue(), ^{ fermerVue(); { std::lock_guard g(verrouSon); activer(false); } quitter(0); }); dormir(1500); quitter(0);
}

int main(int nb, char** a) {
  if (nb < 6) return 1; @autoreleasepool {
    // L'effet peut écrire sur la sortie standard : on garde la nôtre de côté.
    entree = fcntl(0, F_DUPFD_CLOEXEC, 10); sortie = fcntl(1, F_DUPFD_CLOEXEC, 10); int nul = open("/dev/null", O_RDWR); dup2(nul, 0); dup2(nul, 1); close(nul); signal(SIGPIPE, SIG_IGN);
    for (int s : { SIGSEGV, SIGBUS, SIGILL, SIGFPE, SIGABRT, SIGTRAP, SIGSYS }) signal(s, [](int n) { _exit(128 + n); }); // s'il plante, Nexus Music le dit lui-même : pas de fenêtre du Mac en plus
    auto texte = [&](int i) { return nb > i ? @(a[i]) ?: @"" : @""; }; debit = atof(a[2]); blocMax = atoi(a[3]); parent = atoi(a[4]); titre = texte(5); mere = (CGWindowID)texte(6).longLongValue; horsLigne = [texte(7) isEqualToString:@"export"]; portrait = [texte(7) isEqualToString:@"image"]; classement = [texte(7) isEqualToString:@"genre"];
    if (nb > 8) { NSArray<NSString*>* m = [texte(8) componentsSeparatedByString:@"|"]; etiquette = m[0]; if (m.count > 1) refus = m[1]; } cache = getenv("NEXUS_MUSIC_ESSAI") || portrait || classement; if (debit < 8000 || debit > 768000 || blocMax < 16 || blocMax > 8192) return 1;
    [NSApplication sharedApplication]; [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory]; delegue = [NexusDelegue new]; // ni icône dans le Dock, ni barre de menus
    static id eveil = [NSProcessInfo.processInfo beginActivityWithOptions:NSActivityUserInitiatedAllowingIdleSystemSleep | NSActivityLatencyCritical reason:@"Musique"]; (void)eveil; // sinon, le Mac ralentit un programme sans fenêtre
    if (!portrait) [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskRightMouseDown | NSEventMaskRightMouseUp | NSEventMaskLeftMouseDown | NSEventMaskLeftMouseUp | NSEventMaskLeftMouseDragged | NSEventMaskKeyDown handler:^NSEvent*(NSEvent* e) { return surveiller(e); }];
    ouvrirEffet(@(a[1])); NSTimer* t; if (portrait) { montrer(); if (!fenetre) quitter(2); t = [NSTimer timerWithTimeInterval:.35 repeats:YES block:^(NSTimer*) { photographier(); }]; } else t = [NSTimer timerWithTimeInterval:.04 repeats:YES block:^(NSTimer*) { suivreFenetre(); instant(); }];
    [NSRunLoop.mainRunLoop addTimer:t forMode:NSRunLoopCommonModes];
    if (!portrait) { pthread_t f; pthread_attr_t o; pthread_attr_init(&o); pthread_attr_setstacksize(&o, 8 << 20); pthread_attr_setdetachstate(&o, PTHREAD_CREATE_DETACHED); if (pthread_create(&f, &o, filSon, nullptr)) return 1; } // la même pile que le fil principal : certains effets y rangent beaucoup
  }
  [NSApp run]; return 0;
}
