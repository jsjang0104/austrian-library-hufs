from unittest.mock import patch

from django.test import TestCase

from library.models import Book


class CatalogTests(TestCase):
    path = "/api/books/catalog/"

    @classmethod
    def setUpTestData(cls):
        # Insert duplicate titles out of order, including across a page boundary.
        Book.objects.bulk_create([
            Book(call_number=f"B-{i:02}", title="B", language="DE", category="Literatur")
            for i in range(21, 0, -1)
        ] + [
            Book(call_number="Z", title="A", language="DE", category="Geschichte"),
            Book(call_number="A", title="C", language="KR", category="Literatur"),
        ])

    def test_all_books_are_reachable_in_title_then_call_number_order(self):
        with patch("library.search_service.vector_search") as vector_search:
            first = self.client.get(self.path, {"page_size": 999}).json()
            self.assertEqual(first["count"], 23)
            self.assertIsNone(first["previous"])
            self.assertEqual(len(first["results"]), 20)
            second = self.client.get(first["next"]).json()
            self.assertIsNone(second["next"])
            self.assertEqual(self.client.get(second["previous"]).json(), first)
            vector_search.assert_not_called()
        self.assertEqual(
            [book["call_number"] for book in first["results"] + second["results"]],
            ["Z"] + [f"B-{i:02}" for i in range(1, 22)] + ["A"],
        )

    def test_filters_apply_before_paging_and_are_preserved_by_links(self):
        first = self.client.get(self.path, {"language": "DE", "category": "Literatur"}).json()
        self.assertEqual(first["count"], 21)
        second = self.client.get(first["next"]).json()
        self.assertEqual(second["count"], 21)
        self.assertEqual([book["call_number"] for book in second["results"]], ["B-21"])

    def test_empty_catalog_and_invalid_page(self):
        Book.objects.all().delete()
        self.assertEqual(self.client.get(self.path).json(), {
            "count": 0, "next": None, "previous": None, "results": [],
        })
        for page in ("2", "0", "-1", "bad"):
            with self.subTest(page=page):
                self.assertEqual(self.client.get(self.path, {"page": page}).status_code, 404)

    def test_public_read_only_catalog(self):
        response = self.client.get(self.path)
        self.assertFalse(response.cookies)
        for book in response.json()["results"]:
            self.assertEqual(set(book), {
                "book_id", "title", "author", "call_number", "location", "language",
                "category", "search_text", "translated_title", "translated_author",
                "registration_date", "modification_date",
            })
        for method in ("POST", "PUT", "PATCH", "DELETE"):
            with self.subTest(method=method):
                self.assertEqual(self.client.generic(method, self.path).status_code, 405)

    def test_existing_search_still_returns_an_unpaginated_array(self):
        books = self.client.get("/api/books/", {"language": "DE"}).json()
        self.assertIsInstance(books, list)
        self.assertEqual(len(books), 22)
