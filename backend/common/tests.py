import os
import subprocess
import sys

from django.conf import settings
from django.test import SimpleTestCase, override_settings


class HealthCheckTests(SimpleTestCase):
    # SimpleTestCase fails on database access, including session lookups.
    def test_anonymous_probes_get_a_fresh_response_without_database_access(self):
        for method, body in (("GET", b"ok"), ("HEAD", b"")):
            with self.subTest(method=method):
                response = self.client.generic(method, "/health/", secure=True)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.content, body)
                self.assertIn("no-store", response["Cache-Control"])

    def test_health_check_rejects_writes(self):
        response = self.client.post("/health/", secure=True)
        self.assertEqual(response.status_code, 405)


class DeploymentSecurityTests(SimpleTestCase):
    def test_cors_allows_only_the_library_origin(self):
        for origin, allowed in (
            ("https://austrian-library-hufs.vercel.app", True),
            ("https://attacker.vercel.app", False),
            ("https://austrian-library-hufs.vercel.app.evil.example", False),
        ):
            with self.subTest(origin=origin):
                response = self.client.options(
                    "/api/books/", HTTP_ORIGIN=origin,
                    HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
                )
                self.assertEqual(response.get("Access-Control-Allow-Origin"), origin if allowed else None)
                if allowed:
                    methods = {m.strip() for m in response["Access-Control-Allow-Methods"].split(",")}
                    self.assertIn("GET", methods)
                    self.assertLessEqual(methods, {"GET", "HEAD", "OPTIONS"})
                    self.assertNotIn("Access-Control-Allow-Credentials", response)

    @override_settings(DEBUG=False, ALLOWED_HOSTS=["ohjigo-library.onrender.com"])
    def test_unknown_hosts_are_rejected(self):
        response = self.client.get("/api/books/", HTTP_HOST="attacker.onrender.com")
        self.assertEqual(response.status_code, 400)

    def test_production_defaults_reject_missing_or_weak_secret(self):
        script = (
            "import decouple; "
            "decouple.config = decouple.Config(decouple.RepositoryEmpty()); "
            "import config.settings as s; print(s.DEBUG)"
        )
        env = {key: value for key, value in os.environ.items() if key not in {"DEBUG", "SECRET_KEY", "DATABASE_URL"}}
        for key in (None, "django-insecure-fallback-key-123"):
            with self.subTest(secret="missing" if key is None else "weak"):
                scoped_env = dict(env)
                if key:
                    scoped_env["SECRET_KEY"] = key
                result = subprocess.run([sys.executable, "-c", script], cwd=settings.BASE_DIR, env=scoped_env, capture_output=True)
                self.assertNotEqual(result.returncode, 0)
        env["SECRET_KEY"] = "test-only-production-validation-" + "1234567890abcdefghij" * 2
        result = subprocess.run([sys.executable, "-c", script], cwd=settings.BASE_DIR, env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "False")
