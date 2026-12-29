import base64
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import (
    DEMO_DIR,
    copilot_command,
    create_app,
    database_session,
    process_report,
)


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

    def test_agent_response_is_kept_when_no_files_change(self):
        with database_session(self.database) as db:
            db.execute(
                """INSERT INTO reports
                   (id, note, image_path, status, created_at)
                   VALUES (?, ?, ?, ?, ?)""",
                ("report-id", "Fresh Today is too faint", "screenshot.png", "waiting", "now"),
            )
        result = subprocess.CompletedProcess(
            args=["copilot"], returncode=0, stdout="No files were changed.", stderr=""
        )
        with (
            patch("app.git_output", side_effect=["", "", ""]),
            patch("app.shutil.which", return_value="copilot"),
            patch("app.subprocess.run", return_value=result) as run_agent,
        ):
            process_report(self.app, "report-id")

        arguments = run_agent.call_args.args[0]
        self.assertIn("--allow-tool=edit", arguments)
        self.assertIn("--available-tools=view,edit", arguments)
        self.assertIn(f"--add-dir={DEMO_DIR}", arguments)
        with database_session(self.database) as db:
            row = db.execute(
                "SELECT status, explanation, agent_output FROM reports WHERE id = ?",
                ("report-id",),
            ).fetchone()
        self.assertEqual(row[0], "not_fixed")
        self.assertIn("did not make a change", row[1])
        self.assertEqual(row[2], "No files were changed.")

    def test_windows_npm_launcher_uses_node_entry_point(self):
        root = Path(self.temp_dir.name)
        launcher = root / "copilot.cmd"
        node = root / "node.exe"
        entry_point = root / "node_modules" / "@github" / "copilot" / "npm-loader.js"
        launcher.touch()
        node.touch()
        entry_point.parent.mkdir(parents=True)
        entry_point.touch()

        with patch(
            "app.shutil.which",
            side_effect=lambda command: {
                "copilot": str(launcher),
                "node": str(node),
            }.get(command),
        ):
            self.assertEqual(copilot_command(), [str(node), str(entry_point)])


if __name__ == "__main__":
    unittest.main()
