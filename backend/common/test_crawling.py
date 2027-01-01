from urllib.robotparser import RobotFileParser

from django.test import SimpleTestCase, TestCase


class RobotsPolicyTests(SimpleTestCase):
    def test_crawlers_can_read_books_without_invoking_ai_search(self):
        response = self.client.get('/robots.txt')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response['Content-Type'].startswith('text/plain'))
        parser = RobotFileParser()
        parser.parse(response.content.decode().splitlines())
        for agent in ('Googlebot', 'bingbot', 'SomeCrawler'):
            for path, allowed in (
                ('/api/books/?search=Kafka', True),
                ('/api/books/7/', True),
                ('/api/books/smart_search/?q=Kafka', False),
            ):
                with self.subTest(agent=agent, path=path):
                    self.assertEqual(parser.can_fetch(agent, path), allowed)


class PublicAPICrawlingTests(TestCase):
    def test_public_json_is_readable_but_not_indexable(self):
        response = self.client.get('/api/books/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Content-Type'], 'application/json')
        self.assertIn('noindex', response.get('X-Robots-Tag', ''))
