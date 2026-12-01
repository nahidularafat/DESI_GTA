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
        res = c.post("/api/boards/", {"image": SimpleUploadedFile("a.png", PNG, "image/png")})
        self.assertEqual(res.status_code, 403)

    def test_staff_ad_lifecycle(self):
        res = self.admin.post("/api/boards/", {"title": "Robot repair", "image": SimpleUploadedFile("a.png", PNG, "image/png")}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 201, res.content)
        ad = res.json()
        data = self.admin.get("/api/content/").json()
        self.assertTrue(data["can_edit"])
        self.assertEqual([a["title"] for a in data["ads"]], ["Robot repair"])
        img = self.admin.get(ad["image"])
        self.assertEqual(img.status_code, 200)
        img.close()
        res = self.admin.delete(f"/api/boards/{ad['id']}/", HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 204)
        self.assertEqual(self.admin.get("/api/content/").json()["ads"], [])

    def test_bad_ad_file_rejected(self):
        res = self.admin.post("/api/boards/", {"image": SimpleUploadedFile("x.exe", b"MZ", "application/octet-stream")}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 400)

    def test_csrf_required(self):
        res = self.admin.post("/api/boards/", {"image": SimpleUploadedFile("a.png", PNG, "image/png")})
        self.assertEqual(res.status_code, 403)

    def test_voice_upsert_replaces_and_effect(self):
        line = "আইন নিজের হাতে তুলে নিবেন না! গাড়ি সাইড করুন!"
        v1 = self.admin.post("/api/voices/", {"text": line, "speaker": "OC", "effect": "megaphone", "audio": SimpleUploadedFile("v.webm", b"abc", "audio/webm")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        v2 = self.admin.post("/api/voices/", {"text": line, "effect": "robot", "audio": SimpleUploadedFile("v2.mp3", b"def", "audio/mpeg")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        self.assertEqual(v1["id"], v2["id"])
        self.assertEqual(v2["effect"], "robot")
        self.assertEqual(v2["speaker"], "OC")
        res = self.admin.post("/api/voices/", {"text": line, "effect": "hall"}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.json()["effect"], "hall")
        self.assertIsNotNone(res.json()["audio"])  # effect change keeps the recording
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

    def test_players_cannot_change_anything(self):
        c = Client()
        for url, data in [
            ("/api/config/", {"contact": "x"}),
            ("/api/song/", {"audio": SimpleUploadedFile("s.mp3", b"x", "audio/mpeg")}),
            ("/api/voices/", {"text": "hello", "effect": "robot"}),
            ("/api/boards/", {"image": SimpleUploadedFile("a.png", PNG, "image/png")}),
        ]:
            self.assertEqual(c.post(url, data).status_code, 403, url)

    def test_config_update(self):
        res = self.admin.post("/api/config/", {"contact": "01700000000", "ad_interval": "12", "builtin_ads_off": "araf-funny,bogus"}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 200)
        cfg = Client().get("/api/content/").json()
        self.assertEqual(cfg["contact"], "01700000000")
        self.assertEqual(cfg["config"], {"contact": "01700000000", "ad_interval": 12, "builtin_ads_off": ["araf-funny"]})

    def test_disabled_ads_hidden_from_players_but_not_admin(self):
        ad = self.admin.post("/api/boards/", {"image": SimpleUploadedFile("a.png", PNG, "image/png")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        res = self.admin.post(f"/api/boards/{ad['id']}/", {"enabled": "0", "fit": "cover"}, HTTP_X_CSRFTOKEN=self.csrf).json()
        self.assertEqual((res["enabled"], res["fit"]), (False, "cover"))
        self.assertEqual(Client().get("/api/content/").json()["ads"], [])
        self.assertEqual(len(self.admin.get("/api/content/").json()["ads"]), 1)

    def test_effect_only_voice(self):
        res = self.admin.post("/api/voices/", {"text": "থাম! এক পা নড়লে গুলি করবো!", "speaker": "OC", "effect": "megaphone"}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.status_code, 201, res.content)
        v = Client().get("/api/content/").json()["voices"][0]
        self.assertEqual((v["audio"], v["effect"]), (None, "megaphone"))

    def test_song_upload_replaces_active_song(self):
        a = self.admin.post("/api/song/", {"audio": SimpleUploadedFile("one.mp3", b"1", "audio/mpeg")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        b = self.admin.post("/api/song/", {"name": "আজ শনিবার", "audio": SimpleUploadedFile("two.mp3", b"2", "audio/mpeg")}, HTTP_X_CSRFTOKEN=self.csrf).json()
        song = Client().get("/api/content/").json()["song"]
        self.assertEqual(song, {"name": "আজ শনিবার", "url": b["url"]})
        self.assertNotEqual(a["url"], b["url"])

    def test_billboard_assignment(self):
        ad = self.admin.post("/api/boards/", {"image": SimpleUploadedFile("a.png", PNG, "image/png"), "billboards": "5, 1,5"}, HTTP_X_CSRFTOKEN=self.csrf).json()
        self.assertEqual(ad["billboards"], [1, 5])
        res = self.admin.post(f"/api/boards/{ad['id']}/", {"billboards": "12,3"}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(res.json()["billboards"], [3, 12])
        bad = self.admin.post(f"/api/boards/{ad['id']}/", {"billboards": "abc"}, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(Client().get("/api/content/").json()["ads"][0]["billboards"], [3, 12])
        self.assertEqual(self.admin.post(f"/api/boards/{ad['id']}/", {"billboards": ""}, HTTP_X_CSRFTOKEN=self.csrf).json()["billboards"], [])
