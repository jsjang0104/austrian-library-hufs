from django.http import HttpResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe


@require_safe
@never_cache
def health(request):
    """Report Django liveness without waking the database."""
    return HttpResponse("ok", content_type="text/plain", headers={"X-Robots-Tag": "noindex"})


@require_safe
def robots_txt(request):
    rules = "User-agent: *\nDisallow: /api/books/smart_search\n"
    return HttpResponse(rules, content_type="text/plain; charset=utf-8")
