from rest_framework import serializers

from .models import Book


class BookSerializer(serializers.ModelSerializer):
    class Meta:
        model = Book
        fields = (
            "book_id",
            "call_number",
            "title",
            "author",
            "category",
            "language",
            "location",
            "translated_title",
            "translated_author",
            "search_text",
        )
        read_only_fields = fields


def limit_search_terms(value):
    # Each word adds one SQL condition per field, including spelling variants.
    if len(value.split()) > 24:
        raise serializers.ValidationError("검색어는 24단어까지 입력할 수 있습니다.")


class SearchSerializer(serializers.Serializer):
    search = serializers.CharField(
        max_length=500, allow_blank=True, default="", validators=[limit_search_terms]
    )


class SmartSearchSerializer(serializers.Serializer):
    q = serializers.CharField(max_length=500, validators=[limit_search_terms])
