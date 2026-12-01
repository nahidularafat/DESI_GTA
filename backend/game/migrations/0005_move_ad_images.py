"""Move existing ad images out of media/ads/ (blocked by ad blockers) into media/bb/ with neutral names."""
import os
import uuid

from django.db import migrations


def move_images(apps, schema_editor):
    Ad = apps.get_model("game", "Ad")
    for ad in Ad.objects.all():
        old = ad.image.name
        if not old or old.startswith("bb/"):
            continue
        storage = ad.image.storage
        if not storage.exists(old):
            continue
        ext = os.path.splitext(old)[1].lower() or ".jpg"
        with storage.open(old, "rb") as fh:
            new = storage.save(f"bb/{uuid.uuid4().hex[:16]}{ext}", fh)
        ad.image.name = new
        ad.save(update_fields=["image"])
        try:
            storage.delete(old)
        except OSError:
            pass  # file locked on Windows: the old copy just stays behind


class Migration(migrations.Migration):
    dependencies = [("game", "0004_billboard_image_path")]
    operations = [migrations.RunPython(move_images, migrations.RunPython.noop)]
