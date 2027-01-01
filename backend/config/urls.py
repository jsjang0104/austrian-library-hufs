from django.urls import include, path

from common.views import health, robots_txt
from library.admin import library_admin_site

urlpatterns = [
    path("health/", health, name="health"),
    path("robots.txt", robots_txt, name="robots_txt"),
    path("api/", include("library.urls")),
    path("admin/", library_admin_site.urls),
]
