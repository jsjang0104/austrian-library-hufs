from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models


class Member(AbstractBaseUser, PermissionsMixin):
    """Only the authentication fields of the retained administrator account."""

    sid = models.IntegerField("관리자 번호", primary_key=True)
    is_active = models.BooleanField(default=False)
    is_staff = models.BooleanField(default=False)
    status = models.CharField(max_length=20, default="ACTIVE")

    USERNAME_FIELD = "sid"
    objects = BaseUserManager()

    class Meta:
        db_table = "MEMBER"

    def __str__(self):
        return str(self.sid)


class Manager(models.Model):
    """Only existing assignments in MANAGER may use the staff site."""

    manager_sid = models.OneToOneField(Member, primary_key=True, on_delete=models.PROTECT)

    class Meta:
        db_table = "MANAGER"
