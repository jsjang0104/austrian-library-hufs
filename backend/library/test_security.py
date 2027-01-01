from unittest.mock import patch

import numpy as np
from django.core.cache import cache
from django.db import connection
from django.test import SimpleTestCase, TestCase
from rest_framework.throttling import ScopedRateThrottle

from library import search_service
from library.models import Book, Notice
from library.test_utils import IsolatedSearchIndexMixin


class RetiredRouteTests(SimpleTestCase):
    def test_removed_routes_return_404_without_database_access(self):
        for path in (
            '/admin/', '/manager/managers/', '/api/members/', '/api/members/1/',
            '/api/members/token/', '/api/token/', '/api/token/refresh/', '/api/token/logout/',
            '/api/loans/', '/api/loans/checkout/', '/api/loans/1/checkin/',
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

    def test_fresh_database_contains_only_catalog_notices_and_migration_history(self):
        self.assertEqual(set(connection.introspection.table_names()), {'BOOK', 'NOTICE', 'django_migrations'})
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


class PublicNoticeTests(TestCase):
    summary_fields = {'notice_id', 'title', 'post_date', 'view_count'}

    @classmethod
    def setUpTestData(cls):
        cls.original = (
            '개설 안내\r\n- 홈페이지 개발: 비공개1\r\n'
            '- 도서관 공간 개편 및 도서 데이터베이스 구축: 비공개2\r\n\r\n이용 안내'
        )
        Notice.objects.create(notice_id=1, title='개설', content=cls.original)
        Notice.objects.create(notice_id=2, title='운영', content='- 운영시간: 09시')

    def test_list_only_includes_public_summary(self):
        origin = 'https://austrian-library-hufs.vercel.app'
        response = self.client.get('/api/notices/', HTTP_ORIGIN=origin)
        self.assertEqual(response['Access-Control-Allow-Origin'], origin)
        self.assertNotIn('Access-Control-Allow-Credentials', response)
        self.assertFalse(response.cookies)
        self.assertEqual([item['notice_id'] for item in response.json()], [2, 1])
        for item in response.json():
            self.assertEqual(set(item), self.summary_fields)
            self.assertEqual(item['view_count'], 0)

    def test_detail_hides_student_credits_and_keeps_original(self):
        self.client.head('/api/notices/1/')
        response = self.client.get('/api/notices/1/')
        self.assertFalse(response.cookies)
        data = response.json()
        self.assertEqual(set(data), self.summary_fields | {'content'})
        self.assertEqual(data['view_count'], 1)
        self.assertNotIn('비공개', data['content'])
        self.assertIn('이용 안내', data['content'])
        self.assertEqual(Notice.objects.get(pk=1).content, self.original)
        self.assertEqual(self.client.get('/api/notices/2/').json()['content'], '- 운영시간: 09시')

    def test_notices_deny_writes_and_unknown_details(self):
        for path in ('/api/notices/', '/api/notices/1/'):
            for method in ('POST', 'PATCH', 'PUT', 'DELETE'):
                with self.subTest(path=path, method=method):
                    self.assertEqual(self.client.generic(method, path).status_code, 405)
        for key in ('3', 'invalid', '0'):
            self.assertEqual(self.client.get(f'/api/notices/{key}/').status_code, 404)
