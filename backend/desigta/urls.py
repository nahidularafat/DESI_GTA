from django.contrib import admin
from django.urls import path, re_path
from django.views.static import serve
from django.conf import settings

from game import views

admin.site.site_header = "DESI GTA 6 — Araf's Tech কন্ট্রোল প্যানেল"
admin.site.site_title = "DESI GTA 6 Admin"
admin.site.index_title = "বিলবোর্ড অ্যাড, ভয়েস ও ডিস্কো গান"

urlpatterns = [
    path("", views.game_index, name="game"),
    path(f"{settings.ADMIN_PATH}/", admin.site.urls),
    path("api/content/", views.content, name="content"),
    path("api/boards/", views.ad_create, name="ad-create"),
    path("api/boards/<int:pk>/", views.ad_detail, name="ad-detail"),
    path("api/config/", views.config_update, name="config-update"),
    path("api/song/", views.song_upload, name="song-upload"),
    path("api/voices/", views.voice_upsert, name="voice-upsert"),
    path("api/voices/<int:pk>/", views.voice_delete, name="voice-delete"),
    # Game files (poster, song, optional content.js) and uploaded media.
    re_path(r"^assets/(?P<path>.*)$", serve, {"document_root": settings.GAME_ROOT / "assets"}),
    re_path(r"^media/(?P<path>.*)$", views.media),
]
