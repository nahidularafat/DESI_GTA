// OPERATION SHONIBAR — Android shell for the offline web game (Araf's Tech).
// The whole game lives in assets/game/ and is served from a tiny local HTTP server,
// so it runs without internet. Dialogue is spoken with the phone's own Bangla TTS.
import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

const int kPort = 8642;
final InAppLocalhostServer localServer =
    InAppLocalhostServer(documentRoot: 'assets/game', port: kPort);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations(
      [DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  if (!localServer.isRunning()) await localServer.start();
  if (kDebugMode && defaultTargetPlatform == TargetPlatform.android) {
    await InAppWebViewController.setWebContentsDebuggingEnabled(true);
  }
  runApp(const DesiGangsterApp());
}

class DesiGangsterApp extends StatelessWidget {
  const DesiGangsterApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Operation Shonibar',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark(useMaterial3: true)
          .copyWith(scaffoldBackgroundColor: const Color(0xFF0B0416)),
      home: const GameScreen(),
    );
  }
}

class GameScreen extends StatefulWidget {
  const GameScreen({super.key});

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> with WidgetsBindingObserver {
  InAppWebViewController? _web;
  final FlutterTts _tts = FlutterTts();
  bool _ttsReady = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WakelockPlus.enable();
    _initTts();
  }

  Future<void> _initTts() async {
    try {
      // Bangla voice: Bangladesh first, then India, then any "bn" voice the phone has
      for (final lang in ['bn-BD', 'bn-IN', 'bn']) {
        final ok = await _tts.isLanguageAvailable(lang);
        if (ok == true) {
          await _tts.setLanguage(lang);
          _ttsReady = true;
          break;
        }
      }
      await _tts.awaitSpeakCompletion(false);
      _tts.setCompletionHandler(_ttsFinished);
      _tts.setCancelHandler(_ttsFinished);
      _tts.setErrorHandler((_) => _ttsFinished());
    } catch (_) {
      _ttsReady = false;
    }
  }

  void _ttsFinished() {
    _web?.evaluateJavascript(source: 'window.__ttsDone && window.__ttsDone()');
  }

  Future<void> _speak(Map args) async {
    if (!_ttsReady) {
      _ttsFinished();
      return;
    }
    final text = (args['text'] ?? '').toString();
    final rate = (args['rate'] as num?)?.toDouble() ?? 1.0;
    final pitch = (args['pitch'] as num?)?.toDouble() ?? 1.0;
    final female = args['female'] == true;
    await _tts.stop();
    // Android speech rate: 0.5 = normal speed
    await _tts.setSpeechRate((0.5 * rate).clamp(0.2, 1.0));
    await _tts.setPitch((female ? pitch * 1.15 : pitch).clamp(0.5, 2.0));
    await _tts.speak(text);
  }

  Future<bool> _openOutside(Uri? uri) async {
    if (uri == null) return false;
    if (uri.host == 'localhost' || uri.host == '127.0.0.1') return false;
    if (uri.scheme == 'about' || uri.scheme == 'data' || uri.scheme == 'blob') return false;
    try {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {}
    return true;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive) {
      _tts.stop();
      // freeze the game and silence the music while the app is in the background
      _web?.evaluateJavascript(
          source: "try { SoundFX.ctx && SoundFX.ctx.suspend(); customAudioEl && customAudioEl.pause(); } catch (e) {}");
      _web?.pause();
      _web?.pauseTimers();
    } else if (state == AppLifecycleState.resumed) {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
      _web?.resume();
      _web?.resumeTimers();
      _web?.evaluateJavascript(
          source: "try { SoundFX.ctx && !SoundFX.muted && SoundFX.ctx.resume(); if (inDisco && customAudioEl) customAudioEl.play(); } catch (e) {}");
    }
  }

  Future<bool> _confirmExit() async {
    final leave = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        backgroundColor: const Color(0xFF1E0B36),
        title: const Text('গেম থেকে বের হবেন?'),
        content: const Text('আপনার এই রাউন্ডের অগ্রগতি সেভ হবে না।'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('না, খেলবো')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('বের হবো')),
        ],
      ),
    );
    return leave == true;
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    WakelockPlus.disable();
    _tts.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (await _confirmExit()) SystemNavigator.pop();
      },
      child: Scaffold(
        body: InAppWebView(
          initialUrlRequest:
              URLRequest(url: WebUri('http://localhost:$kPort/index.html')),
          initialSettings: InAppWebViewSettings(
            javaScriptEnabled: true,
            mediaPlaybackRequiresUserGesture: false,
            allowsInlineMediaPlayback: true,
            useShouldOverrideUrlLoading: true,
            supportMultipleWindows: true,
            javaScriptCanOpenWindowsAutomatically: true,
            supportZoom: false,
            builtInZoomControls: false,
            displayZoomControls: false,
            transparentBackground: false,
            useHybridComposition: true,
            hardwareAcceleration: true,
            cacheEnabled: true,
            disableContextMenu: true,
            disableLongPressContextMenuOnLinks: true,
            overScrollMode: OverScrollMode.NEVER,
          ),
          onWebViewCreated: (c) {
            _web = c;
            c.addJavaScriptHandler(
                handlerName: 'tts',
                callback: (args) {
                  if (args.isNotEmpty && args.first is Map) _speak(args.first as Map);
                  return null;
                });
            c.addJavaScriptHandler(
                handlerName: 'ttsStop',
                callback: (_) {
                  _tts.stop();
                  return null;
                });
          },
          shouldOverrideUrlLoading: (c, action) async {
            final opened = await _openOutside(action.request.url);
            return opened ? NavigationActionPolicy.CANCEL : NavigationActionPolicy.ALLOW;
          },
          onCreateWindow: (c, action) async {
            // target="_blank" links (WhatsApp, YouTube, Facebook) open in their own apps
            await _openOutside(action.request.url);
            return false;
          },
        ),
      ),
    );
  }
}
