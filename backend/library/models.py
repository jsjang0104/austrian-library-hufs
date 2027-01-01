from django.db import models
from django.core.validators import RegexValidator
from django.utils import timezone


class Book(models.Model):
    """
    물리적 도서 테이블 (BOOK)
    """

    class Category(models.TextChoices):
        LITERATUR = "Literatur", "문학"
        SPRACHWISSENSCHAFT = "Sprachwissenschaft", "어학"
        GESCHICHTE = "Geschichte", "역사"
        SOZIALWISSENSCHAFTEN = "Sozialwissenschaften", "사회과학"
        SONSTIGES = "Sonstiges", "기타"

    class Language(models.TextChoices):
        KOREAN = "KR", "한국어"
        GERMAN = "DE", "독일어"
        ENGLISH = "EN", "영어"
        OTHER = "ETC", "기타"

    book_id = models.AutoField("도서 고유 ID (바코드)", primary_key=True)
    call_number = models.CharField("고유 청구기호", max_length=50, unique=True)
    title = models.CharField("도서 제목", max_length=255)
    author = models.CharField("저자", max_length=255, null=True, blank=True)
    language = models.CharField(
        "언어", max_length=5, choices=Language.choices, default=Language.GERMAN
    )

    location_validator = RegexValidator(
        regex=r"^[A-D]\d+-\d+$",
        message="도서 위치는 'A~D(숫자)-(숫자)' 형식이어야 합니다. (예: A1-4)",
    )
    location = models.CharField(
        "도서 위치",
        max_length=10,
        validators=[location_validator],
        null=True,
        blank=True,
        help_text="도서 위치 형식: A~D(숫자)-(숫자) (예: A1-4)",
    )

    category = models.CharField(
        "분야", max_length=20, choices=Category.choices, default=Category.SONSTIGES
    )
    search_text = models.TextField("LLM 생성 맥락 텍스트", null=True, blank=True)
    translated_title = models.TextField("제목 번역", null=True, blank=True)
    translated_author = models.CharField(
        "저자 번역", max_length=255, null=True, blank=True
    )

    registration_date = models.DateTimeField("최초 등록 시각", auto_now_add=True)

    modification_date = models.DateTimeField("최종 수정 시각", null=True, blank=True)

    class Meta:
        db_table = "BOOK"
        verbose_name = "도서"
        verbose_name_plural = "도서 목록"
        ordering = ["title", "call_number"]

    def __str__(self):
        return f"{self.title} ({self.call_number})"

    def save(self, *args, **kwargs):
        if self.pk:
            self.modification_date = timezone.now()
            if kwargs.get("update_fields") is not None:
                kwargs["update_fields"] = set(kwargs["update_fields"]) | {
                    "modification_date"
                }
        super().save(*args, **kwargs)


class Notice(models.Model):
    """Public notice columns only. The existing staff relationship stays private."""

    notice_id = models.AutoField("공지사항 고유 ID", primary_key=True)
    title = models.CharField("게시글 제목", max_length=255)
    content = models.TextField("게시글 본문 내용")
    post_date = models.DateTimeField("게시글 최초 작성일", auto_now_add=True)
    view_count = models.IntegerField("조회수", default=0)

    class Meta:
        db_table = "NOTICE"
        verbose_name = "공지사항"
        verbose_name_plural = "공지사항 목록"
        ordering = ["-post_date"]

    def __str__(self):
        return self.title


class NoticeImage(models.Model):
    notice = models.ForeignKey(
        Notice, on_delete=models.CASCADE, related_name="images", verbose_name="공지사항"
    )
    image = models.ImageField("이미지", upload_to="notice_images/")
    order = models.PositiveSmallIntegerField("순서", default=0)

    class Meta:
        db_table = "NOTICE_IMAGE"
        verbose_name = "공지 이미지"
        verbose_name_plural = "공지 이미지 목록"
        ordering = ["order"]

    def __str__(self):
        return f"{self.notice.title} - 이미지 {self.order}"
