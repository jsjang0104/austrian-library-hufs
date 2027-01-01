from django.apps import AppConfig


class StaffConfig(AppConfig):
    name = "staff"
    # The installed admin migrations and their audit log reference members.Member.
    label = "members"
    verbose_name = "도서관 관리자"
