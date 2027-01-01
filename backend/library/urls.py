from rest_framework.routers import SimpleRouter

from .views import BookViewSet, NoticeViewSet

router = SimpleRouter()
router.register("books", BookViewSet)
router.register("notices", NoticeViewSet)
urlpatterns = router.urls
