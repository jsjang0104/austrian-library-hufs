from django import forms
from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.db.models import Q
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.urls import path
from django.utils.html import format_html
from import_export import resources
from import_export.admin import ImportExportModelAdmin

from .models import Book, Notice, NoticeImage


class LibraryAdminSite(admin.AdminSite):
    def get_urls(self):
        return [
            path(
                "media/notice_images/<str:filename>",
                self.admin_view(self.notice_image),
                name="notice-image",
            ),
            *super().get_urls(),
        ]

    def notice_image(self, request, filename):
        if not request.user.has_perm("library.view_notice") and not request.user.has_perm("library.change_notice"):
            raise PermissionDenied
        image = get_object_or_404(NoticeImage, image=f"notice_images/{filename}").image
        try:
            response = FileResponse(image.open("rb"), filename=filename)
        except FileNotFoundError as exc:
            raise Http404 from exc
        response["Content-Security-Policy"] = "default-src 'none'; sandbox"
        return response

    def get_log_entries(self, request):
        return super().get_log_entries(request).filter(
            content_type__app_label="library",
            content_type__model__in=("book", "notice"),
        )


library_admin_site = LibraryAdminSite(name="admin")


class BookResource(resources.ModelResource):
    class Meta:
        model = Book
        fields = ("call_number", "title", "author", "language", "location", "category")
        import_id_fields = ("call_number",)


class SearchTextFilter(admin.SimpleListFilter):
    title = "맥락 텍스트 유무"
    parameter_name = "has_search_text"

    def lookups(self, request, model_admin):
        return (("yes", "있음"), ("no", "없음"))

    def queryset(self, request, queryset):
        empty = Q(search_text__isnull=True) | Q(search_text__exact="")
        if self.value() == "yes":
            return queryset.exclude(empty)
        if self.value() == "no":
            return queryset.filter(empty)
        return queryset


class BookAdminForm(forms.ModelForm):
    def clean_call_number(self):
        number = self.cleaned_data["call_number"]
        if self.instance.pk and number != self.instance.call_number:
            if self.data.get("_confirm_call_number") != self.instance.call_number:
                raise forms.ValidationError(
                    "기존 도서의 청구기호를 변경하려면 변경 내용을 확인해 주세요. "
                    "새 책은 ‘도서 목록’에서 ‘추가’를 눌러 등록하세요."
                )
        return number


@admin.register(Book, site=library_admin_site)
class BookAdmin(ImportExportModelAdmin):
    form = BookAdminForm
    resource_classes = [BookResource]
    list_display = ("book_id", "call_number", "title", "author", "location", "search_text_preview")
    search_fields = ("title", "author", "call_number")
    list_filter = ("language", "category", SearchTextFilter)

    def render_change_form(self, request, context, **kwargs):
        context["show_save_and_continue"] = False
        return super().render_change_form(request, context, **kwargs)

    def has_import_permission(self, request):
        return self.has_add_permission(request) and self.has_change_permission(request)

    def has_export_permission(self, request):
        return self.has_view_permission(request)

    @admin.display(description="맥락 텍스트")
    def search_text_preview(self, obj):
        text = (obj.search_text or "").strip()
        if not text:
            return "—"
        if len(text) > 40:
            return text[:40] + "..."
        return text


class NoticeImageInline(admin.TabularInline):
    model = NoticeImage
    extra = 1
    fields = ("image", "order", "preview")
    readonly_fields = ("preview",)

    @admin.display(description="미리보기")
    def preview(self, obj):
        if obj.image:
            return format_html('<img src="{}" style="height:80px; border-radius:4px;" />', obj.image.url)
        return "-"


@admin.register(Notice, site=library_admin_site)
class NoticeAdmin(admin.ModelAdmin):
    list_display = ("notice_id", "title", "post_date", "view_count")
    search_fields = ("title", "content")
    inlines = [NoticeImageInline]
