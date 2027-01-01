from unittest.mock import patch

import numpy as np
from django.core.cache import cache
from django.db import connection
from django.test import SimpleTestCase, TestCase
from rest_framework.throttling import ScopedRateThrottle

from library import search_service
from library.models import Book
from library.test_utils import IsolatedSearchIndexMixin


class RetiredRouteTests(SimpleTestCase):
    def test_removed_routes_return_404_without_database_access(self):
        for path in (
            '/admin/', '/manager/managers/', '/api/members/', '/api/members/1/',
            '/api/members/token/', '/api/token/', '/api/token/refresh/', '/api/token/logout/',
            '/api/loans/', '/api/loans/checkout/', '/api/loans/1/checkin/', '/api/notices/',
        ):
            for method in ('GET', 'POST'):
                with self.subTest(path=path, method=method):
                    self.assertEqual(self.client.generic(method, path).status_code, 404)


class CatalogSecurityTests(IsolatedSearchIndexMixin, TestCase):
    public_fields = {
        'book_id', 'call_number', 'title', 'author', 'language', 'category', 'location',
        'search_text', 'translated_title', 'translated_author',
    }

    def setUp(self):
        super().setUp()
        self.book = Book.objects.create(call_number='SEC-1', title='Security book')
        self.detail_url = f'/api/books/{self.book.pk}/'
        self.hf.reset_mock()
        cache.clear()
        self.addCleanup(cache.clear)

    def test_database_contains_only_the_catalog_and_migration_history(self):
        self.assertEqual(set(connection.introspection.table_names()), {'BOOK', 'django_migrations'})
        with connection.cursor() as cursor:
            columns = connection.introspection.get_table_description(cursor, 'BOOK')
        self.assertEqual({column.name for column in columns},
                         self.public_fields | {'registration_date', 'modification_date'})

    def test_every_catalog_response_contains_only_public_book_fields(self):
        for url in ('/api/books/', self.detail_url, '/api/books/smart_search/?q=security'):
            with self.subTest(url=url):
                response = self.client.get(url, HTTP_AUTHORIZATION='Bearer invalid')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response['Content-Type'], 'application/json')
                self.assertFalse(response.cookies)
                book = response.json() if url == self.detail_url else response.json()[0]
                self.assertEqual(set(book), self.public_fields)
                self.assertEqual(book['book_id'], self.book.pk)

    def test_api_has_no_browsable_html_renderer(self):
        self.assertEqual(self.client.get('/api/books/', HTTP_ACCEPT='text/html').status_code, 406)

    def test_api_rejects_all_writes(self):
        for url in ('/api/books/', self.detail_url, '/api/books/smart_search/'):
            for method in ('POST', 'PUT', 'PATCH', 'DELETE'):
                with self.subTest(url=url, method=method):
                    response = self.client.generic(method, url, data=b'{}', content_type='application/json')
                    self.assertEqual(response.status_code, 405)
        self.assertEqual(Book.objects.count(), 1)
        self.hf.assert_not_called()

    def test_excessive_input_is_rejected_before_inference(self):
        for path, key in (('/api/books/', 'search'), ('/api/books/smart_search/', 'q')):
            for query in ('x' * 501, ' '.join(['x'] * 25)):
                with self.subTest(path=path, length=len(query)):
                    response = self.client.get(path, {key: query})
                    self.assertEqual(response.status_code, 400)
        self.hf.assert_not_called()

    def test_smart_search_requires_a_nonblank_query(self):
        for params in ({}, {'q': '  '}):
            self.assertEqual(self.client.get('/api/books/smart_search/', params).status_code, 400)
        self.hf.assert_not_called()

    def test_smart_search_rate_limit_blocks_repeated_anonymous_inference(self):
        self.assertEqual(ScopedRateThrottle.THROTTLE_RATES['smart_search'], '30/min')
        with patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'smart_search': '2/min'}):
            for expected in (200, 200, 429):
                response = self.client.get('/api/books/smart_search/', {'q': 'security'})
                self.assertEqual(response.status_code, expected)
        self.assertEqual(self.hf.call_count, 2)

    def test_hf_requests_have_a_bounded_timeout(self):
        configured_timeouts = []

        def inference(client, texts, **kwargs):
            configured_timeouts.append(client.timeout)
            return np.ones((len(texts), 1024), dtype='float32')

        self.hf.side_effect = inference
        vectors = search_service.embed_texts(['A query'], kind='query')
        self.assertEqual(vectors.shape, (1, 1024))
        self.assertEqual(len(configured_timeouts), 1)
        self.assertIsNotNone(configured_timeouts[0])
        self.assertLessEqual(configured_timeouts[0], 10)
