import io
import os
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

class CollectionTest(unittest.TestCase):
    def test_collection(self):
        import app
        client = app.app.test_client()
        photo = io.BytesIO()
        Image.new("RGB", (8, 8)).save(photo, "JPEG")
        photo.seek(0)
        response = client.post("/api/plants", data={"name": "Samambaia", "acquired_at": "2020-01-01",
                               "watering_interval_days": "1", "photo": (photo, "plant.jpg")})
        self.assertLess(response.status_code, 300)
        plant = client.get("/api/plants").json[0]
        pid = plant["id"]
        with app.app.app_context():
            settings = {"notify_water": "1", "notify_hour": "00:00", "telegram_token": "test",
                        "telegram_chat_id": "123", "discord_webhook": "test"}
            app.db().executemany("INSERT INTO settings VALUES (?,?)", settings.items())
            app.db().commit()
            with patch.object(app.notify, "send_telegram", return_value={"ok": True}) as tg, patch.object(
                    app.notify, "send_discord", side_effect=[{"ok": False}, {"ok": True}]) as dc:
                app.scheduler_tick()
                app.scheduler_tick()
                self.assertEqual((tg.call_count, dc.call_count), (1, 2))
        self.assertEqual(client.post(f"/api/plants/{pid}/water-review").status_code, 200)
        detail = client.get(f"/api/plants/{pid}").json
        self.assertTrue(detail["water_deferred"])
        self.assertFalse(detail["events"])
        archive = client.get("/api/backup")
        content = archive.data
        archive.close()
        self.assertEqual(client.delete(f"/api/plants/{pid}").status_code, 200)
        def restore(apply):
            return client.post("/api/restore", data={"apply": apply, "backup": (io.BytesIO(content), "backup.zip")})
        self.assertEqual(restore("0").json["photos"], 1)
        self.assertEqual(client.get("/api/plants").json, [])
        self.assertEqual(restore("1").status_code, 200)
        restored = client.get(f"/api/plants/{pid}").json
        self.assertEqual(client.get("/uploads/" + restored["photo"]).status_code, 200)
        self.assertTrue(restored["water_deferred"])

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        os.environ["DATA_DIR"] = directory
        unittest.main()
