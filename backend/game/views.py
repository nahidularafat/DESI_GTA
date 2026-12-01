import re
import unicodedata
from functools import wraps

from django.conf import settings
from django.core.exceptions import ValidationError
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_http_methods, require_POST
from django.views.static import serve

from .models import EFFECT_KEYS, Ad, DiscoSong, SiteConfig, VoiceTrack

BUILTIN_AD_KEYS = {"araf-neon", "araf-repair", "araf-contact", "araf-funny", "araf-beforeafter", "araf-adhere"}


def is_admin(request):
    return bool(request.user.is_authenticated and request.user.is_staff)


def staff_required(view):
    """Only logged-in admin (staff) users may change ads, songs and voices."""
    @wraps(view)
    def wrapper(request, *args, **kwargs):
        if not is_admin(request):
            return JsonResponse({"error": "অ্যাডমিন লগইন দরকার"}, status=403)
        return view(request, *args, **kwargs)
    return wrapper


def remove_file(field_file, name=None):
    """Delete an uploaded file; a locked file (Windows) must not break the request."""
    name = name or field_file.name
    if not name:
        return
    try:
        field_file.storage.delete(name)
    except OSError:
        pass


def norm_text(text):
    """Match the game's text keys: NFC + single spaces (ড় can be typed two ways)."""
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", text or "")).strip()


def ad_json(ad):
    return {"id": ad.id, "title": ad.title, "image": ad.image.url, "fit": ad.fit, "enabled": ad.enabled,
            "billboards": ad.billboard_numbers()}


def voice_json(v):
    return {"id": v.id, "text": v.text, "speaker": v.speaker, "audio": v.audio.url if v.audio else None, "effect": v.effect}


def config_json(cfg):
    return {
        "contact": cfg.contact,
        "ad_interval": cfg.ad_interval,
        "builtin_ads_off": [k for k in cfg.builtin_ads_off.split(",") if k],
    }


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
    admin = is_admin(request)
    cfg = SiteConfig.get()
    ads = Ad.objects.all() if admin else Ad.objects.filter(enabled=True)  # admin also sees switched-off ads
    song = DiscoSong.objects.filter(active=True).first()
    return JsonResponse({
        "can_edit": admin,
        "user": request.user.get_username() if admin else "",
        "admin_url": f"/{settings.ADMIN_PATH}/" if admin else "",  # never revealed to players
        "contact": cfg.contact,
        "config": config_json(cfg),
        "ads": [ad_json(a) for a in ads],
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
        billboards=request.POST.get("billboards", ""),
    )
    try:
        ad.full_clean()
    except ValidationError as e:
        return JsonResponse({"error": e.message_dict}, status=400)
    ad.save()
    return JsonResponse(ad_json(ad), status=201)


@require_http_methods(["POST", "DELETE"])
@staff_required
def ad_detail(request, pk):
    """POST: change enabled / fit / title.  DELETE: remove the ad and its image."""
    ad = Ad.objects.filter(pk=pk).first()
    if not ad:
        return JsonResponse({"error": "not found"}, status=404)
    if request.method == "DELETE":
        remove_file(ad.image)
        ad.delete()
        return HttpResponse(status=204)
    if "enabled" in request.POST:
        ad.enabled = request.POST["enabled"] in ("1", "true", "on")
    if request.POST.get("fit") in ("contain", "cover"):
        ad.fit = request.POST["fit"]
    if request.POST.get("title"):
        ad.title = request.POST["title"][:120]
    if "billboards" in request.POST:
        ad.billboards = request.POST["billboards"][:200]
    try:
        ad.full_clean()
    except ValidationError as e:
        return JsonResponse({"error": e.message_dict}, status=400)
    ad.save()
    return JsonResponse(ad_json(ad))


@require_POST
@staff_required
def config_update(request):
    cfg = SiteConfig.get()
    if "contact" in request.POST:
        cfg.contact = request.POST["contact"].strip()[:80]
    if "ad_interval" in request.POST:
        try:
            cfg.ad_interval = max(3, min(120, int(request.POST["ad_interval"])))
        except ValueError:
            return JsonResponse({"error": "ad_interval must be a number"}, status=400)
    if "builtin_ads_off" in request.POST:
        keys = [k for k in request.POST["builtin_ads_off"].split(",") if k in BUILTIN_AD_KEYS]
        cfg.builtin_ads_off = ",".join(sorted(set(keys)))
    cfg.save()
    return JsonResponse(config_json(cfg))


@require_POST
@staff_required
def voice_upsert(request):
    """Create or update one dialogue line (matched by exact text).
    Audio is optional: without it the line keeps the computer voice but uses the chosen effect."""
    text = norm_text(request.POST.get("text"))
    if not text:
        return JsonResponse({"error": "text required"}, status=400)
    audio = request.FILES.get("audio")
    track = VoiceTrack.objects.filter(text=text).first() or VoiceTrack(text=text)
    old_name = track.audio.name if track.pk and track.audio else None
    if request.POST.get("speaker"):
        track.speaker = request.POST["speaker"][:120]
    if "effect" in request.POST:
        effect = request.POST["effect"]
        track.effect = effect if effect in EFFECT_KEYS else "none"
    track.enabled = True
    if audio:
        track.audio = audio
    try:
        track.full_clean()
    except ValidationError as e:
        return JsonResponse({"error": e.message_dict}, status=400)
    track.save()
    if audio and old_name and old_name != track.audio.name:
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
def song_upload(request):
    """New disco song for everyone: becomes the only active song."""
    audio = request.FILES.get("audio")
    if not audio:
        return JsonResponse({"error": "audio missing"}, status=400)
    song = DiscoSong(name=(request.POST.get("name") or audio.name)[:160], audio=audio, active=True)
    try:
        song.full_clean()
    except ValidationError as e:
        return JsonResponse({"error": e.message_dict}, status=400)
    song.save()
    DiscoSong.objects.exclude(pk=song.pk).update(active=False)
    return JsonResponse({"id": song.id, "name": song.name, "url": song.audio.url}, status=201)
