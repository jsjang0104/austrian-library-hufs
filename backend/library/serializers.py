from rest_framework import serializers

from .models import Book, Notice


class NoticeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notice
        fields = ("notice_id", "title", "post_date", "view_count")
        read_only_fields = fields


class NoticeDetailSerializer(NoticeSerializer):
    content = serializers.SerializerMethodField()

    class Meta(NoticeSerializer.Meta):
        fields = NoticeSerializer.Meta.fields + ("content",)
        read_only_fields = fields

    def get_content(self, notice):
        # 개설 공지의 학생 명단과 학번은 보관 원문에만 남긴다.
        if notice.pk != 1:
            return notice.content
        credits = {
            "- 홈페이지 개발:": "홈페이지 개발팀",
            "- 도서관 공간 개편 및 도서 데이터베이스 구축:": "독일어과 학과장실 조교진",
        }
        lines = notice.content.splitlines()
        for i, line in enumerate(lines):
            for label, team in credits.items():
                if line.lstrip().startswith(label):
                    lines[i] = f"{label} {team}"
        return "\n".join(lines)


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
