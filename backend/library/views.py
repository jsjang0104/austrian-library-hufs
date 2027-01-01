import logging

from django.db import models
from django.db.models import Q
from django.db.models.functions import Replace
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .models import Book, Notice
from .serializers import BookSerializer, NoticeSerializer, SmartSearchSerializer

logger = logging.getLogger(__name__)


class NoticeViewSet(viewsets.ReadOnlyModelViewSet):
    http_method_names = ["get", "head", "options"]
    lookup_value_regex = r"[1-9][0-9]{0,9}"
    queryset = Notice.objects.all()
    permission_classes = [AllowAny]

    serializer_class = NoticeSerializer

    def retrieve(self, request, *args, **kwargs):
        notice = self.get_object()
        if request.method == "GET":
            Notice.objects.filter(pk=notice.pk).update(view_count=models.F("view_count") + 1)
            notice.refresh_from_db(fields=["view_count"])
        return Response(self.get_serializer(notice).data)


class CatalogPagination(PageNumberPagination):
    page_size = 20


class BookViewSet(viewsets.ReadOnlyModelViewSet):
    """공개 서지 정보와 소장 위치만 조회한다."""

    http_method_names = ["get", "head", "options"]
    lookup_value_regex = r"[0-9]+"
    queryset = Book.objects.all()
    serializer_class = BookSerializer
    permission_classes = [AllowAny]
    throttle_scope = None

    def _german_variant(self, keyword):
        return (
            keyword.replace("ae", "ä")
            .replace("oe", "ö")
            .replace("ue", "ü")
            .replace("ss", "ß")
        )

    def _filter_by_words(self, queryset, keyword, fields):
        """검색어를 문자로 분해하지 않고, 공백으로 나눈 단어를 모두 매칭한다."""
        words = keyword.split()
        if not words:
            return queryset

        # 저장된 필드도 공백을 정규화하여 '독일문인들' ↔ '독일 문인들'을 허용한다.
        aliases = {}
        for field in fields:
            expression = models.F(field)
            for whitespace in (" ", "\t", "\n", "\r", "\u00a0", "\u3000"):
                expression = Replace(
                    expression,
                    models.Value(whitespace),
                    models.Value(""),
                    output_field=models.CharField(),
                )
            aliases[f"_keyword_{field}"] = expression
        queryset = queryset.alias(**aliases)

        for word in words:
            variant = self._german_variant(word.lower())
            matches = Q()
            for alias in aliases:
                matches |= Q(**{f"{alias}__icontains": word})
                if variant != word:
                    matches |= Q(**{f"{alias}__icontains": variant})
            # 단어 사이는 AND, 제목·저자 등 필드 사이는 OR 조건이다.
            queryset = queryset.filter(matches)
        return queryset

    def _filter_by_keyword(self, queryset, keyword):
        """일반 검색: 원본 필드의 단어 매칭 + 독일어 움라우트 변환."""
        return self._filter_by_words(
            queryset,
            keyword,
            (
                "title",
                "author",
                "call_number",
                "language",
                "category",
                "location",
            ),
        )

    def _filter_by_translated_keyword(self, queryset, keyword):
        """AI 검색 전용: 번역 제목/저자에도 같은 단어 매칭을 적용한다."""
        return self._filter_by_words(
            queryset, keyword, ("translated_title", "translated_author")
        )

    def _apply_filters(self, queryset):
        """언어/분야 필터 (search/smart_search 공통)"""
        language_filter = self.request.query_params.get("language")
        if language_filter:
            queryset = queryset.filter(language=language_filter)

        category_filter = self.request.query_params.get("category")
        if category_filter:
            queryset = queryset.filter(category=category_filter)

        return queryset

    def get_queryset(self):
        """
        검색어에 독일어 움라우트 변환 기능을 추가한 커스텀 쿼리셋
        """
        queryset = super().get_queryset()
        search_keyword = self.request.query_params.get("search", "")
        queryset = self._filter_by_keyword(queryset, search_keyword)
        return self._apply_filters(queryset)

    @action(
        detail=False,
        methods=["get"],
        url_path="catalog",
        pagination_class=CatalogPagination,
    )
    def catalog(self, request, format=None):
        """전체 소장 도서를 제목과 청구기호 순으로 한 페이지씩 조회한다."""
        return self.list(request)

    @action(
        detail=False,
        methods=["get"],
        url_path="smart_search",
        throttle_classes=[ScopedRateThrottle],
        throttle_scope="smart_search",
    )
    def smart_search(self, request, format=None):
        """
        하이브리드 검색: 키워드 매칭 결과를 우선으로 하고,
        벡터 유사도 검색 결과를 중복 제거 후 이어붙여 반환한다.
        language/category 필터는 기존 검색과 동일하게 적용된다.
        """
        search_input = SmartSearchSerializer(data=request.query_params)
        search_input.is_valid(raise_exception=True)
        query = search_input.validated_data["q"]

        from . import search_service

        base_qs = self._apply_filters(Book.objects.all())

        # 1단계: 원본 필드 keyword
        direct_books = list(self._filter_by_keyword(base_qs, query))
        seen_ids = {b.book_id for b in direct_books}

        # 2단계: 번역 필드 keyword (1단계 결과 제외)
        translated_books = list(
            self._filter_by_translated_keyword(
                base_qs.exclude(book_id__in=seen_ids), query
            )
        )
        seen_ids.update(b.book_id for b in translated_books)

        # 3단계: 벡터 검색 (1·2단계 결과 제외)
        try:
            vector_ids = [
                book_id
                for book_id, _score in search_service.vector_search(query, top_k=30)
                if book_id not in seen_ids
            ]
        except Exception as exc:
            logger.warning(
                "벡터 검색 실패 (%s), 키워드 결과만 반환", type(exc).__name__
            )
            vector_ids = []

        vector_book_map = base_qs.in_bulk(vector_ids)
        vector_books = [
            vector_book_map[bid] for bid in vector_ids if bid in vector_book_map
        ]

        serializer = self.get_serializer(
            direct_books + translated_books + vector_books, many=True
        )
        return Response(serializer.data)
