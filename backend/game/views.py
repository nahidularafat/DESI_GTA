import re
import unicodedata
from functools import wraps

from django.conf import settings
from django.core.exceptions import ValidationError
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.static import serve
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from .models import EFFECT_KEYS, Ad, DiscoSong, SiteConfig, VoiceTrack


def staff_required(view):
    """Only logged-in admin (staff) users may publish content for all players."""
    @wraps(view)
    def wrapper(request, *args, **kwargs):
        if not (request.user.is_authenticated and request.user.is_staff):
            return JsonResponse({"error": "অ্যাডমিন লগইন দরকার (/admin)"}, status=403)
        return view(request, *args, **kwargs)
    return wrapper


def remove_file(field_file, name=None):
    """Delete an uploaded file; a locked file (Windows) must not break the request."""
    try:
        field_file.storage.delete(name or field_file.name)
    except OSError:
        pass


def norm_text(text):
    """Match the game's text keys: NFC + single spaces (ড় can be typed two ways)."""
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", text or "")).strip()


def ad_json(ad):
    return {"id": ad.id, "title": ad.title, "image": ad.image.url, "fit": ad.fit}


def voice_json(v):
    return {"id": v.id, "text": v.text, "speaker": v.speaker, "audio": v.audio.url, "effect": v.effect}


@ensure_csrf_cookie
def game_index(request):
    index = settings.GAME_ROOT / "index.html"
    if not index.exists():
        raise Http404("index.html not found")
    return FileResponse(open(index, "rb"), content_type="text/html; charset=utf-8")


def media(request, path):
    """Uploaded ads / voices / songs. Behind a real web server, let nginx serve /media/ instead."""
    return serve(request, path, document_root=settings.MEDIA_ROOT)


@require_GET
@ensure_csrf_cookie
def content(request):
    song = DiscoSong.objects.filter(active=True).first()
    return JsonResponse({
        "can_edit": bool(request.user.is_authenticated and request.user.is_staff),
        "contact": SiteConfig.get().contact,
        "ads": [ad_json(a) for a in Ad.objects.filter(enabled=True)],
        "voices": [voice_json(v) for v in VoiceTrack.objects.filter(enabled=True)],
        "song": {"name": song.name, "url": song.audio.url} if song else None,
    }, json_dumps_params={"ensure_ascii": False})


@require_POST
@staff_required
def ad_create(request):
    image = request.FILES.get("image")
    if not image:
        return JsonResponse({"error": "image missing"}, status=400)
    fit = request.POST.get("fit", "contain")
    ad = Ad(
        title=(request.POST.get("title") or image.name)[:120],
        image=image,
        fit=fit if fit in ("contain", "cover") else "contain",
    )
    try:
        ad.full_clean()
    except ValidationError as e:
        return JsonResponse({"error": e.message_dict}, status=400)
    ad.save()
    return JsonResponse(ad_json(ad), status=201)


@require_http_methods(["DELETE"])
@staff_required
def ad_delete(request, pk):
    ad = Ad.objects.filter(pk=pk).first()
    if not ad:
        return JsonResponse({"error": "not found"}, status=404)
    remove_file(ad.image)
    ad.delete()
    return HttpResponse(status=204)


@require_POST
@staff_required
def voice_upsert(request):
    """Create or replace the voice clip for one dialogue line (matched by exact text)."""
    text = norm_text(request.POST.get("text"))
    audio = request.FILES.get("audio")
    if not text or not audio:
        return JsonResponse({"error": "text and audio required"}, status=400)
    effect = request.POST.get("effect", "none")
    track = VoiceTrack.objects.filter(text=text).first() or VoiceTrack(text=text)
    old_name = track.audio.name if track.pk and track.audio else None
    track.speaker = (request.POST.get("speaker") or track.speaker or "")[:120]
    track.effect = effect if effect in EFFECT_KEYS else "none"
    track.enabled = True
    track.audio = audio
    try:
        track.full_clean()
    except ValidationError as e:
        return JsonResponse({"error": e.message_dict}, status=400)
    track.save()
    if old_name and old_name != track.audio.name:
        remove_file(track.audio, old_name)
    return JsonResponse(voice_json(track), status=201)


@require_http_methods(["DELETE"])
@staff_required
def voice_delete(request, pk):
    track = VoiceTrack.objects.filter(pk=pk).first()
    if not track:
        return JsonResponse({"error": "not found"}, status=404)
    remove_file(track.audio)
    track.delete()
    return HttpResponse(status=204)


@require_POST
@staff_required
def voice_effect(request, pk):
    track = VoiceTrack.objects.filter(pk=pk).first()
    if not track:
        return JsonResponse({"error": "not found"}, status=404)
    effect = request.POST.get("effect", "none")
    track.effect = effect if effect in EFFECT_KEYS else "none"
    track.save(update_fields=["effect", "updated"])
    return JsonResponse(voice_json(track))
