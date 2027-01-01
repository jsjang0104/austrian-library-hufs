from django.test import TestCase

from library import search_service
from library.models import Book
from library.test_utils import IsolatedSearchIndexMixin


class BookModelTest(IsolatedSearchIndexMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.book = Book.objects.create(
            call_number='TS123.45 .B67 2025', title='Test Book Title', author='Test Author',
        )

    def test_new_book_has_a_registration_date_and_is_indexed_once(self):
        self.assertEqual(str(self.book), 'Test Book Title (TS123.45 .B67 2025)')
        self.assertIsNotNone(self.book.registration_date)
        self.assertIsNone(self.book.modification_date)
        self.assertEqual(search_service.get_index().ntotal, 1)
        self.assertEqual(self.hf.call_count, 1)

    def test_title_change_updates_modification_date_and_replaces_embedding(self):
        self.book.title = 'Revised title'
        self.book.save(update_fields=['title'])
        self.book.refresh_from_db()
        self.assertIsNotNone(self.book.modification_date)
        self.assertEqual(search_service.get_index().ntotal, 1)
        self.assertEqual(self.hf.call_count, 2)

    def test_shelf_change_does_not_request_a_new_embedding(self):
        self.book.location = 'B1-4'
        self.book.save(update_fields=['location'])
        self.book.refresh_from_db()
        self.assertEqual(self.book.location, 'B1-4')
        self.assertEqual(self.hf.call_count, 1)
