from django.core.validators import FileExtensionValidator
from django.db import models

IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "gif"]
AUDIO_EXT = ["mp3", "wav", "ogg", "m4a", "webm", "aac", "opus", "mp4"]

# Keys must match VOICE_EFFECTS in index.html
VOICE_EFFECTS = [
    ("none", "🎤 আসল গলা"),
    ("deep", "😈 ভিলেন (ভারী গলা)"),
    ("chipmunk", "🐿️ কার্টুন (চিকন গলা)"),
    ("robot", "🤖 রোবট"),
    ("megaphone", "📢 পুলিশ মাইক / হ্যান্ডমাইক"),
    ("phone", "📞 মোবাইল কল / ওয়াকিটকি"),
    ("echo", "🎬 সিনেমা ইকো"),
    ("hall", "🪩 ডিস্কো হল রিভার্ব"),
]
EFFECT_KEYS = {k for k, _ in VOICE_EFFECTS}


class Ad(models.Model):
    FIT_CHOICES = [("contain", "পুরো ছবি (ব্লার ব্যাকগ্রাউন্ড)"), ("cover", "ফিল (কেটে বসানো)")]

    title = models.CharField("অ্যাডের নাম", max_length=120)
    image = models.FileField("ছবি (সেরা: 1600×400)", upload_to="ads/", validators=[FileExtensionValidator(IMAGE_EXT)])
    fit = models.CharField("ছবি বসানোর ধরন", max_length=10, choices=FIT_CHOICES, default="contain")
    enabled = models.BooleanField("চালু", default=True)
    order = models.PositiveIntegerField("ক্রম", default=0)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "-created"]
        verbose_name = "বিলবোর্ড অ্যাড"
        verbose_name_plural = "বিলবোর্ড অ্যাড"

    def __str__(self):
        return self.title


class VoiceTrack(models.Model):
    text = models.CharField("ডায়ালগ (গেমের লেখার সাথে হুবহু মিলতে হবে)", max_length=500, unique=True)
    speaker = models.CharField("চরিত্র", max_length=120, blank=True)
    audio = models.FileField("অডিও (ফাঁকা থাকলে কম্পিউটার ভয়েস + ইফেক্ট)", upload_to="voices/", blank=True, validators=[FileExtensionValidator(AUDIO_EXT)])
    effect = models.CharField("ভয়েস ইফেক্ট", max_length=20, choices=VOICE_EFFECTS, default="none")
    enabled = models.BooleanField("চালু", default=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["speaker", "text"]
        verbose_name = "ভয়েস ট্র্যাক"
        verbose_name_plural = "ভয়েস ট্র্যাক"

    def __str__(self):
        return f"{self.speaker}: {self.text[:60]}"

    def save(self, *args, **kwargs):
        # Admin-typed lines must match the game's keys (see norm_text in views.py)
        from .views import norm_text
        self.text = norm_text(self.text)
        super().save(*args, **kwargs)


class DiscoSong(models.Model):
    name = models.CharField("গানের নাম", max_length=160, default="আজ শনিবার — Ajj Shonibar")
    audio = models.FileField("গান", upload_to="songs/", validators=[FileExtensionValidator(AUDIO_EXT)])
    active = models.BooleanField("ডিস্কোতে বাজবে", default=True)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created"]
        verbose_name = "ডিস্কো গান"
        verbose_name_plural = "ডিস্কো গান"

    def __str__(self):
        return self.name


class SiteConfig(models.Model):
    contact = models.CharField("Araf's Tech যোগাযোগ (বিলবোর্ডে দেখাবে)", max_length=80, blank=True)
    ad_interval = models.PositiveSmallIntegerField("অ্যাড বদলানোর সময় (সেকেন্ড)", default=8)
    builtin_ads_off = models.CharField("বন্ধ করা Araf's Tech অ্যাড (কমা দিয়ে key)", max_length=300, blank=True)

    class Meta:
        verbose_name = "সাইট সেটিং"
        verbose_name_plural = "সাইট সেটিং"

    def __str__(self):
        return "সাইট সেটিং"

    @classmethod
    def get(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj
