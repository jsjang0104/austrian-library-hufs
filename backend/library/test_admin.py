"""Exercise the staff-only site through its real login and edit forms."""
from base64 import b64decode
from tempfile import TemporaryDirectory

from django.contrib.admin.models import ADDITION, LogEntry
from django.contrib.auth import SESSION_KEY, get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase

from library.models import Book, Notice, NoticeImage
from library.test_utils import IsolatedSearchIndexMixin
from staff.models import Manager


class LibraryAdminTests(IsolatedSearchIndexMixin, TestCase):
    password = "synthetic-admin-test-passphrase"

    @classmethod
    def setUpTestData(cls):
        cls.operator = get_user_model()(
            sid=101, status="ACTIVE", is_active=True, is_staff=True, is_superuser=True,
        )
        cls.operator.set_password(cls.password)
        cls.operator.save()
        cls.manager = Manager.objects.create(manager_sid=cls.operator)

    def submit_login(self):
        return self.client.post("/admin/login/", {
            "username": str(self.operator.pk),
            "password": self.password,
            "next": "/admin/",
        })

    def sign_in(self):
        self.assertRedirects(self.submit_login(), "/admin/")
        self.assertEqual(self.client.session[SESSION_KEY], str(self.operator.pk))

    def test_only_existing_active_staff_managers_can_sign_in(self):
        for field, denied in (("is_active", False), ("is_staff", False), ("status", "SUSPENDED")):
            with self.subTest(field=field):
                original = getattr(self.operator, field)
                setattr(self.operator, field, denied)
                self.operator.save(update_fields=[field])
                self.assertEqual(self.submit_login().status_code, 200)
                self.assertNotIn(SESSION_KEY, self.client.session)
                setattr(self.operator, field, original)
                self.operator.save(update_fields=[field])
        self.manager.delete()
        self.assertEqual(self.submit_login().status_code, 200)
        self.assertNotIn(SESSION_KEY, self.client.session)

    def test_revocation_blocks_an_existing_session(self):
        self.sign_in()
        self.manager.delete()
        self.assertRedirects(self.client.get("/admin/"), "/admin/login/?next=/admin/")
        response = self.client.post("/admin/library/book/add/", self.book_form())
        self.assertEqual(response.status_code, 302)
        self.assertFalse(Book.objects.exists())

    def test_no_retired_models_or_historical_loan_entries_in_admin(self):
        loan_type, _ = ContentType.objects.get_or_create(app_label="library", model="loan")
        LogEntry.objects.create(
            user=self.operator, content_type=loan_type, action_flag=ADDITION,
            object_id="1", object_repr="historical-loan-sentinel",
        )
        self.sign_in()
        response = self.client.get("/admin/")
        self.assertNotContains(response, "historical-loan-sentinel")
        models = {item["model"] for app in response.context["app_list"] for item in app["models"]}
        self.assertEqual(models, {Book, Notice})
        for path in (
            "/admin/members/member/", "/admin/manager/manager/", "/admin/auth/user/",
            "/admin/library/loan/", "/admin/library/overduereminderdelivery/",
            "/api/members/", "/api/loans/", "/api/token/",
        ):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 404)

    @staticmethod
    def book_form():
        return {
            "call_number": "ADMIN-1", "title": "First title", "author": "Test author",
            "category": "Literatur", "language": "DE", "location": "A1-1",
            "translated_title": "번역 제목", "search_text": "검색용 설명", "_save": "Save",
        }

    def test_book_forms_offer_save_and_add_another_without_continue(self):
        self.sign_in()
        book = Book.objects.create(title="First title", call_number="ADMIN-1")
        base = "/admin/library/book/"
        for url in (base + "add/", f"{base}{book.pk}/change/"):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertContains(response, 'name="_save"')
                self.assertContains(response, 'name="_addanother"')
                self.assertNotContains(response, 'name="_continue"')
                if url == base + "add/":
                    self.assertNotContains(response, 'name="_confirm_call_number"')
                else:
                    self.assertContains(response, 'name="_confirm_call_number"')
                    self.assertContains(response, "library/js/book_change.js")
        self.assertContains(self.client.get("/admin/library/notice/add/"), 'name="_continue"')

    def test_call_number_change_requires_confirmation_for_the_current_book(self):
        self.sign_in()
        book = Book.objects.create(title="First title", call_number="ADMIN-1")
        url = f"/admin/library/book/{book.pk}/change/"
        data = {**self.book_form(), "call_number": "ADMIN-2", "title": "Second title"}
        for confirmation in (None, "STALE"):
            with self.subTest(confirmation=confirmation):
                if confirmation:
                    data["_confirm_call_number"] = confirmation
                response = self.client.post(url, data)
                self.assertEqual(response.status_code, 200)
                self.assertIn("call_number", response.context["adminform"].form.errors)
                self.assertNotContains(response, 'name="_continue"')
                self.assertContains(response, "ADMIN-1")
                self.assertContains(response, 'value="ADMIN-2"')
                book.refresh_from_db()
                self.assertEqual((book.call_number, book.title), ("ADMIN-1", "First title"))
                self.assertFalse(LogEntry.objects.exists())

        data.pop("_save")
        data.update(_confirm_call_number="ADMIN-1", _addanother="Save and add another")
        self.assertRedirects(self.client.post(url, data), "/admin/library/book/add/")
        book.refresh_from_db()
        self.assertEqual((book.call_number, book.title), ("ADMIN-2", "Second title"))

    def test_book_import_export_and_edit_forms(self):
        self.sign_in()
        base = "/admin/library/book/"
        for endpoint in ("import/", "export/", "add/"):
            with self.subTest(endpoint=endpoint):
                self.assertEqual(self.client.get(base + endpoint).status_code, 200)
        form = self.client.get(base + "add/").context["adminform"].form
        self.assertNotIn("status", form.fields)
        self.assertNotIn("registrar_manager", form.fields)
        data = self.book_form()
        self.assertRedirects(self.client.post(base + "add/", data), base)
        book = Book.objects.get(call_number=data["call_number"])
        self.assertEqual(book.translated_title, data["translated_title"])
        self.assertContains(self.client.get(base, {"has_search_text": "yes"}), data["title"])
        data["title"] = "Revised title"
        self.assertRedirects(self.client.post(f"{base}{book.pk}/change/", data), base)
        book.refresh_from_db()
        self.assertEqual(book.title, data["title"])
        self.assertRedirects(self.client.post(f"{base}{book.pk}/delete/", {"post": "yes"}), base)
        self.assertFalse(Book.objects.exists())

    def test_notice_editing_with_image_inline(self):
        self.sign_in()
        media = TemporaryDirectory()
        self.addCleanup(media.cleanup)
        with self.settings(MEDIA_ROOT=media.name):
            base = "/admin/library/notice/"
            self.assertContains(self.client.get(base + "add/"), 'name="images-TOTAL_FORMS"')
            gif = b64decode("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==")
            data = {
                "title": "운영 시간", "content": "09:00", "view_count": 0, "_save": "Save",
                "images-TOTAL_FORMS": 1, "images-INITIAL_FORMS": 0, "images-0-order": 1,
                "images-0-image": SimpleUploadedFile("test.gif", gif, content_type="image/gif"),
            }
            self.assertRedirects(self.client.post(base + "add/", data), base)
            notice = Notice.objects.get()
            image = NoticeImage.objects.get(notice=notice)
            self.assertTrue(image.image.storage.exists(image.image.name))
            url = image.image.url
            self.assertTrue(url.startswith("/admin/media/notice_images/"))
            self.assertIn(Client().get(url).status_code, (302, 403, 404))
            self.assertEqual(Client().get("/media/" + image.image.name).status_code, 404)
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Content-Type"], "image/gif")
            self.assertEqual(b"".join(response.streaming_content), gif)
            del data["images-0-image"]
            data.update({"content": "10:00", "images-INITIAL_FORMS": 1, "images-0-id": image.pk})
            self.assertRedirects(self.client.post(f"{base}{notice.pk}/change/", data), base)
            self.assertEqual(self.client.get(f"/api/notices/{notice.pk}/").json()["content"], "10:00")
            self.assertRedirects(self.client.post(f"{base}{notice.pk}/delete/", {"post": "yes"}), base)
            self.assertFalse(Notice.objects.exists())
            self.assertFalse(NoticeImage.objects.exists())
            self.assertEqual(self.client.get(url).status_code, 404)
