from rest_framework import serializers

from .models import Book, Notice


class NoticeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notice
        fields = ("notice_id", "title", "content", "post_date", "view_count")
        read_only_fields = fields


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
            "registration_date",
            "modification_date",
        )
        read_only_fields = fields


class SmartSearchSerializer(serializers.Serializer):
    q = serializers.CharField(max_length=500)
