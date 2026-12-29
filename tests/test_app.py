import base64
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_app


class ReportFlowTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database = str(Path(self.temp_dir.name) / "reports.sqlite3")
        self.app = create_app({"TESTING": True, "DATABASE": self.database})
        self.client = self.app.test_client()
        self.image = "data:image/png;base64," + base64.b64encode(b"png").decode()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_single_page_and_embedded_demo_routes(self):
        page = self.client.get("/")
        demo = self.client.get("/demo/index.html")
        self.assertEqual(page.status_code, 200)
        self.assertIn(b"Report a bug", page.data)
        self.assertEqual(demo.status_code, 200)
        self.assertIn(b"Corner Market", demo.data)
        demo.close()

    def test_vague_note_is_saved_without_starting_agent(self):
        response = self.client.post(
            "/api/reports",
            json={"note": "This looks wrong", "image": self.image},
        )
        self.assertEqual(response.status_code, 201)
        report_id = response.json["id"]
        details = self.client.get(f"/api/reports/{report_id}").json
        self.assertEqual(details["status"], "not_fixed")
        self.assertIn("add one detail", details["explanation"])

    def test_specific_report_is_persisted_as_waiting(self):
        with patch("app.threading.Thread"):
            response = self.client.post(
                "/api/reports",
                json={
                    "note": "The basket count says 2 but the bread quantity is 2.",
                    "image": self.image,
                },
            )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["status"], "waiting")
        stored = self.client.get(f"/api/reports/{response.json['id']}").json
        self.assertEqual(stored["note"], "The basket count says 2 but the bread quantity is 2.")

    def test_report_requires_valid_screenshot_and_note(self):
        missing_note = self.client.post(
            "/api/reports", json={"note": "", "image": self.image}
        )
        invalid_image = self.client.post(
            "/api/reports", json={"note": "The title is unreadable", "image": "not-an-image"}
        )
        self.assertEqual(missing_note.status_code, 400)
        self.assertEqual(invalid_image.status_code, 400)


if __name__ == "__main__":
    unittest.main()
