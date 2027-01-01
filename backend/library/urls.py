from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import BookViewSet, NoticeViewSet


# 라우터 설정
router = DefaultRouter()
router.register(r'books', BookViewSet)
router.register(r'notices', NoticeViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
