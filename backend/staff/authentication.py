from django.contrib.auth.backends import ModelBackend

from .models import Manager


class LibraryStaffBackend(ModelBackend):
    def authenticate(self, request, username=None, password=None, **kwargs):
        identifier = str(username if username is not None else kwargs.get("sid", ""))
        if not identifier.isascii() or not identifier.isdecimal() or len(identifier) > 10:
            return None
        return super().authenticate(request, username=identifier, password=password)

    def user_can_authenticate(self, user):
        # ModelBackend checks this both at login and on every session lookup.
        return (
            user.is_active
            and user.is_staff
            and user.status == "ACTIVE"
            and Manager.objects.filter(pk=user.pk).exists()
        )
