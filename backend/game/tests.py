import shutil
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings

TMP_MEDIA = tempfile.mkdtemp()

# Smallest valid 1x1 PNG
PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082"
)


@override_settings(MEDIA_ROOT=TMP_MEDIA)
class ContentApiTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.staff = get_user_model().objects.create_user("araf", password="pass12345", is_staff=True)
        self.admin = Client(enforce_csrf_checks=True)
        self.admin.force_login(self.staff)
        self.admin.get("/api/content/")  # sets csrftoken cookie
        self.csrf = self.admin.cookies["csrftoken"].value

    def test_game_page_served(self):
        res = Client().get("/")
        self.assertEqual(res.status_code, 200)
        self.assertIn(b"Araf's Tech", b"".join(res.streaming_content))

    def test_poster_and_song_served(self):
        self.assertEqual(Client().get("/assets/loading.jpg").status_code, 200)
        self.assertEqual(Client().get("/assets/ajj_shonibar.mp3").status_code, 200)

    def test_public_content_is_read_only(self):
        c = Client()
        data = c.get("/api/content/").json()
        self.assertFalse(data["can_edit"])
        res = c.post("/api/ads/", {"image": SimpleUploadedFile("a.png", PNG, "image/png")})
        self.assertEqual(res.status_code, 403)

    def test_staff_ad_lifecycle(self):
        res = self.admin.post("/api/ads/", {"title": "Robot repair", "image": SimpleUploadedFile("a.png", PNG, "image/png")}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 201, res.content)
        ad = res.json()
        data = self.admin.get("/api/content/").json()
        self.assertTrue(data["can_edit"])
        self.assertEqual([a["title"] for a in data["ads"]], ["Robot repair"])
        img = self.admin.get(ad["image"])
        self.assertEqual(img.status_code, 200)
        img.close()
        res = self.admin.delete(f"/api/ads/{ad['id']}/", HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 204)
        self.assertEqual(self.admin.get("/api/content/").json()["ads"], [])

    def test_bad_ad_file_rejected(self):
        res = self.admin.post("/api/ads/", {"image": SimpleUploadedFile("x.exe", b"MZ", "application/octet-stream")}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 400)

    def test_csrf_required(self):
        res = self.admin.post("/api/ads/", {"image": SimpleUploadedFile("a.png", PNG, "image/png")})
        self.assertEqual(res.status_code, 403)

    def test_voice_upsert_replaces_and_effect(self):
        line = "আইন নিজের হাতে তুলে নিবেন না! গাড়ি সাইড করুন!"
        v1 = self.admin.post("/api/voices/", {"text": line, "speaker": "OC", "effect": "megaphone", "audio": SimpleUploadedFile("v.webm", b"abc", "audio/webm")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        v2 = self.admin.post("/api/voices/", {"text": line, "effect": "robot", "audio": SimpleUploadedFile("v2.mp3", b"def", "audio/mpeg")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        self.assertEqual(v1["id"], v2["id"])
        self.assertEqual(v2["effect"], "robot")
        self.assertEqual(v2["speaker"], "OC")
        res = self.admin.post(f"/api/voices/{v2['id']}/effect/", {"effect": "hall"}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.json()["effect"], "hall")
        voices = self.admin.get("/api/content/").json()["voices"]
        self.assertEqual(len(voices), 1)
        self.assertEqual(voices[0]["text"], line)
        self.assertEqual(self.admin.delete(f"/api/voices/{v2['id']}/", HTTP_X_CSRFTOKEN=self.csrf).status_code, 204)

    def test_voice_text_is_unicode_normalised(self):
        composed = "গাড়ি"      # ড + nukta (as written in the game source)
        precomposed = "গাড়ি"   # single ড় (as typed on many keyboards)
        v1 = self.admin.post("/api/voices/", {"text": precomposed + "  সাইড", "audio": SimpleUploadedFile("a.mp3", b"x", "audio/mpeg")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        v2 = self.admin.post("/api/voices/", {"text": composed + " সাইড", "audio": SimpleUploadedFile("b.mp3", b"y", "audio/mpeg")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        self.assertEqual(v1["id"], v2["id"])
