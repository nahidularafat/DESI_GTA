from django.contrib import admin
from django.utils.html import format_html

from .models import Ad, DiscoSong, SiteConfig, VoiceTrack


@admin.register(Ad)
class AdAdmin(admin.ModelAdmin):
    list_display = ("preview", "title", "billboards", "fit", "enabled", "order", "created")
    list_editable = ("billboards", "enabled", "order", "fit")
    list_display_links = ("preview", "title")
    search_fields = ("title",)

    @admin.display(description="প্রিভিউ")
    def preview(self, obj):
        if not obj.image:
            return "-"
        return format_html('<img src="{}" style="width:200px;height:50px;object-fit:cover;border-radius:6px">', obj.image.url)


@admin.register(VoiceTrack)
class VoiceTrackAdmin(admin.ModelAdmin):
    list_display = ("speaker", "text", "effect", "enabled", "player", "updated")
    list_editable = ("effect", "enabled")
    list_filter = ("effect", "enabled", "speaker")
    search_fields = ("text", "speaker")

    @admin.display(description="শুনুন")
    def player(self, obj):
        if not obj.audio:
            return "-"
        return format_html('<audio controls preload="none" src="{}" style="height:30px"></audio>', obj.audio.url)


@admin.register(DiscoSong)
class DiscoSongAdmin(admin.ModelAdmin):
    list_display = ("name", "active", "player", "created")
    list_editable = ("active",)

    @admin.display(description="শুনুন")
    def player(self, obj):
        if not obj.audio:
            return "-"
        return format_html('<audio controls preload="none" src="{}" style="height:30px"></audio>', obj.audio.url)


@admin.register(SiteConfig)
class SiteConfigAdmin(admin.ModelAdmin):
    list_display = ("__str__", "contact")

    def has_add_permission(self, request):
        return not SiteConfig.objects.exists()
