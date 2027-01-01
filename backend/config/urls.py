from django.urls import include, path

from common.views import health, robots_txt

urlpatterns = [
    path("health/", health, name="health"),
    path("robots.txt", robots_txt, name="robots_txt"),
    path("api/", include("library.urls")),
]
